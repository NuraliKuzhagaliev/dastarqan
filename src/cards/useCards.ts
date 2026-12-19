import { useCallback, useContext, useEffect, useState } from "react";
import { ContextApp } from "../context/ContextAppState";
import { ipcRenderer } from "../electronBridge";
import type { Desk } from "./types";

/** How soon the desk is read again while the name registry has not answered. */
const RETRY_MS = 10_000;
/** How soon a read goes on that left cards unjudged. */
const GO_ON_MS = 500;

/**
 * The wallet's cards, read again whenever its transfers change. Until the first answer `desk` is null; a failed read
 * keeps the last good one and says why in `error`.
 */
export function useCards(): { desk: Desk | null; error: string; reload: () => void } {
  const { currentWallet, valueTransfers } = useContext(ContextApp);
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState<string>("");
  const [round, setRound] = useState<number>(0);
  const walletId = currentWallet?.id;
  const chain = currentWallet?.chain_name;

  // Another wallet's cards must not be seen for a moment.
  useEffect(() => {
    setDesk(null);
    setError("");
  }, [walletId]);

  useEffect(() => {
    if (!chain) return;
    let replaced = false;
    ipcRenderer
      .invoke("cards:read", chain)
      .then((answer: ({ ok: true } & Desk) | { ok: false; reason: string }) => {
        if (replaced || !answer) return;
        if (answer.ok) setDesk(answer);
        setError(answer.ok ? "" : answer.reason);
      })
      .catch(() => !replaced && setError("unreadable"));
    return () => {
      replaced = true;
    };
  }, [chain, walletId, valueTransfers, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  const waiting = !!error || (!!desk && !desk.namesKnown);
  const unfinished = !!desk && !desk.complete;
  useEffect(() => {
    if (!waiting && !unfinished) return;
    const timer = setTimeout(reload, waiting ? RETRY_MS : GO_ON_MS);
    return () => clearTimeout(timer);
    // `desk` is new after every read, so the next one is planned only when the last has answered.
  }, [waiting, unfinished, desk, round, reload]);

  return { desk, error, reload };
}
