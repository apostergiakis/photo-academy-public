'use client'
import { AlertCircle } from 'lucide-react'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useId, useOptimistic, useState, useSyncExternalStore } from 'react'
import { parseShareDefaultChoice, SHARE_DEFAULT_COPY, shareDefaultMessage, shareDefaultSubtitle, type ShareDefaultState } from '../domain/share-default'
import styles from './ShareDefaultSwitch.module.css'

type SwitchState = ShareDefaultState | { status: 'offline' } // offline is client-only (spec E2 §3.1)
type Props = { saved: boolean | null; loadError: boolean; action: (prev: ShareDefaultState, formData: FormData) => Promise<ShareDefaultState> }

const IDLE: ShareDefaultState = { status: 'idle' }
const noSubscribe = () => () => {}

/** The Me "Share assignment shots by default" switch: a real form (works without JavaScript), optimistic, reverts on error or offline. `saved` is null when the read failed (switch disabled). */
export function ShareDefaultSwitch({ saved, loadError, action }: Props) {
  const labelId = useId()
  const helpId = useId()
  // Until hydration the form posts to the server action itself.
  const [serverState, serverFormAction] = useActionState(action, IDLE)
  const [on, setOn] = useOptimistic(saved ?? false)
  const [state, formAction, pending] = useActionState(async (prev: SwitchState, formData: FormData): Promise<SwitchState> => {
    const next = parseShareDefaultChoice(formData.get('share_by_default'))
    if (next !== null) setOn(next)
    try {
      return await action(prev.status === 'offline' ? IDLE : prev, formData)
    } catch (error) {
      unstable_rethrow(error)
      return { status: 'offline' }
    }
  }, serverState)
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [offline, setOffline] = useState(false)

  const { status, alert } = shareDefaultMessage(state.status === 'offline' ? IDLE : state, {
    pending,
    offline: offline || state.status === 'offline',
    loadError,
  })

  return (
    <>
      <form
        action={hydrated ? formAction : serverFormAction}
        className={styles.row}
        onSubmit={(event) => {
          // preventDefault without a transition stops React from running the action.
          if (pending) return event.preventDefault()
          if (!navigator.onLine) {
            setOffline(true)
            return event.preventDefault()
          }
          setOffline(false)
        }}
      >
        <input type="hidden" name="share_by_default" value={String(!on)} />
        <div>
          <p id={labelId} className={styles.label}>
            {SHARE_DEFAULT_COPY.label}
          </p>
          <p id={helpId} className={styles.sub}>
            {shareDefaultSubtitle(saved === null ? null : on)}
          </p>
        </div>
        <button
          type="submit"
          role="switch"
          aria-checked={on}
          aria-labelledby={labelId}
          aria-describedby={helpId}
          disabled={saved === null}
          aria-disabled={pending || undefined}
          data-pending={pending}
          className={styles.switchButton}
        >
          <span className={styles.track}>
            <span className={styles.knob} />
          </span>
        </button>
      </form>
      <p role="status" aria-atomic="true" className={styles.message}>
        {status}
      </p>
      <p role="alert" aria-atomic="true" className={`${styles.message} ${styles.error}`}>
        {alert && (
          <>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {alert}
          </>
        )}
      </p>
    </>
  )
}
