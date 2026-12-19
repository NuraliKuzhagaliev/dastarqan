import React, { useContext, useMemo, useState } from "react";
import { PenLineIcon, PlusIcon, UsersRoundIcon } from "lucide-react";
import { ContextApp } from "../../context/ContextAppState";
import { ServerChainNameEnum } from "../appstate";
import { addressNames } from "../addressBook/AddressbookImpl";
import { useI18n } from "../../i18n/i18n";
import { zecText } from "../../cards/split";
import { useDiscreet } from "../common/useDiscreet";
import { useCards } from "../../cards/useCards";
import AlertBanner from "../ui/AlertBanner";
import Button from "../ui/Button";
import { Card } from "../ui/Card";
import { EmptyState, Skeleton } from "../ui/EmptyState";
import Screen from "../ui/Screen";
import type { GuestContact } from "./GuestRow";
import NewMessage from "./NewMessage";
import NewTable from "./NewTable";
import RequestCard from "./RequestCard";
import TableCard from "./TableCard";
import { type CardSendProps, useCardSend } from "./useCardSend";
import { useComposer } from "./useComposer";
import styles from "./Dastarqan.module.css";

type Form = "none" | "table" | "message";

/** Shared bills: what friends ask of this wallet, with proof of who asks, and what it asks of them. */
const Dastarqan: React.FC<CardSendProps> = (sendProps) => {
  const { t } = useI18n();
  const { hide } = useDiscreet();
  const { addressBook, currentWallet, info, readOnly } = useContext(ContextApp);
  const chain = currentWallet?.chain_name ?? ServerChainNameEnum.mainChainName;
  const currency = info.currencyName || (chain === ServerChainNameEnum.mainChainName ? "ZEC" : "TAZ");
  const { desk, error } = useCards();
  const send = useCardSend(sendProps);
  const [form, setForm] = useState<Form>("none");
  const [payingKey, setPayingKey] = useState<string>("");
  const { compose, writing, problem, cancel } = useComposer((rows) => {
    setForm("none");
    send.start(rows);
  });

  const contactOf = useMemo(() => addressNames(addressBook), [addressBook]);
  const contacts: GuestContact[] = useMemo(
    () =>
      addressBook
        .filter(
          (e) =>
            !e.own &&
            (e.swapChain ?? "ZEC") === "ZEC" &&
            (e.chain ?? ServerChainNameEnum.mainChainName) === chain &&
            /^u(test)?1/.test(e.address),
        )
        .map(({ label, address, znsAlias }) => ({ label, address, alias: znsAlias || undefined })),
    [addressBook, chain],
  );

  const openForm = (next: Form) => {
    cancel();
    send.cancel();
    setForm(next);
  };
  const pay = (key: string) => {
    send.cancel();
    setPayingKey(key);
    compose("cards:pay-request", { key });
  };

  const closeForm = () => {
    cancel();
    setForm("none");
  };
  /** One payment at a time: a form opened meanwhile would be covered by its confirmation. */
  const sending = (writing && form === "none") || send.busy;

  const actions = !readOnly && desk && (
    <div className={styles.actions}>
      <Button variant="secondary" icon={PenLineIcon} disabled={sending} onClick={() => openForm("message")}>
        {t("dastarqan.new-message")}
      </Button>
      <Button variant="primary" icon={PlusIcon} disabled={sending} onClick={() => openForm("table")}>
        {t("dastarqan.new-table")}
      </Button>
    </div>
  );
  const formProps = {
    chain,
    me: desk?.me ?? { names: [], address: "" },
    contacts,
    busy: writing,
    problem,
    namesKnown: !!desk?.namesKnown,
    onClose: closeForm,
  };
  const strayed = desk?.strays.reduce((sum, { amount }) => sum + amount, 0) ?? 0;
  const trouble = form === "none" ? problem || send.problem : "";

  return (
    <Screen title={t("dastarqan.title")} aside={actions}>
      {!!trouble && <AlertBanner tone="danger">{trouble}</AlertBanner>}
      {send.waitingForMixnet && <AlertBanner tone="info">{t("dastarqan.nym-wait")}</AlertBanner>}
      {send.busy && <AlertBanner tone="info">{t("sendscreen.calculating-fee")}</AlertBanner>}
      {!!desk && !desk.namesKnown && <AlertBanner tone="warning">{t("dastarqan.names-offline")}</AlertBanner>}
      {!desk && !!error && <AlertBanner tone="warning">{t("dastarqan.unreadable")}</AlertBanner>}
      {!desk && !error && (
        <Card>
          <Skeleton height="var(--space-48)" testId="dastarqan-loading" />
        </Card>
      )}
      {!!desk && desk.tables.length === 0 && desk.requests.length === 0 && (
        <Card>
          <EmptyState icon={UsersRoundIcon} title={t("dastarqan.empty-title")}>
            {t("dastarqan.empty-text")}
          </EmptyState>
        </Card>
      )}

      {!!desk?.requests.length && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t("dastarqan.asked-of-you")}</h2>
          {desk.requests.map((request) => (
            <RequestCard
              key={request.key}
              request={request}
              contact={contactOf.get(request.sender?.address ?? "")}
              currency={currency}
              canPay={!readOnly}
              busy={sending && payingKey === request.key}
              disabled={sending}
              onPay={() => pay(request.key)}
            />
          ))}
        </section>
      )}

      {!!desk?.tables.length && (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{t("dastarqan.your-tables")}</h2>
          {desk.tables.map((table) => (
            <TableCard key={table.id} table={table} contactOf={contactOf} currency={currency} />
          ))}
        </section>
      )}

      {strayed > 0 && (
        <AlertBanner tone="warning">
          {t("dastarqan.stray", { amount: hide(`${zecText(strayed)} ${currency}`) })}
        </AlertBanner>
      )}

      {form === "table" && (
        <NewTable {...formProps} currency={currency} onSubmit={(draft) => compose("cards:new-table", draft)} />
      )}
      {form === "message" && <NewMessage {...formProps} onSubmit={(draft) => compose("cards:write-message", draft)} />}
      {send.modal}
    </Screen>
  );
};

export default Dastarqan;
