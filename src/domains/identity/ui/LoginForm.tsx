'use client'
import Link from 'next/link'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { INITIAL_LOGIN_STATE, LOGIN_COPY, LOGIN_FIELDS, type LoginState } from '../domain/login-state'
import { PasswordField } from './PasswordField'
import styles from './LoginForm.module.css'

type Mode = 'signin' | 'create'
type LoginAction = (prev: LoginState, formData: FormData) => Promise<LoginState>
/** `next` is an already-validated join path (safeNext) or null; it rides along as a hidden field and on the mode link. */
type Props = { mode: Mode; action: LoginAction; next?: string | null }

// The mode last shown in this document. Focus moves to the h1 only when it changes (a mode switch), never on the
// initial load, where it would steal focus from a field the user already reached (Strict Mode re-runs effects too).
let lastMode: Mode | null = null

const noSubscribe = () => () => {}

/** The /login page body: Sign in or Create account, by mode. Switching mode clears every value and error. */
export function LoginForm({ mode, action, next = null }: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (lastMode !== null && lastMode !== mode) headingRef.current?.focus()
    lastMode = mode
  }, [mode])

  const create = mode === 'create'
  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        {create ? 'Create account' : 'Sign in'}
      </h1>
      <p className={styles.lead}>
        {create
          ? 'You need the invite code from the person who invited you.'
          : next
            ? 'Sign in to join the board.'
            : 'Welcome back. Enter your username and password.'}
      </p>
      <ModeForm key={mode} create={create} action={action} next={next} />
    </>
  )
}

function ModeForm({ create, action, next }: { create: boolean; action: LoginAction; next: string | null }) {
  // Until hydration the form's action is the server action itself, so it posts and renders its result without
  // JavaScript (a client wrapper would not).
  const [serverState, serverFormAction] = useActionState(action, INITIAL_LOGIN_STATE)
  // Once hydrated, a request that never reaches the server shows the offline notice instead of the error page.
  const [state, formAction, pending] = useActionState(async (prev: LoginState, formData: FormData) => {
    try {
      return await action(prev, formData)
    } catch (error) {
      unstable_rethrow(error) // the success redirect to /learn arrives as a rejection
      const username = formData.get('username')
      return { username: typeof username === 'string' ? username : '', fields: {}, notice: LOGIN_COPY.offline }
    }
  }, serverState)
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [offline, setOffline] = useState(false)
  const [passwordShown, setPasswordShown] = useState(false)
  const keptInviteCode = useRef('')

  const { fields } = state
  const firstInvalid = LOGIN_FIELDS.find((name) => fields[name])

  useEffect(() => {
    if (state === INITIAL_LOGIN_STATE) return
    // React resets the form after the action; the server never echoes the invite code, so restore it here,
    // except after an invite code error (wrong or empty), when it stays cleared.
    const invite = document.getElementById('inviteCode')
    if (invite instanceof HTMLInputElement && !state.fields.inviteCode) invite.value = keptInviteCode.current
    const first = LOGIN_FIELDS.find((name) => state.fields[name])
    if (first) document.getElementById(first)?.focus()
  }, [state])

  // Cleared while a submit is pending, so a repeated message is announced again.
  const notice = offline ? LOGIN_COPY.offline : pending ? null : state.notice

  return (
    <>
      <div role="alert" aria-atomic="true" className={notice ? styles.notice : undefined}>
        {notice}
      </div>
      <form
        action={hydrated ? formAction : serverFormAction}
        noValidate
        className={styles.form}
        onSubmit={(event) => {
          // preventDefault without a transition stops React from running the action.
          if (pending) return event.preventDefault()
          setPasswordShown(false)
          if (!navigator.onLine) {
            setOffline(true)
            return event.preventDefault()
          }
          setOffline(false)
          const invite = event.currentTarget.elements.namedItem('inviteCode')
          keptInviteCode.current = invite instanceof HTMLInputElement ? invite.value : ''
        }}
      >
        {next && <input type="hidden" name="next" value={next} />}
        <div className={styles.field}>
          <label htmlFor="username" className={styles.label}>
            Username
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            maxLength={create ? 20 : undefined}
            required
            readOnly={pending}
            defaultValue={state.username}
            autoFocus={firstInvalid === 'username'}
            aria-invalid={fields.username ? true : undefined}
            aria-describedby={fields.username ? 'username-error' : create ? 'username-hint' : undefined}
            className={styles.input}
          />
          {fields.username ? (
            <p id="username-error" className={styles.error}>
              {fields.username}
            </p>
          ) : (
            create && (
              <p id="username-hint" className={styles.hint}>
                3 to 20 letters, numbers or underscores. Capitals don&apos;t matter.
              </p>
            )
          )}
        </div>
        <PasswordField
          create={create}
          error={fields.password}
          autoFocus={firstInvalid === 'password'}
          readOnly={pending}
          shown={passwordShown}
          onToggle={() => setPasswordShown((shown) => !shown)}
        />
        {create && (
          <div className={styles.field}>
            <label htmlFor="inviteCode" className={styles.label}>
              Invite code
            </label>
            <input
              id="inviteCode"
              name="inviteCode"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="text"
              required
              readOnly={pending}
              autoFocus={firstInvalid === 'inviteCode'}
              aria-invalid={fields.inviteCode ? true : undefined}
              aria-describedby={fields.inviteCode ? 'inviteCode-error' : undefined}
              className={styles.input}
            />
            {fields.inviteCode && (
              <p id="inviteCode-error" className={styles.error}>
                {fields.inviteCode}
              </p>
            )}
          </div>
        )}
        <button type="submit" aria-disabled={pending || undefined} className={styles.primary}>
          {create ? (pending ? 'Creating account…' : 'Create account') : pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      {!create && <p className={styles.forgot}>Forgot your password? Ask the person who invited you to reset it.</p>}
      <p className={styles.switch}>
        {create ? 'Already have an account? ' : 'New here? '}
        <Link href={modeHref(create, next)} className={styles.link}>
          {create ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </>
  )
}

function modeHref(create: boolean, next: string | null) {
  const query = new URLSearchParams()
  if (!create) query.set('mode', 'create')
  if (next) query.set('next', next)
  const qs = query.toString()
  return qs ? `/login?${qs}` : '/login'
}
