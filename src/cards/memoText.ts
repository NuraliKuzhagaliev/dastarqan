const MARKER = "\nzcard1.";

export const isCardMemo = (memo: string): boolean => memo.includes(MARKER);

/** A card's memo without the line that is only for software. Any other memo as it is. */
export const readableMemo = (memo: string): string => {
  const at = memo.lastIndexOf(MARKER);
  return at < 0 ? memo : memo.slice(0, at);
};
