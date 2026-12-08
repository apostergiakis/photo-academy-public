import { LOGIN_COPY } from './login-state'

export type PasswordProblem = 'empty' | 'too_short' | 'too_long'

/** Field copy for each password problem, shared by sign-up and the admin account actions. */
export const PASSWORD_ERRORS = {
  empty: LOGIN_COPY.passwordEmpty,
  too_short: LOGIN_COPY.passwordTooShort,
  too_long: LOGIN_COPY.passwordTooLong,
} as const satisfies Record<PasswordProblem, string>

const MIN_CHARACTERS = 10
const MAX_BYTES = 72 // bcrypt ignores everything after 72 bytes

/** Returns why a new password is unacceptable (not trimmed, 10-72 characters), or null when it is fine. */
export function passwordProblem(value: unknown): PasswordProblem | null {
  if (typeof value !== 'string' || value === '') return 'empty'
  // UTF-8 bytes >= UTF-16 units, so this cheap check rejects huge input before it is encoded.
  if (value.length > MAX_BYTES) return 'too_long'
  if ([...value].length < MIN_CHARACTERS) return 'too_short'
  if (new TextEncoder().encode(value).length > MAX_BYTES) return 'too_long'
  return null
}
