import React from "react";
import { BadgeCheckIcon, CircleHelpIcon, ShieldAlertIcon, UserRoundSearchIcon } from "lucide-react";
import { Badge } from "../ui/Badge";
import { useI18n } from "../../i18n/i18n";
import type { CardSender, Trust } from "../../cards/types";
import { guestLabel } from "./labels";

type TrustBadgeProps = { trust: Trust; sender?: CardSender; contact?: string };

/** Who really wrote a card. Green only for a proven author that the reader can recognise. */
const TrustBadge: React.FC<TrustBadgeProps> = ({ trust, sender, contact }) => {
  const { t } = useI18n();
  if (trust === "verified") {
    const known = !!sender?.name || !!contact;
    return known ? (
      <Badge tone="accent" icon={BadgeCheckIcon}>
        {t("dastarqan.verified", { name: guestLabel(sender ?? {}, contact) })}
      </Badge>
    ) : (
      <Badge tone="warning" icon={UserRoundSearchIcon}>
        {t("dastarqan.verified-stranger", { name: guestLabel(sender ?? {}) })}
      </Badge>
    );
  }
  if (trust === "unchecked")
    return (
      <Badge tone="muted" icon={CircleHelpIcon}>
        {t("dastarqan.unchecked")}
      </Badge>
    );
  return (
    <Badge tone="danger" icon={ShieldAlertIcon}>
      {sender?.name ? t("dastarqan.unproven", { name: `${sender.name}.zcash` }) : t("dastarqan.unproven-nobody")}
    </Badge>
  );
};

export default TrustBadge;
