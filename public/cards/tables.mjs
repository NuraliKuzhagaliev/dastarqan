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
/** How many answers from memory are given before the rest of the program runs again. */
const STRIDE = 50;
const memories = new WeakMap();

const memoryOf = (identity) => {
  if (!memories.has(identity)) memories.set(identity, new Map());
  return memories.get(identity);
};

/** What was already worked out for this identity: the same memos are read again on every refresh of the wallet. */
async function remembered(identity, key, work) {
  const memory = memoryOf(identity);
  if (!memory.has(key)) {
    if (memory.size >= MAX_REMEMBERED) memory.delete(memory.keys().next().value);
    memory.set(key, breathe().then(work)); // the promise, so that two reads at once share the work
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

/** Judges a request or a message that arrived. After `late()`, only what is remembered: the rest waits for the next read. */
async function judge(memo, card, identity, resolveName, late) {
  if (card.network !== identity.network) return distrusted("broken");
  const sender = await claimedSender(card, resolveName);
  if (sender.trust) return sender;
  const key = `${sender.address} ${memo}`;
  if (late() && !memoryOf(identity).has(key)) return { ...distrusted("unchecked", sender), postponed: true };
  const proven = await remembered(identity, key, () =>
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

/**
 * Transactions in which something besides one memo arrived. The engine lists what arrived in each pool apart, while
 * wallets show a transaction as one text, for which one card's proof must not vouch.
 */
function crowded(transfers) {
  const memos = new Map();
  for (const { direction, txid, memos: own } of transfers)
    if (direction === "received") memos.set(txid, (memos.get(txid) ?? 0) + own.length);
  return new Set([...memos].filter(([, count]) => count > 1).map(([txid]) => txid));
}

/**
 * A table is asked for in one transaction with all of its seats. A guest knows the table's number and could have one
 * more request sent by a payment link, but never the whole set at once.
 */
function openTables(transfers, identity) {
  const sets = new Map();
  for (const transfer of transfers) {
    if (transfer.direction !== "sent" || !transfer.address || !alive(transfer)) continue;
    const card = onlyCard(transfer);
    if (card?.type !== "request" || card.network !== identity.network) continue;
    if (card.table !== tableNumber(identity, card)) continue;
    const key = `${card.table} ${transfer.txid}`;
    sets.set(key, [...(sets.get(key) ?? []), { card, address: transfer.address }]);
  }
  const tables = new Map();
  for (const set of sets.values()) {
    const [{ card: first }] = set;
    const whole = set.length === first.seats && new Set(set.map(({ card }) => card.seat)).size === first.seats;
    if (!whole || tables.has(first.table)) continue;
    tables.set(first.table, {
      id: first.table,
      title: first.text,
      issuedAt: first.issuedAt,
      as: first.from.name,
      seats: set.map(({ card, address }) => ({
        seat: card.seat,
        address,
        name: card.guest,
        amount: card.amount,
        received: 0,
        arriving: 0,
        payments: [],
      })),
    });
  }
  return tables;
}

/** Credits receipts to seats: the proof has to come from the address that was asked. */
async function creditPayments(transfers, tables, identity, crowd) {
  const strays = [];
  for (const transfer of transfers) {
    if (transfer.direction !== "received" || !alive(transfer)) continue;
    const { txid, amount, confirmations, time } = transfer;
    const receipts = transfer.memos.filter((memo) => attempt(() => readCard(memo))?.type === "paid");
    if (receipts.length === 0) continue;
    const card = crowd.has(txid) || amount === 0 ? undefined : onlyCard(transfer);
    const seat =
      card &&
      card.network === identity.network &&
      tables.get(card.table)?.seats.find((each) => each.seat === card.seat);
    const proven =
      seat &&
      (await remembered(identity, `${seat.address} ${transfer.memos[0]}`, () =>
        attempt(() =>
          provenBy(card, { from: receiverFromAddress(seat.address, card.network), to: identity.receiver(card.to) }),
        ),
      ));
    // Also without money: a receipt that counts for nothing must not look like one that does.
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

/** A name is shown only while it still points at the seat: it may have been sold since. */
async function currentName({ name, address }, resolveName) {
  if (!name) return undefined;
  const now = await Promise.resolve(resolveName(name)).catch(() => null);
  return now === address ? name : undefined;
}

async function finishTable(table, resolveName) {
  for (const seat of table.seats) seat.name = await currentName(seat, resolveName);
  const seats = table.seats.sort((a, b) => a.seat - b.seat).map((seat) => ({ ...seat, state: seatState(seat) }));
  const sum = (pick) => seats.reduce((total, seat) => total + pick(seat), 0);
  return { ...table, seats, asked: sum((seat) => seat.amount), received: sum((seat) => seat.received) };
}

/**
 * @param transfers [{ direction: "sent" | "received", txid, address?, amount (zatoshis), memos, time, confirmations, status }]
 * @param identity from identityFromViewingKey
 * @param resolveName async (name) => address or null; throws when the registry cannot be asked
 * @param budgetMs how long cards may be judged, newest first. The others are "unchecked" and `complete` is false: what
 *   was judged is remembered, so another read goes on from there. Anybody can send a thousand memos.
 */
export async function readWallet({ transfers, identity, resolveName, budgetMs = Infinity }) {
  const started = Date.now();
  const late = () => Date.now() - started > budgetMs;
  const oldestFirst = [...transfers].sort((a, b) => a.time - b.time);
  const tables = openTables(oldestFirst, identity);
  const crowd = crowded(oldestFirst);
  const strays = await creditPayments(oldestFirst, tables, identity, crowd);

  const arrivals = oldestFirst
    .filter((transfer) => transfer.direction === "received" && alive(transfer))
    .flatMap((transfer) =>
      transfer.memos
        .filter(looksLikeCard)
        .map((memo) => ({ transfer, memo, card: attempt(() => readCard(memo)), verdict: undefined })),
    );
  let judged = 0;
  for (const arrival of [...arrivals].reverse()) {
    const { memo, card } = arrival;
    if (!card || card.type === "paid") continue;
    if (++judged % STRIDE === 0) await breathe();
    arrival.verdict = await judge(memo, card, identity, resolveName, late);
  }

  const requests = new Map();
  const messages = [];
  for (const { transfer, card, verdict } of arrivals) {
    const { txid, time, confirmations } = transfer;
    const arrived = { txid, time, confirmations, alone: !crowd.has(txid) };
    if (!card) {
      messages.push({ ...arrived, trust: "broken", text: "" });
      continue;
    }
    if (card.type === "paid") continue;
    const { trust, sender } = verdict;
    const entry = { ...arrived, text: card.text, issuedAt: card.issuedAt, table: card.table, trust, sender };
    if (card.type === "message") {
      messages.push(entry);
      continue;
    }
    // The same request sent twice is one request. A copy by somebody else is a different, unproven one.
    const author = trust === "verified" ? sender.address : `${trust}:${txid}`;
    const key = `${seatKey(card.table, card.seat)}:${author}`;
    if (requests.has(key)) continue;
    const { seat, seats, amount, to } = card;
    requests.set(key, { ...entry, key, seat, seats, amount, to, paid: 0 });
  }
  await settle(oldestFirst, [...requests.values()], identity);
  const finished = await Promise.all([...tables.values()].map((table) => finishTable(table, resolveName)));

  return {
    complete: !arrivals.some(({ verdict }) => verdict?.postponed),
    tables: finished.sort((a, b) => b.issuedAt - a.issuedAt),
    requests: [...requests.values()]
      .map((request) => ({ ...request, to: bytesToHex(request.to), settled: request.paid >= request.amount }))
      .sort(newestFirst),
    messages: messages.sort(newestFirst),
    strays: strays.sort(newestFirst),
  };
}
