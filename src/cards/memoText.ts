/** Exactly one card, as public/cards/card.mjs writes it: whatever else stands there stays in sight. */
const CARD = /^([\s\S]*)\nzcard1\.[A-Za-z0-9_-]{50,224}\.[A-Za-z0-9_-]{171}$/;

/** A card's memo without the line that is only for software. Any other memo as it is. */
export const readableMemo = (memo: string): string => CARD.exec(memo)?.[1] ?? memo;
