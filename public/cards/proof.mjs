// Caller ID that only the recipient can trust.
//
// The Orchard receiver of an address is a key pair on its own: base g_d, public key pk_d = [ivk] g_d, secret ivk.
// A plain signature by ivk would prove the sender to the recipient, and also to everybody the recipient shows it to.
// Here the sender proves "I hold the key of `from` OR the key of `to`" without saying which (Cramer, Damgard and
// Schoenmakers 1994; with two keys it is a designated-verifier proof, Jakobsson, Sako and Impagliazzo 1996).
// The recipient knows they did not write it, so the sender did. Nobody else can tell: see `sign` with `to` as signer.
//
// LIMIT: ivk belongs to the viewing key. Whoever holds the viewing key can make proofs; this is not spend authority.
import { blake2b } from "@noble/hashes/blake2.js";
import { concatBytes, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  ORDER,
  decodePoint,
  diversifiedBase,
  encodePoint,
  fromLittleEndian,
  incomingViewingKey,
  toLittleEndian,
} from "./pallas.mjs";
import { decodeUnified } from "./unified.mjs";

export const PROOF_BYTES = 128;
const mod = (number) => ((number % ORDER) + ORDER) % ORDER;

/** BLAKE2b-512 of length-prefixed parts, as a number below the group order. */
function scalar(label, ...parts) {
  const framed = parts.flatMap((part) => {
    const length = new Uint8Array(4);
    new DataView(length.buffer).setUint32(0, part.length, true);
    return [length, part];
  });
  const personalization = utf8ToBytes(label.padEnd(16, "_"));
  return mod(fromLittleEndian(blake2b(concatBytes(...framed), { dkLen: 64, personalization })));
}

/** The public half of an address: 43 bytes, a diversifier and pk_d. */
export function receiverFromBytes(raw) {
  if (raw?.length !== 43) throw new Error("the address has no Orchard receiver");
  const diversifier = raw.slice(0, 11);
  return {
    raw: Uint8Array.from(raw),
    diversifier,
    base: diversifiedBase(diversifier),
    key: decodePoint(raw.slice(11)),
  };
}

export function receiverFromAddress(address, network) {
  const decoded = decodeUnified(address);
  if (decoded.kind !== "address") throw new Error("not an address");
  if (decoded.network !== network) throw new Error("the address is for another network");
  return receiverFromBytes(decoded.orchard);
}

/** A wallet that can write and read proofs, from its unified full viewing key. */
export function identityFromViewingKey(viewingKey) {
  const decoded = decodeUnified(viewingKey);
  if (decoded.kind !== "viewing key" || !decoded.orchard) throw new Error("the wallet has no Orchard viewing key");
  const secret = incomingViewingKey(decoded.orchard);
  /** This wallet's own receiver for a diversifier. The base point is computed here, never taken from outside. */
  const receiver = (diversifier) => {
    const base = diversifiedBase(diversifier);
    const key = base.multiply(secret);
    return { raw: concatBytes(diversifier, encodePoint(key)), diversifier, base, key };
  };
  const owns = (other) => receiver(other.diversifier).key.equals(other.key);
  return { network: decoded.network, secret, receiver, owns };
}

function challenge(from, to, commitments, message) {
  const points = [from.base, from.key, to.base, to.key, ...commitments].map(encodePoint);
  return scalar("ZCard1_Challenge", ...points, message);
}

/** `identity` must own `from` or `to`. Owning `to` gives a proof that looks and verifies exactly the same. */
export function sign({ from, to, message, identity }) {
  const mine = identity.owns(from) ? 0 : identity.owns(to) ? 1 : -1;
  if (mine < 0) throw new Error("this wallet does not own the address");
  const other = 1 - mine;
  const receivers = [from, to];
  // Mixed with the key and the message, so a bad random source alone cannot reveal the key.
  const nonce = scalar("ZCard1_Nonce", randomBytes(64), toLittleEndian(identity.secret), from.raw, to.raw, message);
  const challenges = [];
  const responses = [];
  challenges[other] = scalar("ZCard1_Simulate", randomBytes(64));
  responses[other] = scalar("ZCard1_Simulate", randomBytes(64));
  const commitments = [];
  commitments[mine] = receivers[mine].base.multiply(nonce);
  commitments[other] = commitment(receivers[other], challenges[other], responses[other]);
  challenges[mine] = mod(challenge(from, to, commitments, message) - challenges[other]);
  responses[mine] = mod(nonce + challenges[mine] * identity.secret);
  return concatBytes(...[...challenges, ...responses].map(toLittleEndian));
}

const commitment = (receiver, c, s) => receiver.base.multiply(s).subtract(receiver.key.multiply(c));

export function verify({ from, to, message, proof }) {
  if (proof?.length !== PROOF_BYTES) return false;
  const numbers = [0, 32, 64, 96].map((at) => fromLittleEndian(proof.subarray(at, at + 32)));
  if (numbers.some((number) => number === 0n || number >= ORDER)) return false;
  const [c0, c1, s0, s1] = numbers;
  // Proving something to yourself says nothing: either half would be yours.
  if (from.key.equals(to.key) && from.base.equals(to.base)) return false;
  const commitments = [commitment(from, c0, s0), commitment(to, c1, s1)];
  return mod(c0 + c1) === challenge(from, to, commitments, message);
}
