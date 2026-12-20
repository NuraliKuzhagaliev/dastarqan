# Dastarqan: private cards with caller ID for Zcash

Split a dinner by Zcash Name, inside [Zingo PC](https://github.com/zingolabs/zingo-pc). Your friends see that it is really
you who asks, pay right there, and your table fills up. The bill is on no server: it lives in the memos of your own wallet.

_Dastarqan_ (дастарқан) is the Kazakh table that everybody shares.

**Try it without a wallet or coins:** `node demo/playground.mjs`, see [Running](#5-running).

![The playground: a round table on which Bolat has paid and Dana has been asked](docs/playground.png)

## 1. Team

- Name: Nurali Kuzhagaliev
  - Role: team lead, product and development
- Name: Abylai Tabayev
  - Role: product tester

## 2. Project description

**Problem.** A shielded payment hides its sender from the recipient too. A memo that says "it's Aliya, please send 0.05 ZEC"
proves nothing, and asking for money by memo is a ready-made phishing tool:
[ZIP 231](https://zips.z.cash/zip-0231) warns about unauthenticated reply addresses for this very reason. Without requests
one can trust there is no split bill, no invoice and no conversation between names.

**Solution.** Every request is a card: a normal 512-byte shielded memo that proves who wrote it.

1. **Caller ID.** The proof shows that the author holds the viewing key of the address behind a Zcash Name. Zingo says
   _Proven: aliya.zcash_, or _Not proven to be aliya.zcash_ with no way to pay.
2. **Deniable.** The proof says "I hold Aliya's key **or** Bolat's key". Bolat knows he did not write it, so Aliya did. To
   anyone Bolat shows it to, it proves nothing, because he could have made the same proof himself. A private chain stays
   private even from its own readers.
3. **Cards that act.** A proven request has a Pay button, a payment carries a receipt, and the organiser's table fills by
   itself. Other wallets show the same memo as plain text.

**For whom.** Friends who share a bill today, and any Zcash wallet tomorrow: the format is described in
[docs/cards.md](docs/cards.md), and the library has two dependencies and no network code.

**Category:** VI. Developer Tools & Infrastructure. **Challenge:** Zingo × Zcash Names.

## 3. Zcash integration

| Part of Zcash                  | How it is used                                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Shielded memos (ZIP 302)       | The only transport and the only storage. Requests to all guests go in one shielded transaction.                  |
| Orchard keys                   | `pk_d = [ivk] g_d` already is a key pair, so no new key, account or registration is needed to prove who you are. |
| Unified addresses (ZIP 316)    | Decoded in JavaScript to get the Orchard receiver of an address and the key of a wallet.                         |
| Zcash Names                    | Guests are found by name. A proof is checked against the address the name points to now.                         |
| Zingo PC and zingolib          | Reads transfers, quotes the fee, confirms and sends. Cards go through the wallet's own confirmation.             |
| Wallet recovery from the chain | Tables are rebuilt from the wallet's own memos on every read. Restoring from the seed brings them back.          |

Privacy: the registry's **whole list** of names is downloaded, so it never learns whose name matters to you (it does
see an IP address, and when the list was asked for). The viewing key
stays in the Electron main process. A receipt carries no name or address of the payer, only a seat number.

### Where the code is

| Path                                                   | What                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| [`public/cards`](public/cards)                         | The library: Pallas and Orchard keys, ZIP 316, the proof, the card format, tables; and its tests. |
| [`public/cardDesk.js`](public/cardDesk.js)             | The main process side, next to the viewing key. Four IPC calls.                                   |
| [`src/cards`](src/cards)                               | What the screens know about cards.                                                                |
| [`src/components/dastarqan`](src/components/dastarqan) | The screens. Messages, History and the send confirmation also read cards.                         |
| [`demo`](demo)                                         | The playground, the runner for isolated wallets, the engine setup.                                |

## 4. Installation

Needs [Node.js](https://nodejs.org) 22 or newer.

```bash
npx --yes yarn@1.22.22 setup
```

That is enough for the playground and all tests. The wallet itself also needs Zingo's engine:

- Windows x64: `node demo/setup.mjs` takes it out of the official Zingo PC 3.1.1 (210) release, which this fork is
  based on (287 MB, checksum verified).
- Other systems: `npx --yes yarn@1.22.22 neon` and then `npx --yes yarn@1.22.22 mixnet` compile it, which needs Rust and CMake, as for
  [Zingo PC](docs/zingo-pc.md).

No API keys and no environment variables are needed.

## 5. Running

**Playground**, http://localhost:4173. A guided tour of every feature in the browser, in English and Russian. The network,
the coins and the name registry are simulated; the screens, the cards and the proofs are the same files that run in the
wallet, with the screens in this page's colours.

```bash
node demo/playground.mjs
```

The list on the left is everything Dastarqan does, and the golden button always holds the next step:

1. _Split a bill_ and _Pay a friend_: ask Bolat and Dana, pay for both, and watch the table fill.
2. _See who is asking_: Mallory's request in Aliya's name, marked as not proven, with nothing to pay.
3. _Sign a message_: a note that Bolat knows to be Aliya's.
4. _See who can read it_: the same card as the chain, Bolat and Dana see it.
5. _Keep it between two_: why a card can never be used against its author.
6. _Survive an outage_: what a wallet does while names cannot be checked.

The wallets on the right are live too: split a bill of your own in Aliya's, or pay in Bolat's.

**The wallet**, with throwaway profiles in `demo/data`, never in an installed Zingo PC. Each name opens a window of its own:

```bash
node demo/run.mjs aliya bolat
```

Create a **testnet** wallet in each, then open _Dastarqan_ in the side menu.

## 6. Testing

```bash
node scripts/generate-swapkit-secrets.js       # once: writes a placeholder that Zingo's swap code imports
node --test public/cards/test/*.test.mjs       # the library and the main process side
node scripts/test.js --watchAll=false          # the screens, and Zingo PC's own tests
npx tsc --noEmit
```

The library is checked against the official Zcash test vectors (10 Orchard key sets, 20 unified viewing keys, 60 unified
addresses), and against attacks: a forged author, a card shown to a third person, every single changed character, another
network, a name that moved, hidden and reordering characters, short, double and foreign payments, a planted table, a flood of hostile memos, a silent
registry.

### On Zcash testnet

One dinner for three, 20 December 2026, in three windows of this wallet, with every transaction sent over the Nym mixnet:

| Step                                             | Transaction                                                                                                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alice asks two guests for 0.01 TAZ each, at once | [`1c4c81fdc27f73fc956243b0bc7661f506ae7311c60465d3822ee0794bf6b006`](https://testnet.zecblock.com/tx/1c4c81fdc27f73fc956243b0bc7661f506ae7311c60465d3822ee0794bf6b006) |
| Bob, who has Alice in his contacts, pays         | [`25571ca949fdbdd11e9b1664ffd78b33f1ed74e9852d0c44707f5f2503227cdc`](https://testnet.zecblock.com/tx/25571ca949fdbdd11e9b1664ffd78b33f1ed74e9852d0c44707f5f2503227cdc) |
| Carol, who does not, pays                        | [`3c2e9a6d63d73fdca1f21ce27e1c918a8d29423b4006be478dd49fdc53059451`](https://testnet.zecblock.com/tx/3c2e9a6d63d73fdca1f21ce27e1c918a8d29423b4006be478dd49fdc53059451) |

![Alice's table after both guests have paid](docs/testnet-table.png)

All three wallets were then restored from their seeds into new files: the same table came back, fully paid, and both requests
as paid.

Alice then registered a real testnet name and asked again, under it:

| Step                                          | Transaction                                                                                                                                                            |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The registry records `aliyadastarqan.zcash`   | [`7a2c9716da811f969b3081c6eee492d2d100110c7a326cf0c170080574e2ab02`](https://testnet.zecblock.com/tx/7a2c9716da811f969b3081c6eee492d2d100110c7a326cf0c170080574e2ab02) |
| Alice asks both guests, signed with that name | [`1912947991223b49635a90ce9723338cdf7829976f8407a3008e573a0a3bd90c`](https://testnet.zecblock.com/tx/1912947991223b49635a90ce9723338cdf7829976f8407a3008e573a0a3bd90c) |
| Carol sees the name proven, and pays          | [`ccd75a7f199ab38c90408d4b8d30394f12aa5db6d9fb6a08e9fc638e915702e4`](https://testnet.zecblock.com/tx/ccd75a7f199ab38c90408d4b8d30394f12aa5db6d9fb6a08e9fc638e915702e4) |

![Carol's screen: the same author without a name, and proven to be aliyadastarqan.zcash](docs/testnet-proven.png)

## 7. Project limitations

- **New, unaudited cryptography.** Use it on testnet. It reuses the viewing key to make proofs, with separate labels, and no
  cryptographer has reviewed that combination.
- The proof is about the **viewing** key, not the right to spend. Whoever was given your viewing key can write as you.
- The price of deniability: whoever holds **your** viewing key can also write to you as anyone.
- It proves who wrote a memo, not whose coins came with it.
- The name registry is trusted for which address a name points to.
- Up to 8 guests, and titles up to 40 characters: a memo has 512 bytes.
- There is no reminder, cancellation or refund card yet.
- Anybody can send memos that look like cards. Judging one takes some 15 to 45 ms, so after a flood the newest cards are judged
  first and older ones show "not checked yet" for a while, again after each start.
- Sending waits for the Nym mixnet, as everywhere in Zingo. Zingo 3.1.1 draws one exit at random, and if that one is dead, the
  wait ends only by starting the app again or by turning the mixnet off for the session.

## What was made when

- **Before the event:** Zingo PC itself, by Zingo Labs and contributors (MIT). This repository is a fork of its
  release `zingo-pc-3.1.1-210` (`f41bb77c`); its own README is [docs/zingo-pc.md](docs/zingo-pc.md).
- **At the event:** everything in the table above. `git diff f41bb77c..HEAD` shows all of it.
- **Libraries:** `@noble/curves`, `@noble/hashes`, `@scure/base`, `zcashname-sdk` (all MIT). Test vectors:
  [zcash-test-vectors](https://github.com/zcash/zcash-test-vectors). The idea of keeping a development profile apart in one
  folder comes from [zingo-petitions](https://github.com/AmanbaiulyAbussagit/zingo-petitions) (MIT).
- **The playground's look:** the beams, the running numbers and the decoding text are adapted from
  [Magic UI](https://magicui.design) (MIT, [notice](demo/playground/site/LICENSE-magicui.txt)); the fonts are Sofia Sans and Sofia
  Sans Extra Condensed (SIL Open Font License, [text](demo/playground/fonts/OFL.txt)).
- **AI:** Claude Code wrote code, tests and documents under the team's direction.

License: [MIT](LICENSE).
