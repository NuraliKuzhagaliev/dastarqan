export const ZATS = 100_000_000;

/** "0,05" or "0.05" in zatoshis; null when it is not an amount with at most eight decimals. */
export function parseZec(text: string): number | null {
  const typed = text.trim().replace(",", ".");
  if (!/^(?=.?\d)\d{0,8}(\.\d{0,8})?$/.test(typed)) return null;
  const [whole, rest = ""] = typed.split(".");
  return Number(whole) * ZATS + Number(rest.padEnd(8, "0"));
}

export const zecText = (zats: number): string => {
  const rest = String(zats % ZATS)
    .padStart(8, "0")
    .replace(/0+$/, "");
  return `${Math.floor(zats / ZATS)}${rest ? `.${rest}` : ""}`;
};

/** Each guest's share of a bill. With `withMe`, one share is mine; what does not divide stays with me or goes unasked. */
export const evenShare = (total: number, guests: number, withMe: boolean): number =>
  guests > 0 ? Math.floor(total / (guests + (withMe ? 1 : 0))) : 0;
