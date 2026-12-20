import React from "react";
import styles from "./site.module.css";

/** "Qoshqar muiz", the ram's horn of Kazakh felt and carpets. Its foot is at 0,0 and it grows upwards. */
const HORN =
  "M 0 0 V -11 M 0 -11 C 0 -24 -7 -31 -15 -31 C -23 -31 -26 -21 -19 -18 C -14 -16 -11 -22 -15 -24 " +
  "M 0 -11 C 0 -24 7 -31 15 -31 C 23 -31 26 -21 19 -18 C 14 -16 11 -22 15 -24 M -7 0 H 7 M 0 -17 L 3 -21 L 0 -25 L -3 -21 Z";

export const Horn: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="-27 -35 54 39" className={className} aria-hidden="true">
    <path d={HORN} />
  </svg>
);

const around = (count: number) => Array.from({ length: count }, (_, i) => (i * 360) / count);

/** The table from above, 640 by 640: a cloth with its ornament, and a ring that closes as the money comes in. */
export const Cloth: React.FC<{ share: number }> = ({ share }) => (
  <g>
    <defs>
      <radialGradient id="cloth">
        <stop offset="0" stopColor="#5a1624" />
        <stop offset="0.7" stopColor="#3d0d18" />
        <stop offset="1" stopColor="#2a0910" />
      </radialGradient>
      <radialGradient id="lamp">
        <stop offset="0" stopColor="#f4b728" stopOpacity="0.2" />
        <stop offset="1" stopColor="#f4b728" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx={320} cy={320} r={318} fill="url(#lamp)" />
    <circle cx={320} cy={320} r={204} className={styles.rim} />
    <circle cx={320} cy={320} r={186} fill="url(#cloth)" />
    <g className={styles.ornament}>
      {around(20).map((angle) => (
        <path key={angle} d={HORN} transform={`rotate(${angle} 320 320) translate(320 174)`} />
      ))}
      <circle cx={320} cy={320} r={180} />
      <circle cx={320} cy={320} r={138} />
      {around(60).map((angle) => (
        <path key={angle} d="M 0 0 L 3 4 L 0 8 L -3 4 Z" transform={`rotate(${angle} 320 320) translate(320 187)`} />
      ))}
    </g>
    <circle cx={320} cy={320} r={195} className={styles.track} />
    <circle
      cx={320}
      cy={320}
      r={195}
      pathLength={1}
      className={styles.progress}
      style={{ strokeDashoffset: 1 - share }}
      transform="rotate(-90 320 320)"
    />
  </g>
);
