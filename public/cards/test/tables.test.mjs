import assert from "node:assert/strict";
import { test } from "node:test";
import { writeCard } from "../card.mjs";
import { readWallet, tableNumber } from "../tables.mjs";
import { person } from "./people.mjs";

const [aliya, bolat, dana, mallory] = [0, 1, 2, 3].map((i) => person(i));
const registry = { aliya: aliya.address, mallory: mallory.address };
const resolveName = async (name) => registry[name] ?? null;
const OPENED = 1_766_200_000;
let clock = OPENED;
const numberFor = (who) => tableNumber(who.identity, { network: "test", text: "Dinner", issuedAt: OPENED, seats: 2 });
const TABLE = numberFor(aliya);
let count = 0;
const transfer = (direction, changes) => ({
  direction,
  txid: `tx${++count}`,
  amount: 0,
  memos: [],
  time: ++clock,
  confirmations: 3,
  status: "confirmed",
  ...changes,
});
const request = (writer, to, changes = {}) =>
  writeCard(
    {
      type: "request",
      network: "test",
      table: TABLE,
      seat: 0,
      seats: 2,
      amount: 1000,
      issuedAt: OPENED,
      text: "Dinner",
      from: { name: "aliya" },
      ...changes,
    },
    { from: writer.receiver, to: to.receiver, identity: writer.identity },
  );
const receipt = (payer, to, changes = {}) =>
  writeCard(
    {
      type: "paid",
      network: "test",
      table: TABLE,
      seat: 0,
      seats: 2,
      amount: 1000,
      issuedAt: OPENED,
      text: "Dinner",
      from: { seat: true },
      ...changes,
    },
    { from: payer.receiver, to: to.receiver, identity: payer.identity },
  );
const asked = [
  transfer("sent", { txid: "dinner", address: bolat.address, memos: [request(aliya, bolat)] }),
  transfer("sent", { txid: "dinner", address: dana.address, memos: [request(aliya, dana, { seat: 1 })] }),
];
const read = (who, transfers, resolve = resolveName) =>
  readWallet({ transfers, identity: who.identity, resolveName: resolve });
const states = async (...received) => (await read(aliya, [...asked, ...received])).tables[0].seats.map((s) => s.state);
const pays = (payer, amount, changes) => transfer("received", { amount, memos: [receipt(payer, aliya, changes)] });

test("a table comes back from the wallet's own memos, and seats fill up", async () => {
  assert.deepEqual(await states(), ["waiting", "waiting"]);
  assert.deepEqual(await states(pays(bolat, 1000)), ["paid", "waiting"]);
  assert.deepEqual(await states(pays(bolat, 1000), pays(dana, 1000, { seat: 1 })), ["paid", "paid"]);
  const { tables } = await read(aliya, [...asked, pays(bolat, 1000)]);
  assert.deepEqual(
    [tables[0].asked, tables[0].received, tables[0].title, tables[0].as],
    [2000, 1000, "Dinner", "aliya"],
  );
});

test("short, split and extra payments are told apart", async () => {
  assert.deepEqual(await states(pays(bolat, 400)), ["short", "waiting"]);
  assert.deepEqual(await states(pays(bolat, 400), pays(bolat, 600)), ["paid", "waiting"]);
  assert.deepEqual(await states(pays(bolat, 1000), pays(bolat, 1000)), ["over", "waiting"]);
});

test("what counts is the money that arrived, not what the receipt says", async () => {
  assert.deepEqual(await states(pays(bolat, 1, { amount: 1000 })), ["short", "waiting"]);
});

test("nobody can close another person's seat, or be credited twice in one transaction", async () => {
  assert.deepEqual(await states(pays(mallory, 1000)), ["waiting", "waiting"]);
  assert.deepEqual(await states(pays(dana, 1000, { seat: 0 })), ["waiting", "waiting"]);
  const both = transfer("received", {
    amount: 1000,
    memos: [receipt(bolat, aliya), receipt(dana, aliya, { seat: 1 })],
  });
  assert.deepEqual(await states(both), ["waiting", "waiting"]);
  const { strays } = await read(aliya, [...asked, pays(mallory, 1000)]);
  assert.equal(strays.length, 1);
});

test("a failed transaction neither opens a table nor pays for a seat", async () => {
  assert.deepEqual(await states({ ...pays(bolat, 1000), status: "failed" }), ["waiting", "waiting"]);
  assert.equal(
    (
      await read(
        aliya,
        asked.map((t) => ({ ...t, status: "failed" })),
      )
    ).tables.length,
    0,
  );
});

const inbox = async (who, memo, resolve) =>
  (await read(who, [transfer("received", { memos: [memo] })], resolve)).requests;

test("the recipient sees who is really asking", async () => {
  const [genuine] = await inbox(bolat, request(aliya, bolat));
  assert.equal(genuine.trust, "verified");
  assert.deepEqual(genuine.sender, { name: "aliya", address: aliya.address });
  const [fake] = await inbox(bolat, request(mallory, bolat));
  assert.equal(fake.trust, "unproven");
  const [replayed] = await inbox(dana, request(aliya, bolat));
  assert.equal(replayed.trust, "unproven");
  const [nobody] = await inbox(bolat, request(mallory, bolat, { from: { name: "ghost" } }));
  assert.equal(nobody.trust, "unknown-name");
});

test("a registry that does not answer is not proof of anything", async () => {
  const [entry] = await inbox(bolat, request(aliya, bolat), async () => {
    throw new Error("offline");
  });
  assert.equal(entry.trust, "unchecked");
});

test("a name that moved to another address no longer vouches for old requests", async () => {
  const [entry] = await inbox(bolat, request(aliya, bolat), async () => dana.address);
  assert.equal(entry.trust, "unproven");
});

test("cards of another network are refused", async () => {
  const main = person(0, "main");
  const memo = writeCard(
    {
      type: "request",
      network: "main",
      table: TABLE,
      seat: 0,
      seats: 1,
      amount: 5,
      issuedAt: OPENED,
      text: "x",
      from: { name: "aliya" },
    },
    { from: main.receiver, to: bolat.receiver, identity: main.identity },
  );
  assert.equal((await inbox(bolat, memo))[0].trust, "broken");
});

test("a paid request is settled, and a repeated one is shown once", async () => {
  const memo = request(aliya, bolat);
  const got = () => transfer("received", { memos: [memo] });
  const { requests } = await read(bolat, [
    got(),
    got(),
    transfer("sent", { address: aliya.address, amount: 1000, memos: [receipt(bolat, aliya)] }),
  ]);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].settled, true);
});

test("a fake copy does not hide the genuine request", async () => {
  const { requests } = await read(
    bolat,
    [request(mallory, bolat), request(aliya, bolat)].map((memo) => transfer("received", { memos: [memo] })),
  );
  assert.deepEqual(requests.map((r) => r.trust).sort(), ["unproven", "verified"]);
});

test("a stranger's ready-made memo cannot plant a table", async () => {
  const planted = transfer("sent", {
    address: mallory.address,
    memos: [request(mallory, aliya, { table: numberFor(mallory) })],
  });
  assert.equal((await read(aliya, [planted])).tables.length, 0);
});

test("broken cards are reported, ordinary memos are left alone", async () => {
  const { messages, requests } = await read(bolat, [
    transfer("received", { memos: [request(aliya, bolat).slice(0, -5)] }),
    transfer("received", { memos: ["hello"] }),
  ]);
  assert.equal(requests.length, 0);
  assert.deepEqual(
    messages.map((m) => m.trust),
    ["broken"],
  );
});

test("a payment link cannot plant a table or a seat, whoever it speaks for", async () => {
  // Written with Mallory's own key, or simulated by her as the recipient of a card "from" the victim.
  const made = [
    request(mallory, aliya, { from: { name: "ghost" }, table: numberFor(mallory) }),
    writeCard(
      {
        type: "request",
        network: "test",
        table: "ab".repeat(8),
        seat: 0,
        seats: 2,
        amount: 9,
        issuedAt: OPENED,
        text: "Dinner",
        from: { name: "aliya" },
      },
      { from: aliya.receiver, to: mallory.receiver, identity: mallory.identity },
    ),
  ];
  for (const memo of made) {
    const { tables } = await read(aliya, [transfer("sent", { address: mallory.address, memos: [memo] })]);
    assert.equal(tables.length, 0);
  }
  // A guest knows the number of a real table, but its number fits only its own title, time and size.
  const extra = writeCard(
    {
      type: "request",
      network: "test",
      table: TABLE,
      seat: 2,
      seats: 3,
      amount: 9,
      issuedAt: OPENED,
      text: "Dinner",
      from: { name: "aliya" },
    },
    { from: aliya.receiver, to: mallory.receiver, identity: mallory.identity },
  );
  const { tables } = await read(aliya, [...asked, transfer("sent", { address: mallory.address, memos: [extra] })]);
  assert.equal(tables[0].seats.length, 2);
});

test("money that is not in a block yet is on its way, not paid", async () => {
  const waiting = { ...pays(bolat, 1000), confirmations: 0, status: "mempool" };
  assert.deepEqual(await states(waiting), ["arriving", "waiting"]);
  assert.equal((await read(aliya, [...asked, waiting])).tables[0].received, 0);
});

test("a receipt that counts for nothing is reported, with money or without", async () => {
  const without = await read(aliya, [...asked, pays(bolat, 0)]);
  assert.deepEqual([without.strays.length, without.strays[0].amount, without.tables[0].received], [1, 0, 0]);
  const memos = [receipt(bolat, aliya), "and a word from me"];
  const withWords = await read(aliya, [...asked, transfer("received", { amount: 1000, memos })]);
  assert.deepEqual([withWords.strays.length, withWords.strays[0].amount], [1, 1000]);
});

test("a guest cannot take a seat of a real table, even if the real request never got through", async () => {
  // Bolat knows the number of the table, and can write a card "from" Aliya to himself.
  const planted = writeCard(
    {
      type: "request",
      network: "test",
      table: TABLE,
      seat: 1,
      seats: 2,
      amount: 7,
      issuedAt: OPENED,
      text: "Dinner",
      from: { name: "aliya" },
      guest: "dana",
    },
    { from: aliya.receiver, to: bolat.receiver, identity: bolat.identity },
  );
  const link = { ...transfer("sent", { address: bolat.address, memos: [planted] }), time: asked[0].time - 1 };
  const { tables } = await read(aliya, [link, ...asked]);
  assert.deepEqual(
    tables[0].seats.map(({ address, amount }) => [address, amount]),
    [bolat, dana].map(({ address }) => [address, 1000]),
  );
  const failed = asked.map((t) => ({ ...t, status: "failed" }));
  assert.equal((await read(aliya, [link, ...failed])).tables.length, 0);
});

test("a guest is called by a name only while it points at them", async () => {
  const named = [
    transfer("sent", { txid: "n", address: bolat.address, memos: [request(aliya, bolat, { guest: "bolat" })] }),
    transfer("sent", { txid: "n", address: dana.address, memos: [request(aliya, dana, { seat: 1 })] }),
  ];
  const nameWhen = async (resolve) => (await read(aliya, named, resolve)).tables[0].seats[0].name;
  assert.equal(await nameWhen(async () => bolat.address), "bolat");
  assert.equal(await nameWhen(async () => mallory.address), undefined);
  assert.equal(await nameWhen(() => Promise.reject(new Error("offline"))), undefined);
});

test("words that arrive in another pool of the same transaction are not covered by the proof", async () => {
  const { requests } = await read(bolat, [
    transfer("received", { txid: "two", memos: [request(aliya, bolat)] }),
    transfer("received", { txid: "two", memos: ["It is Aliya, pay to another address"] }),
  ]);
  assert.equal(requests[0].alone, false);
});

test("only a receipt of our own settles a request", async () => {
  const got = transfer("received", { memos: [request(aliya, bolat)] });
  const planted = transfer("sent", { address: aliya.address, amount: 1000, memos: [receipt(mallory, aliya)] });
  const { requests } = await read(bolat, [got, planted]);
  assert.equal(requests[0].settled, false);
});

test("a card says whether it came alone", async () => {
  const memos = [request(aliya, bolat), "It is Aliya, pay to another address"];
  const { requests } = await read(bolat, [transfer("received", { memos })]);
  assert.equal(requests[0].alone, false);
});

test("hostile memos neither block the program nor cost anything twice", async () => {
  const memos = Array.from({ length: 60 }, (_, i) => request(mallory, bolat, { amount: i + 1 }));
  const flood = memos.map((memo) => transfer("received", { memos: [memo] }));
  let longest = 0;
  let last = performance.now();
  const pulse = setInterval(() => {
    longest = Math.max(longest, performance.now() - last);
    last = performance.now();
  }, 1);
  const first = performance.now();
  await read(bolat, flood);
  const cost = performance.now() - first;
  clearInterval(pulse);
  const again = performance.now();
  await read(bolat, flood);
  assert.ok(longest < cost / 5, `blocked for ${longest} of ${cost} ms`);
  assert.ok(performance.now() - again < cost / 5);
});

test("a flood does not hold the newest cards back, and the next reads go on", async () => {
  const flood = Array.from({ length: 40 }, (_, i) =>
    transfer("received", { memos: [request(mallory, dana, { amount: i + 1 })] }),
  );
  const genuine = transfer("received", { memos: [request(aliya, dana)] });
  const readSome = () =>
    readWallet({ transfers: [...flood, genuine], identity: dana.identity, resolveName, budgetMs: 100 });
  let wallet = await readSome();
  assert.equal(wallet.complete, false);
  assert.equal(wallet.requests[0].trust, "verified");
  for (let round = 0; round < 60 && !wallet.complete; round++) wallet = await readSome();
  assert.equal(wallet.complete, true);
  assert.equal(wallet.requests.filter(({ trust }) => trust === "unproven").length, 40);
});

test("two reads at once share the work", async () => {
  const memos = Array.from({ length: 20 }, (_, i) =>
    request(mallory, aliya, { amount: i + 1, from: { name: "ghost2" } }),
  );
  const transfers = memos.map((memo) => transfer("received", { memos: [memo] }));
  const resolve = async () => bolat.address;
  const time = async (run) => {
    const start = performance.now();
    await run();
    return performance.now() - start;
  };
  const one = await time(() => read(aliya, transfers, resolve));
  const other = async () => dana.address; // another address, so nothing is remembered yet
  const ten = await time(() => Promise.all(Array.from({ length: 10 }, () => read(aliya, transfers, other))));
  assert.ok(ten < one * 4, `${ten} ms for ten reads, ${one} ms for one`);
});
