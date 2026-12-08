'use client'

import { useEffect, useId, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { AlertCircle, Globe, LocateFixed, X } from 'lucide-react'
import { resolveZone, zoneCoords, zoneOptions } from '@/domains/identity/client'
import type { HomeZoneState } from '@/domains/identity'
import { alertFor, canSave, cardReducer, initialCardState, resolvePosition, statusFor, SUN_COPY, sunView } from '../domain/golden-hour-model'
import { readExactLocation } from '../domain/location'
import styles from './spin.module.css'

type Props = {
  homeZone: string | null
  saveHomeZone: (zone: string) => Promise<HomeZoneState>
  clearHomeZone: () => Promise<HomeZoneState>
}

const noSubscribe = () => () => {}

/**
 * Golden and blue hour for today. All maths runs in the browser; the only network calls are the Save and Clear actions
 * the learner taps. Device coordinates are rounded in readExactLocation and live in state only.
 */
export function GoldenHourCard({ homeZone, saveHomeZone, clearHomeZone }: Props) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false) // the server cannot know the browser zone or time
  const headingId = useId()
  const panelId = useId()
  const selectId = useId()
  const homeId = useId()
  const [state, dispatch] = useReducer(cardReducer, homeZone, (h) => ({ ...initialCardState, saved: resolveZone(h) }))
  const { saved, session, exact, panel, pending, notice, alert, alertOp, note } = state
  const [now, setNow] = useState(() => new Date())
  const changeButton = useRef<HTMLButtonElement>(null)
  const select = useRef<HTMLSelectElement>(null)

  useEffect(() => {
    const tick = () => setNow(new Date())
    const onVisible = () => document.visibilityState === 'visible' && tick()
    const id = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (!hydrated) {
    return (
      <section className={styles.sun} aria-labelledby={headingId}>
        <h2 id={headingId}>{SUN_COPY.title}</h2>
        <div className={styles.sunSkeleton} aria-hidden="true">
          <span className={styles.sunBarNext} />
          <span className={styles.sunBarRows}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={styles.sunBarRow} />
            ))}
          </span>
          <span className={styles.sunBarChips} />
        </div>
      </section>
    )
  }

  const browser = Intl.DateTimeFormat().resolvedOptions().timeZone
  const position = resolvePosition({ exact, session, saved, browser }, zoneCoords)
  const view = sunView(position, now)
  const known = position.kind !== 'none'
  const selected = known ? position.zone : null
  const open = panel ?? !known
  const canLocate = known && 'geolocation' in navigator
  const busy = pending !== null
  const saveDisabled = busy || !canSave(selected, saved)
  const isHome = !busy && selected !== null && selected === saved
  const status = notice ? SUN_COPY.notice[notice] : note ? statusFor(note, position) : ''
  const approxTail = view.approx && view.next?.endsWith(SUN_COPY.approx)

  async function onExact() {
    if (busy) return
    const requestId = state.requestId + 1
    dispatch({ type: 'exactRequested' })
    dispatch({ type: 'exactResult', requestId, result: await readExactLocation(navigator.geolocation) })
  }

  async function onSave() {
    if (saveDisabled || !selected) return
    if (!navigator.onLine) return dispatch({ type: 'saveFailed', requestId: state.requestId, online: false })
    const requestId = state.requestId + 1
    dispatch({ type: 'saveStarted' })
    try {
      const res = await saveHomeZone(selected)
      dispatch(res.status === 'saved' ? { type: 'saveDone', requestId, zone: res.zone } : { type: 'saveFailed', requestId, online: true })
    } catch {
      dispatch({ type: 'saveFailed', requestId, online: navigator.onLine })
    }
  }

  async function onClear() {
    if (busy) return
    if (!navigator.onLine) return dispatch({ type: 'clearFailed', requestId: state.requestId, online: false })
    const requestId = state.requestId + 1
    dispatch({ type: 'clearStarted' })
    try {
      const res = await clearHomeZone()
      dispatch(res.status === 'cleared' ? { type: 'clearDone', requestId } : { type: 'clearFailed', requestId, online: true })
      if (res.status === 'cleared') select.current?.focus() // the Clear button is gone now
    } catch {
      dispatch({ type: 'clearFailed', requestId, online: navigator.onLine })
    }
  }

  function closePanel() {
    dispatch({ type: 'panelToggled', open: false })
    changeButton.current?.focus()
  }

  const groups = (['Morning', 'Evening'] as const).map((g) => [g, view.rows.filter((r) => r.group === g)] as const)

  return (
    <section className={styles.sun} aria-labelledby={headingId} aria-busy={pending === 'locating' || undefined}>
      <h2 id={headingId}>{SUN_COPY.title}</h2>
      <p className={styles.sunNext}>
        {approxTail ? view.next?.slice(0, -SUN_COPY.approx.length) : view.next}
        {approxTail && <span className={styles.sunApprox}>{SUN_COPY.approx}</span>}
      </p>
      {view.rows.length > 0 && (
        <div className={styles.sunWindows}>
          {groups.map(([group, rows]) => (
            <div key={group}>
              <h3>{group}</h3>
              <dl className={styles.sunList}>
                {rows.map((r) => (
                  <div key={r.name} className={styles.sunRow}>
                    <dt>{r.name}</dt>
                    <dd>{r.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      )}
      {view.polar && <p className={styles.sunPolar}>{view.polar}</p>}
      {view.position && <p className={styles.sunPosition}>{view.position}</p>}

      <div className={styles.controls}>
        {canLocate && (
          <button
            type="button"
            className={styles.chip}
            aria-disabled={pending === 'locating' || undefined}
            onClick={exact ? () => dispatch({ type: 'exactStopped' }) : onExact}
          >
            <LocateFixed aria-hidden="true" size={16} strokeWidth={1.75} />
            {pending === 'locating' ? SUN_COPY.locating : exact ? SUN_COPY.stopExact : SUN_COPY.exact}
          </button>
        )}
        <button
          type="button"
          ref={changeButton}
          className={styles.chip}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => dispatch({ type: 'panelToggled', open: !open })}
        >
          <Globe aria-hidden="true" size={16} strokeWidth={1.75} />
          {SUN_COPY.changeZone}
        </button>
      </div>

      {open && (
        <div id={panelId} className={`${styles.picker} ${styles.sunPanel}`} onKeyDown={(e) => e.key === 'Escape' && closePanel()}>
          <label htmlFor={selectId}>{SUN_COPY.zoneLabel}</label>
          <select id={selectId} ref={select} className={styles.sunSelect} value={selected ?? ''} onChange={(e) => dispatch({ type: 'zonePicked', zone: e.target.value })}>
            {!known && (
              <option value="" disabled>
                {SUN_COPY.chooseZone}
              </option>
            )}
            {zoneOptions().map((z) => (
              <option key={z.zone} value={z.zone}>
                {z.label}
              </option>
            ))}
          </select>
          <div className={styles.sunButtons}>
            <button
              type="button"
              className={`${styles.btn} ${styles.ghost}`}
              aria-disabled={saveDisabled || undefined}
              aria-describedby={isHome ? homeId : undefined}
              onClick={onSave}
            >
              {pending === 'saving' ? SUN_COPY.saving : SUN_COPY.save}
            </button>
            {isHome && (
              <span id={homeId} className={styles.srOnly}>
                {SUN_COPY.isHome}
              </span>
            )}
            {saved && (
              <button type="button" className={`${styles.btn} ${styles.ghost}`} aria-disabled={busy || undefined} onClick={onClear}>
                <X aria-hidden="true" size={16} strokeWidth={1.75} />
                {pending === 'clearing' ? SUN_COPY.clearing : SUN_COPY.clear}
              </button>
            )}
            <button type="button" className={`${styles.btn} ${styles.ghost}`} onClick={closePanel}>
              {SUN_COPY.done}
            </button>
          </div>
        </div>
      )}

      <p role="status" aria-atomic="true" className={styles.sunNote}>
        {status}
      </p>
      {alert && alertOp && (
        <p role="alert" aria-atomic="true" className={styles.alert}>
          <AlertCircle aria-hidden="true" size={18} strokeWidth={1.75} />
          <span>{alertFor(alert, alertOp)}</span>
        </p>
      )}
    </section>
  )
}
