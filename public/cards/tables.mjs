// Tables, requests and messages, rebuilt from nothing but the wallet's own transfers. There is no other state.
import { blake2b } from "@noble/hashes/blake2.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { looksLikeCard, provenBy, readCard } from "./card.mjs";
import { toLittleEndian } from "./pallas.mjs";
import { receiverFromAddress, receiverFromBytes } from "./proof.mjs";
import { decodeUnified, encodeAddress } from "./unified.mjs";

/**
 * The number of a table this wallet opens: a code over the table's own details that only the holder of this viewing
 * key can compute. A payment link can make the wallet send a request that somebody else wrote; its number gives it away.
 */
export function tableNumber(identity, { network, text, issuedAt, seats }) {
  const key = blake2b(toLittleEndian(identity.secret), {
    dkLen: 32,
    personalization: utf8ToBytes("ZCard1_TableKey_"),
  });
  const details = utf8ToBytes(JSON.stringify([network, issuedAt, seats, text]));
  return bytesToHex(blake2b(details, { key, dkLen: 8 }));
}

/**
 * Why a card may not be trusted:
 * - "broken": not a card that this software writes;
 * - "unproven": whoever sent it did not prove that they hold the address it speaks for;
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

/** Lets the rest of the program run: one check takes about 15 ms, and anybody can send a thousand memos. */
const breathe = () => new Promise((done) => setTimeout(done, 0));

const MAX_REMEMBERED = 20_000;
const memories = new WeakMap();

/** What was already worked out for this identity: the same memos are read again on every refresh of the wallet. */
async function remembered(identity, key, work) {
  if (!memories.has(identity)) memories.set(identity, new Map());
  const memory = memories.get(identity);
  if (!memory.has(key)) {
    await breathe();
    if (memory.size >= MAX_REMEMBERED) memory.delete(memory.keys().next().value);
    memory.set(key, work());
  }
  return memory.get(key);
}

/** The name and address that a card claims, or a reason why nobody can be asked. No curve arithmetic here. */
async function claimedSender(card, resolveName) {
  if (card.from.address) return { address: encodeAddress(card.from.address, card.network) };
  const { name } = card.from;
  try {
    const address = await resolveName(name);
    return address ? { name, address } : distrusted("unknown-name", { name });
  } catch {
    return distrusted("unchecked", { name });
  }
}

/** Judges a request or a message that arrived. */
async function judge(memo, card, identity, resolveName) {
  if (card.network !== identity.network) return distrusted("broken");
  const sender = await claimedSender(card, resolveName);
  if (sender.trust) return sender;
  const proven = await remembered(identity, `${sender.address} ${memo}`, () =>
    attempt(() => {
      const from = card.from.address
        ? receiverFromBytes(card.from.address)
        : receiverFromAddress(sender.address, card.network);
      // A proof can be made with the key of either side. From our own address, it would say nothing.
      return !identity.owns(from) && provenBy(card, { from, to: identity.receiver(card.to) });
    }),
  );
  return proven ? trusted(sender) : distrusted("unproven", sender);
}

const seatKey = (table, seat) => `${table}:${seat}`;
const alive = (transfer) => transfer.status !== "failed";

/** The one card of a transfer. With several memos in it, the amount could not be told apart, so none counts. */
const onlyCard = (transfer) => (transfer.memos.length === 1 ? attempt(() => readCard(transfer.memos[0])) : undefined);

function openTables(transfers, identity) {
  const tables = new Map();
  for (const transfer of transfers) {
    if (transfer.direction !== "sent" || !transfer.address || !alive(transfer)) continue;
    const card = onlyCard(transfer);
    if (card?.type !== "request" || card.network !== identity.network) continue;
    if (card.table !== tableNumber(identity, card)) continue;
    const table = tables.get(card.table) ?? {
      id: card.table,
      title: card.text,
      issuedAt: card.issuedAt,
      as: card.from.name,
      seats: [],
    };
    tables.set(card.table, table);
    if (table.seats.some(({ seat }) => seat === card.seat)) continue;
    table.seats.push({
      seat: card.seat,
      address: transfer.address,
      name: card.guest,
      amount: card.amount,
      received: 0,
      arriving: 0,
      payments: [],
    });
  }
  return tables;
}

/** Credits receipts to seats: the proof has to come from the address that was asked. */
async function creditPayments(transfers, tables, identity) {
  const strays = [];
  for (const transfer of transfers) {
    // A receipt without money is nothing but words of a stranger.
    if (transfer.direction !== "received" || !alive(transfer) || transfer.amount === 0) continue;
    const card = onlyCard(transfer);
    if (card?.type !== "paid") continue;
    const { txid, amount, confirmations, time } = transfer;
    const seat =
      card.network === identity.network && tables.get(card.table)?.seats.find((each) => each.seat === card.seat);
    const proven =
      seat &&
      (await remembered(identity, `${seat.address} ${transfer.memos[0]}`, () =>
        attempt(() =>
          provenBy(card, { from: receiverFromAddress(seat.address, card.network), to: identity.receiver(card.to) }),
        ),
      ));
    if (!proven) {
      strays.push({ txid, amount, time });
      continue;
    }
    seat[confirmations > 0 ? "received" : "arriving"] += amount;
    seat.payments.push({ txid, amount, confirmations, time });
  }
  return strays;
}

function seatState({ received, arriving, amount }) {
  if (received >= amount) return received > amount ? "over" : "paid";
  if (received + arriving >= amount) return "arriving";
  return received + arriving === 0 ? "waiting" : "short";
}

/** One receiver can be written as several addresses, so payments are matched by the receiver. */
const sameReceiver = (a, b) =>
  a === b || attempt(() => bytesToHex(decodeUnified(a).orchard) === bytesToHex(decodeUnified(b).orchard)) === true;

/** Adds what this wallet already paid, from its own sent receipts. */
async function settle(transfers, requests, identity) {
  for (const transfer of transfers) {
    if (transfer.direction !== "sent" || !alive(transfer)) continue;
    const card = onlyCard(transfer);
    if (card?.type !== "paid") continue;
    const request = requests.find(
      ({ trust, table, seat, sender }) =>
        trust === "verified" &&
        table === card.table &&
        seat === card.seat &&
        sameReceiver(sender.address, transfer.address),
    );
    if (!request) continue;
    // A payment link can carry a receipt that somebody else wrote, which the organiser will not accept.
    const ours = await remembered(identity, `sent ${transfer.address} ${transfer.memos[0]}`, () =>
      attempt(() =>
        provenBy(card, {
          from: identity.receiver(request.to),
          to: receiverFromAddress(transfer.address, card.network),
        }),
      ),
    );
    if (ours) request.paid += transfer.amount;
  }
}

const newestFirst = (a, b) => b.time - a.time;

function finishTable(table) {
  const seats = table.seats.sort((a, b) => a.seat - b.seat).map((seat) => ({ ...seat, state: seatState(seat) }));
  const sum = (pick) => seats.reduce((total, seat) => total + pick(seat), 0);
  return { ...table, seats, asked: sum((seat) => seat.amount), received: sum((seat) => seat.received) };
}

/**
 * @param transfers [{ direction: "sent" | "received", txid, address?, amount (zatoshis), memos, time, confirmations, status }]
 * @param identity from identityFromViewingKey
 * @param resolveName async (name) => address or null; throws when the registry cannot be asked
 */
export async function readWallet({ transfers, identity, resolveName }) {
  const oldestFirst = [...transfers].sort((a, b) => a.time - b.time);
  const tables = openTables(oldestFirst, identity);
  const strays = await creditPayments(oldestFirst, tables, identity);

  const requests = new Map();
  const messages = [];
  for (const transfer of oldestFirst) {
    if (transfer.direction !== "received" || !alive(transfer)) continue;
    for (const memo of transfer.memos.filter(looksLikeCard)) {
      const { txid, time, confirmations } = transfer;
      // Wallets show the memos of one transfer as one text, for which one card's proof must not vouch.
      const arrived = { txid, time, confirmations, alone: transfer.memos.length === 1 };
      const card = attempt(() => readCard(memo));
      if (!card) {
        messages.push({ ...arrived, trust: "broken", text: "" });
        continue;
      }
      if (card.type === "paid") continue;
      const verdict = await judge(memo, card, identity, resolveName);
      const entry = { ...arrived, text: card.text, issuedAt: card.issuedAt, table: card.table, ...verdict };
      if (card.type === "message") {
        messages.push(entry);
        continue;
      }
      // The same request sent twice is one request. A copy by somebody else is a different, unproven one.
      const author = verdict.trust === "verified" ? verdict.sender.address : `${verdict.trust}:${txid}`;
      const key = `${seatKey(card.table, card.seat)}:${author}`;
      if (requests.has(key)) continue;
      const { seat, seats, amount, to } = card;
      requests.set(key, { ...entry, key, seat, seats, amount, to, paid: 0 });
    }
  }
  await settle(oldestFirst, [...requests.values()], identity);

  return {
    tables: [...tables.values()].map(finishTable).sort((a, b) => b.issuedAt - a.issuedAt),
    requests: [...requests.values()]
      .map((request) => ({ ...request, to: bytesToHex(request.to), settled: request.paid >= request.amount }))
      .sort(newestFirst),
    messages: messages.sort(newestFirst),
    strays: strays.sort(newestFirst),
  };
}
