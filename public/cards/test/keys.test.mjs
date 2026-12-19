import assert from "node:assert/strict";
import { test } from "node:test";
import { concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { decodePoint, diversifiedBase, encodePoint, incomingViewingKey, toLittleEndian } from "../pallas.mjs";
import { decodeUnified, encodeAddress } from "../unified.mjs";
import { hex, vectors } from "./people.mjs";

test("incoming viewing keys and addresses match the official Orchard vectors", () => {
  const cases = vectors("orchard_key_components");
  assert.equal(cases.length, 10);
  for (const [, , ak, nk, rivk, ivk, , , diversifier, pkd] of cases.map((c) => [c[0], c[1], ...c.slice(2)])) {
    const secret = incomingViewingKey(concatBytes(...[ak, nk, rivk].map(hexToBytes)));
    assert.equal(hex(toLittleEndian(secret)), ivk);
    assert.equal(hex(encodePoint(diversifiedBase(hexToBytes(diversifier)).multiply(secret))), pkd);
    assert.equal(hex(encodePoint(decodePoint(hexToBytes(pkd)))), pkd);
  }
});

test("unified viewing keys and addresses match the official ZIP 316 vectors", () => {
  let checked = 0;
  for (const [file, text, orchard] of [
    ["unified_full_viewing_keys", 5, 2],
    ["unified_address", 6, 3],
  ])
    for (const row of vectors(file)) {
      const decoded = decodeUnified(row[text]);
      assert.equal(decoded.network, "main");
      assert.equal(decoded.orchard && hex(decoded.orchard), row[orchard] ?? undefined);
      checked++;
    }
  assert.equal(checked, 80);
});

test("an Orchard address survives encoding, and damage is noticed", () => {
  const raw = hexToBytes(vectors("unified_address").find((row) => row[3])[3]);
  for (const network of ["main", "test"]) {
    const address = encodeAddress(raw, network);
    assert.deepEqual(decodeUnified(address), { kind: "address", network, orchard: raw });
    const last = address.at(-1) === "q" ? "p" : "q";
    assert.throws(() => decodeUnified(address.slice(0, -1) + last));
  }
  for (const junk of [
    "",
    "u1",
    "hello",
    "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq",
    undefined,
    "u1" + "q".repeat(5000),
  ])
    assert.throws(() => decodeUnified(junk));
});

test("points that are not one clean encoding are refused", () => {
  for (const bytes of [new Uint8Array(32), new Uint8Array(32).fill(255), new Uint8Array(31)])
    assert.throws(() => decodePoint(bytes));
});
