import React, { useEffect, useState } from "react";
import type { Words } from "./words";
import styles from "./site.module.css";

type Letter = { memo: string; text: string; passes: boolean; passesForDana: boolean };

/** Two letters "from Aliya to Bolat": hers, and one that Bolat made himself. */
const Letters: React.FC<{ words: Words }> = ({ words: w }) => {
  const [letters, setLetters] = useState<Letter[]>([]);
  useEffect(() => {
    let replaced = false;
    window.dastarqanWorld.forge().then((made: Letter[]) => !replaced && setLetters(made));
    return () => {
      replaced = true;
    };
  }, [w]);
  return (
    <div className={styles.letters}>
      {letters.map(({ memo, text, passes, passesForDana }, i) => (
        <article key={memo} className={styles.sheet}>
          <small>{w.wrote[i]}</small>
          <blockquote>{text}</blockquote>
          <code title={w.proof}>{memo.slice(memo.indexOf("zcard1"))}</code>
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
  );
};

export default Letters;
