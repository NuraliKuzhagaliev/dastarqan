/** What the main process says about the wallet's cards (public/cardDesk.js). Amounts are in zatoshis. */
export type Trust = "verified" | "unproven" | "unknown-name" | "unchecked" | "broken";

export type CardSender = { name?: string; address?: string };

type Arrived = {
  txid: string;
  time: number;
  confirmations: number;
  alone: boolean;
  text: string;
  trust: Trust;
  sender?: CardSender;
};

export type CardMessage = Arrived;

export type CardRequest = Arrived & {
  key: string;
  seats: number;
  amount: number;
  /** Already sent from this wallet. */
  paid: number;
  settled: boolean;
};

export type SeatState = "waiting" | "short" | "arriving" | "paid" | "over";

export type Seat = {
  seat: number;
  address: string;
  name?: string;
  amount: number;
  received: number;
  /** Seen on the network, not yet in a block. */
  arriving: number;
  payments: { txid: string; amount: number; confirmations: number; time: number }[];
  state: SeatState;
};

export type DinnerTable = {
  id: string;
  title: string;
  issuedAt: number;
  as?: string;
  seats: Seat[];
  asked: number;
  received: number;
};

export type Desk = {
  me: { names: string[]; address: string };
  namesKnown: boolean;
  /** False while there are more cards than one read can judge. The next read goes on. */
  complete: boolean;
  tables: DinnerTable[];
  requests: CardRequest[];
  messages: CardMessage[];
  strays: { txid: string; amount: number; time: number }[];
};

/** One output that the main process prepared: its memo is the finished card. */
export type CardRow = { address: string; name?: string; amount: number; memo: string };
