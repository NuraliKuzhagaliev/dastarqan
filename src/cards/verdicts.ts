import type { CardSender, Desk, Trust } from "./types";

export type Verdict = { trust: Trust; sender?: CardSender };

/** What is known about the author of each transfer that carries a card, by transaction. */
export function verdictsByTxid(desk: Desk | null): Map<string, Verdict> {
  const verdicts = new Map<string, Verdict>();
  if (!desk) return verdicts;
  for (const { txid, trust, sender, alone } of [...desk.messages, ...desk.requests])
    // The memos of one transfer are shown as one text, and a card vouches for itself only.
    verdicts.set(txid, alone ? { trust, sender } : { trust: "broken" });
  for (const { txid } of desk.strays) verdicts.set(txid, { trust: "unproven" });
  for (const table of desk.tables)
    for (const { name, address, payments } of table.seats)
      for (const { txid } of payments) verdicts.set(txid, { trust: "verified", sender: { name, address } });
  return verdicts;
}
