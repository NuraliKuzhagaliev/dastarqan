# Dastarqan: private cards with caller ID for Zcash

_Dastarqan_ (дастарқан) is the Kazakh table everybody shares.

**Pitch.** Split a dinner by Zcash Name. Your friends see who is really asking, pay with one click, and the table fills up. The bill is on no server.

## Problem

A shielded payment hides its sender from the recipient too. A memo that says "it's Aliya, pay here" proves nothing, so requests for money by memo are a phishing tool (ZIP 231 names this risk). Without trusted requests there is no split bill, no invoice, no chat between names.

## Solution: three layers, one 512-byte memo

1. **Caller ID.** A card carries a proof that its author holds the viewing key of the address behind a Zcash Name.
2. **Deniable.** The proof says "I hold Aliya's key OR Bolat's key". Bolat knows he did not write it, so Aliya did. Nobody else can tell, because Bolat can make an identical one.
3. **Cards.** Zingo renders a proven memo as something you can act on: a request to pay, a payment receipt, a message. Other wallets still show readable text.

## Acceptance criteria

- A1. Zingo PC creates a table for 1-8 guests (by name, contact or address) and sends every request in one shielded transaction.
- A2. A recipient sees "Proven: aliya.zcash" only if the proof is valid for the address the name resolves to now. Otherwise "Not proven" and no Pay button.
- A3. Pay goes to the address the NAME resolves to at that moment, through Zingo's normal confirmation. A request without a name is paid to the address whose key was proven.
- A4. A payment closes its seat only if its author is proven and the received amount covers the request. Short, duplicate and unknown payments are shown as such.
- A5. Tables are rebuilt from the wallet's own memos: no server, no database, restore from seed keeps them.
- A6. Tampering, replay to another person, wrong network, malformed memos: all rejected, all tested.
- A7. Key derivation matches the official Zcash test vectors.
- A8. A judge can try everything in a browser without a wallet or coins; simulated parts are labelled.
- A9. One complete table runs on Zcash testnet, with transaction IDs.

## Architecture

- `public/cards/`: dependency-light library (Pallas, ZIP 316 decoding, proof, card codec, table ledger). No network, no I/O.
- `public/cardDesk.js`: Electron main process. The viewing key never reaches the renderer.
- `src/components/dastarqan/`: screens. `MessageCard`: badge and readable text.
- `demo/`: browser demo running the same library on a simulated chain.

## Trust limits (to be repeated in the README)

- The proof shows possession of a _viewing_ key, not authority to spend.
- It proves the author of the memo, not whose coins paid for it.
- The name index is trusted for "this name points to this address".
- New, unaudited cryptography: testnet only.
