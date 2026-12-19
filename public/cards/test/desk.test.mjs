// The main process's side of it (public/cardDesk.js), with two wallets that trade real memos.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { vectors } from "./people.mjs";
import { identityFromViewingKey, receiverFromBytes } from "../proof.mjs";
import { encodeAddress } from "../unified.mjs";

const { createCardDesk } = createRequire(import.meta.url)("../../cardDesk.js");
const CHAIN = "main";
// Official unified viewing keys that have an Orchard part.
const keys = vectors("unified_full_viewing_keys")
  .filter((row) => row[2])
  .map((row) => row[5]);

/** A pretend chain: every output lands in the sender's and the recipient's transfers. */
function world(registry, { offline = () => false } = {}) {
  let time = 1_766_200_000;
  const wallets = keys.slice(0, 3).map((key) => {
    const identity = identityFromViewingKey(key);
    const address = encodeAddress(receiverFromBytes(identity.receiver(new Uint8Array(11).fill(7)).raw).raw, CHAIN);
    return { key, address, transfers: [] };
  });
  const client = {
    listNames: async (limit, offset) => {
      if (offline()) throw new Error("offline");
      const items = Object.entries(registry).map(([name, i]) => ({ name, address: wallets[i].address }));
      return { items: items.slice(offset, offset + limit) };
    },
  };
  const desks = wallets.map((wallet) =>
    createCardDesk({
      getUfvk: async () => wallet.key,
      getTransfers: async () => wallet.transfers,
      getOwnAddresses: async () => [wallet.address],
      getClient: () => client,
    }),
  );
  const send = (from, rows) => {
    const txid = `tx${time}`;
    rows.forEach(({ address, amount, memo }) => {
      const common = { txid, datetime: ++time, status: "confirmed", value: amount, memos: [memo] };
      wallets[from].transfers.push({ ...common, kind: "sent", recipient_address: address });
      wallets.find((w) => w.address === address).transfers.push({ ...common, kind: "received" });
    });
  };
  return { wallets, desks, send };
}

test("a whole dinner: ask two friends, both pay, the table is full", async () => {
  const { wallets, desks, send } = world({ aliya: 0, bolat: 1 });
  const asked = await desks[0].newTable(CHAIN, {
    title: "Dinner",
    as: "aliya",
    seats: [1, 2].map((i) => ({ address: wallets[i].address, name: i === 1 ? "bolat" : undefined, amount: 5000 })),
  });
  assert.equal(asked.ok, true);
  send(0, asked.rows);
  for (const guest of [1, 2]) {
    const [request] = (await desks[guest].read(CHAIN)).requests;
    assert.equal(request.trust, "verified");
    assert.equal(request.sender.name, "aliya");
    const paid = await desks[guest].payRequest(CHAIN, { key: request.key });
    assert.deepEqual([paid.rows[0].address, paid.rows[0].amount], [wallets[0].address, 5000]);
    send(guest, paid.rows);
    const again = await desks[guest].payRequest(CHAIN, { key: request.key });
    assert.deepEqual(again, { ok: false, reason: "already-paid" });
  }
  const { tables, me } = await desks[0].read(CHAIN);
  assert.deepEqual(
    tables[0].seats.map((seat) => [seat.name, seat.state]),
    [
      ["bolat", "paid"],
      [undefined, "paid"],
    ],
  );
  assert.deepEqual(me.names, ["aliya"]);
});

test("nobody can sign with a name that points elsewhere", async () => {
  const { wallets, desks } = world({ aliya: 0 });
  const seats = [{ address: wallets[2].address, amount: 1 }];
  assert.deepEqual(await desks[1].newTable(CHAIN, { title: "x", as: "aliya", seats }), {
    ok: false,
    reason: "not-your-name",
  });
});

test("a forged request is refused at the till, even when its key is known", async () => {
  const registry = { aliya: 1 };
  const { wallets, desks, send } = world(registry);
  const asked = await desks[1].newTable(CHAIN, {
    title: "x",
    as: "aliya",
    seats: [{ address: wallets[2].address, amount: 9 }],
  });
  send(1, asked.rows);
  registry.aliya = 0; // the name belongs to somebody else: the proof was made with the wrong key
  const fresh = world(registry);
  fresh.wallets[2].transfers.push(...wallets[2].transfers);
  const [request] = (await fresh.desks[2].read(CHAIN)).requests;
  assert.equal(request.trust, "unproven");
  assert.deepEqual(await fresh.desks[2].payRequest(CHAIN, { key: request.key }), { ok: false, reason: "not-proven" });
});

test("without the registry nothing is called proven, and nothing is lost", async () => {
  let down = false;
  const { wallets, desks, send } = world({ aliya: 0 }, { offline: () => down });
  const asked = await desks[0].newTable(CHAIN, {
    title: "x",
    as: "aliya",
    seats: [{ address: wallets[1].address, amount: 9 }],
  });
  send(0, asked.rows);
  down = true;
  const desk = await desks[1].read(CHAIN);
  assert.equal(desk.namesKnown, false);
  assert.equal(desk.requests[0].trust, "unchecked");
});

test("a signed message arrives with its author", async () => {
  const { wallets, desks, send } = world({ aliya: 0 });
  const written = await desks[0].writeMessage(CHAIN, { address: wallets[1].address, as: "aliya", text: "Сәлем!" });
  send(0, written.rows);
  const [message] = (await desks[1].read(CHAIN)).messages;
  assert.deepEqual([message.text, message.trust, message.sender.name], ["Сәлем!", "verified", "aliya"]);
});

test("bad input is refused with a reason, never thrown", async () => {
  const { wallets, desks } = world({});
  const seat = { address: wallets[1].address, amount: 1 };
  const attempts = [
    [desks[0].read("regtest"), "unsupported-chain"],
    [desks[0].read("test"), "no-wallet"],
    [desks[0].newTable(CHAIN, undefined), "bad-seats"],
    [desks[0].newTable(CHAIN, { title: "x", seats: Array(9).fill(seat) }), "bad-seats"],
    [desks[0].newTable(CHAIN, { title: "x", seats: [seat, seat] }), "same-seat-twice"],
    [desks[0].newTable(CHAIN, { title: "x", seats: [{ ...seat, address: wallets[0].address }] }), "own-seat"],
    [desks[0].payRequest(CHAIN, { key: "nope" }), "no-request"],
  ];
  attempts.push(
    [desks[0].newTable(CHAIN, { title: "x", seats: [{ ...seat, name: "ghost" }] }), "name-moved"],
    [desks[0].newTable(CHAIN, { title: "", seats: [seat] }), "other"],
  );
  for (const [attempt, reason] of attempts) assert.deepEqual(await attempt, { ok: false, reason });
});

test("an error never quotes the viewing key", async () => {
  const broken = `${keys[0].slice(0, -3)}qqq`;
  const desk = createCardDesk({ getUfvk: async () => broken });
  assert.deepEqual(await desk.read(CHAIN), { ok: false, reason: "other" });
});

test("a name that somebody else pointed at a guest is not shown as theirs", async () => {
  const { wallets, desks, send } = world({ debtor: 1 });
  const asked = await desks[0].newTable(CHAIN, { title: "x", seats: [{ address: wallets[1].address, amount: 5 }] });
  send(0, asked.rows);
  const { tables } = await desks[0].read(CHAIN);
  assert.equal(tables[0].seats[0].name, undefined);
});

test("a registry that never answers does not hold the wallet's cards back", async () => {
  const { wallets } = world({});
  const desk = createCardDesk({
    getUfvk: async () => wallets[0].key,
    getTransfers: async () => [],
    getOwnAddresses: async () => [wallets[0].address],
    getClient: () => ({ listNames: () => new Promise(() => {}) }),
    namesDeadlineMs: 20,
  });
  const answer = await desk.read(CHAIN);
  assert.deepEqual([answer.ok, answer.namesKnown], [true, false]);
});

test("names are downloaded anew right before a payment", async () => {
  const { wallets } = world({});
  let items = [{ name: "bolat", address: wallets[1].address }];
  const desk = createCardDesk({
    getUfvk: async () => wallets[0].key,
    getTransfers: async () => [],
    getOwnAddresses: async () => [wallets[0].address],
    getClient: () => ({ listNames: async () => ({ items }) }),
  });
  await desk.read(CHAIN); // the list is held from here on
  const rows = [{ name: "bolat", address: wallets[1].address }];
  assert.deepEqual(await desk.namesHold(CHAIN, { rows }), { ok: true, holds: true });
  items = [{ name: "bolat", address: wallets[2].address }];
  assert.deepEqual(await desk.namesHold(CHAIN, { rows }), { ok: true, holds: false });
  assert.deepEqual(await desk.namesHold(CHAIN, { rows: [{ address: "any" }] }), { ok: true, holds: true });
});
