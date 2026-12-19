import React, { useState } from "react";
import { ServerChainNameEnum } from "../appstate";
import { useI18n } from "../../i18n/i18n";
import { messageBytesLeft } from "../../cards/limits";
import AlertBanner from "../ui/AlertBanner";
import Button from "../ui/Button";
import { Modal } from "../ui/Modal";
import { TextArea } from "../ui/TextField";
import GuestRow, { Guest, GuestContact, newGuest } from "./GuestRow";
import WritingAs, { firstSignature } from "./WritingAs";
import type { Desk } from "../../cards/types";
import styles from "./Dastarqan.module.css";

export type MessageDraft = { address: string; as: string; text: string };

type NewMessageProps = {
  chain: ServerChainNameEnum;
  me: Desk["me"];
  namesKnown: boolean;
  contacts: GuestContact[];
  busy: boolean;
  problem: string;
  onSubmit: (draft: MessageDraft) => void;
  onClose: () => void;
};

/** A private memo that proves who wrote it, to the one who reads it and to nobody else. */
const NewMessage: React.FC<NewMessageProps> = ({
  chain,
  me,
  namesKnown,
  contacts,
  busy,
  problem,
  onSubmit,
  onClose,
}) => {
  const { t } = useI18n();
  const [to, setTo] = useState<Guest>(newGuest(1));
  const [picked, setPicked] = useState<string | null>(null);
  const as = picked ?? firstSignature(me);
  const [text, setText] = useState<string>("");
  const left = messageBytesLeft(text, as);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("dastarqan.new-message")}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            busy={busy}
            disabled={!to.address || !text.trim() || left < 0}
            onClick={() => onSubmit({ address: to.address, as, text: text.trim() })}
          >
            {t("dastarqan.sign-and-send")}
          </Button>
        </>
      }
    >
      <div className={styles.form}>
        <datalist id="dastarqan-contacts">
          {contacts.map((c) => (
            <option key={c.address} value={c.label} />
          ))}
        </datalist>
        <GuestRow guest={to} chain={chain} contacts={contacts} onChange={setTo} />
        <WritingAs me={me} namesKnown={namesKnown} value={as} onChange={setPicked} />
        <TextArea
          label={t("dastarqan.message")}
          rows={4}
          value={text}
          tone={left < 0 ? "invalid" : "neutral"}
          help={t("dastarqan.bytes-left", { n: left })}
          onChange={(e) => setText(e.target.value.replace(/\t/g, " "))}
        />
        <p className={styles.hint}>{t("dastarqan.deniable")}</p>
        {!!problem && <AlertBanner tone="danger">{problem}</AlertBanner>}
      </div>
    </Modal>
  );
};

export default NewMessage;
