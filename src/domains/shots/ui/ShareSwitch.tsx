'use client'

import { AlertCircle, EyeOff } from 'lucide-react'
import Link from 'next/link'
import { useActionState, useId, useState, type MouseEvent } from 'react'
import { SHARING_COPY, shareMessage, type ShareOutcome, type SharingContext } from '../domain/sharing'
import type { SetShotSharedState } from '../server/sharing'
import type { ShareAction } from './ShareBadgeForm'
import { ShareBoundary } from './ShareBoundary'
import styles from './share.module.css'

type Props = { shotId: string; shared: boolean; hidden: boolean; context: SharingContext; action: ShareAction }

function Switch({ shotId, shared, hidden, context, action, wasOffline }: Props & { wasOffline: boolean }) {
  const [state, formAction, pending] = useActionState(action, { status: 'idle' } satisfies SetShotSharedState)
  const [offline, setOffline] = useState(wasOffline)
  const labelId = useId()
  const helpId = useId()
  const hiddenId = useId()
  const nextId = useId()
  const on = state.status === 'ok' ? state.shared : shared
  const outcome: ShareOutcome | null = offline ? { status: 'offline' } : state.status === 'idle' ? null : state
  const message = outcome ? shareMessage(outcome, context) : null

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (pending) return e.preventDefault()
    const isOffline = !navigator.onLine
    setOffline(isOffline)
    if (isOffline) e.preventDefault()
  }

  return (
    <form action={formAction} className={styles.shareRow}>
      <input type="hidden" name="shotId" value={shotId} />
      <input type="hidden" name="shared" value={String(!on)} />
      <div className={styles.shareHead}>
        <span id={labelId} className={styles.shareLabel}>
          {SHARING_COPY.switchLabel}
        </span>
        <button
          type="submit"
          role="switch"
          aria-checked={on}
          aria-labelledby={labelId}
          aria-describedby={hidden ? `${helpId} ${hiddenId} ${nextId}` : helpId}
          disabled={hidden && !on}
          aria-disabled={pending || undefined}
          data-pending={pending}
          className={styles.switchButton}
          onClick={onClick}
        >
          <span className={styles.track}>
            <span className={styles.knob} />
          </span>
        </button>
      </div>
      <p id={helpId} className={styles.help}>
        {SHARING_COPY.lightboxHelp}
      </p>
      {hidden && (
        <>
          <p id={hiddenId} className={styles.hiddenLine}>
            <EyeOff aria-hidden="true" size={16} strokeWidth={1.75} />
            {SHARING_COPY.hiddenLine}
          </p>
          <p id={nextId} className={styles.help}>
            {SHARING_COPY.hiddenNext}
          </p>
        </>
      )}
      <p role="status" aria-atomic="true" className={styles.result}>
        {message && (
          <>
            {message.tone === 'error' && <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />}
            {message.text}
            {message.signIn && (
              <>
                {' '}
                <Link href="/login">{SHARING_COPY.signIn}</Link>
              </>
            )}
          </>
        )}
      </p>
    </form>
  )
}

/** The lightbox "Share to Everyone" row for an own Shot: a switch button in a real form, a result line under it. A hidden Shot's switch can only turn sharing off (E3), so it is disabled once it is private. */
export function ShareSwitch(props: Props) {
  return <ShareBoundary>{(failed) => <Switch {...props} wasOffline={failed} />}</ShareBoundary>
}
