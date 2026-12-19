import React, { useState } from "react";
import { PlusIcon } from "lucide-react";
import { ServerChainNameEnum } from "../appstate";
import { useI18n } from "../../i18n/i18n";
import { evenShare, parseZec, zecText } from "../../cards/split";
import { MAX_GUESTS, MAX_TITLE } from "../../cards/limits";
import AlertBanner from "../ui/AlertBanner";
import Button from "../ui/Button";
import { Checkbox } from "../ui/Choice";
import { Modal } from "../ui/Modal";
import Segmented from "../ui/Segmented";
import TextField from "../ui/TextField";
import GuestRow, { Guest, GuestContact, newGuest } from "./GuestRow";
import WritingAs, { firstSignature } from "./WritingAs";
import type { Desk } from "../../cards/types";
import styles from "./Dastarqan.module.css";

export type TableDraft = { title: string; as: string; seats: { address: string; name?: string; amount: number }[] };

type NewTableProps = {
  chain: ServerChainNameEnum;
  currency: string;
  me: Desk["me"];
  namesKnown: boolean;
  contacts: GuestContact[];
  busy: boolean;
  problem: string;
  onSubmit: (draft: TableDraft) => void;
  onClose: () => void;
};

type SplitMode = "even" | "custom";

/** Who was there and what it cost: the form that becomes one request for every guest. */
const NewTable: React.FC<NewTableProps> = ({
  chain,
  currency,
  me,
  namesKnown,
  contacts,
  busy,
  problem,
  onSubmit,
  onClose,
}) => {
  const { t } = useI18n();
  const [title, setTitle] = useState<string>("");
  const [picked, setPicked] = useState<string | null>(null);
  const as = picked ?? firstSignature(me);
  const [mode, setMode] = useState<SplitMode>("even");
  const [billText, setBillText] = useState<string>("");
  const [withMe, setWithMe] = useState<boolean>(true);
  const [guests, setGuests] = useState<Guest[]>([newGuest(1), newGuest(2)]);

  const bill = parseZec(billText);
  const seated = guests.filter((g) => g.text.trim());
  const even = bill === null ? 0 : evenShare(bill, seated.length, withMe);
  const amountOf = (g: Guest): number => (mode === "even" ? even : (parseZec(g.amountText) ?? 0));
  const asked = seated.reduce((sum, g) => sum + amountOf(g), 0);

  const isRepeated = (g: Guest): boolean =>
    !!g.address && guests.some((other) => other.id < g.id && other.address === g.address);
  const ready =
    !!title.trim() && seated.length > 0 && seated.every((g) => g.address && amountOf(g) > 0 && !isRepeated(g));

  const change = (next: Guest) => setGuests((all) => all.map((g) => (g.id === next.id ? next : g)));
  const submit = () =>
    onSubmit({
      title: title.trim(),
      as,
      seats: seated.map((g) => ({ address: g.address, name: g.name, amount: amountOf(g) })),
    });

  const shareOf = (g: Guest): React.ReactNode =>
    mode === "custom" ? (
      <div className={styles.shareField}>
        <TextField
          aria-label={t("dastarqan.share")}
          placeholder={currency}
          inputMode="decimal"
          value={g.amountText}
          tone={g.amountText && parseZec(g.amountText) === null ? "invalid" : "neutral"}
          onChange={(e) => change({ ...g, amountText: e.target.value })}
        />
      </div>
    ) : (
      <span className={styles.share}>{g.text.trim() && even > 0 ? `${zecText(even)} ${currency}` : "—"}</span>
    );

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="wide"
      title={t("dastarqan.new-table")}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button variant="primary" disabled={!ready} busy={busy} onClick={submit}>
            {seated.length <= 1 ? t("dastarqan.ask-one") : t("dastarqan.ask-many", { n: seated.length })}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <TextField
          label={t("dastarqan.occasion")}
          placeholder={t("dastarqan.occasion-placeholder")}
          value={title}
          maxLength={MAX_TITLE}
          onChange={(e) => setTitle(e.target.value.replace(/\t/g, " "))}
        />
        <WritingAs me={me} namesKnown={namesKnown} value={as} onChange={setPicked} />
        <div className={styles.bill}>
          <Segmented<SplitMode>
            label={t("dastarqan.split")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "even", label: t("dastarqan.split-even") },
              { value: "custom", label: t("dastarqan.split-custom") },
            ]}
          />
          {mode === "even" && (
            <>
              <TextField
                aria-label={t("dastarqan.bill")}
                placeholder={`${t("dastarqan.bill")}, ${currency}`}
                inputMode="decimal"
                value={billText}
                tone={billText && bill === null ? "invalid" : "neutral"}
                onChange={(e) => setBillText(e.target.value)}
              />
              <Checkbox label={t("dastarqan.with-me")} checked={withMe} onChange={(e) => setWithMe(e.target.checked)} />
            </>
          )}
        </div>
        <div className={styles.guests} role="group" aria-label={t("dastarqan.guests")}>
          <datalist id="dastarqan-contacts">
            {contacts.map((c) => (
              <option key={c.address} value={c.label} />
            ))}
          </datalist>
          {guests.map((g) => (
            <GuestRow
              key={g.id}
              guest={g}
              chain={chain}
              contacts={contacts}
              problem={isRepeated(g) ? t("dastarqan.refused-same-seat-twice") : undefined}
              share={shareOf(g)}
              onChange={change}
              onRemove={guests.length > 1 ? () => setGuests((all) => all.filter((o) => o.id !== g.id)) : undefined}
            />
          ))}
          {guests.length < MAX_GUESTS && (
            <Button
              variant="text"
              icon={PlusIcon}
              onClick={() => setGuests((all) => [...all, newGuest(Math.max(...all.map((g) => g.id)) + 1)])}
            >
              {t("dastarqan.add-guest")}
            </Button>
          )}
        </div>
        <p className={styles.hint}>
          {asked > 0 && `${t("dastarqan.asked-total", { amount: `${zecText(asked)} ${currency}` })} `}
          {t("dastarqan.how-it-goes")}
        </p>
        {!!problem && <AlertBanner tone="danger">{problem}</AlertBanner>}
      </div>
    </Modal>
  );
};

export default NewTable;
