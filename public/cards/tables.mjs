// Tables, requests and messages, rebuilt from nothing but the wallet's own transfers. There is no other state.
import { bytesToHex } from "@noble/hashes/utils.js";
import { looksLikeCard, provenBy, readCard } from "./card.mjs";
import { receiverFromAddress, receiverFromBytes } from "./proof.mjs";
import { encodeAddress } from "./unified.mjs";

/**
 * Why a card may not be trusted:
 * - "broken": not a card that this software writes;
 * - "unproven": whoever sent it does not hold the key of the address it speaks for;
 * - "unknown-name": nobody holds that Zcash Name now;
 * - "unchecked": the name registry did not answer, so it is not known yet.
 */
const trusted = (sender) => ({ trust: "verified", sender });
const distrusted = (trust, sender) => ({ trust, sender });

const attempt = (run) => {
  try {
    return run();
  } catch {
    return undefined;
  }
};

/** Who the card says wrote it, as { receiver, address, name }, or a reason why nobody can be asked. */
async function claimedAuthor(card, resolveName) {
  if (card.from.address) {
    const receiver = attempt(() => receiverFromBytes(card.from.address));
    if (!receiver) return distrusted("broken");
    return { receiver, address: encodeAddress(card.from.address, card.network) };
  }
  const { name } = card.from;
  let address;
  try {
    address = await resolveName(name);
  } catch {
    return distrusted("unchecked", { name });
  }
  if (!address) return distrusted("unknown-name", { name });
  const receiver = attempt(() => receiverFromAddress(address, card.network));
  return receiver ? { receiver, address, name } : distrusted("unproven", { name });
}

/** Judges a request or a message that arrived. */
async function judge(card, identity, resolveName) {
  if (card.network !== identity.network) return distrusted("broken");
  const author = await claimedAuthor(card, resolveName);
  if (author.trust) return author;
  const sender = { name: author.name, address: author.address };
  // A proof can be made with the key of either side. From our own address, it would say nothing.
  if (identity.owns(author.receiver)) return distrusted("unproven", sender);
  const to = attempt(() => identity.receiver(card.to));
  return to && provenBy(card, { from: author.receiver, to }) ? trusted(sender) : distrusted("unproven", sender);
}

const seatKey = (table, seat) => `${table}:${seat}`;
const alive = (transfer) => transfer.status !== "failed";

/** The one card of a transfer. With several memos in it, the amount could not be told apart, so none counts. */
const onlyCard = (transfer) => (transfer.memos.length === 1 ? attempt(() => readCard(transfer.memos[0])) : undefined);

/**
 * Did this wallet write the request it sent? A payment link made by a stranger can carry a ready memo, and paying it
 * must not put the stranger's table among ours. A name that has moved away since can no longer be asked: accepted.
 */
async function wroteIt(card, receiver, identity, resolveName) {
  const author = await claimedAuthor(card, resolveName);
  if (!author.receiver || !identity.owns(author.receiver)) return !card.from.address;
  return provenBy(card, { from: author.receiver, to: receiver });
}

async function openTables(transfers, identity, resolveName) {
  const tables = new Map();
  for (const transfer of transfers) {
    if (transfer.direction !== "sent" || !alive(transfer)) continue;
    const card = onlyCard(transfer);
    if (card?.type !== "request" || card.network !== identity.network) continue;
    const receiver = attempt(() => receiverFromAddress(transfer.address, card.network));
    if (!receiver || !(await wroteIt(card, receiver, identity, resolveName))) continue;
    const table = tables.get(card.table) ?? {
      id: card.table,
      title: card.text,
      issuedAt: card.issuedAt,
      as: card.from.name,
      seats: [],
    };
    tables.set(card.table, table);
    if (table.seats.some(({ seat }) => seat === card.seat)) continue;
    const { address, txid, confirmations } = transfer;
    table.seats.push({
      seat: card.seat,
      address,
      receiver,
      amount: card.amount,
      received: 0,
      payments: [],
      txid,
      confirmations,
    });
  }
  return tables;
}

/** Credits receipts to seats: the proof has to come from the address that was asked. */
function creditPayments(transfers, tables, identity) {
  const strays = [];
  for (const transfer of transfers) {
    if (transfer.direction !== "received" || !alive(transfer)) continue;
    const card = onlyCard(transfer);
    if (card?.type !== "paid") continue;
    const { txid, amount, confirmations, time } = transfer;
    const seat = tables.get(card.table)?.seats.find((each) => each.seat === card.seat);
    const to = attempt(() => identity.receiver(card.to));
    if (card.network === identity.network && seat && to && provenBy(card, { from: seat.receiver, to })) {
      seat.received += amount;
      seat.payments.push({ txid, amount, confirmations, time });
    } else {
      strays.push({ txid, amount, time, title: card.text });
    }
  }
  return strays;
}

function seatState({ received, amount }) {
  if (received === 0) return "waiting";
  if (received < amount) return "short";
  return received > amount ? "over" : "paid";
}

/**
 * @param transfers [{ direction: "sent" | "received", txid, address?, amount (zatoshis), memos, time, confirmations, status }]
 * @param identity from identityFromViewingKey
 * @param resolveName async (name) => address or null; throws when the registry cannot be asked
 */
export async function readWallet({ transfers, identity, resolveName }) {
  const oldestFirst = [...transfers].sort((a, b) => a.time - b.time);
  const open = await openTables(oldestFirst, identity, resolveName);
  const strays = creditPayments(oldestFirst, open, identity);

  const requests = new Map();
  const messages = [];
  for (const transfer of oldestFirst) {
    if (transfer.direction !== "received" || !alive(transfer)) continue;
    for (const memo of transfer.memos.filter(looksLikeCard)) {
      const { txid, time, confirmations } = transfer;
      const card = attempt(() => readCard(memo));
      if (!card) {
        messages.push({ txid, time, confirmations, trust: "broken", text: "" });
        continue;
      }
      if (card.type === "paid") continue;
      const verdict = await judge(card, identity, resolveName);
      const entry = {
        txid,
        time,
        confirmations,
        text: card.text,
        issuedAt: card.issuedAt,
        table: card.table,
        ...verdict,
      };
      if (card.type === "message") {
        messages.push(entry);
        continue;
      }
      // The same request sent twice is one request. A copy by somebody else is a different, unproven one.
      const author = verdict.trust === "verified" ? verdict.sender.address : `${verdict.trust}:${txid}`;
      const key = `${seatKey(card.table, card.seat)}:${author}`;
      if (requests.has(key)) continue;
      requests.set(key, {
        ...entry,
        key,
        seat: card.seat,
        seats: card.seats,
        amount: card.amount,
        to: bytesToHex(card.to),
        paid: 0,
      });
    }
  }

  // What this wallet already paid, from its own sent receipts.
  for (const transfer of oldestFirst) {
    if (transfer.direction !== "sent" || !alive(transfer)) continue;
    const card = onlyCard(transfer);
    if (card?.type !== "paid") continue;
    const request = requests.get(`${seatKey(card.table, card.seat)}:${transfer.address}`);
    if (request) request.paid += transfer.amount;
  }

  const newestFirst = (a, b) => b.time - a.time;
  return {
    tables: [...open.values()]
      .map((table) => {
        const seats = table.seats
          .sort((a, b) => a.seat - b.seat)
          .map(({ receiver, ...seat }) => ({ ...seat, state: seatState(seat) }));
        const sum = (pick) => seats.reduce((total, seat) => total + pick(seat), 0);
        return { ...table, seats, asked: sum((s) => s.amount), received: sum((s) => s.received) };
      })
      .sort((a, b) => b.issuedAt - a.issuedAt),
    requests: [...requests.values()].map((r) => ({ ...r, settled: r.paid >= r.amount })).sort(newestFirst),
    messages: messages.sort(newestFirst),
    strays: strays.sort(newestFirst),
  };
}
