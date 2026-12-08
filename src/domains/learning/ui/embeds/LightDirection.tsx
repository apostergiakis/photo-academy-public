import { useId } from 'react'
import learn from '../learn.module.css'
import styles from './embeds.module.css'

const COLUMNS = [
  { cx: 40, label: 'Front', word: 'behind you' },
  { cx: 120, label: 'Side', word: 'left or right' },
  { cx: 200, label: 'Back', word: 'behind it' },
  { cx: 280, label: 'Overhead', word: 'midday sun' },
] as const

/** Sun glyph: accent core with eight short rays. */
function Sun({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={5} className={styles.fillAccent} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
        const c = Math.cos((a * Math.PI) / 180)
        const s = Math.sin((a * Math.PI) / 180)
        return <line key={a} x1={x + 7 * c} y1={y + 7 * s} x2={x + 10 * c} y2={y + 10 * s} strokeWidth={1.5} className={`${styles.strokeAccent} ${styles.round}`} />
      })}
    </g>
  )
}

/** Diagram: one ball under front, side and back light, with overhead sun set apart; shade is hatching so it reads in both schemes. */
export function LightDirection() {
  // useId characters outside [a-zA-Z0-9-] would break url(#...).
  const id = `hatch-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  const hatch = `url(#${id})`
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="light-direction">
      <svg
        viewBox="0 0 320 120"
        role="img"
        aria-label="A ball lit from three directions, then by overhead sun. Front, light from behind you: evenly lit with few shadows. Side, light from the left: the right half is in shadow. Back, light from behind the ball: the front is dark and the edge glows as a rim. Set apart, overhead midday sun: the lower half is in shadow with a small shadow underneath; this is the light to avoid."
      >
        <defs>
          <pattern id={id} width={4} height={4} patternUnits="userSpaceOnUse">
            <line x1={0} y1={4} x2={4} y2={0} strokeWidth={1} className={`${styles.strokeMuted} ${styles.round}`} />
          </pattern>
        </defs>
        <line x1={240} y1={8} x2={240} y2={112} strokeWidth={1} strokeDasharray="4 3" className={`${styles.strokeMuted} ${styles.round}`} />
        {COLUMNS.map(({ cx, label, word }) => (
          <g key={label}>
            <line x1={cx - 36} y1={60} x2={cx + 36} y2={60} strokeWidth={1} className={styles.strokeMuted} />
            {label === 'Side' && <Sun x={cx - 28} y={44} />}
            {label === 'Back' && <Sun x={cx} y={26} />}
            {label === 'Overhead' && <Sun x={cx} y={10} />}
            {label === 'Side' && <ellipse cx={cx + 20} cy={61} rx={14} ry={3} fill={hatch} />}
            {label === 'Back' && <ellipse cx={cx} cy={64} rx={14} ry={4} fill={hatch} />}
            {label === 'Overhead' && <ellipse cx={cx} cy={61} rx={10} ry={2} fill={hatch} />}
            <circle cx={cx} cy={44} r={16} className={styles.fillBg} />
            {label === 'Side' && <path d={`M${cx} 28 A16 16 0 0 1 ${cx} 60 Z`} fill={hatch} />}
            {label === 'Back' && <circle cx={cx} cy={44} r={16} fill={hatch} />}
            {label === 'Overhead' && <path d={`M${cx - 16} 44 A16 16 0 0 0 ${cx + 16} 44 Z`} fill={hatch} />}
            {label === 'Back' ? (
              <circle cx={cx} cy={44} r={16} fill="none" strokeWidth={2} className={styles.strokeAccent} />
            ) : (
              <circle cx={cx} cy={44} r={16} fill="none" strokeWidth={1.5} className={styles.strokeFg} />
            )}
            <text x={cx} y={92} className={styles.label}>
              {label}
            </text>
            <text x={cx} y={110} className={styles.word}>
              {word}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <p className={learn.figCaption}>Three directions: front is even and flat, side shows shape, back draws a rim. Midday sun overhead drops deep shadows underneath, so avoid it for people.</p>
      </figcaption>
    </figure>
  )
}
