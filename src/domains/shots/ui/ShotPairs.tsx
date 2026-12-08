'use client'

import { AlertCircle, Columns2, Repeat, Unlink, WifiOff } from 'lucide-react'
import Link from 'next/link'
import { useActionState, useEffect, useId, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { pairPickHref } from '../domain/archive'
import { PAIRS_COPY as COPY, afterUnpair, partnerRows, pickSubmitGuard, unpairRowView, unpairView, type PairViewState, type ShotPair } from '../domain/pairs'
import { reshootHref, YEAR_AGO_COPY } from '../domain/year-ago'
import { PairThumb } from './PairThumb'
import styles from './shots-ui.module.css'

export type ShotPairsProps = { shotId: string; pairs: ShotPair[]; action: (prev: PairViewState, formData: FormData) => Promise<PairViewState> }

function UnpairButton({ name }: { name: string }) {
  const { pending } = useFormStatus()
  const { ariaLabel, text } = unpairRowView({ pending, label: name })
  return (
    <button type="submit" className={styles.delete} aria-label={ariaLabel} disabled={pending}>
      <Unlink aria-hidden="true" size={18} strokeWidth={1.75} />
      {text}
    </button>
  )
}

/** The lightbox "Before and after" section: partner rows, Unpair, Pair with…. */
export function ShotPairs({ shotId, pairs, action }: ShotPairsProps) {
  const [state, formAction, pending] = useActionState(action, { status: 'idle' })
  const [offline, setOffline] = useState(false)
  const pairWith = useRef<HTMLAnchorElement>(null)
  const titleId = useId()
  const rows = partnerRows(shotId, pairs)
  const { message } = unpairView(state, offline)
  const after = afterUnpair(state)

  // After a successful Unpair the row (and its button) is gone, so focus goes to Pair with….
  useEffect(() => {
    if (after.focus === 'pair-with') pairWith.current?.focus()
  }, [after.focus, state])

  return (
    <section aria-labelledby={titleId} aria-busy={pending} id="pairs">
      <h2 id={titleId} className={styles.h2}>
        {COPY.heading}
      </h2>
      {rows.length === 0 ? (
        <p className={styles.empty}>{COPY.none}</p>
      ) : (
        <ul aria-label="Paired shots" className={styles.pairList}>
          {rows.map((r) => (
            <li key={r.pairId} className={styles.pairRow}>
              <Link href={r.href} className={styles.thumb}>
                <PairThumb alt={r.alt} thumbUrl={r.thumbUrl} />
              </Link>
              <div>
                <p className={styles.pairLabel}>{r.label}</p>
                <p className={styles.pairDate}>{r.date}</p>
                <form
                  action={formAction}
                  onSubmit={(e) => {
                    const guard = pickSubmitGuard(navigator.onLine)
                    if (guard.action === 'block-offline') e.preventDefault()
                    setOffline(guard.offline)
                  }}
                >
                  <input type="hidden" name="pairId" value={r.pairId} />
                  <UnpairButton name={`${COPY.unpair} ${r.alt}`} />
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p role="alert" className={styles.critiqueAlert}>
          {offline ? <WifiOff aria-hidden="true" size={16} strokeWidth={1.75} /> : <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />}
          {message}
        </p>
      )}
      <Link ref={pairWith} href={pairPickHref(shotId)} className={styles.delete}>
        <Columns2 aria-hidden="true" size={18} strokeWidth={1.75} />
        {COPY.pairWith}
      </Link>
      <Link href={reshootHref(shotId)} scroll={false} aria-label={YEAR_AGO_COPY.reshootThis} className={styles.delete}>
        <Repeat aria-hidden="true" size={18} strokeWidth={1.75} />
        {YEAR_AGO_COPY.reshoot}
      </Link>
      <p role="status" className={styles.srOnly}>
        {after.status}
      </p>
    </section>
  )
}
