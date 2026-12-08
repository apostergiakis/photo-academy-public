import { useId } from 'react'
import learn from '../learn.module.css'
import styles from './embeds.module.css'

// Taught values, not optics: tree scale and blur per column, plus the background tree's x on the side map.
const COLUMNS = [
  { o: 8, k: 1, blur: 1, word: 'near', mapX: 50 },
  { o: 112, k: 0.75, blur: 2.5, word: 'farther', mapX: 68 },
  { o: 216, k: 0.55, blur: 4.5, word: 'far', mapX: 88 },
] as const
const PETALS = [
  [28, 27],
  [32.8, 30.5],
  [30.9, 36],
  [25.1, 36],
  [23.2, 30.5],
] as const

/** Diagram: same settings and distance; the farther the background, the softer it is, the flower stays sharp. */
export function DistanceAndBlur() {
  // useId characters outside [a-zA-Z0-9-] would break url(#...).
  const base = `blur-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="distance-and-blur">
      <svg
        viewBox="0 0 320 116"
        role="img"
        aria-label="Three views with the same settings and the same distance to a flower. As the background moves from near to farther to far behind it, the flower stays sharp and the background gets softer."
      >
        <defs>
          {COLUMNS.map(({ word, blur }) => (
            <filter key={word} id={`${base}-${word}`} x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation={blur} />
            </filter>
          ))}
        </defs>
        {COLUMNS.map(({ o, k, word, mapX }) => (
          <g key={word}>
            <svg x={o} y={8} width={96} height={64} viewBox="0 0 96 64" aria-hidden="true">
              <rect width={96} height={64} className={styles.fillLine} />
              <g filter={`url(#${base}-${word})`}>
                <path d="M0 34 Q30 24 60 32 T96 28" fill="none" strokeWidth={1.5} className={styles.strokeMuted} />
                <line x1={40} y1={50} x2={96} y2={50} strokeWidth={1} className={styles.strokeMuted} />
                {[58, 72, 86].map((x) => (
                  <g key={x}>
                    <line x1={x} y1={50} x2={x} y2={50 - 8 * k} strokeWidth={1.5} className={styles.strokeMuted} />
                    <circle cx={x} cy={50 - 16 * k} r={8 * k} className={styles.fillMuted} />
                  </g>
                ))}
              </g>
              <line x1={0} y1={54} x2={48} y2={54} strokeWidth={1} className={styles.strokeMuted} />
              <line x1={28} y1={54} x2={28} y2={34} strokeWidth={2} className={`${styles.strokeAccent} ${styles.round}`} />
              {PETALS.map(([cx, cy]) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={3.5} strokeWidth={2} className={`${styles.fillBg} ${styles.strokeAccent}`} />
              ))}
              <circle cx={28} cy={32} r={2.5} className={styles.fillAccent} />
            </svg>
            <rect x={o} y={8} width={96} height={64} fill="none" strokeWidth={1.5} className={styles.strokeFg} />
            <line x1={o + 4} y1={86} x2={o + 92} y2={86} strokeWidth={1} className={styles.strokeMuted} />
            <rect x={o + 4} y={78} width={10} height={8} className={styles.fillFg} />
            <rect x={o + 14} y={80} width={3} height={4} className={styles.fillFg} />
            <circle cx={o + 30} cy={83} r={3} className={styles.fillAccent} />
            <circle cx={o + mapX} cy={77} r={4} className={styles.fillMuted} />
            <line x1={o + mapX} y1={81} x2={o + mapX} y2={86} strokeWidth={1.5} className={styles.strokeMuted} />
            <text x={o + 48} y={108} className={styles.word}>
              {word}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <p className={learn.figCaption}>Same settings, same subject: the farther the background sits behind it, the softer it looks.</p>
      </figcaption>
    </figure>
  )
}
