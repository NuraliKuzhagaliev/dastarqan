import React, { useMemo, useState } from "react";
import { EyeOffIcon, ShieldCheckIcon, ShieldQuestionIcon } from "lucide-react";
import { HyperText } from "./motion";
import type { Words } from "./words";
import styles from "./site.module.css";

type Reader = "world" | "bolat" | "dana";
const READERS: Reader[] = ["world", "bolat", "dana"];
const ICONS = { world: EyeOffIcon, bolat: ShieldCheckIcon, dana: ShieldQuestionIcon };

const noise = (length: number): string =>
  [...crypto.getRandomValues(new Uint8Array(Math.ceil(length / 2)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** One real card, seen by three pairs of eyes. */
const MemoLens: React.FC<{ words: Words }> = ({ words: w }) => {
  const [reader, setReader] = useState<Reader>("world");
  const { memo, provenToBolat, bolatCouldWriteIt } = useMemo(() => window.dastarqanWorld.sample(), []);
  const card = memo.indexOf("zcard1");
  // What is on the chain is encrypted to Bolat. These bytes are random and only show how much it says.
  const cipher = useMemo(() => noise(memo.length), [memo]);
  const open = reader !== "world";
  const Icon = ICONS[reader];
  const verdict = {
    world: w.lensWorld,
    bolat: provenToBolat ? w.lensBolat : w.notAliya,
    dana: bolatCouldWriteIt ? w.lensDana : w.lensBolat,
  }[reader];

  return (
    <section className={styles.lens} aria-labelledby="lens">
      <div className={styles.lensWords}>
        <h2 id="lens">{w.lensTitle}</h2>
        <p>{w.lensLead}</p>
        <div className={styles.readers} role="group" aria-label={w.lensTitle}>
          {READERS.map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={reader === each}
              className={styles.reader}
              onClick={() => setReader(each)}
            >
              {w.readers[each]}
            </button>
          ))}
        </div>
      </div>
      <div className={`${styles.paper} ${styles[`paper-${reader}`]}`}>
        <pre className={styles.memo}>
          <HyperText text={open ? memo.slice(0, card) : cipher.slice(0, card)} />
          <small>
            <HyperText text={open ? memo.slice(card) : cipher.slice(card)} ms={1300} />
          </small>
        </pre>
        <p className={styles.verdict} role="status">
          <Icon aria-hidden="true" />
          <span>{verdict}</span>
        </p>
      </div>
    </section>
  );
};

export default MemoLens;
