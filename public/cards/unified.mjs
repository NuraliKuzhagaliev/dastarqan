// Unified addresses and viewing keys (ZIP 316, revision 0): Bech32m, F4Jumble and typed items.
// Only the Orchard item is used here; since NU6.3 the same receiver also receives Ironwood notes.
import { blake2b } from "@noble/hashes/blake2.js";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { bech32m } from "@scure/base";

const ORCHARD = 3;
const PREFIXES = {
  u: { kind: "address", network: "main" },
  utest: { kind: "address", network: "test" },
  uview: { kind: "viewing key", network: "main" },
  uviewtest: { kind: "viewing key", network: "test" },
};
const MAX_LENGTH = 4000;

const xor = (a, b) => a.map((byte, i) => byte ^ b[i]);
const personal = (letter, ...bytes) => concatBytes(utf8ToBytes(`UA_F4Jumble_${letter}`), Uint8Array.from(bytes));
const roundH = (i, input, length) => blake2b(input, { dkLen: length, personalization: personal("H", i, 0, 0) });
function roundG(i, input, length) {
  const blocks = [];
  for (let j = 0; j * 64 < length; j++)
    blocks.push(blake2b(input, { dkLen: 64, personalization: personal("G", i, j & 255, j >> 8) }));
  return concatBytes(...blocks).subarray(0, length);
}

function unjumble(message) {
  const leftLength = Math.min(64, message.length >> 1);
  const c = message.slice(0, leftLength);
  const d = message.slice(leftLength);
  const y = xor(c, roundH(1, d, leftLength));
  const x = xor(d, roundG(1, y, d.length));
  const left = xor(y, roundH(0, x, leftLength));
  return concatBytes(left, xor(x, roundG(0, left, d.length)));
}

function jumble(message) {
  const leftLength = Math.min(64, message.length >> 1);
  const a = message.slice(leftLength);
  const left = message.slice(0, leftLength);
  const x = xor(a, roundG(0, left, a.length));
  const y = xor(left, roundH(0, x, leftLength));
  const d = xor(x, roundG(1, y, x.length));
  return concatBytes(xor(y, roundH(1, d, leftLength)), d);
}

/** Items are short, so a size is one byte, or 253 and two bytes. */
function readSize(bytes, at) {
  const first = bytes[at];
  if (first === undefined || first > 253) throw new Error("broken encoding");
  if (first < 253) return [first, at + 1];
  if (at + 3 > bytes.length) throw new Error("broken encoding");
  return [bytes[at + 1] | (bytes[at + 2] << 8), at + 3];
}

/** Answers { kind, network, orchard }, where `orchard` is undefined when the container has no such item. */
export function decodeUnified(text) {
  if (typeof text !== "string" || text.length > MAX_LENGTH) throw new Error("not a unified encoding");
  const { prefix, words } = bech32m.decode(text.trim(), false);
  if (!Object.hasOwn(PREFIXES, prefix)) throw new Error("not a unified encoding");
  const jumbled = bech32m.fromWords(words);
  if (jumbled.length < 48) throw new Error("broken encoding");
  const raw = unjumble(jumbled);
  const padding = new Uint8Array(16);
  padding.set(utf8ToBytes(prefix));
  if (raw.subarray(-16).some((byte, i) => byte !== padding[i])) throw new Error("broken encoding");
  const body = raw.subarray(0, -16);
  let orchard;
  for (let at = 0; at < body.length; ) {
    let type, length;
    [type, at] = readSize(body, at);
    [length, at] = readSize(body, at);
    if (at + length > body.length) throw new Error("broken encoding");
    if (type === ORCHARD) orchard = body.slice(at, at + length);
    at += length;
  }
  return { ...PREFIXES[prefix], orchard };
}

function encodeOrchard(prefix, orchard, size) {
  if (orchard?.length !== size) throw new Error("broken receiver or key");
  const padding = new Uint8Array(16);
  padding.set(utf8ToBytes(prefix));
  const raw = concatBytes(Uint8Array.of(ORCHARD, size), orchard, padding);
  return bech32m.encode(prefix, bech32m.toWords(jumble(raw)), false);
}

/** The unified address of one Orchard receiver (43 bytes). */
export const encodeAddress = (orchard, network) => encodeOrchard(network === "main" ? "u" : "utest", orchard, 43);

/** The unified viewing key of one Orchard full viewing key (96 bytes: ak, nk, rivk). */
export const encodeViewingKey = (orchard, network) =>
  encodeOrchard(network === "main" ? "uview" : "uviewtest", orchard, 96);
