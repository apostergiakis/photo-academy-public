import { openingRadius } from '../../domain/aperture-dof'
import learn from '../learn.module.css'
import styles from './embeds.module.css'

const COLUMNS = [
  { x: 56, f: 2.8, word: 'wide' },
  { x: 160, f: 8, word: 'medium' },
  { x: 264, f: 16, word: 'narrow' },
] as const

/** Diagram: three lens openings, f/2.8, f/8 and f/16, drawn from the shared opening-radius model. */
export function ApertureOpenings() {
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="aperture-openings">
      <svg viewBox="0 0 320 132" role="img" aria-label="Three lens openings side by side: f/2.8 is wide, f/8 is medium, f/16 is narrow.">
        {COLUMNS.map(({ x, f, word }) => (
          <g key={f}>
            <circle cx={x} cy={48} r={36} className={styles.fillFg} />
            <circle cx={x} cy={48} r={openingRadius(f)} strokeWidth={2} className={`${styles.fillBg} ${styles.strokeAccent}`} />
            <text x={x} y={106} className={styles.label}>
              {`f/${f}`}
            </text>
            <text x={x} y={124} className={styles.word}>
              {word}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <p className={learn.figCaption}>A small f-number is a wide opening; a big f-number is a narrow one.</p>
      </figcaption>
    </figure>
  )
}
