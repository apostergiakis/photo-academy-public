import { useId } from 'react'
import learn from '../learn.module.css'
import styles from './embeds.module.css'

const FRAMES = [
  { cx: 56, label: 'Matrix', word: 'wide area' },
  { cx: 160, label: 'Centre-weighted', word: 'favours middle' },
  { cx: 264, label: 'Spot', word: 'small circle' },
] as const

/** Diagram: the part of the frame each metering mode reads; hatching marks the measured area. */
export function MeteringPatterns() {
  // useId characters outside [a-zA-Z0-9-] would break url(#...).
  const id = useId().replace(/[^a-zA-Z0-9-]/g, '')
  const dense = `url(#dense-${id})`
  const sparse = `url(#sparse-${id})`
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="metering-patterns">
      <svg
        viewBox="0 0 320 116"
        role="img"
        aria-label="Three metering modes on a camera frame. Matrix reads a wide area. Centre-weighted favours the middle. Spot reads a small circle on the focus point."
      >
        <defs>
          <pattern id={`dense-${id}`} width={4} height={4} patternUnits="userSpaceOnUse">
            <line x1={0} y1={4} x2={4} y2={0} strokeWidth={1} className={`${styles.strokeMuted} ${styles.round}`} />
          </pattern>
          <pattern id={`sparse-${id}`} width={8} height={8} patternUnits="userSpaceOnUse">
            <line x1={0} y1={8} x2={8} y2={0} strokeWidth={1} className={`${styles.strokeMuted} ${styles.round}`} />
          </pattern>
        </defs>
        {FRAMES.map(({ cx, label, word }) => (
          <g key={label}>
            <rect x={cx - 44} y={8} width={88} height={58} className={styles.fillBg} />
            {label === 'Matrix' && <rect x={cx - 44} y={8} width={88} height={58} fill={dense} />}
            {label === 'Centre-weighted' && (
              <>
                <rect x={cx - 44} y={8} width={88} height={58} fill={sparse} />
                <circle cx={cx} cy={37} r={16} className={styles.fillBg} />
                <circle cx={cx} cy={37} r={16} fill={dense} strokeWidth={2} className={styles.strokeAccent} />
              </>
            )}
            {label === 'Spot' && (
              <>
                <rect x={cx + 10} y={24} width={12} height={12} fill="none" strokeWidth={1.5} className={styles.strokeFg} />
                <circle cx={cx + 16} cy={30} r={3.5} className={styles.fillAccent} />
              </>
            )}
            <rect
              x={cx - 44}
              y={8}
              width={88}
              height={58}
              fill="none"
              strokeWidth={label === 'Matrix' ? 2 : 1.5}
              className={label === 'Matrix' ? styles.strokeAccent : styles.strokeFg}
            />
            <text x={cx} y={88} className={styles.label}>
              {label}
            </text>
            <text x={cx} y={106} className={styles.word}>
              {word}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <p className={learn.figCaption}>Each mode measures a different part of the frame, and every one still aims for a middle grey.</p>
      </figcaption>
    </figure>
  )
}
