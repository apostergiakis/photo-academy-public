'use client'
import { useId, useState, useSyncExternalStore } from 'react'
import { APERTURE_STOPS, stopIndex } from '../../domain/aperture-dof'
import learn from '../learn.module.css'
import styles from './embeds.module.css'

const noSubscribe = () => () => {}

// Five petals around the flower head at (96, 100), 12 units out, starting at the top.
const PETALS = [
  [96, 88],
  [107.4, 96.3],
  [103, 109.7],
  [89, 109.7],
  [84.6, 96.3],
] as const

const TREES = [
  [208, 130, 22],
  [252, 124, 24],
  [290, 134, 18],
] as const

/** Demo: a slider over the seven stops; background blur, opening glyph and explanation follow the f-number. Imports only the pure stop table. */
export function ApertureDof({ start }: { start: number }) {
  const [index, setIndex] = useState(() => stopIndex(start))
  // Server HTML and the first client render are disabled; a range moved before hydration would snap back.
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false)
  const id = useId()
  // useId characters outside [a-zA-Z0-9-] would break url(#...).
  const filterId = `blur-${id.replace(/[^a-zA-Z0-9-]/g, '')}`
  const stop = APERTURE_STOPS[index]
  if (!stop) return null

  return (
    <figure className={learn.figure} data-embed="aperture-dof" aria-label="Aperture demo">
      <svg className={styles.scene} viewBox="0 0 320 200" aria-hidden="true" focusable="false">
        <defs>
          <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={stop.blur} />
          </filter>
        </defs>
        <rect width="320" height="200" className={styles.fillLine} />
        <g filter={`url(#${filterId})`} className={styles.round}>
          <path d="M0 140 Q80 104 160 126 T320 112" fill="none" strokeWidth={1.5} className={styles.strokeMuted} />
          <line x1="0" y1="168" x2="320" y2="168" strokeWidth={1} className={styles.strokeMuted} />
          {TREES.map(([cx, cy, r]) => (
            <g key={cx}>
              <line x1={cx} y1={cy} x2={cx} y2={168} strokeWidth={1.5} className={styles.strokeMuted} />
              <circle cx={cx} cy={cy} r={r} className={styles.fillMuted} />
            </g>
          ))}
        </g>
        <g strokeWidth={2} fill="none" className={`${styles.round} ${styles.strokeAccent}`}>
          <line x1="96" y1="168" x2="96" y2="106" />
          <path d="M96 152 Q76 150 72 132 Q92 134 96 152" />
          <path d="M96 140 Q116 138 120 120 Q100 122 96 140" />
        </g>
        {PETALS.map(([cx, cy]) => (
          <circle key={cx} cx={cx} cy={cy} r={9} strokeWidth={2} className={`${styles.fillBg} ${styles.strokeAccent}`} />
        ))}
        <circle cx="96" cy="100" r="7" className={styles.fillAccent} />
      </svg>
      <div className={styles.controlHead}>
        <svg className={styles.glyph} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
          <circle cx="32" cy="32" r="28" className={styles.fillFg} />
          <circle cx="32" cy="32" r={stop.radius} strokeWidth={2} className={`${styles.fillBg} ${styles.strokeAccent}`} />
        </svg>
        <label htmlFor={id}>Aperture</label>
        <span className={styles.value} aria-hidden="true">
          {stop.label}
        </span>
      </div>
      <input
        type="range"
        id={id}
        className={styles.slider}
        min={0}
        max={APERTURE_STOPS.length - 1}
        step={1}
        value={index}
        aria-valuetext={stop.label}
        disabled={!ready}
        onChange={(e) => setIndex(e.currentTarget.valueAsNumber)}
      />
      <div className={styles.scale} aria-hidden="true">
        {APERTURE_STOPS.map((s, i) => (
          <span key={s.f} className={i === index ? styles.scaleCurrent : undefined}>
            {s.f}
          </span>
        ))}
      </div>
      <p className={`${learn.figCaption} ${styles.explain}`} aria-live="polite">
        {stop.explanation}
      </p>
    </figure>
  )
}
