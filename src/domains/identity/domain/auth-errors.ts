import { LOGIN_COPY } from './login-state'

/** The fields of a Supabase AuthError that the mapping reads. */
export type AuthErrorLike = { status?: number; code?: string } | null | undefined

/** Where a sign-up failure is shown: under the Username field, or in the form notice. */
export type SignUpFailure = { target: 'username' | 'notice'; message: string }

/** Notice copy for a failed sign-in: one generic message for bad credentials, 429 and server errors apart. */
export function signInErrorMessage(error: AuthErrorLike): string {
  if (error?.status === 429) return LOGIN_COPY.rateLimited
  // Every 400 (unknown user, wrong password, unconfirmed…) gets the same copy, so usernames cannot be enumerated.
  if (error?.status === 400 || error?.code === 'invalid_credentials') return LOGIN_COPY.signInFailed
  return LOGIN_COPY.server
}

/** Placement and copy for a failed account creation (taken username, 429, anything else). */
export function signUpErrorMessage(error: AuthErrorLike): SignUpFailure {
  // Admin createUser reports a taken address as email_exists; signUp used user_already_exists.
  if (error?.code === 'email_exists' || error?.code === 'user_already_exists') return { target: 'username', message: LOGIN_COPY.usernameUnavailable }
  if (error?.status === 429) return { target: 'notice', message: LOGIN_COPY.rateLimited }
  return { target: 'notice', message: LOGIN_COPY.server }
}
