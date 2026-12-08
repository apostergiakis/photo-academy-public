import learn from '../learn.module.css'
import styles from './embeds.module.css'

const PANELS = [
  { x: 8, label: 'f16', mm: '16 mm', word: 'wide', box: '0 0 96 64' },
  { x: 112, label: 'f50', mm: '50 mm', word: 'middle', box: '44.64 29.76 30.72 20.48' },
  { x: 216, label: 'f250', mm: '250 mm', word: 'long', box: '56.928 37.952 6.144 4.096' },
] as const

const NS = 'non-scaling-stroke'
const m = styles.strokeMuted

/** The one scene, drawn in each panel; only the nested viewBox (the crop) changes. */
function Scene() {
  return (
    <>
      <rect width={96} height={64} className={styles.fillLine} />
      <path d="M0 40 Q24 30 48 38 T96 36" fill="none" strokeWidth={1.5} vectorEffect={NS} className={m} />
      <line x1={0} y1={44} x2={96} y2={44} strokeWidth={1} vectorEffect={NS} className={m} />
      <rect x={12} y={35} width={12} height={9} fill="none" strokeWidth={1.5} vectorEffect={NS} className={m} />
      <polyline points="11,35 18,30 25,35" fill="none" strokeWidth={1.5} vectorEffect={NS} className={m} />
      <line x1={60} y1={41} x2={60} y2={44} strokeWidth={2} vectorEffect={NS} className={`${styles.strokeAccent} ${styles.round}`} />
      <circle cx={60} cy={39.5} r={1.5} strokeWidth={2} vectorEffect={NS} className={`${styles.fillBg} ${styles.strokeAccent}`} />
    </>
  )
}

/** Diagram: the same scene from one spot at 16, 50 and 250 mm; a longer lens crops to a smaller piece. */
export function FocalLengthView() {
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="focal-length-view">
      <svg
        viewBox="0 0 320 120"
        role="img"
        aria-label="Three frames taken from one spot with the Nikon Z30's two kit lenses. At 16 mm the whole scene fits and a distant tree is tiny. At 50 mm the frame shows a smaller piece of the same scene and the tree is bigger. At 250 mm the tree fills the frame."
      >
        {PANELS.map(({ x, label, box }) => (
          <svg key={label} x={x} y={8} width={96} height={64} viewBox={box} aria-hidden="true">
            <Scene />
          </svg>
        ))}
        {PANELS.map(({ x, label }) => (
          <rect key={label} x={x} y={8} width={96} height={64} fill="none" strokeWidth={1.5} className={styles.strokeFg} />
        ))}
        <rect x={52.64} y={37.76} width={30.72} height={20.48} fill="none" strokeWidth={1} strokeDasharray="4 3" className={styles.strokeFg} />
        <rect x={64.93} y={45.95} width={6.14} height={4.1} fill="none" strokeWidth={1} className={styles.strokeFg} />
        <rect x={150.4} y={33.6} width={19.2} height={12.8} fill="none" strokeWidth={1} strokeDasharray="4 3" className={styles.strokeFg} />
        {PANELS.map(({ x, label, mm, word }) => (
          <g key={label}>
            <text x={x + 48} y={92} className={styles.label}>
              {mm}
            </text>
            <text x={x + 48} y={110} className={styles.word}>
              {word}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <p className={learn.figCaption}>{"Same spot, three focal lengths on the Z30's two kit lenses: a longer lens shows a smaller piece of the scene, so the subject fills more of the frame."}</p>
      </figcaption>
    </figure>
  )
}
