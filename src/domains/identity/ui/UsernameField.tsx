import { AlertCircle } from 'lucide-react'
import styles from './admin-users.module.css'
import login from './LoginForm.module.css'

type Props = {
  id: string
  label: string
  hint: string
  error: string | undefined
  readOnly: boolean
  /** The username to show; the field remounts when it changes, because React resets a form after its action. */
  value: string
  select?: boolean
}

/** A username input for the admin forms: label, hint, and the error replacing the hint as its description. */
export function UsernameField({ id, label, hint, error, readOnly, value, select }: Props) {
  return (
    <div className={login.field}>
      <label htmlFor={id} className={login.label}>
        {label}
      </label>
      <input
        key={value}
        id={id}
        name="username"
        type="text"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={20}
        required
        readOnly={readOnly}
        defaultValue={value}
        onFocus={select ? (e) => e.currentTarget.select() : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
        className={login.input}
      />
      {error ? (
        <p id={`${id}-error`} className={`${login.error} ${styles.fieldError}`}>
          <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className={login.hint}>
          {hint}
        </p>
      )}
    </div>
  )
}
