// Cards in the main process: reads the wallet's memos, judges who wrote them, and writes new ones. The viewing key
// that this takes is read here and never handed to the renderer, which gets plain data and ready memos.
const CHAINS = new Set(["main", "test"]);
/** The only words of an error that leave this file: a library's own message could quote the viewing key. */
const REASONS = new Set([
  "unsupported-chain",
  "no-wallet",
  "names-unavailable",
  "not-your-name",
  "name-moved",
  "bad-seats",
  "own-seat",
  "same-seat-twice",
  "no-request",
  "not-proven",
  "already-paid",
]);
const NAMES_PAGE = 500;
const NAMES_DEADLINE_MS = 8_000;
/** How long one read may judge cards. With more of them, the next read goes on. */
const READ_BUDGET_MS = 3_000;
const MAX_NAMES = 50_000;

/** Fails when `work` takes too long: the wallet's cards are shown without the registry, as not checked. */
async function withDeadline(work, ms) {
  let timer;
  const late = new Promise((_, fail) => {
    timer = setTimeout(() => fail(new Error("names-unavailable")), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param getUfvk async () => the open wallet's viewing key, or ""
 * @param getTransfers async () => zingolib's value transfers
 * @param getOwnAddresses async () => the open wallet's unified addresses
 * @param getClient (chain) => a zcashname-sdk client, or null
 * @param load async () => the cards library
 * @param namesDeadlineMs how long that download may take
 * @param namesTtlMs how long one download of the registry's names is used
 */
function createCardDesk({
  getUfvk,
  getTransfers,
  getOwnAddresses,
  getClient,
  load = () => import("./cards/index.mjs"),
  namesTtlMs = 30_000,
  namesDeadlineMs = NAMES_DEADLINE_MS,
}) {
  let cachedIdentity = { key: "", identity: null };
  const nameLists = new Map();

  async function openIdentity(chain) {
    const key = await getUfvk();
    if (!key) throw new Error("no-wallet");
    if (cachedIdentity.key !== key) {
      const { identityFromViewingKey } = await load();
      cachedIdentity = { key, identity: identityFromViewingKey(key) };
    }
    if (cachedIdentity.identity.network !== chain) throw new Error("no-wallet");
    return cachedIdentity.identity;
  }

  async function downloadNames(client) {
    await client.verify?.(); // the registry's own key, against the one built into the SDK
    const names = new Map();
    for (let offset = 0; offset < MAX_NAMES; offset += NAMES_PAGE) {
      const { items } = await client.listNames(NAMES_PAGE, offset);
      for (const { name, address } of items) if (typeof address === "string") names.set(name, address);
      if (items.length < NAMES_PAGE) break;
    }
    return names;
  }

  /** The whole list of names, so that the registry does not learn which of them matter to this wallet. */
  async function allNames(chain, { fresh = false } = {}) {
    const held = nameLists.get(chain);
    if (!fresh && held && Date.now() - held.at < namesTtlMs) return held.names;
    const client = getClient(chain);
    if (!client) throw new Error("names-unavailable");
    const names = await withDeadline(downloadNames(client), namesDeadlineMs);
    nameLists.set(chain, { at: Date.now(), names });
    return names;
  }

  const ownNames = (names, addresses) =>
    [...names].filter(([, address]) => addresses.includes(address)).map(([name]) => name);

  async function readDesk(chain) {
    const [{ readWallet }, identity] = [await load(), await openIdentity(chain)];
    const [raw, addresses, names] = await Promise.all([
      getTransfers(),
      getOwnAddresses(),
      allNames(chain).catch(() => null),
    ]);
    const transfers = raw
      .filter(({ kind }) => kind === "sent" || kind === "received")
      .map((t) => ({
        direction: t.kind,
        txid: t.txid,
        address: t.recipient_address ?? undefined,
        amount: t.value ?? 0,
        memos: (t.memos ?? []).filter(Boolean),
        time: t.datetime,
        confirmations: t.status === "confirmed" ? 1 : 0,
        status: t.status,
      }));
    const resolveName = async (name) => {
      if (!names) throw new Error("names-unavailable");
      return names.get(name) ?? null;
    };
    const wallet = await readWallet({ transfers, identity, resolveName, budgetMs: READ_BUDGET_MS });
    return {
      ...wallet,
      me: { names: names ? ownNames(names, addresses) : [], address: addresses[0] ?? "" },
      namesKnown: !!names,
    };
  }

  /** Whether the names still point where prepared cards go, by a list downloaded for this very question. */
  async function namesHold(chain, { rows }) {
    const named = rows.filter(({ name }) => name);
    if (named.length === 0) return { holds: true };
    const names = await allNames(chain, { fresh: true });
    return { holds: named.every(({ name, address }) => names.get(name) === address) };
  }

  /** Who this wallet writes as: one of its own names, or its first address. */
  async function author(chain, as, identity) {
    const { receiverFromAddress } = await load();
    const addresses = await getOwnAddresses();
    if (as) {
      const address = (await allNames(chain)).get(as);
      if (!address || !addresses.includes(address)) throw new Error("not-your-name");
      return { receiver: receiverFromAddress(address, chain), from: { name: as } };
    }
    const receiver = receiverFromAddress(addresses[0], chain);
    if (!identity.owns(receiver)) throw new Error("no-wallet");
    return { receiver, from: { address: receiver.raw } };
  }

  const newId = ({ bytesToHex }) => bytesToHex(globalThis.crypto.getRandomValues(new Uint8Array(8)));
  const nowSeconds = () => Math.floor(Date.now() / 1000);

  async function newTable(chain, { title, as, seats }) {
    const { MAX_SEATS, MEMO_BYTES, cardBytes, receiverFromAddress, tableNumber, writeCard } = await load();
    const identity = await openIdentity(chain);
    if (!Array.isArray(seats) || seats.length < 1 || seats.length > MAX_SEATS) throw new Error("bad-seats");
    const { receiver, from } = await author(chain, as, identity);
    const details = { network: chain, text: title, issuedAt: nowSeconds(), seats: seats.length };
    const table = tableNumber(identity, details);
    const names = seats.some(({ name }) => name) ? await allNames(chain) : new Map();
    const taken = new Set();
    const rows = seats.map(({ address, amount, name }, seat) => {
      if (name && names.get(name) !== address) throw new Error("name-moved");
      const to = receiverFromAddress(address, chain);
      if (identity.owns(to)) throw new Error("own-seat");
      if (taken.has(address)) throw new Error("same-seat-twice");
      taken.add(address);
      const card = { ...details, type: "request", table, seat, amount, from };
      // The guest's name is for our own table: without room for it, the table shows the address.
      const named = { ...card, guest: name || undefined };
      const fits = cardBytes({ ...named, to: to.diversifier }) <= MEMO_BYTES;
      const memo = writeCard(fits ? named : card, { from: receiver, to, identity });
      return { address, name, amount: 0, memo };
    });
    return { table, rows };
  }

  /** Pays a request of this wallet, found again by its key: what the renderer says about it is not used. */
  async function payRequest(chain, { key }) {
    const { hexToBytes, receiverFromAddress, writeCard } = await load();
    const identity = await openIdentity(chain);
    const request = (await readDesk(chain)).requests.find((each) => each.key === key);
    if (!request) throw new Error("no-request");
    if (request.trust !== "verified") throw new Error("not-proven");
    if (request.settled) throw new Error("already-paid");
    const amount = request.amount - request.paid;
    const from = identity.receiver(hexToBytes(request.to));
    const to = receiverFromAddress(request.sender.address, chain);
    const { table, seat, seats, text } = request;
    const card = {
      type: "paid",
      network: chain,
      table,
      seat,
      seats,
      amount,
      issuedAt: nowSeconds(),
      text,
      from: { seat: true },
    };
    return {
      rows: [
        {
          address: request.sender.address,
          name: request.sender.name,
          amount,
          memo: writeCard(card, { from, to, identity }),
        },
      ],
    };
  }

  async function writeMessage(chain, { address, as, text }) {
    const library = await load();
    const { receiverFromAddress, writeCard } = library;
    const identity = await openIdentity(chain);
    const { receiver, from } = await author(chain, as, identity);
    const to = receiverFromAddress(address, chain);
    if (identity.owns(to)) throw new Error("own-seat");
    const table = newId(library);
    const card = {
      type: "message",
      network: chain,
      table,
      seat: 0,
      seats: 1,
      amount: 0,
      issuedAt: nowSeconds(),
      text,
      from,
    };
    return { rows: [{ address, amount: 0, memo: writeCard(card, { from: receiver, to, identity }) }] };
  }

  /** Answers { ok, ... } or { ok: false, reason }: Electron would wrap a thrown error in its own words. */
  const answer = (run) => async (chain, request) => {
    try {
      if (!CHAINS.has(chain)) throw new Error("unsupported-chain");
      return { ok: true, ...(await run(chain, request ?? {})) };
    } catch (error) {
      return { ok: false, reason: REASONS.has(error.message) ? error.message : "other" };
    }
  };

  return {
    read: answer(readDesk),
    namesHold: answer(namesHold),
    newTable: answer(newTable),
    payRequest: answer(payRequest),
    writeMessage: answer(writeMessage),
  };
}

module.exports = { createCardDesk };
