import React from "react";
import { useI18n } from "../../i18n/i18n";
import { chooseName, chosenName } from "../../cards/signature";
import type { Desk } from "../../cards/types";
import Select from "../ui/Select";
import styles from "./Dastarqan.module.css";

type Me = Desk["me"];

/** The signature a form starts with: the one this wallet chose last. */
export const firstSignature = (me: Me): string => chosenName(me.address, me.names);

type WritingAsProps = { me: Me; namesKnown: boolean; value: string; onChange: (name: string) => void };

/** Which of the wallet's Zcash Names signs, or its address. */
const WritingAs: React.FC<WritingAsProps> = ({ me, namesKnown, value, onChange }) => {
  const { t } = useI18n();
  if (me.names.length === 0)
    return <p className={styles.hint}>{t(namesKnown ? "dastarqan.no-own-name" : "dastarqan.own-names-unknown")}</p>;
  return (
    <Select
      label={t("dastarqan.writing-as")}
      help={t("dastarqan.writing-as-help")}
      value={value}
      onChange={(e) => {
        chooseName(me.address, e.target.value);
        onChange(e.target.value);
      }}
      options={[
        { value: "", label: t("dastarqan.my-address") },
        ...me.names.map((name) => ({ value: name, label: `${name}.zcash` })),
      ]}
    />
  );
};

export default WritingAs;
