import { useContext, useRef, useState } from "react";
import { ContextApp } from "../../context/ContextAppState";
import { ipcRenderer } from "../../electronBridge";
import { useI18n } from "../../i18n/i18n";
import type { CardRow } from "../../cards/types";

type Channel = "cards:new-table" | "cards:pay-request" | "cards:write-message";
type Answer = { ok: true; rows: CardRow[] } | { ok: false; reason: string };

/** The refusals of public/cardDesk.js that have words of their own. */
const EXPLAINED = new Set([
  "not-proven",
  "already-paid",
  "own-seat",
  "same-seat-twice",
  "not-your-name",
  "names-unavailable",
  "name-moved",
]);

/** Asks the main process, which holds the viewing key, to write cards. */
export function useComposer(onReady: (rows: CardRow[]) => void) {
  const { t } = useI18n();
  const { currentWallet } = useContext(ContextApp);
  const [writing, setWriting] = useState<boolean>(false);
  const [problem, setProblem] = useState<string>("");
  /** Counts the requests, so that an answer to a cancelled one is dropped. */
  const latest = useRef<number>(0);

  const compose = async (channel: Channel, request: object) => {
    const mine = ++latest.current;
    setWriting(true);
    setProblem("");
    const answer: Answer = await ipcRenderer
      .invoke(channel, currentWallet?.chain_name, request)
      .catch(() => ({ ok: false, reason: "" }));
    if (mine !== latest.current) return;
    setWriting(false);
    if (answer.ok) onReady(answer.rows);
    else setProblem(t(`dastarqan.refused-${EXPLAINED.has(answer.reason) ? answer.reason : "other"}`));
  };

  const cancel = () => {
    latest.current++;
    setWriting(false);
    setProblem("");
  };

  return { compose, writing, problem, cancel };
}
