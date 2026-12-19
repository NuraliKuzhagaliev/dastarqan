import React, { useState, useSyncExternalStore } from "react";
import { Badge } from "../../src/components/ui/Badge";
import Button from "../../src/components/ui/Button";
import Segmented from "../../src/components/ui/Segmented";
import { WORDS } from "./words";
import styles from "./playground.module.css";

type Language = keyof typeof WORDS;
type Forged = { memo: string; text: string; passes: boolean; passesForDana: boolean }[];

const PEOPLE = [
  { who: "aliya", label: "aliya.zcash", role: "organiser" },
  { who: "bolat", label: "bolat.zcash", role: "guest" },
  { who: "dana", label: "Dana", role: "contact" },
] as const;

const world = window.dastarqanWorld;

/** Three wallets side by side, and the things that can happen to them. */
const Stage: React.FC = () => {
  const [language, setLanguage] = useState<Language>(navigator.language.startsWith("ru") ? "ru" : "en");
  const [shown, setShown] = useState<string>("aliya");
  const [busy, setBusy] = useState<string>("");
  const [forged, setForged] = useState<Forged | null>(null);
  useSyncExternalStore(world.subscribe, world.version);
  const w = WORDS[language];
  const registryUp = world.isRegistryUp();

  const run = (name: string, action: () => Promise<unknown>) => async () => {
    setBusy(name);
    await action();
    setBusy("");
  };
  const acts = [
    { name: "dinner", label: w.dinner, hint: w.dinnerHint, act: world.dinner },
    { name: "scam", label: w.scam, hint: w.scamHint, act: world.scam },
    {
      name: "registry",
      label: registryUp ? w.offline : w.online,
      hint: w.offlineHint,
      act: async () => world.setRegistry(!registryUp),
    },
    { name: "forge", label: w.forge, hint: w.forgeHint, act: async () => setForged(await world.forge()) },
  ];

  return (
    <div className={styles.stage}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Dastarqan</h1>
          <p className={styles.lead}>{w.lead}</p>
        </div>
        <Segmented<Language>
          label="Language"
          value={language}
          onChange={setLanguage}
          options={[
            { value: "en", label: "English" },
            { value: "ru", label: "Русский" },
          ]}
        />
      </header>
      <p className={styles.simulated}>{w.simulated}</p>

      <div className={styles.acts}>
        {acts.map(({ name, label, hint, act }, i) => (
          <div key={name} className={styles.act}>
            <Button variant={i === 0 ? "primary" : "secondary"} busy={busy === name} onClick={run(name, act)}>
              {label}
            </Button>
            <p>{hint}</p>
          </div>
        ))}
      </div>

      {forged && (
        <section className={styles.forged} aria-live="polite">
          <h2>{w.forgeTitle}</h2>
          <div className={styles.letters}>
            {forged.map(({ memo, text, passes, passesForDana }) => (
              <article key={memo} className={styles.letter}>
                <strong>{text}</strong>
                <code>{memo.slice(memo.indexOf("zcard1"))}</code>
                <span>
                  {w.forBolat}: <Badge tone={passes ? "accent" : "danger"}>{passes ? w.yes : w.no}</Badge>
                </span>
                <span>
                  {w.forDana}: <Badge tone={passesForDana ? "accent" : "muted"}>{passesForDana ? w.yes : w.no}</Badge>
                </span>
              </article>
            ))}
          </div>
          <p>{w.forgeEnd}</p>
        </section>
      )}

      <div className={styles.picker}>
        <Segmented
          label={w.wallets}
          fill
          value={shown}
          onChange={setShown}
          options={PEOPLE.map(({ who, label }) => ({ value: who, label }))}
        />
      </div>
      <div className={styles.phones}>
        {PEOPLE.map(({ who, label, role }) => (
          <section key={who} className={`${styles.phone} ${shown === who ? styles.phoneShown : ""}`}>
            <h2>
              {label} <small>{w[role]}</small>
            </h2>
            <iframe title={label} src={`?wallet=${who}&lang=${language}`} />
          </section>
        ))}
      </div>
    </div>
  );
};

export default Stage;
