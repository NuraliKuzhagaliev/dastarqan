import React, { useContext, useEffect, useState } from "react";
import { ContextApp } from "../../context/ContextAppState";
import { AddressKindEnum, SendPageStateClass, ServerChainNameEnum, ToAddrClass } from "../appstate";
import { SendManyJsonType } from "../send";
import SendConfirmModal from "../send/components/SendConfirmModal";
import { useSendFlow } from "../send/useSendFlow";
import { useI18n } from "../../i18n/i18n";
import { ZATS } from "../../cards/split";
import type { CardRow } from "../../cards/types";

export type CardSendProps = {
  sendTransaction: (sendJson: SendManyJsonType[]) => Promise<string>;
  followZnsAlias: (chain: ServerChainNameEnum, alias: string, address: string) => void;
};

/**
 * Sends prepared cards the way Send does: the same fee quote, the same name check, the same confirmation and the same
 * authorization. `start` hands it the outputs; the confirmation opens by itself once the fee is known.
 */
export function useCardSend({ sendTransaction, followZnsAlias }: CardSendProps) {
  const { t } = useI18n();
  const { info, totalBalance, mixnetView } = useContext(ContextApp);
  const [page, setPage] = useState<SendPageStateClass>(() => new SendPageStateClass());
  /** Set while there is something to send; the rows alone would not say so, as a page is never without one. */
  const [active, setActive] = useState<boolean>(false);
  /** Set until the confirmation has opened. */
  const [pending, setPending] = useState<boolean>(false);
  const rows = page.toaddrs;

  const replaceRows = (toaddrs: ToAddrClass[]) => {
    const next = new SendPageStateClass();
    next.toaddrs = toaddrs;
    setPage(next);
  };
  const reset = () => {
    setPage(new SendPageStateClass());
    setActive(false);
    setPending(false);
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

  const start = (cards: CardRow[]) => {
    replaceRows(
      cards.map(({ address, name, amount, memo }) => {
        const row = new ToAddrClass();
        row.to = address;
        row.amount = amount / ZATS;
        row.memo = memo;
        row.znsAlias = name ? `${name}.zcash` : "";
        return row;
      }),
    );
    setActive(true);
    setPending(true);
  };

  const { canReview, openModal, modalIsOpen } = flow;
  useEffect(() => {
    if (!pending || !canReview) return;
    setPending(false);
    openModal();
    // openModal is new on every render; the two flags decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, canReview]);

  /** A card is written for one address. A name that moved since needs a new card, not this one at the new address. */
  const sendUnmoved = async (sendJson: SendManyJsonType[]): Promise<string> => {
    if (Object.values(flow.znsChecks).some((check) => check.kind === "changed"))
      throw new Error(t("dastarqan.name-moved"));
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

  return {
    start,
    cancel: reset,
    modal,
    open: modalIsOpen,
    /** The fee is being asked for. */
    busy: pending && !flow.batchError && !(flow.canSend && mixnetView.sendBlocked),
    problem: pending ? flow.batchError : "",
    waitingForMixnet: pending && flow.canSend && mixnetView.sendBlocked,
  };
}
