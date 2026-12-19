import React from "react";
import { PartyPopperIcon } from "lucide-react";
import { useI18n } from "../../i18n/i18n";
import { zecText } from "../../cards/split";
import type { DinnerTable, Seat, SeatState } from "../../cards/types";
import { formatWhen } from "../../utils/dates";
import { useDiscreet } from "../common/useDiscreet";
import { StatusPill, type Tone } from "../ui/Badge";
import { Card } from "../ui/Card";
import ListRow from "../ui/ListRow";
import RoundTable from "./RoundTable";
import { guestLabel } from "./labels";
import styles from "./Dastarqan.module.css";

const TONE: Record<SeatState, Tone> = {
  waiting: "muted",
  short: "warning",
  arriving: "muted",
  paid: "accent",
  over: "accent",
};

type TableCardProps = { table: DinnerTable; contactOf: Map<string, string>; currency: string };

/** One table that this wallet asked for money at: who has paid, who has not. */
const TableCard: React.FC<TableCardProps> = ({ table, contactOf, currency }) => {
  const { t, language } = useI18n();
  const { hide } = useDiscreet();
  const paid = table.seats.filter((s) => s.state === "paid" || s.state === "over").length;
  const collected = (received: number, asked: number): string =>
    t("dastarqan.collected", { received: hide(zecText(received)), asked: hide(`${zecText(asked)} ${currency}`) });
  const seatLine = ({ state, received, arriving, amount }: Seat): string =>
    state === "short" || state === "over"
      ? collected(received + arriving, amount)
      : hide(`${zecText(amount)} ${currency}`);

  return (
    <Card as="article" className={styles.table} aria-label={table.title}>
      <RoundTable table={table} contactOf={contactOf} />
      <div className={styles.tableBody}>
        <div className={styles.tableHead}>
          <h3 className={styles.tableTitle}>{table.title}</h3>
          {paid === table.seats.length ? (
            <StatusPill tone="accent" icon={PartyPopperIcon}>
              {t("dastarqan.everyone-paid")}
            </StatusPill>
          ) : (
            <StatusPill tone="muted">{t("dastarqan.paid-of", { n: paid, all: table.seats.length })}</StatusPill>
          )}
        </div>
        <p className={styles.hint}>
          {formatWhen(table.issuedAt, language, t)} · {collected(table.received, table.asked)}
        </p>
        {table.seats.map((seat) => (
          <ListRow
            key={seat.seat}
            title={guestLabel(seat, contactOf.get(seat.address))}
            subtitle={seatLine(seat)}
            trailing={<StatusPill tone={TONE[seat.state]}>{t(`dastarqan.seat-${seat.state}`)}</StatusPill>}
          />
        ))}
      </div>
    </Card>
  );
};

export default TableCard;
