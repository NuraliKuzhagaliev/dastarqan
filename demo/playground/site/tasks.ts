import {
  EyeIcon,
  FeatherIcon,
  HandCoinsIcon,
  PlugZapIcon,
  ScanFaceIcon,
  UsersRoundIcon,
  VenetianMaskIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { type Desks, GUESTS, type Guest, type Person } from "./useDesk";
import type { CardSender, Trust } from "../../../src/cards/types";
import type { Words } from "./words";

const world = window.dastarqanWorld;

/** Everything that Dastarqan does, in the order in which it is easiest to follow. */
export const TASKS = ["split", "pay", "caller", "message", "eyes", "secret", "outage"] as const;
export type Task = (typeof TASKS)[number];

export const ICONS: Record<Task, LucideIcon> = {
  split: UsersRoundIcon,
  pay: HandCoinsIcon,
  caller: ScanFaceIcon,
  message: FeatherIcon,
  eyes: EyeIcon,
  secret: VenetianMaskIcon,
  outage: PlugZapIcon,
};

type Screen = "dastarqan" | "messages";
type View = { who: Person; screen: Screen };
/** The wallet in which a task can be followed. */
export const VIEWS: Record<Task, View> = {
  split: { who: "aliya", screen: "dastarqan" },
  pay: { who: "bolat", screen: "dastarqan" },
  caller: { who: "bolat", screen: "dastarqan" },
  message: { who: "bolat", screen: "messages" },
  eyes: { who: "bolat", screen: "messages" },
  secret: { who: "bolat", screen: "messages" },
  outage: { who: "bolat", screen: "dastarqan" },
};

/** The guest who has a proven request and has not paid it. */
export const nextPayer = (desks: Desks): Guest | undefined =>
  GUESTS.find((who) => desks[who]?.requests.some(({ trust, settled }) => trust === "verified" && !settled));

/** Proven to be Aliya by name. Without her name in it, a proof says only that the same address writes again. */
export const isFromAliya = ({ trust, sender }: { trust: Trust; sender?: CardSender }): boolean =>
  trust === "verified" && sender?.name === "aliya";

type Step = {
  /** What happens here, or what has just happened. */
  text: string;
  done: boolean;
  /** The one thing to do now. Without it there is nothing to do but to read or to wait. */
  action?: { label: string; run: () => unknown; view?: View };
};

/** Where a task stands. It is read from the wallets, so it is also right when somebody clicks in them instead. */
export function stepOf(task: Task, desks: Desks, words: Words, outageSeen: boolean): Step {
  const w = words.tasks[task];
  const table = desks.aliya?.tables[0];
  const ask = { label: words.ask, run: world.dinner, view: VIEWS.pay };
  switch (task) {
    case "split":
      return table
        ? { text: table.as === "aliya" ? w.after : words.askedWithoutName, done: true }
        : { text: w.before, done: false, action: ask };
    case "pay": {
      if (!table) return { text: words.nothingToPay, done: false, action: { ...ask, view: undefined } };
      const payer = nextPayer(desks);
      if (payer) {
        const view: View = { who: payer, screen: "dastarqan" };
        return {
          text: w.before,
          done: false,
          action: { label: words.payFor[payer], run: () => world.pay(payer), view },
        };
      }
      if (table.seats.some(({ state }) => state === "arriving")) return { text: words.arriving, done: false };
      const everybody = table.seats.every(({ state }) => state === "paid" || state === "over");
      return { text: everybody ? w.after : words.othersOwe, done: true };
    }
    case "caller":
      return desks.bolat?.requests.some(({ trust }) => trust === "unproven")
        ? { text: w.after, done: true }
        : { text: w.before, done: false, action: { label: words.sendFake, run: world.scam } };
    case "message":
      return desks.bolat?.messages.some(isFromAliya)
        ? { text: w.after, done: true }
        : { text: w.before, done: false, action: { label: words.sendLetter, run: world.message } };
    case "outage":
      if (!world.isRegistryUp())
        return {
          text: words.registryIsOff,
          done: false,
          action: { label: words.turnOn, run: () => world.setRegistry(true) },
        };
      return outageSeen
        ? { text: w.after, done: true }
        : {
            text: w.before,
            done: false,
            action: {
              label: words.turnOff,
              run: async () => {
                if (!nextPayer(desks)) await world.dinner(); // something to doubt
                world.setRegistry(false);
              },
            },
          };
    default:
      return { text: w.before, done: true };
  }
}
