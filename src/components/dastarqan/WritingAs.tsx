import React from "react";
import { useI18n } from "../../i18n/i18n";
import Select from "../ui/Select";
import styles from "./Dastarqan.module.css";

type WritingAsProps = { names: string[]; value: string; onChange: (name: string) => void };

/** Which of the wallet's Zcash Names signs, or its address. */
const WritingAs: React.FC<WritingAsProps> = ({ names, value, onChange }) => {
  const { t } = useI18n();
  if (names.length === 0) return <p className={styles.hint}>{t("dastarqan.no-own-name")}</p>;
  return (
    <Select
      label={t("dastarqan.writing-as")}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      options={[
        ...names.map((name) => ({ value: name, label: `${name}.zcash` })),
        { value: "", label: t("dastarqan.my-address") },
      ]}
    />
  );
};

export default WritingAs;
