/** Login form fields in DOM order, which is also the order focus moves to the first invalid one. */
export const LOGIN_FIELDS = ['username', 'password', 'inviteCode'] as const

export type LoginField = (typeof LOGIN_FIELDS)[number]

/** What the sign-in and sign-up actions return to the form; success redirects instead. */
export type LoginState = {
  /** The username as typed, so the field keeps it after the form resets. Passwords and invite codes are never echoed. */
  username: string
  fields: Partial<Record<LoginField, string>>
  notice: string | null
}

export const INITIAL_LOGIN_STATE: LoginState = { username: '', fields: {}, notice: null }

/** Every user-facing string of the login form's errors and notices (design spec 4.2 §5). */
export const LOGIN_COPY = {
  usernameEmpty: 'Enter your username.',
  passwordEmpty: 'Enter your password.',
  inviteCodeEmpty: 'Enter the invite code.',
  usernameInvalid: 'Use 3 to 20 letters, numbers or underscores.',
  passwordTooShort: 'Use at least 10 characters.',
  passwordTooLong: 'Use 72 characters or fewer.',
  inviteCodeWrong: "That invite code doesn't match. Check it with the person who invited you.",
  usernameUnavailable: 'That username is unavailable. Try another.',
  signInFailed: 'Username or password is wrong. Check both and try again.',
  rateLimited: 'Too many attempts. Wait a few minutes, then try again.',
  server: 'Something went wrong on our side. Try again in a minute.',
  offline: "You're offline. Connect to the internet, then try again.",
} as const
