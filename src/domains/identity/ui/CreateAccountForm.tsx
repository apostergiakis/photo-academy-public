'use client'
import { AlertCircle, Check, UserPlus } from 'lucide-react'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ADMIN_USERS_COPY as COPY, adminErrorField, adminFieldCheck, successLine, type AdminActionState } from '../domain/admin-accounts'
import { PasswordField } from './PasswordField'
import { UsernameField } from './UsernameField'
import styles from './admin-users.module.css'

type Action = (prev: AdminActionState, formData: FormData) => Promise<AdminActionState>
type Props = {
  action: Action
  /** Test seam: render with a result in state, a submit in flight and/or a username already typed. */
  initial?: { state?: AdminActionState; pending?: boolean; username?: string }
}

const IDLE: AdminActionState = { status: 'idle' }
const noSubscribe = () => () => {}

/** The Create account section: a real form (posts without JavaScript), checked in the browser before it is sent. The password is never kept or shown again. */
export function CreateAccountForm({ action, initial }: Props) {
  // Until hydration the form posts to the server action itself, so it works without JavaScript.
  const [serverState, serverFormAction] = useActionState(action, initial?.state ?? IDLE)
  const [typed, setTyped] = useState(initial?.username ?? '')
  const [state, formAction, isPending] = useActionState(async (prev: AdminActionState, formData: FormData): Promise<AdminActionState> => {
    const username = formData.get('username')
    setTyped(typeof username === 'string' ? username : '')
    const problem = adminFieldCheck('username', username) ?? adminFieldCheck('password', formData.get('password'))
    if (problem) return problem // nothing sent
    try {
      const result = await action(prev.status === 'done' ? IDLE : prev, formData)
      if (result.status === 'done') setTyped('')
      return result
    } catch (error) {
      unstable_rethrow(error)
      return { status: 'error', code: 'server_error', message: COPY.offline }
    }
  }, serverState)
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [offline, setOffline] = useState(false)
  const [shown, setShown] = useState(false)
  const first = useRef(state)
  const pending = isPending || initial?.pending === true

  // After each answer: the first invalid field, else the alert line, else the Username field for the next account.
  useEffect(() => {
    if (state === first.current) return
    const field = adminErrorField(state)
    const target = state.status === 'done' ? 'username' : field ? field : 'alert'
    document.getElementById(`admin-create-${target}`)?.focus()
  }, [state])

  // The alert line is empty (display: none) until it renders, so focus waits for the render.
  useEffect(() => {
    if (offline) document.getElementById('admin-create-alert')?.focus()
  }, [offline])

  const field = adminErrorField(state)
  const error = state.status === 'error' ? state.message : ''
  const alert = offline ? COPY.offline : error && !field ? error : ''
  const status = pending ? '' : successLine(state, null)
  return (
    <section aria-labelledby="admin-create-heading" className={`${styles.section} ${styles.create}`}>
      <h2 id="admin-create-heading" className={styles.heading}>
        {COPY.createHeading}
      </h2>
      <form
        action={hydrated ? formAction : serverFormAction}
        noValidate
        aria-busy={pending || undefined}
        onSubmit={(event) => {
          // preventDefault without a transition stops React from running the action.
          if (pending) return event.preventDefault()
          setShown(false)
          if (!navigator.onLine) {
            setOffline(true)
            return event.preventDefault()
          }
          setOffline(false)
        }}
      >
        <UsernameField
          id="admin-create-username"
          label={COPY.usernameLabel}
          hint={COPY.usernameHint}
          error={field === 'username' ? error : undefined}
          readOnly={pending}
          value={typed}
        />
        <PasswordField
          errorIcon
          id="admin-create-password"
          create
          error={field === 'password' ? error : undefined}
          autoFocus={false}
          readOnly={pending}
          shown={shown}
          onToggle={() => setShown((value) => !value)}
        />
        <button type="submit" className={styles.submit} aria-disabled={pending || undefined}>
          <UserPlus aria-hidden="true" size={18} strokeWidth={1.75} />
          {pending ? COPY.creating : COPY.create}
        </button>
      </form>
      <p id="admin-create-status" role="status" aria-atomic="true" className={styles.status}>
        {status && (
          <>
            <Check aria-hidden="true" size={16} strokeWidth={1.75} />
            {status}
          </>
        )}
      </p>
      <p id="admin-create-alert" role="alert" tabIndex={-1} className={styles.alert}>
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
