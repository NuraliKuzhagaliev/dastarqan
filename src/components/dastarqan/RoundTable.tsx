import React from "react";
import styles from "./Dastarqan.module.css";
import type { DinnerTable, Seat } from "../../cards/types";
import { guestLabel } from "./labels";

const SIZE = 200;
const CENTER = SIZE / 2;
const ORBIT = 78;
const RING = 46;
const LENGTH = 2 * Math.PI * RING;

/** Every address starts alike, so a guest without a name is told by the last letter of theirs, as the list shows it. */
const initial = (seat: Seat, contact?: string): string =>
  guestLabel(seat, contact)
    .at(contact || seat.name ? 0 : -1)!
    .toUpperCase();

type RoundTableProps = { table: DinnerTable; contactOf: Map<string, string> };

/** The table from above: a seat for every guest, lit when its share has arrived. Decoration; the list says it all. */
const RoundTable: React.FC<RoundTableProps> = ({ table, contactOf }) => {
  // Seat by seat, so that one guest who paid too much does not cover for another.
  const covered = table.seats.reduce((sum, { received, amount }) => sum + Math.min(received, amount), 0);
  const share = table.asked > 0 ? covered / table.asked : 0;
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={styles.round} aria-hidden="true">
      <circle cx={CENTER} cy={CENTER} r={RING + 8} className={styles.cloth} />
      <circle cx={CENTER} cy={CENTER} r={RING} className={styles.ringTrack} />
      {share > 0 && (
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING}
          className={styles.ringFill}
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - share)}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
        />
      )}
      <text x={CENTER} y={CENTER + 7} className={styles.roundShare}>
        {Math.floor(share * 100)}%
      </text>
      {table.seats.map((seat, i) => {
        const angle = (2 * Math.PI * i) / table.seats.length - Math.PI / 2;
        const [x, y] = [CENTER + ORBIT * Math.cos(angle), CENTER + ORBIT * Math.sin(angle)];
        return (
          <g key={seat.seat} className={`${styles.chair} ${styles[seat.state]}`}>
            <circle cx={x} cy={y} r={18} />
            <text x={x} y={y + 5}>
              {initial(seat, contactOf.get(seat.address))}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export default RoundTable;
