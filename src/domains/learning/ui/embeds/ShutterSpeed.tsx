'use client'
import { useId, useState, useSyncExternalStore } from 'react'
import { SHUTTER_STOPS, shutterIndex } from '../../domain/shutter-speed'
import learn from '../learn.module.css'
import styles from './embeds.module.css'

const noSubscribe = () => () => {}

const HINT = {
  steady: 'Hand-held at 50 mm: fast enough to avoid shake.',
  risk: 'Hand-held at 50 mm: slower than about 1/80 s, so your own shake may show. VR helps.',
  brace: 'Hand-held: shake is likely. Brace the camera on a wall, post or table.',
} as const

const POSTS = [40, 120, 200, 280] as const

/** Demo: a slider over nine shutter speeds; a rolling ball smears into a streak as the speed slows. Imports only the pure stop table. */
export function ShutterSpeed({ start }: { start: string }) {
  const [index, setIndex] = useState(() => Math.max(0, shutterIndex(start)))
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false)
  const id = useId()
  const stop = SHUTTER_STOPS[index]
  if (!stop) return null

  return (
    <figure className={learn.figure} data-embed="shutter-speed" aria-label="Shutter speed demo">
      <svg className={styles.scene} viewBox="0 0 320 200" aria-hidden="true" focusable="false">
        <rect width="320" height="200" className={styles.fillLine} />
        <g className={styles.round}>
          <line x1="0" y1="168" x2="320" y2="168" strokeWidth={1} className={styles.strokeMuted} />
          {POSTS.map((x) => (
            <line key={x} x1={x} y1="120" x2={x} y2="168" strokeWidth={1.5} className={styles.strokeMuted} />
          ))}
        </g>
        <rect x="24" y="144" width={24 + stop.streak} height="24" rx="12" strokeWidth={2} className={`${styles.fillBg} ${styles.strokeAccent}`} />
      </svg>
      <div className={styles.controlHead}>
        <label htmlFor={id}>Shutter speed</label>
        <span className={styles.value} aria-hidden="true">
          {stop.label}
        </span>
      </div>
      <input
        type="range"
        id={id}
        className={styles.slider}
        min={0}
        max={SHUTTER_STOPS.length - 1}
        step={1}
        value={index}
        aria-valuetext={stop.label}
        disabled={!ready}
        onChange={(e) => setIndex(e.currentTarget.valueAsNumber)}
      />
      <div className={styles.scale} aria-hidden="true">
        <span aria-hidden="true">{SHUTTER_STOPS[0]?.label}</span>
        <span aria-hidden="true">{SHUTTER_STOPS[SHUTTER_STOPS.length - 1]?.label}</span>
      </div>
      <div className={`${styles.explain} ${styles.explainPair}`} aria-live="polite">
        <p className={learn.figCaption}>{stop.explanation}</p>
        <p className={learn.figCaption} data-shake={stop.shake}>
          {HINT[stop.shake]}
        </p>
      </div>
    </figure>
  )
}
