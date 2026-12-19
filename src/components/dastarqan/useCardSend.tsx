import React, { useContext, useEffect, useRef, useState } from "react";
import { ContextApp } from "../../context/ContextAppState";
import { AddressKindEnum, SendPageStateClass, ServerChainNameEnum, ToAddrClass } from "../appstate";
import { SendManyJsonType } from "../send";
import SendConfirmModal from "../send/components/SendConfirmModal";
import { useSendFlow } from "../send/useSendFlow";
import { useI18n } from "../../i18n/i18n";
import { resolveZnsAlias } from "../../utils/zns";
import { ZATS } from "../../cards/split";
import type { CardRow } from "../../cards/types";

export type CardSendProps = {
  sendTransaction: (sendJson: SendManyJsonType[]) => Promise<string>;
  followZnsAlias: (chain: ServerChainNameEnum, alias: string, address: string) => void;
};

/**
 * idle: nothing to send, or the confirmation has taken over. checking: the names are asked again.
 * pricing: the fee is being asked for; the confirmation opens by itself once it is known.
 */
type Stage = "idle" | "checking" | "pricing";

/** How long the wallet may take to say what it can spend before too little money is told. */
const SPENDABLE_GRACE_MS = 1000;

const asRow = ({ address, name, amount, memo }: CardRow): ToAddrClass =>
  Object.assign(new ToAddrClass(), {
    to: address,
    amount: amount / ZATS,
    memo,
    znsAlias: name ? `${name}.zcash` : "",
  });

/** Sends prepared cards the way Send does: the same fee quote, confirmation and authorization. */
export function useCardSend({ sendTransaction, followZnsAlias }: CardSendProps) {
  const { t } = useI18n();
  const { info, totalBalance, mixnetView, currentWallet } = useContext(ContextApp);
  const [page, setPage] = useState<SendPageStateClass>(() => new SendPageStateClass());
  const [stage, setStage] = useState<Stage>("idle");
  /** Set while there is something to send; the rows alone would not say so, as a page is never without one. */
  const [active, setActive] = useState<boolean>(false);
  const [problem, setProblem] = useState<string>("");
  /** The addresses the cards were written for. */
  const written = useRef<string[]>([]);
  /** Counts the attempts, so that an answer to a cancelled one is dropped. */
  const attempt = useRef<number>(0);
  const rows = page.toaddrs;

  const replaceRows = (toaddrs: ToAddrClass[]) => {
    const next = new SendPageStateClass();
    next.toaddrs = toaddrs;
    setPage(next);
  };
  const reset = () => {
    attempt.current++;
    setPage(new SendPageStateClass());
    setActive(false);
    setStage("idle");
  };
  const cancel = () => {
    reset();
    setProblem("");
  };
  /** The quote goes with the rows, so the next attempt asks for a new one. */
  const fail = (reason: string) => {
    reset();
    setProblem(reason);
  };

  const flow = useSendFlow({
    rows,
    // The main process wrote these addresses, and every one of them has an Orchard receiver.
    rowStatuses: active
      ? Object.fromEntries(rows.map((row) => [row.id, { valid: true, addressKind: AddressKindEnum.unified }]))
      : {},
    replaceRows,
    sendTransaction,
    followZnsAlias,
  });

  /** A name may have moved since the list of names was last read. A payment goes only where it points now. */
  const namesStillPoint = async (cards: CardRow[]): Promise<string> => {
    const chain = currentWallet?.chain_name ?? "";
    const answers = await Promise.all(
      cards.map(async ({ name, address }) => {
        if (!name) return "";
        const answer = await resolveZnsAlias(name, chain, { fresh: true }).catch(() => null);
        if (answer?.ok) return answer.address === address ? "" : "dastarqan.name-moved";
        return answer?.reason === "not-found" ? "dastarqan.name-moved" : "dastarqan.refused-names-unavailable";
      }),
    );
    return answers.find(Boolean) ?? "";
  };

  const start = async (cards: CardRow[]) => {
    cancel();
    const mine = attempt.current;
    setStage("checking");
    const moved = await namesStillPoint(cards);
    if (mine !== attempt.current) return;
    if (moved) return fail(t(moved));
    written.current = cards.map(({ address }) => address);
    replaceRows(cards.map(asRow));
    setActive(true);
    setStage("pricing");
  };

  const { canReview, openModal, batchError, batchOverSpendable } = flow;
  useEffect(() => {
    if (stage !== "pricing") return;
    if (batchError) return fail(batchError);
    if (batchOverSpendable) {
      const timer = setTimeout(() => fail(t("sendscreen.over-spendable")), SPENDABLE_GRACE_MS);
      return () => clearTimeout(timer);
    }
    if (canReview) openModal().then(() => setStage("idle"));
    // The functions are new on every render; what they act on is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, canReview, batchError, batchOverSpendable]);

  /** A card is written for one address. If a name moved while the confirmation was open, it needs a new card. */
  const sendUnmoved = async (sendJson: SendManyJsonType[]): Promise<string> => {
    if (rows.some((row, i) => row.to !== written.current[i])) throw new Error(t("dastarqan.name-moved"));
    return flow.sendAndFollowNames(sendJson);
  };

  const modal: React.ReactNode = (
    <SendConfirmModal
      sendPageState={page}
      totalBalance={totalBalance}
      info={info}
      sendTransaction={sendUnmoved}
      closeModal={flow.closeModal}
      znsChecks={flow.znsChecks}
      goneNames={flow.goneNames}
      modalIsOpen={flow.modalIsOpen}
      clearToAddrs={reset}
      sendFee={flow.sendFee}
      currencyName={info.currencyName}
    />
  );

  const waitingForMixnet = stage === "pricing" && flow.canSend && mixnetView.sendBlocked;
  return { start, cancel, modal, problem, waitingForMixnet, busy: stage !== "idle" && !waitingForMixnet };
}
