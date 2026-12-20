import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRightIcon, ArrowUpRightIcon, CheckIcon, LoaderIcon, RotateCcwIcon } from "lucide-react";
import { Horn } from "./Cloth";
import Letters from "./Letters";
import LiveTable from "./LiveTable";
import MemoLens from "./MemoLens";
import { ICONS, TASKS, type Task, VIEWS, stepOf } from "./tasks";
import { type Guest, PEOPLE, type Person, useDesks } from "./useDesk";
import { type Language, WORDS } from "./words";
import styles from "./site.module.css";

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
    const flights = world.flights();
    const fresh = flights.slice(counted.current);
    counted.current = flights.length; // fewer than before after a new start
    if (fresh.length === 0) return;
    setNews(new Set(fresh.map(({ to }: { to: string }) => to)));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNews(new Set()), 6000);
  }, [version]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return news;
}

/** How soon after one press of the golden button the next one counts: a double click is one press. */
const PRESS_MS = 600;

/** Everything that a new start forgets. */
const Tour: React.FC<{ language: Language; again: boolean; onStartAgain: () => void }> = ({
  language,
  again,
  onStartAgain,
}) => {
  const w = WORDS[language];
  const desks = useDesks();
  const news = useNews();
  const [task, setTask] = useState<Task>("split");
  const [finished, setFinished] = useState<Task[]>([]);
  const [outageSeen, setOutageSeen] = useState<boolean>(false);
  const [shown, setShown] = useState<Person>("aliya");
  const [busy, setBusy] = useState<boolean>(false);
  const pressed = useRef<number>(0);
  const [failed, setFailed] = useState<boolean>(false);
  const guide = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLOListElement>(null);

  const show = ({ who, screen }: (typeof VIEWS)[Task]) => {
    setShown(who);
    world.openScreen(who, screen);
  };
  const attempt = async (run: () => unknown) => {
    setBusy(true);
    setFailed(false);
    try {
      await run();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const choose = (next: Task) => {
    setTask(next);
    setFailed(false);
    if (!world.isRegistryUp()) world.setRegistry(true); // the other tasks need it
    show(VIEWS[next]);
    guide.current?.focus({ preventScroll: true });
    // On a small screen the list and the task do not fit together.
    if ((guide.current?.getBoundingClientRect().top ?? 0) < 64 || window.innerWidth < 1200)
      guide.current?.scrollIntoView({ block: "start" });
  };
  const payFor = async (who: Guest) => {
    show({ who, screen: "dastarqan" });
    await attempt(() => world.pay(who));
  };

  // On a phone the list is a strip: the task that is open stays in sight.
  useEffect(() => {
    const item = list.current?.children[TASKS.indexOf(task)] as HTMLElement | undefined;
    list.current?.scrollTo({ left: (item?.offsetLeft ?? 0) - 16 });
  }, [task]);

  const step = stepOf(task, desks, w, outageSeen);
  // A task stays done, also when a new dinner follows. Where there is only something to read, it has to be opened.
  const doneNow = TASKS.filter(
    (each) => (each === task || !(each === "eyes" || each === "secret")) && stepOf(each, desks, w, outageSeen).done,
  ).join();
  useEffect(() => {
    if (doneNow) setFinished((before) => [...new Set([...before, ...(doneNow.split(",") as Task[])])]);
  }, [doneNow]);

  const act = async () => {
    if (!step.action) return;
    const { run, view } = step.action;
    if (task === "outage" && !world.isRegistryUp()) setOutageSeen(true);
    await attempt(run);
    if (view) show(view);
  };
  const next = TASKS[TASKS.indexOf(task) + 1];
  const press = () => {
    if (busy || Date.now() - pressed.current < PRESS_MS) return;
    pressed.current = Date.now();
    if (step.action) act();
    else if (next) choose(next);
    else onStartAgain();
  };
  const label =
    step.action?.label ?? (next ? `${w.next}: ${w.tasks[next].title.toLocaleLowerCase(language)}` : w.startAgain);
  const canPress = !!step.action || step.done;

  // The keyboard stays with the task: after a new start, and when the button it was on is gone.
  useEffect(() => {
    if (again) guide.current?.focus({ preventScroll: true });
  }, [again]);
  useEffect(() => {
    if (!canPress && document.activeElement === document.body) guide.current?.focus({ preventScroll: true });
  }, [canPress]);

  const isDone = (each: Task) => finished.includes(each);

  return (
    <div className={styles.desk}>
      <nav className={styles.rail} aria-label={w.whatItDoes}>
        <h2>{w.whatItDoes}</h2>
        <ol ref={list}>
          {TASKS.map((each) => {
            const done = isDone(each);
            const Icon = done ? CheckIcon : ICONS[each];
            return (
              <li key={each}>
                <button
                  type="button"
                  className={styles.task}
                  aria-current={task === each ? "step" : undefined}
                  onClick={() => choose(each)}
                >
                  <span className={`${styles.taskIcon} ${done ? styles.taskDone : ""}`}>
                    <Icon aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{w.tasks[each].title}</strong>
                    {done && <span className={styles.heard}>{w.done}</span>}
                    <small>{w.tasks[each].note}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className={styles.stage} aria-labelledby="task">
        <div className={styles.guide}>
          <h2 id="task" ref={guide} tabIndex={-1}>
            {w.tasks[task].title}
          </h2>
          <p role="status">{step.text}</p>
          <div className={styles.calls}>
            {canPress && (
              <button type="button" className={styles.primary} aria-busy={busy} onClick={press}>
                {label}
                {!step.action && <ArrowRightIcon aria-hidden="true" />}
              </button>
            )}
            {!canPress && (
              <span className={styles.waiting}>
                <LoaderIcon aria-hidden="true" /> {w.onItsWay}
              </span>
            )}
          </div>
          {failed && (
            <p className={styles.notice} role="alert">
              {w.failed}
            </p>
          )}
        </div>
        {task === "eyes" && <MemoLens words={w} />}
        {task === "secret" && <Letters words={w} />}
        {task !== "eyes" && task !== "secret" && <LiveTable words={w} desks={desks} onPay={payFor} />}
      </section>

      <section className={styles.wallet} aria-label={w.wallets}>
        <div className={styles.picker} role="group" aria-label={w.wallets}>
          {PEOPLE.map((who) => (
            <button key={who} type="button" aria-pressed={shown === who} onClick={() => setShown(who)}>
              <strong>{w.people[who]}</strong>
              <small>{w.roles[who]}</small>
              {news.has(who) && <i />}
            </button>
          ))}
        </div>
        {PEOPLE.map((who) => (
          <iframe
            key={who}
            title={`${w.wallet}: ${w.people[who]}`}
            src={`?wallet=${who}`}
            className={`${shown === who ? "" : styles.away} ${news.has(who) ? styles.fresh : ""}`}
          />
        ))}
        <p>{w.walletsNote}</p>
      </section>

      <div className={styles.railFoot}>
        <button type="button" className={styles.again} onClick={onStartAgain}>
          <RotateCcwIcon aria-hidden="true" /> {w.startAgain}
        </button>
        <p className={styles.simulated}>{w.simulated}</p>
      </div>
    </div>
  );
};

const Site: React.FC = () => {
  const language: Language = useSyncExternalStore(world.subscribe, world.language);
  const w = WORDS[language];
  const [round, setRound] = useState<number>(0);
  const startAgain = () => {
    world.reset();
    setRound((before) => before + 1);
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <div className={styles.site}>
      <header className={styles.top}>
        <span className={styles.mark}>
          <Horn className={styles.markHorn} />
          Dastarqan
        </span>
        <a href="#testnet">{w.navTestnet}</a>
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

      <main>
        <div className={styles.pitch}>
          <h1>{w.title}</h1>
          <p>{w.lead}</p>
        </div>

        <Tour key={round} language={language} again={round > 0} onStartAgain={startAgain} />

        <section id="testnet" className={styles.testnet}>
          <h2>{w.testnetTitle}</h2>
          <p>{w.testnetLead}</p>
          <ol>
            {ON_TESTNET.map(([event, txid]) => (
              <li key={txid}>
                <a href={`https://testnet.zecblock.com/tx/${txid}`} target="_blank" rel="noreferrer">
                  <span>{w.testnet[event]}</span>
                  <code>
                    {txid.slice(0, 10)}…{txid.slice(-8)}
                  </code>
                  <ArrowUpRightIcon aria-hidden="true" />
                </a>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className={styles.foot}>
        <Horn className={styles.footHorn} />
        <p>{w.foot}</p>
        <p>{w.credits}</p>
      </footer>
    </div>
  );
};

export default Site;
