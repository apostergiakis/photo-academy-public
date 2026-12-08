'use client'
import { AlertCircle, Check, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef } from 'react'
import { FRIENDS_PAGE_COPY as COPY, sendOutcomeMessage, usernameAfterSend, type SendFriendState } from '../domain/friends-page-model'
import { parseUsername } from '../domain/username'
import { useFriendsLive, useHydrated } from './FriendsLive'
import styles from './friends.module.css'

type Action = (prev: SendFriendState, formData: FormData) => Promise<SendFriendState>

const IDLE: SendFriendState = { status: 'idle' }
const INVALID_FIELD = new Set(['empty', 'invalid_username', 'not_found', 'self'])

/** The Add a friend section and the page status line: a real form (works without JavaScript), checked on the client first. */
export function AddFriendForm({ action }: { action: Action }) {
  const live = useFriendsLive()
  const input = useRef<HTMLInputElement>(null)
  const hydrated = useHydrated()
  const typed = useRef('') // React 19 resets the form after the action, so the raw text is kept to restore it
  // Until hydration the form posts to the server action itself (as DisplayNameField).
  const [serverState, serverFormAction] = useActionState(action, IDLE)
  const [state, formAction, pending] = useActionState(async (_prev: SendFriendState, formData: FormData): Promise<SendFriendState> => {
    live.setMessage(null)
    const raw = formData.get('username')
    typed.current = typeof raw === 'string' ? raw : ''
    if (typeof raw !== 'string' || raw.trim() === '') return { status: 'done', result: 'empty', username: '' }
    const username = parseUsername(raw)
    if (!username) return { status: 'done', result: 'invalid_username', username: '' } // nothing sent
    if (!navigator.onLine) return { status: 'done', result: 'offline', username }
    let next: SendFriendState
    try {
      next = await action(IDLE, formData)
    } catch (error) {
      unstable_rethrow(error)
      return { status: 'done', result: 'offline', username }
    }
    if (next.status === 'done') {
      const m = sendOutcomeMessage(next.result, next.username)
      if (m.kind === 'status') live.setMessage(m.text)
    }
    return next
  }, serverState)

  const message = state.status === 'done' ? sendOutcomeMessage(state.result, state.username) : null
  const alertText = message?.kind === 'alert' ? message.text : null
  // A row action that finished (or started: '') after this send wins the status line.
  const statusText = live.message ?? (message?.kind === 'status' ? message.text : null)
  const invalid = state.status === 'done' && INVALID_FIELD.has(state.result)
  const signedOut = state.status === 'done' && state.result === 'unauthenticated'

  // Keep typing where it was: clear on a status, restore the text on an error, focus the field on a field error.
  useEffect(() => {
    if (state.status !== 'done') return
    if (input.current) input.current.value = usernameAfterSend(typed.current, state.result)
    if (invalid) input.current?.focus()
  }, [state, invalid])

  return (
    <>
      <section aria-labelledby="friends-add-heading" className={styles.section}>
        <h2 id="friends-add-heading" className={styles.heading}>
          {COPY.addHeading}
        </h2>
        <form
          aria-labelledby="friends-add-heading"
          aria-busy={pending || undefined}
          action={hydrated ? formAction : serverFormAction}
          onSubmit={(event) => {
            if (pending) event.preventDefault() // repeat presses are ignored
          }}
        >
          <label htmlFor="friends-username" className={styles.label}>
            {COPY.usernameLabel}
          </label>
          <div className={styles.addRow}>
            <input
              ref={input}
              id="friends-username"
              name="username"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              className={styles.input}
              aria-describedby={alertText ? 'friends-username-help friends-form-alert' : 'friends-username-help'}
              aria-invalid={invalid || undefined}
              readOnly={pending}
            />
            <button type="submit" className={styles.primary} aria-disabled={pending || undefined}>
              <UserPlus aria-hidden="true" size={18} strokeWidth={1.75} />
              {pending ? COPY.sending : COPY.send}
            </button>
          </div>
          <p id="friends-username-help" className={styles.help}>
            {COPY.help}
          </p>
          <p id="friends-form-alert" role="alert" className={styles.message}>
            {alertText && (
              <>
                <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
                {alertText}
                {signedOut && (
                  <>
                    {' '}
                    <Link href="/login" className={styles.signIn}>
                      {COPY.signIn}
                    </Link>
                  </>
                )}
              </>
            )}
          </p>
        </form>
      </section>
      <p id="friends-status" role="status" aria-atomic="true" className={styles.message}>
        {statusText && (
          <>
            <Check aria-hidden="true" size={16} strokeWidth={1.75} />
            {statusText}
          </>
        )}
      </p>
    </>
  )
}
