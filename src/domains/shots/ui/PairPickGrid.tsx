'use client'

import { AlertCircle, WifiOff } from 'lucide-react'
import Link from 'next/link'
import { useActionState, useEffect, useRef, useState } from 'react'
import { pickGridView, pickSubmitGuard, type PairViewState } from '../domain/pairs'
import { PairThumb } from './PairThumb'
import styles from './shots-ui.module.css'
import type { WallItem } from './ThumbGrid'

export type PairPickGridProps = { items: WallItem[]; sourceId: string; action: (prev: PairViewState, formData: FormData) => Promise<PairViewState> }

/** Pick-mode grid of choose buttons; the source shot is never offered. */
export function PairPickGrid({ items, sourceId, action }: PairPickGridProps) {
  const [state, formAction, pending] = useActionState(action, { status: 'idle' })
  const [offline, setOffline] = useState(false)
  const alert = useRef<HTMLDivElement>(null)
  const { message, link, offline: showOffline, focusAlert, status, busy, disabled } = pickGridView({ state, pending, offline })

  // A new failure takes focus so it is read before the grid.
  useEffect(() => {
    if (focusAlert) alert.current?.focus()
  }, [focusAlert, state])

  return (
    <>
      {message && (
        <div role="alert" tabIndex={-1} ref={alert} className={`${styles.critiqueAlert} ${styles.pickAlert}`}>
          {showOffline ? <WifiOff aria-hidden="true" size={16} strokeWidth={1.75} /> : <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />}
          <span>{message}</span>
          {link && <Link href={link.href}>{link.label}</Link>}
        </div>
      )}
      <ul aria-label="Your shots" aria-busy={busy} className={`${styles.grid} ${styles.grid4}`}>
        {items
          .filter((s) => s.id !== sourceId)
          .map((s) => (
            <li key={s.id}>
              <form
                action={formAction}
                onSubmit={(e) => {
                  const guard = pickSubmitGuard(navigator.onLine)
                  if (guard.action === 'block-offline') e.preventDefault()
                  setOffline(guard.offline)
                }}
              >
                <input type="hidden" name="source" value={sourceId} />
                <input type="hidden" name="target" value={s.id} />
                <button type="submit" disabled={disabled} className={styles.choose}>
                  <span className={styles.srOnly}>Pair with </span>
                  <PairThumb alt={s.name} thumbUrl={s.thumbUrl} words />
                </button>
              </form>
            </li>
          ))}
      </ul>
      <p role="status" className={styles.srOnly}>
        {status}
      </p>
    </>
  )
}
