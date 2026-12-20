import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckIcon, ShieldAlertIcon, ShieldCheckIcon, ShieldQuestionIcon } from "lucide-react";
import { zecText } from "../../../src/cards/split";
import type { CardRequest, Desk, SeatState } from "../../../src/cards/types";
import type { Desks, Guest as GuestName, Person } from "./useDesk";
import { Beam, Burst, type Cargo, Ticker, isCalm, wayBetween } from "./motion";
import { Cloth } from "./Cloth";
import { isFromAliya } from "./tasks";
import type { Words } from "./words";
import styles from "./site.module.css";

const world = window.dastarqanWorld;
const FLIGHT_MS = 2400;
const BURST_MS = 2200;

type Somebody = Person | "mallory";
const PLACES: Record<Somebody, [number, number]> = {
  aliya: [320, 66],
  bolat: [92, 452],
  dana: [548, 452],
  mallory: [580, 92],
};
/** Those who have a Zcash Name are called by it. */
const nameOf = (who: Somebody, { people }: Words): string =>
  who === "aliya" || who === "bolat" ? `${who}.zcash` : people[who];

type Flight = { id: string; from: Somebody; to: Somebody; cargo: Cargo };

/** The outputs that were sent a moment ago. */
function useFlights(): Flight[] {
  const version = useSyncExternalStore(world.subscribe, world.version);
  const seen = useRef<Set<string>>(new Set(world.flights().map(({ id }: Flight) => id)));
  const [flying, setFlying] = useState<Flight[]>([]);
  useEffect(() => {
    const fresh: Flight[] = world.flights().filter(({ id }: Flight) => !seen.current.has(id));
    if (fresh.length === 0) return;
    fresh.forEach(({ id }) => seen.current.add(id));
    setFlying((now) => [...now, ...fresh]);
    setTimeout(() => setFlying((now) => now.filter((flight) => !fresh.includes(flight))), FLIGHT_MS);
  }, [version]);
  return flying;
}

const at = (who: Somebody): React.CSSProperties => ({
  left: `${PLACES[who][0] / 6.4}%`,
  top: `${PLACES[who][1] / 6.4}%`,
});

type Asked = CardRequest & { table: string };
type GuestProps = {
  who: GuestName;
  words: Words;
  desk: Desk | null;
  table?: string;
  state?: SeatState;
  onPay: (who: GuestName) => Promise<unknown>;
};

/** A guest at the table. What is said about the request is what this guest's own wallet found out. */
const Guest: React.FC<GuestProps> = ({ who, words: w, desk, table, state, onPay }) => {
  const [paying, setPaying] = useState<boolean>(false);
  const name = useRef<HTMLElement>(null);
  const requests = (desk?.requests ?? []) as Asked[];
  const request = requests.find((each) => each.table === table);
  const unchecked = requests.some(({ trust, settled }) => trust === "unchecked" && !settled);
  const faked = requests.some(({ trust }) => trust === "unproven");
  const paid = state === "paid" || state === "over";
  const pay = async () => {
    setPaying(true);
    await onPay(who);
    setPaying(false);
    name.current?.focus({ preventScroll: true }); // the button is gone
  };
  return (
    <div className={`${styles.seat} ${paid ? styles.seatPaid : ""}`} style={at(who)}>
      <span className={styles.face}>{paid ? <CheckIcon aria-hidden="true" /> : nameOf(who, w)[0].toUpperCase()}</span>
      <strong ref={name} tabIndex={-1}>
        {nameOf(who, w)}
      </strong>
      {faked && (
        <span className={`${styles.chip} ${styles.chipBad}`}>
          <ShieldAlertIcon aria-hidden="true" /> {w.notAliya}
        </span>
      )}
      {request && !request.settled && request.trust === "verified" && (
        <>
          {isFromAliya(request) ? (
            <span className={`${styles.chip} ${styles.chipGood}`}>
              <ShieldCheckIcon aria-hidden="true" /> {w.isAliya}
            </span>
          ) : (
            <span className={styles.chip}>
              <ShieldQuestionIcon aria-hidden="true" /> {w.nameless}
            </span>
          )}
          <button type="button" className={styles.pay} disabled={paying} onClick={pay}>
            {w.pay} {zecText(request.amount - request.paid)}
          </button>
        </>
      )}
      {unchecked && !paid && (
        <span className={styles.chip}>
          <ShieldQuestionIcon aria-hidden="true" /> {w.unchecked}
        </span>
      )}
      {(paid || request?.settled) && <span className={styles.chip}>{paid ? w.paid : w.onItsWay}</span>}
    </div>
  );
};

type LiveTableProps = { words: Words; desks: Desks; onPay: GuestProps["onPay"] };

/** The table of the last dinner, as Aliya's wallet rebuilds it from its own memos. */
const LiveTable: React.FC<LiveTableProps> = ({ words: w, desks: { aliya, bolat, dana }, onPay }) => {
  const flying = useFlights();
  const board = useRef<HTMLDivElement>(null);
  const table = aliya?.tables[0];
  // Seat by seat, so that one guest who paid too much does not cover for another.
  const covered = table?.seats.reduce((sum, { received, amount }) => sum + Math.min(received, amount), 0) ?? 0;
  const share = table ? covered / table.asked : 0;
  const full = share >= 1;
  const sum = table ? w.collected(zecText(covered), zecText(table.asked)) : w.emptyTable;
  const stateOf = (who: GuestName) => table?.seats.find(({ address }) => address === world.wallets[who].address)?.state;

  const [bursting, setBursting] = useState<boolean>(false);
  const celebrated = useRef<string | undefined>(full ? table?.id : undefined); // full before it was looked at
  useEffect(() => {
    if (!full || celebrated.current === table?.id) {
      setBursting(false);
      return;
    }
    celebrated.current = table?.id;
    setBursting(true);
    const timer = setTimeout(() => setBursting(false), BURST_MS);
    return () => clearTimeout(timer);
  }, [full, table?.id]);

  /** The table leans towards the pointer. */
  const lean = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse" || isCalm() || !board.current) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    board.current.style.setProperty("--lean-x", `${(0.5 - (event.clientY - top) / height) * 9}deg`);
    board.current.style.setProperty("--lean-y", `${((event.clientX - left) / width - 0.5) * 9}deg`);
  };
  const straighten = () => {
    board.current?.style.setProperty("--lean-x", "0deg");
    board.current?.style.setProperty("--lean-y", "0deg");
  };

  const wayOf = ({ from, to }: Pick<Flight, "from" | "to">) =>
    wayBetween(
      PLACES[from],
      PLACES[to],
      (PLACES[from][0] + PLACES[to][0] < 640 ? -1 : 1) * (from === "aliya" ? 70 : -70),
    );

  return (
    <div className={styles.scene} onPointerMove={lean} onPointerLeave={straighten}>
      <div ref={board} className={styles.board}>
        <svg viewBox="0 0 640 640" className={styles.drawing} aria-hidden="true">
          <Cloth share={share} />
          {(["bolat", "dana"] as const).map((who) => (
            <path key={who} d={wayOf({ from: "aliya", to: who })} className={styles.way} />
          ))}
          {flying.map(({ id, cargo, ...ends }) => (
            <Beam key={id} cargo={cargo} way={wayOf(ends)} />
          ))}
        </svg>
        <div className={styles.middle}>
          <span className={styles.heard} role="status">
            {sum}
          </span>
          <span className={styles.share} aria-hidden="true">
            <Ticker
              value={share * 100}
              format={(value) => `${full ? Math.round(value) : Math.min(99, Math.round(value))}%`}
            />
          </span>
          <span className={styles.sum} aria-hidden="true">
            {sum}
          </span>
        </div>
        <div className={`${styles.seat} ${styles.host}`} style={at("aliya")}>
          <span className={styles.face}>A</span>
          <strong>{nameOf("aliya", w)}</strong>
        </div>
        <Guest who="bolat" words={w} desk={bolat} table={table?.id} state={stateOf("bolat")} onPay={onPay} />
        <Guest who="dana" words={w} desk={dana} table={table?.id} state={stateOf("dana")} onPay={onPay} />
        <div className={`${styles.seat} ${styles.outsider}`} style={at("mallory")}>
          <span className={styles.face}>{w.people.mallory[0]}</span>
          <strong>{w.people.mallory}</strong>
        </div>
        {bursting && <Burst key={table?.id} />}
      </div>
    </div>
  );
};

export default LiveTable;
