import { AlertCircle } from 'lucide-react'
import admin from './admin-users.module.css'
import styles from './LoginForm.module.css'

type Props = {
  create: boolean
  error: string | undefined
  autoFocus: boolean
  readOnly: boolean
  shown: boolean
  onToggle: () => void
  /** Input id; the hint and error ids derive from it. Give each instance on one page its own. */
  id?: string
  label?: string
  /** Show the AlertCircle icon before an error (the admin forms; the login spec has none). */
  errorIcon?: boolean
}

/** Password input with a Show/Hide text toggle; the error, when present, replaces the hint as its description. */
export function PasswordField({ create, error, autoFocus, readOnly, shown, onToggle, id = 'password', label = 'Password', errorIcon }: Props) {
  const hint = create ? 'At least 10 characters.' : undefined
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.passwordWrap}>
        <input
          id={id}
          name="password"
          type={shown ? 'text' : 'password'}
          autoComplete={create ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          spellCheck={false}
          minLength={create ? 10 : undefined}
          required
          readOnly={readOnly}
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={`${styles.input} ${styles.passwordInput}`}
        />
        <button
          type="button"
          className={styles.toggle}
          aria-label={shown ? 'Hide password' : 'Show password'}
          onClick={onToggle}
        >
          {shown ? 'Hide' : 'Show'}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className={errorIcon ? `${styles.error} ${admin.fieldError}` : styles.error}>
          {errorIcon && <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />}
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className={styles.hint}>
            {hint}
          </p>
        )
      )}
    </div>
  )
}
