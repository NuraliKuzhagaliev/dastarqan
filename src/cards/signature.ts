const KEY = "dastarqan.signAs";

const read = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
};

/**
 * The name this wallet last chose to sign with, while it still points here. Anybody can register a name for somebody
 * else's address, so a name is never chosen for the user: with no choice yet, the address signs.
 */
export const chosenName = (address: string, names: string[]): string => {
  const chosen = read()[address];
  return names.includes(chosen) ? chosen : "";
};

export const chooseName = (address: string, name: string): void =>
  localStorage.setItem(KEY, JSON.stringify({ ...read(), [address]: name }));
