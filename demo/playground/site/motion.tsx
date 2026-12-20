// Small moving parts, adapted from Magic UI (MIT, see LICENSE-magicui.txt) to plain CSS and no libraries.
import React, { useEffect, useRef, useState } from "react";
import styles from "./site.module.css";

export const isCalm = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Calls `step` with 0..1 for `ms`, and a last time with 1. Returns what stops it. */
const animate = (ms: number, step: (progress: number) => void): (() => void) => {
  if (isCalm()) {
    step(1);
    return () => undefined;
  }
  const start = performance.now();
  let frame = requestAnimationFrame(function tick(now) {
    const progress = Math.min(1, Math.max(0, now - start) / ms);
    step(progress);
    if (progress < 1) frame = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(frame);
};

/** A number that runs to its new value. */
export const Ticker: React.FC<{ value: number; format: (value: number) => string }> = ({ value, format }) => {
  const [shown, setShown] = useState<number>(value);
  const from = useRef<number>(value);
  useEffect(
    () =>
      animate(900, (progress) => {
        const eased = 1 - (1 - progress) ** 4;
        const now = progress === 1 ? value : from.current + (value - from.current) * eased;
        if (progress === 1) from.current = value;
        setShown(now);
      }),
    [value],
  );
  return <>{format(shown)}</>;
};

const GLYPHS = "0123456789abcdef#%&*+=?/<>";
const glyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

/** Text that is put together out of noise, letter by letter, whenever it changes. */
export const HyperText: React.FC<{ text: string; ms?: number }> = ({ text, ms = 900 }) => {
  const [shown, setShown] = useState<string>(text);
  useEffect(
    () =>
      animate(ms, (progress) =>
        setShown(
          [...text].map((letter, i) => (/\s/.test(letter) || i < progress * text.length ? letter : glyph())).join(""),
        ),
      ),
    [text, ms],
  );
  return (
    <>
      <span aria-hidden="true">{shown}</span>
      <span className={styles.heard}>{text}</span>
    </>
  );
};

type Point = [number, number];

/** The way between two points of the table's drawing, bent away from its middle. */
export const wayBetween = ([x1, y1]: Point, [x2, y2]: Point, bend: number): string => {
  const [mx, my] = [(x1 + x2) / 2, (y1 + y2) / 2];
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  return `M ${x1} ${y1} Q ${mx + ((y2 - y1) / length) * bend} ${my - ((x2 - x1) / length) * bend} ${x2} ${y2}`;
};

export type Cargo = "letter" | "coin" | "fake";

/** Something on its way: a beam of light along the path, with what it carries in front. Drawn inside an svg. */
export const Beam: React.FC<{ way: string; cargo: Cargo }> = ({ way, cargo }) => {
  const ride = useRef<SVGAnimateMotionElement>(null);
  useEffect(() => {
    ride.current?.beginElement();
  }, []);
  if (isCalm()) return <path d={way} className={`${styles.trail} ${styles.still} ${styles[cargo]}`} />;
  return (
    <g className={styles[cargo]}>
      <path d={way} pathLength={1} className={styles.trail} />
      <g className={styles.cargo}>
        {cargo === "coin" ? (
          <>
            <circle r={15} />
            <path d="M -5 -6 H 5 L -5 6 H 5 M 0 -10 V -6 M 0 6 V 10" />
          </>
        ) : (
          <>
            <rect x={-19} y={-13} width={38} height={26} rx={4} />
            <path d="M -19 -10 L 0 4 L 19 -10" />
          </>
        )}
        <animateMotion
          ref={ride}
          path={way}
          dur="1.5s"
          begin="indefinite"
          fill="freeze"
          calcMode="spline"
          keyTimes="0;1"
          keySplines="0.5 0 0.2 1"
        />
      </g>
    </g>
  );
};

/** Pieces of the tablecloth's ornament, thrown once from the middle of the table. */
export const Burst: React.FC = () => {
  if (isCalm()) return null;
  return (
    <div className={styles.burst} aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => {
        const angle = (i / 36) * 2 * Math.PI;
        const reach = 150 + ((i * 53) % 150);
        const to = {
          "--x": `${Math.cos(angle) * reach}px`,
          "--y": `${Math.sin(angle) * reach}px`,
          "--turn": `${((i * 97) % 720) - 360}deg`,
          "--wait": `${(i * 37) % 160}ms`,
        } as React.CSSProperties;
        return <i key={i} style={to} />;
      })}
    </div>
  );
};
