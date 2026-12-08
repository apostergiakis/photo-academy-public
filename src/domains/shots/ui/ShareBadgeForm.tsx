'use client'

import { AlertCircle, Globe, Lock, X } from 'lucide-react'
import Link from 'next/link'
import { useActionState, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { claimToast, SHARING_COPY, shareBadgeView, shareMessage, toastVisible, type ShareOutcome, type SharingContext } from '../domain/sharing'
import type { SetShotSharedState } from '../server/sharing'
import { ShareBoundary } from './ShareBoundary'
import styles from './share.module.css'

export type ShareAction = (prev: SetShotSharedState, formData: FormData) => Promise<SetShotSharedState>
type Props = { shotId: string; shared: boolean; context: SharingContext; action: ShareAction }

// One toast at a time: the badge last clicked owns it. '' means nobody has clicked yet (a no-JS result still shows).
let owner = ''
const listeners = new Set<() => void>()
const claim = (id: string) => {
  owner = id
  for (const l of listeners) l()
}
const subscribe = (cb: () => void) => (listeners.add(cb), () => void listeners.delete(cb))

function Badge({ shotId, shared, context, action, wasOffline }: Props & { wasOffline: boolean }) {
  // The action goes straight to useActionState so the form still posts with JavaScript off.
  const [state, formAction, pending] = useActionState(action, { status: 'idle' } satisfies SetShotSharedState)
  const [offline, setOffline] = useState(wasOffline)
  const [dismissed, setDismissed] = useState(false)
  const current = useSyncExternalStore(subscribe, () => owner, () => owner)
  // No optimistic flip: the pill follows the server's answer, so its name never lies.
  const view = shareBadgeView({ isShared: state.status === 'ok' ? state.shared : shared, isHidden: false })
  const outcome: ShareOutcome | null = offline ? { status: 'offline' } : state.status === 'idle' ? null : state
  const message = outcome && toastVisible({ owner: current, shotId, dismissed }) ? shareMessage(outcome, context) : null
  const Icon = view.icon === 'Globe' ? Globe : Lock

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (pending) return e.preventDefault()
    // Every tap takes the toast first, so an offline tap after a Dismiss (or after another badge) still shows its message.
    const claimed = claimToast(shotId)
    setDismissed(claimed.dismissed)
    claim(claimed.owner)
    const isOffline = !navigator.onLine
    setOffline(isOffline)
    if (isOffline) e.preventDefault()
  }

  return (
    <>
      <form action={formAction} className={styles.badgeForm}>
        <input type="hidden" name="shotId" value={shotId} />
        <input type="hidden" name="shared" value={String(view.nextShared)} />
        <button type="submit" className={styles.badge} aria-label={view.name} aria-disabled={pending || undefined} data-pending={pending} onClick={onClick}>
          <span className={styles.pill}>
            <Icon aria-hidden="true" size={14} strokeWidth={1.75} />
            <span className={styles.word}>{view.word}</span>
          </span>
        </button>
      </form>
      <div role="status" aria-atomic="true" className={message ? styles.toast : styles.toastEmpty}>
        {message && (
          <>
            {message.tone === 'error' && <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />}
            <span>{message.text}</span>
            {message.signIn && <Link href="/login">{SHARING_COPY.signIn}</Link>}
            <button type="button" className={styles.dismiss} aria-label={SHARING_COPY.dismiss} onClick={() => setDismissed(true)}>
              <X aria-hidden="true" size={16} strokeWidth={1.75} />
            </button>
          </>
        )}
      </div>
    </>
  )
}

/** The Private / Shared pill on an own thumbnail: a real form posting the next value, with a one-at-a-time toast for the result. */
export function ShareBadgeForm(props: Props) {
  return <ShareBoundary>{(failed) => <Badge {...props} wasOffline={failed} />}</ShareBoundary>
}
