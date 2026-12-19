// Stands in for public/preload.js inside one simulated wallet. Imported before anything that reads the bridge.
const who = new URLSearchParams(window.location.search).get("wallet") ?? "";
const world = window.parent.dastarqanWorld;

const json = (value: unknown): Promise<string> => Promise.resolve(JSON.stringify(value));
const native: Record<string, (...args: string[]) => Promise<string>> = {
  send: (rows) => json({ fee: world.feeOf(JSON.parse(rows)) }),
  clear_proposal: () => json({}),
  status_sync: () => json({ scan_ranges: [] }),
  get_spendable_balance_with_address: () => json({ spendable_balance: world.balanceOf(who) }),
  parse_address: () =>
    json({ status: "success", chain_name: "test", address_kind: "unified", receivers_available: ["orchard"] }),
};

window.electronAPI = {
  native,
  clipboard: { writeText: (text: string) => navigator.clipboard.writeText(text) },
  shell: { openExternal: () => undefined },
  ipcRenderer: {
    invoke: (channel: string, ...args: unknown[]) => world.invoke(who, channel, ...args),
    on: () => undefined,
    removeListener: () => undefined,
  },
  fs: {},
  isSandboxed: false,
  isFlatpak: false,
} as unknown as typeof window.electronAPI;

export { who, world };
