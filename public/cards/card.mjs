// A card: one shielded memo (at most 512 bytes) that Zingo can act on and any other wallet can read.
//
//   Dinner at Navat
//   Please send 0.0125 ZEC to aliya.zcash
//   zcard1.<fields, base64url>.<proof, base64url>
//
// The proof covers the text and the fields. The text must be exactly what the fields say, so the line a person reads
// in another wallet cannot differ from the amount that Zingo shows.
import { blake2b } from "@noble/hashes/blake2.js";
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { base64urlnopad } from "@scure/base";
import { PROOF_BYTES, sign, verify } from "./proof.mjs";

export const MEMO_BYTES = 512;
export const MAX_SEATS = 8;
const MAX_ZATS = 21_000_000 * 1e8;
const TYPES = ["message", "request", "paid"];
const NETWORKS = ["main", "test"];
/** Who wrote it: a Zcash Name, an address (43 bytes), or "the person in this seat", whom the reader already knows. */
const FROM = { address: 0, name: 1, seat: 2 };
const FIXED_BYTES = 37;
const CARD = /^([\s\S]*)\nzcard1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/;
export const NAME = /^[a-z0-9]{1,62}$/;
/** Text that hides or reorders itself, or cannot be encoded. A message may have line breaks. */
const UNSAFE =
  /[\p{Default_Ignorable_Code_Point}\p{Cs}\p{Co}\u0000-\u0009\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069\u2800\ufff9-\ufffb]/u;
/** Joiners and variation selectors are invisible too, but they hold emoji together. */
const EMOJI_JOINERS = /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f])[\u200d\ufe0f]/gu;
const isUnsafe = (text) => UNSAFE.test(text.replace(EMOJI_JOINERS, ""));

export class CardError extends Error {}
const refuse = (reason) => {
  throw new CardError(reason);
};

export function formatZec(zats) {
  const whole = Math.floor(zats / 1e8);
  const rest = String(zats % 1e8)
    .padStart(8, "0")
    .replace(/0+$/, "");
  return rest ? `${whole}.${rest}` : String(whole);
}

const authorLabel = ({ name }) => (name ? `${name}.zcash` : "me");

const UNITS = { main: "ZEC", test: "TAZ" };

/** The text of a card for people. A request or a receipt has one title line and one line made from the fields. */
export function cardText(card) {
  if (card.type === "message") return card.text;
  const sum = `${formatZec(card.amount)} ${UNITS[card.network]}`;
  const action = card.type === "request" ? `Please send ${sum} to ${authorLabel(card.from)}` : `Paid ${sum}`;
  return `${card.text}\n${action}`;
}

function check(card) {
  if (!TYPES.includes(card.type)) refuse("unknown card");
  if (!NETWORKS.includes(card.network)) refuse("unknown network");
  if (!/^[0-9a-f]{16}$/.test(card.table)) refuse("broken table number");
  if (!Number.isInteger(card.seats) || card.seats < 1 || card.seats > MAX_SEATS) refuse("broken seat");
  if (!Number.isInteger(card.seat) || card.seat < 0 || card.seat >= card.seats) refuse("broken seat");
  if (!Number.isSafeInteger(card.amount) || card.amount < 0 || card.amount > MAX_ZATS) refuse("broken amount");
  if (card.type === "message" ? card.amount !== 0 : card.amount === 0) refuse("broken amount");
  if (!Number.isInteger(card.issuedAt) || card.issuedAt < 0 || card.issuedAt > 0xffffffff) refuse("broken time");
  if (typeof card.text !== "string" || !card.text.trim() || isUnsafe(card.text)) refuse("broken text");
  if (card.type !== "message" && card.text.includes("\n")) refuse("broken text");
  if (card.to?.length !== 11) refuse("broken recipient");
  const { name, address, seat } = card.from ?? {};
  if ([name !== undefined, address !== undefined, seat !== undefined].filter(Boolean).length !== 1)
    refuse("broken author");
  if (name !== undefined && !NAME.test(name)) refuse("broken author");
  if (address !== undefined && address.length !== 43) refuse("broken author");
  if ((seat !== undefined) !== (card.type === "paid")) refuse("broken author");
  if (card.guest !== undefined && (card.type !== "request" || !NAME.test(card.guest))) refuse("broken guest");
  return card;
}

function encodeFields(card) {
  const fixed = new Uint8Array(FIXED_BYTES);
  const view = new DataView(fixed.buffer);
  fixed[0] = TYPES.indexOf(card.type);
  fixed[1] = NETWORKS.indexOf(card.network);
  fixed.set(hexToBytes(card.table), 2);
  fixed[10] = card.seat;
  fixed[11] = card.seats;
  view.setBigUint64(12, BigInt(card.amount));
  view.setUint32(20, card.issuedAt);
  fixed.set(card.to, 24);
  fixed[35] = card.from.name !== undefined ? FROM.name : card.from.address ? FROM.address : FROM.seat;
  const guest = utf8ToBytes(card.guest ?? "");
  fixed[36] = guest.length;
  return concatBytes(fixed, guest, card.from.address ?? utf8ToBytes(card.from.name ?? ""));
}

function decodeFields(bytes) {
  if (bytes.length < FIXED_BYTES) refuse("broken card");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const guestEnd = FIXED_BYTES + bytes[36];
  if (bytes.length < guestEnd) refuse("broken card");
  const guest = String.fromCharCode(...bytes.slice(FIXED_BYTES, guestEnd));
  const rest = bytes.slice(guestEnd);
  const amount = view.getBigUint64(12);
  const from = {
    [FROM.address]: () => ({ address: rest }),
    [FROM.name]: () => ({ name: String.fromCharCode(...rest) }),
    [FROM.seat]: () => (rest.length ? refuse("broken author") : { seat: true }),
  }[bytes[35]];
  if (!from || amount > BigInt(MAX_ZATS)) refuse("broken card");
  return {
    type: TYPES[bytes[0]],
    network: NETWORKS[bytes[1]],
    table: bytesToHex(bytes.subarray(2, 10)),
    seat: bytes[10],
    seats: bytes[11],
    amount: Number(amount),
    issuedAt: view.getUint32(20),
    to: bytes.slice(24, 35),
    from: from(),
    ...(guest && { guest }),
  };
}

const signedBytes = (text, fields) => {
  const textBytes = utf8ToBytes(text);
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, textBytes.length);
  return concatBytes(utf8ToBytes("zcard1"), size, textBytes, fields);
};

const base64Length = (bytes) => Math.ceil((bytes * 4) / 3);

/** How many bytes a card takes in the memo, so a form can say "too long" before anything is signed. */
export function cardBytes(card) {
  const marker = "\nzcard1..".length;
  return (
    utf8ToBytes(cardText(card)).length + marker + base64Length(encodeFields(card).length) + base64Length(PROOF_BYTES)
  );
}

/** Writes a card. `from` and `to` are receivers; `identity` has to own one of them (see proof.mjs). */
export function writeCard(card, { from, to, identity }) {
  const full = check({ ...card, to: to.diversifier });
  const text = cardText(full);
  if (cardBytes(full) > MEMO_BYTES) refuse("the text is too long");
  const fields = encodeFields(full);
  const proof = sign({ from, to, message: signedBytes(text, fields), identity });
  return `${text}\nzcard1.${base64urlnopad.encode(fields)}.${base64urlnopad.encode(proof)}`;
}

/** Is this memo meant to be a card? True for broken ones too, which deserve a warning rather than silence. */
export const looksLikeCard = (memo) => typeof memo === "string" && memo.includes("zcard1.");

/** Reads a card without judging its author. Throws CardError when it is not exactly what `writeCard` makes. */
export function readCard(memo) {
  if (typeof memo !== "string" || utf8ToBytes(memo).length > MEMO_BYTES) refuse("not a card");
  const match = CARD.exec(memo) ?? refuse("not a card");
  let fields, proof;
  try {
    [fields, proof] = [match[2], match[3]].map((part) => base64urlnopad.decode(part));
  } catch {
    refuse("broken card");
  }
  if (proof.length !== PROOF_BYTES) refuse("broken card");
  const card = decodeFields(fields);
  const [title, ...lines] = match[1].split("\n");
  card.text = card.type === "message" ? match[1] : title;
  check(card);
  if (cardText(card) !== match[1] || (card.type !== "message" && lines.length !== 1))
    refuse("the text does not match the card");
  return { ...card, proof, signed: signedBytes(match[1], fields) };
}

const verdicts = new Map();
const MAX_VERDICTS = 4000;

/**
 * Did the holder of `from` write this card for `to`? Only the holder of `to` can be sure of the answer.
 * Remembered, because a wallet asks again about every memo each time it refreshes.
 */
export function provenBy(card, { from, to }) {
  const key = bytesToHex(blake2b(concatBytes(from.raw, to.raw, card.proof, card.signed), { dkLen: 32 }));
  if (!verdicts.has(key)) {
    if (verdicts.size >= MAX_VERDICTS) verdicts.clear();
    verdicts.set(key, verify({ from, to, message: card.signed, proof: card.proof }));
  }
  return verdicts.get(key);
}
