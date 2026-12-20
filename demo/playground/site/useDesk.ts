import { useEffect, useState, useSyncExternalStore } from "react";
import type { Desk } from "../../../src/cards/types";

const world = window.dastarqanWorld;

export type Person = "aliya" | "bolat" | "dana";
export const PEOPLE: Person[] = ["aliya", "bolat", "dana"];
export type Guest = Exclude<Person, "aliya">;
export const GUESTS: Guest[] = ["bolat", "dana"];
export type Desks = Record<Person, Desk | null>;

/** What every wallet knows, read by the code of Zingo PC, and read again whenever the simulated network moves. */
export function useDesks(): Desks {
  const version = useSyncExternalStore(world.subscribe, world.version);
  const [desks, setDesks] = useState<Desks>({ aliya: null, bolat: null, dana: null });
  useEffect(() => {
    let replaced = false;
    Promise.all(PEOPLE.map((who) => world.invoke(who, "cards:read", "test"))).then((answers) => {
      if (replaced) return;
      setDesks(
        (now) =>
          Object.fromEntries(PEOPLE.map((who, i) => [who, answers[i].ok ? answers[i] : now[who]])) as unknown as Desks,
      );
    });
    return () => {
      replaced = true;
    };
  }, [version]);
  return desks;
}
