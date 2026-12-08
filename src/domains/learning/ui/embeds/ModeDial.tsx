import learn from '../learn.module.css'
import styles from './embeds.module.css'

const DIAL = [
  { l: 'P', x: 38, y: 67 },
  { l: 'S', x: 74, y: 67 },
  { l: 'A', x: 74, y: 103 },
  { l: 'M', x: 38, y: 103 },
] as const
const LIST = [
  { l: 'P', y: 44, text: 'camera picks both' },
  { l: 'S', y: 72, text: 'you pick shutter speed' },
  { l: 'A', y: 100, text: 'you pick aperture' },
  { l: 'M', y: 128, text: 'you pick both' },
] as const

/** Diagram: a generic P, S, A, M dial and who picks what; no accent, since no mode is the one to choose. */
export function ModeDial() {
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="mode-dial">
      <svg
        viewBox="0 0 320 136"
        role="img"
        aria-label="Four positions of a camera mode dial: P, S, A and M. P: the camera picks the aperture and the shutter speed. S: you pick the shutter speed. A: you pick the aperture. M: you pick both."
      >
        <circle cx={56} cy={80} r={44} strokeWidth={1.5} className={`${styles.fillBg} ${styles.strokeFg}`} />
        <circle cx={56} cy={80} r={34} fill="none" strokeWidth={1} className={styles.strokeMuted} />
        {DIAL.map(({ l, x, y }) => (
          <text key={l} x={x} y={y} className={styles.label}>
            {l}
          </text>
        ))}
        {LIST.map(({ l, y, text }) => (
          <g key={l}>
            <text x={120} y={y} className={styles.label}>
              {l}
            </text>
            <text x={140} y={y} className={`${styles.word} ${styles.wordStart}`}>
              {text}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <p className={learn.figCaption}>{"Four of the dial's positions; the real dial has more, such as Auto. Each letter splits the job: who picks the aperture, and who picks the shutter speed."}</p>
      </figcaption>
    </figure>
  )
}
