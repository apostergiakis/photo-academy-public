'use client'
import { useId, useState, useSyncExternalStore } from 'react'
import type { Figure } from '../../domain/content'
import { OVERLAYS, overlayLines, type OverlayKind } from '../../domain/composition-grid'
import { Credit } from '../LessonFigure'
import learn from '../learn.module.css'
import styles from './embeds.module.css'

const noSubscribe = () => () => {}

const OPTIONS: Record<OverlayKind, { name: string; explanation: string }> = {
  off: { name: 'Off', explanation: 'Grid off: look at the photo on its own, then turn a grid on and compare.' },
  thirds: { name: 'Thirds', explanation: 'Rule of thirds: two lines each way make nine equal boxes. Subjects often sit on a line or where two cross.' },
  golden: { name: 'Golden ratio', explanation: 'Golden ratio grid: like thirds, but the lines sit closer to the centre, at about 0.38 and 0.62 of the frame.' },
  diagonals: { name: 'Diagonals', explanation: 'Diagonals: lines from corner to corner. Lines and subjects along them add energy.' },
}

/** Demo: the lesson's photo with a switchable grid over it. `figure` is already matched to the lesson's `figures`; `alt` is its non-empty alt text. */
export function CompositionGrid({ figure, alt, start }: { figure: Figure; alt: string; start: OverlayKind }) {
  const [kind, setKind] = useState(start)
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false)
  const name = useId()
  const lines = overlayLines(kind, figure.width, figure.height)
  const portrait = figure.height > figure.width

  return (
    <figure className={portrait ? `${learn.figure} ${learn.figurePortrait}` : learn.figure} data-embed="composition-grid" aria-label="Composition grid demo">
      <div className={styles.overlayBox}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local file, size known from the figures entry */}
        <img src={figure.src} width={figure.width} height={figure.height} alt={alt} loading="lazy" decoding="async" />
        <svg className={styles.overlay} data-overlay={kind} viewBox={`0 0 ${figure.width} ${figure.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {/* A dark halo under a light line, so the grid reads on bright and dark parts of the photo. */}
          {(['halo', 'gridLine'] as const).map((layer) => (
            <g key={layer} className={styles.round}>
              {lines.map((l) => (
                <line key={`${l.x1}-${l.y1}-${l.x2}-${l.y2}`} {...l} vectorEffect="non-scaling-stroke" className={styles[layer]} />
              ))}
            </g>
          ))}
        </svg>
      </div>
      <fieldset className={styles.choice}>
        <legend>Grid</legend>
        {OVERLAYS.map((o) => (
          <label key={o} className={styles.option}>
            <input type="radio" name={name} value={o} className={styles.srOnly} checked={kind === o} disabled={!ready} onChange={() => setKind(o)} />
            {OPTIONS[o].name}
          </label>
        ))}
      </fieldset>
      <p className={`${learn.figCaption} ${styles.explain}`} aria-live="polite">
        {OPTIONS[kind].explanation}
      </p>
      <figcaption>
        <p className={learn.figCaption}>{figure.caption}</p>
        <Credit figure={figure} />
      </figcaption>
    </figure>
  )
}
