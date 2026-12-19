import React, { useEffect } from "react";
import { CheckIcon, Trash2Icon } from "lucide-react";
import { ServerChainNameEnum } from "../appstate";
import { nameQueryOf, useNameLookup } from "../send/components/NameResult";
import { useI18n } from "../../i18n/i18n";
import Icon from "../ui/Icon";
import IconButton from "../ui/IconButton";
import TextField, { FieldTone } from "../ui/TextField";
import { guestLabel } from "./labels";
import styles from "./Dastarqan.module.css";

export type Guest = { id: number; text: string; address: string; name?: string; amountText: string };

export const newGuest = (id: number): Guest => ({ id, text: "", address: "", amountText: "" });

/** `alias`: the Zcash Name the contact was saved from. */
export type GuestContact = { label: string; address: string; alias?: string };

type GuestRowProps = {
  guest: Guest;
  chain: ServerChainNameEnum;
  contacts: GuestContact[];
  /** A problem that only the whole list shows: the same guest twice, or oneself. */
  problem?: string;
  /** The share this guest is asked for, or a field to type it into. */
  share?: React.ReactNode;
  onChange: (guest: Guest) => void;
  onRemove?: () => void;
};

const ADDRESS = /^u(test)?1[a-z0-9]{100,}$/;

/** One guest, by Zcash Name, by contact or by address. The name is looked up as it is typed. */
const GuestRow: React.FC<GuestRowProps> = ({ guest, chain, contacts, problem, share, onChange, onRemove }) => {
  const { t } = useI18n();
  const typed = guest.text.trim();
  const contact = contacts.find((c) => c.label.toLowerCase() === typed.toLowerCase());
  const isAddress = ADDRESS.test(typed);
  // A contact saved from a name is asked for where the name points now, which is where it will be paid from.
  const query = contact ? (contact.alias ?? "") : isAddress ? "" : nameQueryOf(typed);
  const lookup = useNameLookup(query, chain);
  const fixed = contact && !contact.alias ? contact.address : isAddress ? typed : "";
  const found = fixed || (query && lookup.kind === "found" ? lookup.address : "");
  const name = !fixed && found && lookup.kind === "found" ? lookup.name.split(".")[0] : undefined;

  useEffect(() => {
    if (guest.address !== found || guest.name !== name) onChange({ ...guest, address: found, name });
    // onChange is new on every render of the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, name, guest.address, guest.name]);

  const status = (): { tone: FieldTone; help: string } => {
    if (problem) return { tone: "invalid", help: problem };
    if (!typed) return { tone: "neutral", help: "" };
    if (found) return { tone: "valid", help: guestLabel({ address: found }) };
    if (lookup.kind === "loading") return { tone: "neutral", help: t("dastarqan.looking") };
    if (lookup.kind === "failed") return { tone: "warning", help: t("dastarqan.lookup-failed") };
    return { tone: "invalid", help: t("dastarqan.no-such-name") };
  };
  const { tone, help } = status();

  return (
    <div className={styles.guest}>
      <TextField
        aria-label={t("dastarqan.guest")}
        placeholder={t("dastarqan.guest-placeholder")}
        list="dastarqan-contacts"
        value={guest.text}
        tone={tone}
        help={help}
        spellCheck={false}
        autoComplete="off"
        trailing={found && !problem ? <Icon icon={CheckIcon} size="sm" /> : undefined}
        onChange={(e) => onChange({ ...guest, text: e.target.value })}
      />
      {share}
      {onRemove && <IconButton icon={Trash2Icon} label={t("dastarqan.remove-guest")} onClick={onRemove} />}
    </div>
  );
};

export default GuestRow;
