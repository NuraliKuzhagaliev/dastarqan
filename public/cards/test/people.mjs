// Deterministic wallets for the tests, from the official viewing key vectors. They hold no funds.
import { readFileSync } from "node:fs";
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { encodePoint, incomingViewingKey, diversifiedBase } from "../pallas.mjs";
import { receiverFromBytes } from "../proof.mjs";
import { encodeAddress } from "../unified.mjs";

export const vectors = (name) =>
  JSON.parse(readFileSync(new URL(`./vectors/${name}.json`, import.meta.url), "utf8")).slice(2);
const keys = vectors("orchard_key_components");

/** The same shape as identityFromViewingKey, made from raw key bytes. */
export function person(index, network = "test") {
  const secret = incomingViewingKey(concatBytes(...[2, 3, 4].map((column) => hexToBytes(keys[index][column]))));
  const receiver = (diversifier) => {
    const base = diversifiedBase(diversifier);
    const key = base.multiply(secret);
    return { raw: concatBytes(diversifier, encodePoint(key)), diversifier, base, key };
  };
  const identity = { network, secret, receiver, owns: (other) => receiver(other.diversifier).key.equals(other.key) };
  const own = receiverFromBytes(receiver(new Uint8Array(11).fill(index + 1)).raw);
  return { identity, receiver: own, address: encodeAddress(own.raw, network) };
}
export const hex = bytesToHex;
