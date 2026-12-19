import Utils from "../../utils/utils";

/** How a person is called: their contact label, their Zcash Name, or the two ends of their address. */
export const guestLabel = ({ name, address }: { name?: string; address?: string }, contact?: string): string =>
  contact || (name ? `${name}.zcash` : Utils.trimToSmall(address ?? "", 6));
