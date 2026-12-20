// A pretend network for the playground. Only the chain, the coins and the name registry are simulated: the cards, the
// proofs and everything that decides what a wallet believes are the files that run inside Zingo PC (public/cards).
import * as cards from "../../public/cards/index.mjs";
import { createCardDesk } from "../../public/cardDesk.js";
import vectors from "../../public/cards/test/vectors/orchard_key_components.json";

export const CHAIN = "test";
const ZATS = 1e8;
const BLOCK_MS = 4000;
const START_BALANCE = 1 * ZATS;

// Viewing keys from the official Zcash test vectors. Nobody keeps money there.
/** What people write to each other, in the language of the page. */
const TEXTS = {
  en: {
    dinner: "Dinner at Navat",
    scam: "Taxi home, please hurry",
    letter: "See you at seven",
    forged: "I owe you a car",
    twice: "This request has already been paid.",
  },
  ru: {
    dinner: "Ужин в «Навате»",
    scam: "Такси домой, срочно",
    letter: "Встречаемся в семь",
    forged: "Я должна тебе машину",
    twice: "По этой просьбе уже заплачено.",
  },
};

const PEOPLE = ["aliya", "bolat", "dana", "mallory"];
const viewingKeyOf = (i) => cards.hexToBytes(vectors[i + 2].slice(2, 5).join(""));

export function createWorld() {
  const listeners = new Set();
  const state = { height: 4_763_900, transactions: [], registryUp: true, language: "en", changes: 0, screens: {} };
  const notify = () => listeners.forEach((listener) => listener());
  const changed = () => {
    state.changes++;
    notify();
  };
  const texts = () => TEXTS[state.language];
  setInterval(() => {
    state.height++;
    notify();
  }, BLOCK_MS);

  const wallets = Object.fromEntries(
    PEOPLE.map((name, i) => {
      const viewingKey = cards.encodeViewingKey(viewingKeyOf(i), CHAIN);
      const identity = cards.identityFromViewingKey(viewingKey);
      const receiver = cards.receiverFromBytes(identity.receiver(new Uint8Array(11).fill(i + 1)).raw);
      return [name, { name, viewingKey, identity, receiver, address: cards.encodeAddress(receiver.raw, CHAIN) }];
    }),
  );
  // Dana has no Zcash Name: friends know her as a contact.
  const registry = ["aliya", "bolat", "mallory"].map((name) => ({ name, address: wallets[name].address }));
  const client = {
    listNames: async (limit, offset) => {
      if (!state.registryUp) throw new Error("offline");
      return { items: registry.slice(offset, offset + limit) };
    },
  };

  const confirmationsOf = (tx) => Math.max(0, state.height - tx.height);

  /** The transfers of one wallet, the way zingolib lists them. */
  function transfersOf(name) {
    const { address } = wallets[name];
    return state.transactions.flatMap((tx) => {
      const common = {
        txid: tx.txid,
        datetime: tx.time,
        blockheight: tx.height + 1,
        status: confirmationsOf(tx) > 0 ? "confirmed" : "mempool",
        confirmations: confirmationsOf(tx),
      };
      return tx.outputs.flatMap((output) => [
        ...(tx.from === name
          ? [{ ...common, kind: "sent", value: output.amount, memos: [output.memo], recipient_address: output.address }]
          : []),
        ...(output.address === address
          ? [{ ...common, kind: "received", value: output.amount, memos: [output.memo] }]
          : []),
      ]);
    });
  }

  /** The request that a prepared payment answers, by the payment's memo. */
  const answers = new Map();

  const feeOf = (outputs) => 5000 * Math.max(2, outputs.length + 1);
  const balanceOf = (name) =>
    state.transactions.reduce((sum, tx) => {
      const received = tx.outputs.filter((o) => o.address === wallets[name].address).reduce((s, o) => s + o.amount, 0);
      const spent = tx.from === name ? tx.outputs.reduce((s, o) => s + o.amount, 0) + feeOf(tx.outputs) : 0;
      return sum + received - spent;
    }, START_BALANCE);

  function submit(from, outputs) {
    const txid = cards.bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
    state.transactions.push({ txid, from, outputs, height: state.height, time: Math.floor(Date.now() / 1000) });
    changed();
    return txid;
  }

  const desks = Object.fromEntries(
    PEOPLE.map((name) => [
      name,
      createCardDesk({
        getUfvk: async () => wallets[name].viewingKey,
        getTransfers: async () => transfersOf(name),
        getOwnAddresses: async () => [wallets[name].address],
        getClient: () => client,
        namesTtlMs: 0,
        load: async () => cards,
      }),
    ]),
  );

  const asOutputs = (answer) => {
    if (!answer.ok) throw new Error(answer.reason);
    return answer.rows.map(({ address, amount, memo }) => ({ address, amount, memo }));
  };
  const request = {
    type: "request",
    network: CHAIN,
    seat: 0,
    seats: 1,
    from: { name: "aliya" },
  };
  const newTable = () => cards.bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(8)));
  const now = () => Math.floor(Date.now() / 1000);

  const payRequest = async (name, key) => {
    const answer = await desks[name].payRequest(CHAIN, { key });
    if (answer.ok) answer.rows.forEach(({ memo }) => answers.set(memo, key));
    return answer;
  };
  /** Sends what a wallet has confirmed. Its dialog may have stayed open while the request was paid at the table. */
  async function send(name, outputs) {
    const { requests } = await desks[name].read(CHAIN);
    const paid = new Set(requests.filter(({ settled }) => settled).map(({ key }) => key));
    if (outputs.some(({ memo }) => paid.has(answers.get(memo)))) throw new Error(texts().twice);
    return submit(name, outputs);
  }

  return {
    wallets,
    transfersOf,
    balanceOf,
    feeOf,
    send,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Every output so far, with who sent it to whom, for drawing. Only Aliya's own letters are not fakes. */
    flights: () =>
      state.transactions.flatMap(({ txid, from, outputs }) =>
        outputs.map(({ address, memo }, i) => ({
          id: `${txid}:${i}`,
          from,
          to: PEOPLE.find((name) => wallets[name].address === address),
          cargo: from === "mallory" ? "fake" : memo.includes("\nPaid ") ? "coin" : "letter",
        })),
      ),
    version: () => `${state.height}:${state.changes}`,
    height: () => state.height,
    language: () => state.language,
    setLanguage: (language) => {
      state.language = language;
      notify();
    },
    isRegistryUp: () => state.registryUp,
    setRegistry: (up) => {
      state.registryUp = up;
      changed();
    },
    /** Which screen a wallet shows: "dastarqan" or "messages". */
    screenOf: (name) => state.screens[name] ?? "dastarqan",
    openScreen: (name, screen) => {
      state.screens = { ...state.screens, [name]: screen };
      notify();
    },
    /** Back to the beginning: nobody has sent anything. */
    reset: () => {
      Object.assign(state, { transactions: [], registryUp: true, screens: {} });
      changed();
    },

    /** What the preload bridge offers to the renderer. */
    invoke: async (name, channel, ...args) => {
      const desk = desks[name];
      if (channel === "cards:read") return desk.read(...args);
      if (channel === "cards:names-hold") return desk.namesHold(...args);
      if (channel === "cards:new-table") return desk.newTable(...args);
      if (channel === "cards:pay-request") return payRequest(name, args[1].key);
      if (channel === "cards:write-message") return desk.writeMessage(...args);
      if (channel === "spend:authorize") return true; // Zingo PC asks Windows Hello or Touch ID here
      if (channel === "zns:resolve") {
        if (!state.registryUp) return { ok: false, reason: "network" };
        const found = registry.find((entry) => entry.name === args[0]);
        return found ? { ok: true, address: found.address } : { ok: false, reason: "not-found" };
      }
      return undefined;
    },

    /** Aliya asks Bolat and Dana for a third of the bill each. */
    async dinner() {
      const seats = [
        { address: wallets.bolat.address, name: "bolat", amount: 1_250_000 },
        { address: wallets.dana.address, amount: 1_250_000 },
      ];
      submit("aliya", asOutputs(await desks.aliya.newTable(CHAIN, { title: texts().dinner, as: "aliya", seats })));
    },

    /** What a click on Pay does, without Zingo's confirmation: pays the first proven request that is open. */
    async pay(name) {
      const { requests } = await desks[name].read(CHAIN);
      const open = requests.find(({ trust, settled }) => trust === "verified" && !settled);
      if (open) await send(name, asOutputs(await payRequest(name, open.key)));
    },

    /** A card from Aliya to Bolat, and whether Bolat could have made one like it. */
    sample() {
      const sides = { from: wallets.aliya.receiver, to: wallets.bolat.receiver };
      const card = {
        ...request,
        table: newTable(),
        seats: 2,
        amount: 1_250_000,
        issuedAt: now(),
        text: texts().dinner,
      };
      const memo = cards.writeCard(card, { ...sides, identity: wallets.aliya.identity });
      const same = cards.writeCard(card, { ...sides, identity: wallets.bolat.identity });
      return {
        memo,
        provenToBolat: cards.provenBy(cards.readCard(memo), sides),
        bolatCouldWriteIt: cards.provenBy(cards.readCard(same), sides),
      };
    },

    /** Mallory writes the very same request in Aliya's name. All she lacks is Aliya's key. */
    async scam() {
      const memo = cards.writeCard(
        { ...request, table: newTable(), amount: 5_000_000, issuedAt: now(), text: texts().scam },
        { from: wallets.mallory.receiver, to: wallets.bolat.receiver, identity: wallets.mallory.identity },
      );
      state.transactions = state.transactions.filter(({ from }) => from !== "mallory"); // one fake is enough
      submit("mallory", [{ address: wallets.bolat.address, amount: 0, memo }]);
    },

    /** Aliya writes to Bolat, and signs. */
    async message() {
      const letter = { address: wallets.bolat.address, as: "aliya", text: texts().letter };
      submit("aliya", asOutputs(await desks.aliya.writeMessage(CHAIN, letter)));
    },

    /** Two messages "from Aliya to Bolat": hers, and one that Bolat made himself. What each reader can tell. */
    async forge() {
      const base = { ...request, type: "message", amount: 0, table: newTable(), issuedAt: now() };
      const sides = { from: wallets.aliya.receiver, to: wallets.bolat.receiver };
      const genuine = cards.writeCard(
        { ...base, text: texts().letter },
        { ...sides, identity: wallets.aliya.identity },
      );
      const forged = cards.writeCard({ ...base, text: texts().forged }, { ...sides, identity: wallets.bolat.identity });
      return [genuine, forged].map((memo) => {
        const card = cards.readCard(memo);
        return {
          memo,
          text: card.text,
          passes: cards.provenBy(card, sides),
          passesForDana: cards.provenBy(card, { ...sides, to: wallets.dana.receiver }),
        };
      });
    },
  };
}
