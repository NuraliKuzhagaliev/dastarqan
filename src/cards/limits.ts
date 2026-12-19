/** The limits of a card (public/cards/card.mjs), for the forms that write one. */
export const MAX_GUESTS = 8;
/** Characters of a title. Even in Cyrillic, with the longest name and amount, the card still fits a memo. */
export const MAX_TITLE = 40;

const MEMO_BYTES = 512;
const MARKER_AND_PROOF = 180;
const FIELDS = 37;
const ADDRESS = 43;

/** How many bytes of text a signed message can still take. */
export const messageBytesLeft = (text: string, name: string): number =>
  MEMO_BYTES -
  MARKER_AND_PROOF -
  Math.ceil(((FIELDS + (name ? name.length : ADDRESS)) * 4) / 3) -
  new TextEncoder().encode(text.trim()).length;
