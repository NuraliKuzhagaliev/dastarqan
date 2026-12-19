import React from "react";
import { useI18n } from "../../i18n/i18n";
import { zecText } from "../../cards/split";
import type { CardRequest } from "../../cards/types";
import { formatWhen } from "../../utils/dates";
import { useDiscreet } from "../common/useDiscreet";
import { StatusPill } from "../ui/Badge";
import Button from "../ui/Button";
import { Card } from "../ui/Card";
import TrustBadge from "./TrustBadge";
import styles from "./Dastarqan.module.css";

type RequestCardProps = {
  request: CardRequest;
  contact?: string;
  currency: string;
  canPay: boolean;
  busy: boolean;
  disabled: boolean;
  onPay: () => void;
};

/** One request for money. Only a proven one can be paid from here. */
const RequestCard: React.FC<RequestCardProps> = ({ request, contact, currency, canPay, busy, disabled, onPay }) => {
  const { t, language } = useI18n();
  const { hide } = useDiscreet();
  const { trust, sender } = request;
  const proven = trust === "verified";
  const doubtful = !proven && trust !== "unchecked";
  const stranger = proven && !contact && !request.settled;
  return (
    <Card as="article" className={doubtful ? styles.doubtful : undefined} aria-label={request.text}>
      <div className={styles.request}>
        <div className={styles.requestBody}>
          <TrustBadge trust={trust} sender={sender} contact={contact} />
          <h3 className={styles.tableTitle}>{request.text}</h3>
          <p className={styles.hint}>
            {formatWhen(request.time, language, t)} ·{" "}
            {request.seats === 1 ? t("dastarqan.just-you") : t("dastarqan.among", { n: request.seats })}
          </p>
          {doubtful && <p className={styles.warning}>{t("dastarqan.do-not-pay")}</p>}
          {trust === "unchecked" && <p className={styles.hint}>{t("dastarqan.unchecked-hint")}</p>}
          {stranger && <p className={styles.hint}>{t(`dastarqan.${sender?.name ? "new-name" : "stranger"}-hint`)}</p>}
        </div>
        <div className={styles.requestPay}>
          <span className={`${styles.requestAmount} ${doubtful ? styles.struck : ""}`}>
            {hide(`${zecText(request.amount)} ${currency}`)}
          </span>
          {request.settled && <StatusPill tone="accent">{t("dastarqan.you-paid")}</StatusPill>}
          {!request.settled && proven && canPay && (
            <Button variant="primary" busy={busy} disabled={disabled} onClick={onPay}>
              {request.paid > 0
                ? t("dastarqan.pay-rest", { amount: hide(`${zecText(request.amount - request.paid)} ${currency}`) })
                : t("dastarqan.pay")}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
};

export default RequestCard;
