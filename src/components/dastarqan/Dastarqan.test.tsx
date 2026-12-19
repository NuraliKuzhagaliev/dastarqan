import React from "react";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { render } from "../../test-utils";
import { AddressBookEntryClass, InfoClass, ServerChainNameEnum, WalletType } from "../appstate";
import { ipcRenderer, native } from "../../electronBridge";
import { StaticI18n } from "../../i18n/i18n";
import type { CardRequest, Desk } from "../../cards/types";
import { UNKNOWN_MIXNET_VIEW } from "../../rpc/components/mixnetPresenter";
import { _clearZnsCacheForTests } from "../../utils/zns";
import Dastarqan from "./Dastarqan";

jest.mock("../../electronBridge");

const invoke = ipcRenderer.invoke as jest.Mock;
const BOLAT = `utest1${"b".repeat(120)}`;
const ALIYA = `utest1${"a".repeat(120)}`;
const wallet = { id: 1, chain_name: ServerChainNameEnum.testChainName, uri: "" } as WalletType;
const info = Object.assign(new InfoClass(""), { currencyName: "TAZ" });

const CARD = `Dinner\nzcard1.${"x".repeat(50)}.${"y".repeat(171)}`;

const emptyDesk: Desk = {
  me: { names: ["aliya"], address: ALIYA },
  namesKnown: true,
  complete: true,
  tables: [],
  requests: [],
  messages: [],
  strays: [],
};
const request: CardRequest = {
  key: "k1",
  txid: "tx1",
  time: 1_766_200_000,
  confirmations: 1,
  alone: true,
  text: "Dinner at Navat",
  trust: "verified",
  sender: { name: "aliya", address: ALIYA },
  seats: 3,
  amount: 1_250_000,
  paid: 0,
  settled: false,
};

/** The main process: `desk` for cards:read, `answers` for the rest. */
const mainSays = (desk: Partial<Desk> | { reason: string }, answers: Record<string, unknown> = {}) =>
  invoke.mockImplementation(async (channel: string) =>
    channel === "cards:read"
      ? "reason" in desk
        ? { ok: false, ...desk }
        : { ok: true, ...emptyDesk, ...desk }
      : ({ "cards:names-hold": { ok: true, holds: true }, ...answers } as Record<string, unknown>)[channel],
  );

const sendTransaction = jest.fn();
const show = (overrides = {}) =>
  render(<Dastarqan sendTransaction={sendTransaction} followZnsAlias={jest.fn()} />, {
    contextOverrides: {
      currentWallet: wallet,
      info,
      mixnetView: { ...UNKNOWN_MIXNET_VIEW, sendBlocked: false },
      ...overrides,
    },
  });

beforeEach(() => {
  invoke.mockReset();
  (native.get_spendable_balance_with_address as jest.Mock).mockResolvedValue('{"spendable_balance": 100000000}');
  sendTransaction.mockReset();
  _clearZnsCacheForTests();
  (native.send as jest.Mock).mockReset().mockResolvedValue('{"fee": 15000}');
  (native.clear_proposal as jest.Mock).mockResolvedValue("");
});

describe("Dastarqan", () => {
  it("says what it is for when there is nothing yet", async () => {
    mainSays({});
    show();
    expect(screen.getByTestId("dastarqan-loading")).toBeInTheDocument();
    expect(await screen.findByText("No shared bills yet")).toBeInTheDocument();
  });

  it("says so when cards cannot be read", async () => {
    mainSays({ reason: "no-wallet" });
    show();
    expect(await screen.findByText(/Cards cannot be read yet/)).toBeInTheDocument();
  });

  it("offers to pay a proven request, and opens the wallet's own confirmation", async () => {
    mainSays(
      { requests: [request] },
      {
        "cards:pay-request": {
          ok: true,
          rows: [{ address: ALIYA, name: "aliya", amount: 1_250_000, memo: CARD }],
        },
        "zns:resolve": { ok: true, address: ALIYA },
      },
    );
    show();
    expect(await screen.findByText("Proven: aliya.zcash")).toBeInTheDocument();
    expect(screen.getByText(/Check every letter/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pay" }));
    expect(invoke).toHaveBeenCalledWith("cards:pay-request", "test", { key: "k1" });
    const dialog = await screen.findByRole("dialog", {}, { timeout: 3000 });
    expect(within(dialog).getAllByText(/0\.0125/).length).toBeGreaterThan(0);
    expect(within(dialog).getByText("0.00015 TAZ")).toBeInTheDocument(); // the fee
    expect(within(dialog).getByText("Dinner")).toBeInTheDocument();
    expect(within(dialog).queryByText(/zcard1/)).not.toBeInTheDocument();
    expect(sendTransaction).not.toHaveBeenCalled();
  });

  describe("paying", () => {
    const answers = {
      "cards:pay-request": { ok: true, rows: [{ address: ALIYA, name: "aliya", amount: 1_250_000, memo: CARD }] },
      "zns:resolve": { ok: true, address: ALIYA },
      "spend:authorize": true,
    };
    const pay = async () => fireEvent.click(await screen.findByRole("button", { name: "Pay" }));
    const confirmation = () => screen.findByRole("dialog", {}, { timeout: 3000 });
    const savedAt = (address: string) =>
      Object.assign(new AddressBookEntryClass("Aliya", address, ServerChainNameEnum.testChainName), {
        znsAlias: "aliya.zcash",
      });

    it("reaches a contact whose name has moved, at its new address", async () => {
      mainSays({ requests: [request] }, answers);
      sendTransaction.mockResolvedValue("txid1");
      show({ addressBook: [savedAt(BOLAT)] });
      await pay();
      fireEvent.click(
        within(await confirmation())
          .getAllByRole("button")
          .at(-1)!,
      );
      await waitFor(() => expect(sendTransaction).toHaveBeenCalled());
      expect(sendTransaction.mock.calls[0][0][0].address).toBe(ALIYA);
    });

    it("stops when the name points elsewhere by now", async () => {
      mainSays({ requests: [request] }, { ...answers, "cards:names-hold": { ok: true, holds: false } });
      show();
      await pay();
      expect(await screen.findByText(/This name has moved/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Pay" })).toBeEnabled();
    });

    it("asks the names again after waiting for the mixnet, and once more on confirming", async () => {
      const now = { ...answers, "cards:names-hold": { ok: true, holds: true } };
      mainSays({ requests: [request] }, now);
      show();
      await pay();
      const dialog = await confirmation();
      now["cards:names-hold"] = { ok: true, holds: false };
      mainSays({ requests: [request] }, now);
      fireEvent.click(within(dialog).getAllByRole("button").at(-1)!);
      expect(await screen.findByText(/This name has moved/)).toBeInTheDocument();
      expect(sendTransaction).not.toHaveBeenCalled();
    });

    it("keeps the forms shut while the names are asked again", async () => {
      let answer: (value: unknown) => void = () => undefined;
      mainSays({ requests: [request] }, { ...answers, "cards:names-hold": new Promise((done) => (answer = done)) });
      show();
      await pay();
      await waitFor(
        () => expect(invoke).toHaveBeenCalledWith("cards:names-hold", expect.anything(), expect.anything()),
        {
          timeout: 3000,
        },
      );
      expect(screen.getByRole("button", { name: "Split a bill" })).toBeDisabled();
      await act(async () => answer({ ok: true, holds: true }));
      expect(await confirmation()).toBeInTheDocument();
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
    });

    it("says when there is not enough money", async () => {
      (native.get_spendable_balance_with_address as jest.Mock).mockResolvedValue('{"spendable_balance": 1000}');
      mainSays({ requests: [request] }, answers);
      show();
      await pay();
      expect(await screen.findByText(/spendable/i, {}, { timeout: 4000 })).toBeInTheDocument();
      expect(screen.queryByText(/Calculating/)).not.toBeInTheDocument();
    });

    it("asks for the fee again after a failure", async () => {
      (native.send as jest.Mock).mockRejectedValueOnce(new Error("server is away"));
      mainSays({ requests: [request] }, answers);
      show();
      await pay();
      expect(await screen.findByText(/server is away/, {}, { timeout: 3000 })).toBeInTheDocument();
      await pay();
      expect(await confirmation()).toBeInTheDocument();
      expect(screen.queryByText(/server is away/)).not.toBeInTheDocument();
    });

    it("lets no form open until the confirmation does", async () => {
      mainSays({ requests: [request] }, answers);
      show();
      await pay();
      expect(screen.getByRole("button", { name: "Split a bill" })).toBeDisabled();
      await confirmation();
    });

    it("forgets a message that was cancelled while it was being written", async () => {
      let answer: (value: unknown) => void = () => undefined;
      mainSays({}, { ...answers, "cards:write-message": new Promise((done) => (answer = done)) });
      show();
      fireEvent.click(await screen.findByRole("button", { name: "Signed message" }));
      fireEvent.change(screen.getByLabelText("Guest"), { target: { value: BOLAT } });
      fireEvent.change(screen.getByLabelText("Message"), { target: { value: "hi" } });
      const sign = screen.getByRole("button", { name: "Sign and review" });
      await waitFor(() => expect(sign).toBeEnabled());
      fireEvent.click(sign);
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      await act(async () => answer({ ok: true, rows: [{ address: BOLAT, amount: 0, memo: CARD }] }));
      await act(() => new Promise<void>((done) => setTimeout(done, 700)));
      expect(native.send).not.toHaveBeenCalled();
      expect(screen.queryByText(/Calculating/)).not.toBeInTheDocument();
    });
  });

  it("hides amounts in discreet mode", async () => {
    mainSays({ requests: [request] });
    show({ discreet: true });
    expect(await screen.findByText("Dinner at Navat")).toBeInTheDocument();
    expect(screen.queryByText(/0\.0125/)).not.toBeInTheDocument();
  });

  it.each([
    ["unproven", "Not proven to be aliya.zcash"],
    ["unknown-name", "Not proven to be aliya.zcash"],
    ["broken", "Author not proven"],
  ] as const)("warns about a request that is %s and offers no way to pay it", async (trust, label) => {
    const sender = trust === "broken" ? undefined : { name: "aliya" };
    mainSays({ requests: [{ ...request, trust, sender }] });
    show();
    expect(await screen.findByText(label)).toBeInTheDocument();
    expect(screen.getByText(/Do not pay/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pay" })).not.toBeInTheDocument();
  });

  it("does not call a request false while the registry is silent", async () => {
    mainSays({ namesKnown: false, requests: [{ ...request, trust: "unchecked" }] });
    show();
    expect(await screen.findByText("Not checked yet")).toBeInTheDocument();
    expect(screen.queryByText(/Do not pay/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pay" })).not.toBeInTheDocument();
  });

  it("tells a proven stranger from a proven contact", async () => {
    mainSays({ requests: [{ ...request, sender: { address: ALIYA } }] });
    const { unmount } = show();
    expect(await screen.findByText(/Not in your contacts/)).toBeInTheDocument();
    unmount();
    show({ addressBook: [new AddressBookEntryClass("Aliya from work", ALIYA)] });
    expect(await screen.findByText("Proven: Aliya from work")).toBeInTheDocument();
  });

  it("shows who has paid at a table", async () => {
    const seat = { address: BOLAT, amount: 1000, arriving: 0, payments: [] };
    mainSays({
      tables: [
        {
          id: "t",
          title: "Dinner",
          issuedAt: 1_766_200_000,
          asked: 2000,
          received: 1000,
          seats: [
            { ...seat, seat: 0, name: "bolat", received: 1000, state: "paid" },
            { ...seat, seat: 1, name: "dana", received: 0, state: "waiting" },
          ],
        },
      ],
    });
    show();
    expect(await screen.findByText("1 of 2 paid")).toBeInTheDocument();
    expect(screen.getByText("bolat.zcash")).toBeInTheDocument();
    expect(screen.getByText("Waiting")).toBeInTheDocument();
  });

  it("splits a bill between guests and me, and asks them", async () => {
    mainSays({}, { "cards:new-table": { ok: false, reason: "own-seat" }, "zns:resolve": { ok: true, address: BOLAT } });
    show({ addressBook: [new AddressBookEntryClass("Dana", `utest1${"d".repeat(120)}`)] });
    fireEvent.click(await screen.findByRole("button", { name: "Split a bill" }));
    const ask = () => screen.getByRole("button", { name: /^Ask/ });
    expect(ask()).toBeDisabled();
    fireEvent.change(screen.getByLabelText("What for"), { target: { value: "Dinner" } });
    fireEvent.change(screen.getByLabelText("Whole bill"), { target: { value: "0,03" } });
    const [first, second] = screen.getAllByLabelText("Guest");
    fireEvent.change(first, { target: { value: "bolat" } });
    fireEvent.change(second, { target: { value: `utest1${"d".repeat(120)}` } });
    await waitFor(() => expect(ask()).toBeEnabled(), { timeout: 3000 });
    expect(screen.getAllByText("0.01 TAZ")).toHaveLength(2);
    fireEvent.click(ask());
    expect(invoke).toHaveBeenCalledWith("cards:new-table", "test", {
      title: "Dinner",
      as: "",
      seats: [
        { address: BOLAT, name: "bolat", amount: 1_000_000 },
        { address: `utest1${"d".repeat(120)}`, name: undefined, amount: 1_000_000 },
      ],
    });
    expect(await screen.findByText("That is your own address.")).toBeInTheDocument();
  });

  it("does not seat the same guest twice", async () => {
    mainSays({}, { "zns:resolve": { ok: true, address: BOLAT } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Split a bill" }));
    for (const field of screen.getAllByLabelText("Guest")) fireEvent.change(field, { target: { value: BOLAT } });
    expect(await screen.findByText("This guest is already at the table.")).toBeInTheDocument();
  });

  it("offers nothing to write in a view-only wallet", async () => {
    mainSays({ requests: [request] });
    show({ readOnly: true });
    expect(await screen.findByText("Proven: aliya.zcash")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("speaks Russian", async () => {
    mainSays({});
    render(
      <StaticI18n language="ru">
        <Dastarqan sendTransaction={sendTransaction} followZnsAlias={jest.fn()} />
      </StaticI18n>,
      { contextOverrides: { currentWallet: wallet, info } },
    );
    expect(await screen.findByText("Общих счетов пока нет")).toBeInTheDocument();
  });
});
