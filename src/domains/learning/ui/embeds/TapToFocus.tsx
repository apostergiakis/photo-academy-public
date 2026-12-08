import learn from '../learn.module.css'
import styles from './embeds.module.css'

const PANELS = [
  { x: 8, label: 'Tap', word: 'sets focus', lock: false },
  { x: 164, label: 'Lock', word: 'holds focus and exposure', lock: true },
] as const

/** Diagram: a generic phone preview; a tap places the focus square, a lock holds focus and exposure. */
export function TapToFocus() {
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="tap-to-focus">
      <svg
        viewBox="0 0 320 132"
        role="img"
        aria-label="Two phone screens. Left: a tap on a mug places a focus square there. Right: the same square with a lock, so focus and exposure are held."
      >
        {PANELS.map(({ x, label, word, lock }) => (
          <g key={label}>
            <rect x={x} y={8} width={148} height={76} rx={12} strokeWidth={1.5} className={`${styles.fillBg} ${styles.strokeFg}`} />
            <svg x={x + 8} y={14} width={132} height={64} viewBox="0 0 132 64" aria-hidden="true">
              <rect width={132} height={64} className={styles.fillLine} />
              <line x1={0} y1={50} x2={132} y2={50} strokeWidth={1} className={styles.strokeMuted} />
              <rect x={80} y={14} width={40} height={22} fill="none" strokeWidth={1.5} className={styles.strokeMuted} />
              <line x1={80} y1={25} x2={120} y2={25} strokeWidth={1.5} className={styles.strokeMuted} />
              <rect x={40} y={32} width={16} height={18} strokeWidth={1.5} className={`${styles.fillBg} ${styles.strokeFg}`} />
              <path d="M56 36 a5 5 0 0 1 0 10" fill="none" strokeWidth={1.5} className={styles.strokeFg} />
              <rect x={34} y={27} width={28} height={28} fill="none" strokeWidth={2} className={styles.strokeAccent} />
              {lock ? (
                <>
                  <rect x={61} y={6} width={10} height={8} rx={1.5} className={styles.fillAccent} />
                  <path d="M63 6 v-2 a3 3 0 0 1 6 0 v2" fill="none" strokeWidth={1.5} className={styles.strokeAccent} />
                </>
              ) : (
                <circle cx={48} cy={41} r={9} fill="none" strokeWidth={1.5} className={styles.strokeAccent} />
              )}
            </svg>
            <rect x={x + 8} y={14} width={132} height={64} rx={4} fill="none" strokeWidth={1} className={styles.strokeFg} />
            <text x={x + 74} y={104} className={styles.label}>
              {label}
            </text>
            <text x={x + 74} y={122} className={styles.word}>
              {word}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        <p className={learn.figCaption}>Tap a spot to set focus there. Lock to hold focus and exposure; how you lock depends on your phone.</p>
      </figcaption>
    </figure>
  )
}
