import learn from '../learn.module.css'
import styles from './embeds.module.css'

type Shape = 'clipped' | 'high-key' | 'low-key'

const XS = [16, 40, 64, 88, 112, 136, 160, 184, 208, 232, 256, 280, 304]
const COPY: Record<Shape, { heights: number[]; label: string; caption: string }> = {
  clipped: {
    heights: [48, 30, 16, 10, 8, 8, 10, 8, 8, 10, 16, 30, 48],
    label: 'Histogram with shadows on the left, midtones in the middle and highlights on the right. Tall spikes at both edges show clipped shadows and clipped highlights.',
    caption: 'Tones piled against an edge are clipped: pure black on the left, pure white on the right, with the detail gone.',
  },
  'high-key': {
    heights: [0, 0, 2, 4, 6, 10, 16, 28, 46, 66, 76, 56, 12],
    label: 'Histogram of a high-key photo: most tones bunch toward the highlights on the right.',
    caption: 'High-key: the tones bunch to the right. Clipped highlights can be part of the look.',
  },
  'low-key': {
    heights: [12, 56, 76, 66, 46, 28, 16, 10, 6, 4, 2, 0, 0],
    label: 'Histogram of a low-key photo: most tones bunch toward the shadows on the left.',
    caption: 'Low-key: the tones bunch to the left. Clipped shadows can be part of the look.',
  },
}

/** Diagram: a generic brightness histogram, dark tones left to bright right; the shape picks a fixed row of heights. */
export function HistogramReading({ shape }: { shape: Shape }) {
  const { heights, label, caption } = COPY[shape]
  const points = XS.map((x, i) => `${x} ${104 - (heights[i] ?? 0)}`)
  return (
    <figure className={`${learn.figure} ${styles.diagram}`} data-embed="histogram-reading">
      <svg viewBox="0 0 320 132" role="img" aria-label={label}>
        <line x1={112} y1={24} x2={112} y2={104} strokeWidth={1} strokeDasharray="4 3" className={styles.strokeMuted} />
        <line x1={208} y1={24} x2={208} y2={104} strokeWidth={1} strokeDasharray="4 3" className={styles.strokeMuted} />
        <path d={`M16 104 L${points.join(' L')} L304 104 Z`} className={styles.fillMuted} />
        <line x1={16} y1={104} x2={304} y2={104} strokeWidth={1.5} className={styles.strokeFg} />
        {shape === 'clipped' ? (
          <>
            <rect x={16} y={24} width={6} height={80} className={styles.fillAccent} />
            <rect x={298} y={24} width={6} height={80} className={styles.fillAccent} />
            <text x={40} y={16} className={styles.word}>
              clipped
            </text>
            <text x={280} y={16} className={styles.word}>
              clipped
            </text>
          </>
        ) : (
          <polyline points={points.join(' ')} fill="none" strokeWidth={2} className={`${styles.strokeAccent} ${styles.round}`} />
        )}
        <text x={64} y={124} className={styles.word}>
          shadows
        </text>
        <text x={160} y={124} className={styles.word}>
          midtones
        </text>
        <text x={256} y={124} className={styles.word}>
          highlights
        </text>
      </svg>
      <figcaption>
        <p className={learn.figCaption}>{caption}</p>
      </figcaption>
    </figure>
  )
}
