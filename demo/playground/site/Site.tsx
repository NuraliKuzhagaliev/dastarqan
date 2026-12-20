import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRightIcon } from "lucide-react";
import proven from "../../../docs/testnet-proven.png";
import { Horn } from "./Cloth";
import LiveTable from "./LiveTable";
import MemoLens from "./MemoLens";
import { type Language, WORDS } from "./words";
import styles from "./site.module.css";

type Forged = { memo: string; text: string; passes: boolean; passesForDana: boolean }[];
type Scene = "dinner" | "scam" | "forge" | "registry";

const PEOPLE = [
  { who: "aliya", label: "aliya.zcash" },
  { who: "bolat", label: "bolat.zcash" },
  { who: "dana", label: "Dana" },
] as const;

/** The two dinners that README.md describes, on Zcash testnet. */
const ON_TESTNET = [
  ["firstAsked", "1c4c81fdc27f73fc956243b0bc7661f506ae7311c60465d3822ee0794bf6b006"],
  ["bobPaid", "25571ca949fdbdd11e9b1664ffd78b33f1ed74e9852d0c44707f5f2503227cdc"],
  ["carolPaid", "3c2e9a6d63d73fdca1f21ce27e1c918a8d29423b4006be478dd49fdc53059451"],
  ["name", "7a2c9716da811f969b3081c6eee492d2d100110c7a326cf0c170080574e2ab02"],
  ["asked", "1912947991223b49635a90ce9723338cdf7829976f8407a3008e573a0a3bd90c"],
  ["paid", "ccd75a7f199ab38c90408d4b8d30394f12aa5db6d9fb6a08e9fc638e915702e4"],
] as const;

const world = window.dastarqanWorld;

/** Marks the wallets that something has just arrived in. */
function useNews(): Set<string> {
  const version = useSyncExternalStore(world.subscribe, world.version);
  const counted = useRef<number>(world.flights().length);
  const timer = useRef<number>();
  const [news, setNews] = useState<Set<string>>(new Set());
  useEffect(() => {
    const fresh = world.flights().slice(counted.current);
    if (fresh.length === 0) return;
    counted.current += fresh.length;
    setNews(new Set(fresh.map(({ to }: { to: string }) => to)));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNews(new Set()), 6000);
  }, [version]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return news;
}

const Site: React.FC = () => {
  const language: Language = useSyncExternalStore(world.subscribe, world.language);
  const [shown, setShown] = useState<string>("bolat");
  const [scene, setScene] = useState<Scene | "">("");
  const [busy, setBusy] = useState<boolean>(false);
  const [forged, setForged] = useState<Forged | null>(null);
  const [failed, setFailed] = useState<boolean>(false);
  const letters = useRef<HTMLHeadingElement>(null);
  useSyncExternalStore(world.subscribe, world.version);
  const news = useNews();
  const table = useRef<HTMLDivElement>(null);
  const w = WORDS[language];
  const registryUp = world.isRegistryUp();

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!forged) return;
    letters.current?.focus({ preventScroll: true });
    letters.current?.parentElement?.scrollIntoView({ block: "nearest" });
  }, [forged]);

  /** On a small screen the buttons and the table do not fit together. */
  const showTable = () => {
    const { top = 0, bottom = 0 } = table.current?.getBoundingClientRect() ?? {};
    if (top < 0 || bottom > window.innerHeight) table.current?.scrollIntoView({ block: "center" });
  };

  const acts: Record<Scene, () => Promise<unknown>> = {
    dinner: world.dinner,
    scam: world.scam,
    forge: async () => setForged(await world.forge()),
    registry: async () => world.setRegistry(!registryUp),
  };
  const play = (name: Scene) => async () => {
    if (name !== "forge") showTable();
    setBusy(true);
    setFailed(false);
    setScene(name);
    if (name !== "forge") setForged(null);
    try {
      await acts[name]();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const scenes: Scene[] = ["dinner", "scam", "forge", "registry"];

  return (
    <div className={styles.site}>
      <header className={styles.top}>
        <a href="#top" className={styles.mark}>
          <Horn className={styles.markHorn} />
          Dastarqan
        </a>
        <nav aria-label={w.sections}>
          <a href="#card">{w.navCard}</a>
          <a href="#wallets">{w.navWallets}</a>
          <a href="#testnet">{w.navTestnet}</a>
        </nav>
        <div className={styles.languages} role="group" aria-label="Language">
          {(["en", "ru"] as const).map((each) => (
            <button
              key={each}
              type="button"
              lang={each}
              aria-pressed={language === each}
              onClick={() => world.setLanguage(each)}
            >
              {each === "en" ? "English" : "Русский"}
            </button>
          ))}
        </div>
      </header>

      <main id="top">
        <section className={styles.hero}>
          <div className={styles.pitch}>
            <h1>{w.title}</h1>
            <p className={styles.lead}>{w.lead}</p>
            <div className={styles.calls}>
              <button type="button" className={styles.primary} disabled={busy} onClick={play("dinner")}>
                {w.start}
              </button>
              <a href="#wallets" className={styles.secondary}>
                {w.openWallets}
              </a>
            </div>
            <p className={styles.simulated}>{w.simulated}</p>
          </div>
          <div ref={table}>
            <LiveTable words={w} />
          </div>
        </section>

        <section className={styles.scenes} aria-label={w.scenes}>
          {scenes.map((name) => {
            const words = name === "registry" && !registryUp ? w.registryBack : w[name];
            return (
              <button
                key={name}
                type="button"
                disabled={busy}
                aria-pressed={scene === name}
                className={styles.act}
                onClick={play(name)}
              >
                <strong>{words.title}</strong>
                <span>{words.hint}</span>
              </button>
            );
          })}
        </section>

        {forged && (
          <section className={styles.forged}>
            <h2 ref={letters} tabIndex={-1}>
              {w.forgeTitle}
            </h2>
            <div className={styles.letters}>
              {forged.map(({ memo, text, passes, passesForDana }) => (
                <article key={memo} className={styles.sheet}>
                  <blockquote>{text}</blockquote>
                  <code>{memo.slice(memo.indexOf("zcard1"))}</code>
                  <dl>
                    <div>
                      <dt>{w.forBolat}</dt>
                      <dd className={passes ? styles.yes : ""}>{passes ? w.yes : w.no}</dd>
                    </div>
                    <div>
                      <dt>{w.forDana}</dt>
                      <dd className={passesForDana ? styles.yes : ""}>{passesForDana ? w.yes : w.no}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
            <p>{w.forgeEnd}</p>
          </section>
        )}

        <div id="card" className={styles.anchor}>
          <MemoLens words={w} />
        </div>

        <section id="wallets" className={`${styles.anchor} ${styles.wallets}`}>
          <h2>{w.walletsTitle}</h2>
          <p>{w.walletsLead}</p>
          <div className={styles.picker} role="group" aria-label={w.navWallets}>
            {PEOPLE.map(({ who, label }) => (
              <button key={who} type="button" aria-pressed={shown === who} onClick={() => setShown(who)}>
                {label}
                {news.has(who) && <i />}
              </button>
            ))}
          </div>
          <div className={styles.frames}>
            {PEOPLE.map(({ who, label }) => (
              <section
                key={who}
                className={`${styles.frame} ${shown === who ? styles.frameShown : ""} ${news.has(who) ? styles.frameNews : ""}`}
              >
                <h3>
                  {label} <small>{w.roles[who]}</small>
                </h3>
                <iframe title={label} src={`?wallet=${who}`} />
              </section>
            ))}
          </div>
        </section>

        <section id="testnet" className={`${styles.anchor} ${styles.testnet}`}>
          <div>
            <h2>{w.testnetTitle}</h2>
            <p>{w.testnetLead}</p>
            <ol>
              {ON_TESTNET.map(([step, txid]) => (
                <li key={txid}>
                  <a href={`https://testnet.zecblock.com/tx/${txid}`} target="_blank" rel="noreferrer">
                    <span>{w.testnet[step]}</span>
                    <code>
                      {txid.slice(0, 10)}…{txid.slice(-8)}
                    </code>
                    <ArrowUpRightIcon aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ol>
          </div>
          <img src={proven} alt={w.testnetImage} width={2004} height={957} loading="lazy" />
        </section>
      </main>

      {failed && (
        <div className={styles.notice} role="alert">
          <span>{registryUp ? w.failed : w.noRegistry}</span>
          {!registryUp && (
            <button type="button" onClick={play("registry")}>
              {w.registryBack.title}
            </button>
          )}
        </div>
      )}

      <footer className={styles.foot}>
        <Horn className={styles.footHorn} />
        <p>{w.foot}</p>
        <p>{w.credits}</p>
      </footer>
    </div>
  );
};

export default Site;
