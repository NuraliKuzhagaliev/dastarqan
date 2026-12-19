# Cards: shielded memos that prove their author

A format any Zcash wallet can read and write. The reference code is [`public/cards`](../public/cards): plain JavaScript,
two dependencies, no network, no storage.

## Memo

UTF-8 text of at most 512 bytes:

```
Dinner at Navat                             text for people
Please send 0.0125 ZEC to aliya.zcash       made from the fields; a reader refuses any other wording
zcard1.<fields>.<proof>                     base64url without padding
```

A wallet that does not know cards shows readable text. A message has only its own text above the last line. A receipt
says `Paid 0.0125 ZEC`. On testnet the coin is `TAZ`.

## Fields

| Offset | Bytes | Field                                                                                                |
| -----: | ----: | ---------------------------------------------------------------------------------------------------- |
|      0 |     1 | type: 0 message, 1 request, 2 receipt                                                                |
|      1 |     1 | network: 0 main, 1 test                                                                              |
|      2 |     8 | table number; see below                                                                              |
|     10 |     1 | seat, from 0                                                                                         |
|     11 |     1 | seats, 1 to 8                                                                                        |
|     12 |     8 | amount in zatoshis, big-endian (0 in a message)                                                      |
|     20 |     4 | time of writing, seconds since 1970, big-endian                                                      |
|     24 |    11 | the diversifier of the recipient's address, so the recipient can derive which of theirs was meant    |
|     35 |     1 | author: 0 address, 1 Zcash Name, 2 "whoever sits in this seat" (receipts only)                       |
|     36 |     1 | length of the guest's name, 0 without one                                                            |
|     37 |    0+ | the Zcash Name the guest was asked by, in ASCII (requests only), so that the table can show it later |
|        |    0+ | the author's 43-byte Orchard receiver, or name in ASCII, or nothing                                  |

The **table number** is a keyed BLAKE2b code over the network, time, seats and title, with a key derived from the
organiser's `ivk`. A payment link can make a wallet send a request that a stranger wrote; a wallet counts as its own only the
requests whose number it can compute again. A table counts only if one transaction carries all of its
seats, because a guest, who knows the number, could have a link ask for one more. In a message the number is random.

A payer with no name stays nameless: a receipt says only "seat 1", and the organiser already knows whom they asked.

## Proof

Notation on the Pallas curve: an Orchard receiver is a diversifier `d` and a point `pk_d`. Its base point is
`g_d = DiversifyHash(d)`, and the holder of the incoming viewing key `ivk` knows `pk_d = [ivk] g_d`. Every Orchard
address is therefore already a public key, and the wallet already holds its secret.

`A` is the author's receiver, `B` is the recipient's. The proof shows knowledge of `ivk_A` **or** `ivk_B` without saying
which (Cramer, Damgård, Schoenmakers 1994). With two parties it is a designated-verifier proof (Jakobsson, Sako,
Impagliazzo 1996). The author, who knows `ivk_A`:

```
r random;  c_B, s_B random
R_A = [r] g_A
R_B = [s_B] g_B - [c_B] B
c   = H("ZCard1_Challenge", g_A, A, g_B, B, R_A, R_B, message)
c_A = c - c_B
s_A = r + c_A * ivk_A
proof = c_A, c_B, s_A, s_B          four scalars, little-endian, 128 bytes
```

The reader computes `R_A = [s_A] g_A - [c_A] A` and `R_B = [s_B] g_B - [c_B] B`, and accepts when `c_A + c_B = c`.

- `H` is BLAKE2b-512 with the label as personalization, over length-prefixed parts, reduced modulo the group order.
- `message` is `"zcard1"`, the length of the text, the text, the fields. Nothing in the memo is outside the proof.
- Scalars that are zero or not reduced, the identity point, and proofs from a receiver to itself are refused.

## What a reader must do

1. Derive `B` from its own `ivk` and the diversifier in the card. Never take it from anywhere else.
2. Resolve the name **now**, and take `A` from that address. For an address, show it as a stranger unless it is a contact.
3. Refuse when `A` is one of its own receivers: it could have made that proof itself.
4. Pay the address the name resolves to, never anything read from the memo.
5. When names cannot be checked, say "not checked", never "proven".
6. Count the money that arrived and is in a block, not the amount a receipt claims.
7. Let a card vouch for its own memo only. If a transaction brings several memos, in one pool or in two, do not put one
   badge over all of them.
8. Refuse text with invisible or reordering characters, and say when a proven name is not among the contacts: `a1iya` is a
   different name.

## Limits

- The proof is about the **viewing key**, not the spending key. Whoever was given A's viewing key can write as A.
- The price of deniability: whoever holds **B's** viewing key can write to B as anyone. Do not rely on cards in a wallet
  whose viewing key is shared, for example with an accountant.
- Zingo asks for authorization to send, not to sign: the two happen together, but a hijacked renderer could have cards signed.
- It proves who wrote the memo, not whose coins came with it.
- Deniable means a reader cannot convince others with the proof. A screenshot or a chain transaction can still be shown.
- The name registry is trusted for "this name points to this address".
- The same key decrypts notes and makes proofs. The labels above keep the two uses apart, but this combination has not been
  reviewed by a cryptographer, and the code has not been audited. JavaScript big integers are not constant-time.
