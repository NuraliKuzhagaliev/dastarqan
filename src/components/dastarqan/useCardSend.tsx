import React, { useContext, useEffect, useRef, useState } from "react";
import { ContextApp } from "../../context/ContextAppState";
import { AddressKindEnum, SendPageStateClass, ServerChainNameEnum, ToAddrClass } from "../appstate";
import { SendManyJsonType } from "../send";
import SendConfirmModal from "../send/components/SendConfirmModal";
import { useSendFlow } from "../send/useSendFlow";
import { useI18n } from "../../i18n/i18n";
import { ipcRenderer } from "../../electronBridge";
import { ZATS } from "../../cards/split";
import type { CardRow } from "../../cards/types";

export type CardSendProps = {
  sendTransaction: (sendJson: SendManyJsonType[]) => Promise<string>;
  followZnsAlias: (chain: ServerChainNameEnum, alias: string, address: string) => void;
};

/**
 * idle: nothing to send, or the confirmation has taken over. pricing: the fee is being asked for, or the mixnet is
 * waited for. opening: the names are asked again, and the confirmation opens if they still point where they did.
 */
type Stage = "idle" | "pricing" | "opening";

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
  /** The cards as they were written, each for one address. */
  const written = useRef<CardRow[]>([]);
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

  /** Why the cards must not go out now, or "". A payment goes only where its name points at this moment. */
  const obstacle = async (): Promise<string> => {
    const answer: { ok: true; holds: boolean } | { ok: false } = await ipcRenderer
      .invoke("cards:names-hold", currentWallet?.chain_name, {
        rows: written.current.map(({ name, address }) => ({ name, address })),
      })
      .catch(() => ({ ok: false }));
    if (!answer.ok) return t("dastarqan.refused-names-unavailable");
    return answer.holds ? "" : t("dastarqan.name-moved");
  };

  const start = (cards: CardRow[]) => {
    cancel();
    written.current = cards;
    replaceRows(cards.map(asRow));
    setActive(true);
    setStage("pricing");
  };

  const open = async () => {
    const mine = attempt.current;
    const stillWanted = () => mine === attempt.current;
    setStage("opening");
    const reason = await obstacle();
    if (!stillWanted()) return;
    if (reason) return fail(reason);
    await flow.openModalIf(stillWanted);
    if (stillWanted()) setStage("idle");
  };

  const { canReview, batchError, batchOverSpendable } = flow;
  useEffect(() => {
    if (stage !== "pricing") return;
    if (batchError) return fail(batchError);
    if (batchOverSpendable) {
      const timer = setTimeout(() => fail(t("sendscreen.over-spendable")), SPENDABLE_GRACE_MS);
      return () => clearTimeout(timer);
    }
    if (canReview) open();
    // The functions are new on every render; what they act on is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, canReview, batchError, batchOverSpendable]);

  /** The confirmation may have stayed open for long. If a name moved meanwhile, its card has to be written anew. */
  const sendUnmoved = async (sendJson: SendManyJsonType[]): Promise<string> => {
    const redirected = rows.some((row, i) => row.to !== written.current[i].address);
    const reason = redirected ? t("dastarqan.name-moved") : await obstacle();
    if (reason) throw new Error(reason);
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
