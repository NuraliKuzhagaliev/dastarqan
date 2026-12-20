import { who, world } from "./bridge";
import React, { useEffect, useMemo, useSyncExternalStore } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import {
  AddressBookEntryClass,
  InfoClass,
  ServerChainNameEnum,
  TotalBalanceClass,
  ValueTransferClass,
  WalletType,
} from "../../src/components/appstate";
import { Dastarqan } from "../../src/components/dastarqan";
import { Messages } from "../../src/components/messages";
import type { SendManyJsonType } from "../../src/components/send";
import Segmented from "../../src/components/ui/Segmented";
import { SnackbarHost } from "../../src/components/ui/Snackbar";
import { ContextApp, defaultAppState } from "../../src/context/ContextAppState";
import { type Language, StaticI18n, useI18n } from "../../src/i18n/i18n";
import { chooseName } from "../../src/cards/signature";
import routes from "../../src/constants/routes.json";
import { UNKNOWN_MIXNET_VIEW } from "../../src/rpc/components/mixnetPresenter";
import { WORDS } from "./site/words";
import "./wallet.css";
import styles from "./playground.module.css";

const ZATS = 1e8;
const CHAIN = ServerChainNameEnum.testChainName;
const wallet = { id: 1, chain_name: CHAIN, alias: who, uri: "" } as WalletType;
const mixnetView = { ...UNKNOWN_MIXNET_VIEW, statusKey: "mixnet.status.off", sendBlocked: false };
/** Dana has no Zcash Name, so her friends keep her as a contact. */
const contactsIn = (language: Language): AddressBookEntryClass[] =>
  who === "dana" ? [] : [new AddressBookEntryClass(WORDS[language].people.dana, world.wallets.dana.address, CHAIN)];
// Aliya and Bolat have signed with their names before, so the forms start with them.
if (who !== "dana") chooseName(world.wallets[who].address, who);

const toTransfer = (t: Record<string, any>): ValueTransferClass =>
  ({
    type: t.kind,
    txid: t.txid,
    time: t.datetime,
    blockheight: t.blockheight,
    status: t.status,
    confirmations: t.confirmations,
    address: t.recipient_address,
    amount: t.value / ZATS,
    memos: t.memos,
  }) as ValueTransferClass;

const sendTransaction = async (rows: SendManyJsonType[]): Promise<string> =>
  world.send(
    who,
    rows.map(({ address, amount, memo }) => ({ address, amount, memo: memo ?? "" })),
  );

type Tab = "dastarqan" | "messages";

const Screens: React.FC = () => {
  const { t } = useI18n();
  const tab: Tab = useSyncExternalStore(world.subscribe, () => world.screenOf(who));
  // "View in History" after a payment: here the memos are the history.
  const { pathname, key } = useLocation();
  useEffect(() => {
    if (pathname === routes.HISTORY) world.openScreen(who, "messages");
  }, [pathname, key]);
  return (
    <>
      <div className={styles.walletTabs}>
        <Segmented<Tab>
          label="Screen"
          value={tab}
          onChange={(next) => world.openScreen(who, next)}
          options={[
            { value: "dastarqan", label: t("dastarqan.title") },
            { value: "messages", label: t("messages.title") },
          ]}
        />
      </div>
      {tab === "dastarqan" ? (
        <Dastarqan sendTransaction={sendTransaction} followZnsAlias={() => undefined} />
      ) : (
        <Messages />
      )}
    </>
  );
};

/** One person's wallet: the screens of Zingo PC over the simulated network. */
const Wallet: React.FC = () => {
  const language: Language = useSyncExternalStore(world.subscribe, world.language);
  const version = useSyncExternalStore(world.subscribe, world.version);
  useEffect(() => {
    document.documentElement.lang = language; // the font draws some Cyrillic letters by language
  }, [language]);
  const context = useMemo(() => {
    const valueTransfers = world.transfersOf(who).map(toTransfer).reverse();
    const balance = world.balanceOf(who) / ZATS;
    return {
      ...defaultAppState,
      addressBook: contactsIn(language),
      currentWallet: wallet,
      info: Object.assign(new InfoClass(), { chainName: CHAIN, currencyName: "TAZ", latestBlock: world.height() }),
      totalBalance: Object.assign(new TotalBalanceClass(), {
        totalIronwoodBalance: balance,
        confirmedIronwoodBalance: balance,
        totalSpendableBalance: balance,
      }),
      valueTransfers,
      messages: valueTransfers,
      mixnetView,
    };
    // `version` changes with everything the world holds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, language]);
  return (
    <StaticI18n language={language}>
      <MemoryRouter>
        <ContextApp.Provider value={context}>
          <main className={styles.wallet}>
            <Screens />
          </main>
        </ContextApp.Provider>
      </MemoryRouter>
      <SnackbarHost />
    </StaticI18n>
  );
};

export default Wallet;
