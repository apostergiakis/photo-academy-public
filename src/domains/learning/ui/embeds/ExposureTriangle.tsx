'use client'
import { useId, useState, useSyncExternalStore } from 'react'
import { APERTURES, ISOS, REFERENCE, SHUTTERS, exposureOffset, markerX, meterSentence, moveSetting, noteSentence, type Choice, type ExposureState, type Note, type Setting } from '../../domain/exposure-triangle'
import learn from '../learn.module.css'
import styles from './embeds.module.css'

const noSubscribe = () => () => {}

const CONTROLS = [
  { setting: 'aperture', name: 'Aperture', key: 'a', list: APERTURES },
  { setting: 'shutter', name: 'Shutter speed', key: 's', list: SHUTTERS },
  { setting: 'iso', name: 'ISO', key: 'i', list: ISOS },
] as const satisfies readonly { setting: Setting; name: string; key: keyof ExposureState; list: readonly Choice[] }[]

const BALANCE = [{ setting: 'none', name: 'Nothing' }, ...CONTROLS] as const
const TICKS = [-3, -2, -1, 0, 1, 2, 3] as const
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Demo: three sliders over aperture, shutter speed and ISO, a meter that shows stops over or under, and an optional partner that keeps the brightness. Imports only the pure model. */
export function ExposureTriangle({ balance: start }: { balance: 'none' | Setting }) {
  const [state, setState] = useState<ExposureState>(REFERENCE)
  const [balance, setBalance] = useState(start)
  const [note, setNote] = useState<Note | null>(null)
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false)
  const id = useId()
  const offset = exposureOffset(state)

  return (
    <figure className={learn.figure} data-embed="exposure-triangle" aria-label="Exposure triangle demo">
      <p className={learn.figCaption}>Correct for this scene: f/8, 1/125 s, ISO 400.</p>
      <svg className={styles.meter} viewBox="0 0 320 44" aria-hidden="true" focusable="false">
        <g className={styles.round}>
          <line x1="40" y1="16" x2="280" y2="16" strokeWidth={1.5} className={styles.strokeMuted} />
          {TICKS.map((t) => (
            <line key={t} x1={160 + 40 * t} y1={t === 0 ? 4 : 10} x2={160 + 40 * t} y2={t === 0 ? 28 : 22} strokeWidth={t === 0 ? 1.5 : 1} className={t === 0 ? styles.strokeFg : styles.strokeMuted} />
          ))}
        </g>
        {TICKS.map((t) => (
          <text key={t} x={160 + 40 * t} y="40" className={t === 0 ? styles.label : styles.word}>
            {t > 0 ? `+${t}` : t < 0 ? `−${-t}` : '0'}
          </text>
        ))}
        <circle cx={markerX(offset)} cy="16" r="7" strokeWidth={2} className={`${styles.fillAccent} ${styles.strokeBg}`} />
      </svg>
      <p className={`${learn.figCaption} ${styles.explain}`} aria-live="polite" data-offset={offset}>
        {[note && noteSentence(note), meterSentence(offset)].filter(Boolean).join(' ')}
      </p>
      <fieldset className={styles.choice} aria-describedby={`${id}-hint`}>
        <legend>Balance with</legend>
        {BALANCE.map((b) => (
          <label key={b.setting} className={styles.option}>
            <input type="radio" name={id} value={b.setting} className={styles.srOnly} checked={balance === b.setting} disabled={!ready} onChange={() => setBalance(b.setting)} />
            {b.name}
          </label>
        ))}
      </fieldset>
      <p id={`${id}-hint`} className={`${learn.figCaption} ${styles.muted}`}>
        Pick a setting to move the opposite way, so the brightness stays the same.
      </p>
      {CONTROLS.map((c) => {
        const index = state[c.key]
        const pick = c.list[index]
        if (!pick) return null
        return (
          <div key={c.setting} className={styles.control}>
            <div className={styles.controlHead}>
              <label htmlFor={`${id}-${c.setting}`}>{c.name}</label>
              <span className={styles.value} aria-hidden="true">
                {pick.label}
              </span>
            </div>
            <input
              type="range"
              id={`${id}-${c.setting}`}
              className={styles.slider}
              min={0}
              max={c.list.length - 1}
              step={1}
              value={index}
              aria-valuetext={`${pick.label}, ${pick.effect}`}
              disabled={!ready}
              onChange={(e) => {
                const r = moveSetting(state, c.setting, e.currentTarget.valueAsNumber, balance)
                setState(r.state)
                setNote(r.note)
              }}
            />
            <p className={styles.effect} aria-hidden="true">
              {upper(pick.effect)}
            </p>
          </div>
        )
      })}
      <button
        type="button"
        className={styles.reset}
        disabled={!ready}
        onClick={() => {
          setState(REFERENCE)
          setNote(null)
        }}
      >
        Reset to f/8, 1/125 s, ISO 400
      </button>
    </figure>
  )
}
