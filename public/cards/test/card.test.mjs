import assert from "node:assert/strict";
import { test } from "node:test";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { cardBytes, formatZec, provenBy, readCard, writeCard } from "../card.mjs";
import { sign, verify } from "../proof.mjs";
import { person } from "./people.mjs";

const [aliya, bolat, dana] = [0, 1, 2].map((i) => person(i));
const dinner = {
  type: "request",
  network: "test",
  table: "00112233445566aa",
  seat: 0,
  seats: 3,
  amount: 1_250_000,
  issuedAt: 1_766_200_000,
  text: "Dinner at Navat",
  from: { name: "aliya" },
};
const ask = (changes = {}) =>
  writeCard({ ...dinner, ...changes }, { from: aliya.receiver, to: bolat.receiver, identity: aliya.identity });

test("a request is readable text, fits a memo and proves its author to the recipient", () => {
  const memo = ask();
  assert.ok(memo.startsWith("Dinner at Navat\nPlease send 0.0125 TAZ to aliya.zcash\nzcard1."));
  assert.ok(utf8ToBytes(memo).length <= 512);
  assert.equal(utf8ToBytes(memo).length, cardBytes({ ...dinner, to: bolat.receiver.diversifier }));
  const card = readCard(memo);
  assert.equal(card.amount, 1_250_000);
  assert.deepEqual(card.from, { name: "aliya" });
  assert.ok(provenBy(card, { from: aliya.receiver, to: bolat.receiver }));
});

test("the recipient can make an equally valid card, so a card is worthless as evidence", () => {
  const forged = writeCard(
    { ...dinner, text: "I owe Bolat a car" },
    { from: aliya.receiver, to: bolat.receiver, identity: bolat.identity },
  );
  assert.ok(provenBy(readCard(forged), { from: aliya.receiver, to: bolat.receiver }));
});

test("an outsider cannot speak for somebody else", () => {
  assert.throws(
    () => writeCard(dinner, { from: aliya.receiver, to: bolat.receiver, identity: dana.identity }),
    /does not own/,
  );
  const own = writeCard(dinner, { from: dana.receiver, to: bolat.receiver, identity: dana.identity });
  assert.equal(provenBy(readCard(own), { from: aliya.receiver, to: bolat.receiver }), false);
});

test("a card shown to a third person proves nothing to them", () => {
  assert.equal(provenBy(readCard(ask()), { from: aliya.receiver, to: dana.receiver }), false);
});

test("every changed character is noticed", () => {
  const memo = ask();
  for (let at = 0; at < memo.length; at++) {
    const changed = memo.slice(0, at) + (memo[at] === "A" ? "B" : "A") + memo.slice(at + 1);
    let accepted = false;
    try {
      accepted = provenBy(readCard(changed), { from: aliya.receiver, to: bolat.receiver });
    } catch {
      // refused while reading: just as good
    }
    assert.equal(accepted, false, `character ${at}`);
  }
});

test("the readable line cannot name another amount than the card", () => {
  assert.throws(() => readCard(ask().replace("0.0125", "0.0001")), /does not match/);
});

test("text that hides or reorders itself is refused", () => {
  for (const text of [
    "",
    "   ",
    "a\nb",
    "pay \u202eeno",
    "zero\u200bwidth",
    "bell\u0007",
    "\u3164",
    "\u2800",
    "soft\u00adhyphen",
    "tag\u{e0041}",
    "half \ud83c",
    "joined\u200dletters",
  ])
    assert.throws(() => ask({ text }), /broken text/, JSON.stringify(text));
});

test("limits: size, amount, seats, names", () => {
  assert.throws(() => ask({ text: "ұ".repeat(150) }), /too long/);
  for (const change of [
    { amount: 0 },
    { amount: 1.5 },
    { amount: 3e15 },
    { seat: 3 },
    { seats: 9 },
    { table: "xyz" },
    { from: { name: "Al.iya" } },
    { network: "regtest" },
  ])
    assert.throws(() => ask(change), undefined, JSON.stringify(change));
});

test("messages and addresses work in Kazakh and Russian, with line breaks", () => {
  const text = "Сәлем, Болат!\nКездесу сағат 7-де";
  const memo = writeCard(
    { ...dinner, type: "message", amount: 0, seats: 1, text, from: { address: aliya.receiver.raw } },
    { from: aliya.receiver, to: bolat.receiver, identity: aliya.identity },
  );
  const card = readCard(memo);
  assert.equal(card.text, text);
  assert.deepEqual(card.from.address, aliya.receiver.raw);
  assert.ok(provenBy(card, { from: aliya.receiver, to: bolat.receiver }));
});

test("proofs out of range, of the wrong size, or to oneself are refused", () => {
  const message = utf8ToBytes("hi");
  const proof = sign({ from: aliya.receiver, to: bolat.receiver, message, identity: aliya.identity });
  const sides = { from: aliya.receiver, to: bolat.receiver, message };
  assert.ok(verify({ ...sides, proof }));
  for (const bad of [undefined, new Uint8Array(128), new Uint8Array(128).fill(255), proof.slice(1)])
    assert.equal(verify({ ...sides, proof: bad }), false);
  const self = sign({ ...sides, to: aliya.receiver, identity: aliya.identity });
  assert.equal(verify({ ...sides, to: aliya.receiver, proof: self }), false);
});

test("random bytes never crash the reader with anything but a refusal", () => {
  const memo = ask();
  for (let i = 0; i < 400; i++) {
    const cut = Math.floor((memo.length * i) / 400);
    for (const broken of [memo.slice(0, cut), memo.slice(cut), memo.slice(0, cut) + memo.slice(cut + 1)])
      try {
        readCard(broken);
      } catch (error) {
        assert.equal(error.name, "Error");
        assert.equal(error.constructor.name, "CardError");
      }
  }
});

test("amounts are written without rounding", () => {
  assert.deepEqual([1, 100, 1e8, 123456789, 2.1e15].map(formatZec), [
    "0.00000001",
    "0.000001",
    "1",
    "1.23456789",
    "21000000",
  ]);
});

test("emoji are text like any other", () => {
  for (const text of [
    "Плов \u{1f35a}",
    "\u2764\ufe0f",
    "\u{1f468}\u200d\u{1f469}\u200d\u{1f467}",
    "\u{1f44b}\u{1f3fd}",
  ])
    assert.equal(readCard(ask({ text })).text, text);
});

test("a request remembers whom it was for by name", () => {
  assert.equal(readCard(ask({ guest: "bolat" })).guest, "bolat");
  assert.equal(readCard(ask()).guest, undefined);
  assert.throws(() => ask({ guest: "Bolat!" }), /broken guest/);
});
