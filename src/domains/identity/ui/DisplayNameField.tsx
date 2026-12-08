'use client'
import { AlertCircle } from 'lucide-react'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useState, useSyncExternalStore } from 'react'
import { DISPLAY_NAME_COPY as COPY, DISPLAY_NAME_MAX, parseDisplayName, type DisplayNameState } from '../domain/display-name'
import gear from './GearPicker.module.css'
import styles from './DisplayNameField.module.css'

type Action = (prev: DisplayNameState, formData: FormData) => Promise<DisplayNameState>
type Props = { saved: string | null; loadError: boolean; action: Action }

const IDLE: DisplayNameState = { status: 'idle' }
const noSubscribe = () => () => {}

/** The Me "Name on boards" field: a real form (works without JavaScript), checked on the client before it is sent. `saved` is the stored name or null. */
export function DisplayNameField({ saved, loadError, action }: Props) {
  // Until hydration the form posts to the server action itself (as ShareDefaultSwitch).
  const [serverState, serverFormAction] = useActionState(action, IDLE)
  const [state, formAction, pending] = useActionState(async (prev: DisplayNameState, formData: FormData): Promise<DisplayNameState> => {
    if (!parseDisplayName(formData.get('displayName')).ok) return { status: 'invalid' } // nothing sent
    try {
      return await action(prev.status === 'offline' ? IDLE : prev, formData)
    } catch (error) {
      unstable_rethrow(error)
      return { status: 'offline' }
    }
  }, serverState)
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [offline, setOffline] = useState(false)

  const invalid = state.status === 'invalid'
  let status: string | null = null
  let alert: string | null = null
  if (pending) status = COPY.saving
  else if (offline || state.status === 'offline') alert = COPY.offline
  else if (state.status === 'error') alert = COPY.saveError
  else if (state.status === 'saved') status = state.cleared ? COPY.cleared : COPY.saved
  else if (loadError && state.status === 'idle') alert = COPY.loadError

  return (
    <section aria-labelledby="display-name-heading" className={gear.section}>
      <h2 id="display-name-heading" className={gear.heading}>
        {COPY.heading}
      </h2>
      <form
        className={styles.row}
        action={hydrated ? formAction : serverFormAction}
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
        <input
          type="text"
          name="displayName"
          aria-labelledby="display-name-heading"
          aria-describedby={invalid ? 'display-name-hint display-name-error' : 'display-name-hint'}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          maxLength={DISPLAY_NAME_MAX}
          className={styles.input}
          defaultValue={saved ?? ''}
          disabled={loadError}
          readOnly={pending}
        />
        <p id="display-name-hint" className={gear.hint} style={{ margin: 0 }}>
          {COPY.hint}
        </p>
        {invalid && (
          <p id="display-name-error" className={`${gear.message} ${gear.error}`}>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {COPY.invalid}
          </p>
        )}
        <button type="submit" className={styles.save} aria-disabled={pending || loadError || undefined}>
          {pending ? COPY.saving : COPY.save}
        </button>
      </form>
      <p role="status" aria-atomic="true" className={gear.message}>
        {status}
      </p>
      <p role="alert" aria-atomic="true" className={`${gear.message} ${gear.error}`}>
        {alert && (
          <>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {alert}
          </>
        )}
      </p>
    </section>
  )
}
