// Cards in the main process: reads the wallet's memos, judges who wrote them, and writes new ones. The viewing key
// that this takes is read here and never handed to the renderer, which gets plain data and ready memos.
const CHAINS = new Set(["main", "test"]);
const NAMES_PAGE = 500;
const MAX_NAMES = 50_000;

/**
 * @param getUfvk async () => the open wallet's viewing key, or ""
 * @param getTransfers async () => zingolib's value transfers
 * @param getOwnAddresses async () => the open wallet's unified addresses
 * @param getClient (chain) => a zcashname-sdk client, or null
 * @param load async () => the cards library
 * @param namesTtlMs how long one download of the registry's names is used
 */
function createCardDesk({
  getUfvk,
  getTransfers,
  getOwnAddresses,
  getClient,
  load = () => import("./cards/index.mjs"),
  namesTtlMs = 30_000,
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

  /** The whole list of names, so that the registry does not learn which of them matter to this wallet. */
  async function allNames(chain) {
    const held = nameLists.get(chain);
    if (held && Date.now() - held.at < namesTtlMs) return held.names;
    const client = getClient(chain);
    if (!client) throw new Error("names-unavailable");
    const names = new Map();
    for (let offset = 0; offset < MAX_NAMES; offset += NAMES_PAGE) {
      const { items } = await client.listNames(NAMES_PAGE, offset);
      for (const { name, address } of items) if (typeof address === "string") names.set(name, address);
      if (items.length < NAMES_PAGE) break;
    }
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
    const wallet = await readWallet({ transfers, identity, resolveName });
    const nameOf = new Map([...(names ?? [])].map(([name, address]) => [address, name]));
    for (const table of wallet.tables) for (const seat of table.seats) seat.name = nameOf.get(seat.address);
    return {
      ...wallet,
      me: { names: names ? ownNames(names, addresses) : [], address: addresses[0] ?? "" },
      namesKnown: !!names,
    };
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
    const library = await load();
    const { MAX_SEATS, receiverFromAddress, writeCard } = library;
    const identity = await openIdentity(chain);
    if (!Array.isArray(seats) || seats.length < 1 || seats.length > MAX_SEATS) throw new Error("bad-seats");
    const { receiver, from } = await author(chain, as, identity);
    const table = newId(library);
    const taken = new Set();
    const rows = seats.map(({ address, amount }, seat) => {
      const to = receiverFromAddress(address, chain);
      if (identity.owns(to)) throw new Error("own-seat");
      if (taken.has(address)) throw new Error("same-seat-twice");
      taken.add(address);
      const card = {
        type: "request",
        network: chain,
        table,
        seat,
        seats: seats.length,
        amount,
        issuedAt: nowSeconds(),
        text: title,
        from,
      };
      return { address, amount: 0, memo: writeCard(card, { from: receiver, to, identity }) };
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
      return { ok: false, reason: error.message };
    }
  };

  return {
    read: answer(readDesk),
    newTable: answer(newTable),
    payRequest: answer(payRequest),
    writeMessage: answer(writeMessage),
  };
}

module.exports = { createCardDesk };
