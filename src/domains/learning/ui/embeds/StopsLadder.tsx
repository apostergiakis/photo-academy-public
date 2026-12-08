import learn from '../learn.module.css'
import styles from './embeds.module.css'

const XS = [144, 240] as const
const BARS = [48, 24] as const
const ROWS = [
  { y: 88, name: 'Aperture', values: ['f/5.6', 'f/8'] },
  { y: 116, name: 'Shutter', values: ['1/250 s', '1/500 s'] },
  { y: 144, name: 'ISO', values: ['ISO 400', 'ISO 200'] },
] as const
const start = `${styles.label} ${styles.labelStart}`

/** Diagram: each step right is one stop less light, the same step in aperture, shutter speed and ISO. */
export function StopsLadder() {
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="stops-ladder">
      <svg
        viewBox="0 0 320 156"
        role="img"
        aria-label="One stop halves the light. Each setting takes one step to the right, one stop darker. Aperture: f/5.6 to f/8. Shutter speed: 1/250 s to 1/500 s. ISO: 400 to 200."
      >
        <text x={16} y={23} className={start}>
          Light
        </text>
        {XS.map((x, i) => (
          <rect key={x} x={x - (BARS[i] ?? 0) / 2} y={12} width={BARS[i]} height={12} className={styles.fillAccent} />
        ))}
        <line x1={168} y1={56} x2={216} y2={56} strokeWidth={1} className={`${styles.strokeMuted} ${styles.round}`} />
        <text x={192} y={48} className={styles.word}>
          one stop
        </text>
        {ROWS.map(({ y, name, values }) => (
          <g key={name}>
            <text x={16} y={y} className={start}>
              {name}
            </text>
            {values.map((v, i) => (
              <text key={v} x={XS[i]} y={y} className={styles.label}>
                {v}
              </text>
            ))}
          </g>
        ))}
      </svg>
      <figcaption>
        <p className={learn.figCaption}>One stop halves the light: f/5.6 to f/8, 1/250 s to 1/500 s, or ISO 400 to ISO 200. Any one of these steps makes the photo one stop darker.</p>
      </figcaption>
    </figure>
  )
}
