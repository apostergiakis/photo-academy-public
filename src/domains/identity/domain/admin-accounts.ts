import type { AuthErrorLike } from './auth-errors'
import { PASSWORD_ERRORS, passwordProblem } from './credentials'
import { LOGIN_COPY } from './login-state'
import { parseUsername } from './username'

/** Why an admin account action did not happen. */
export type AdminActionCode =
  | 'not_admin'
  | 'invalid'
  | 'weak_password'
  | 'taken'
  | 'admin_target'
  | 'not_found'
  | 'rate_limited'
  | 'server_error'

/** Which admin account action succeeded. */
export type AdminAction = 'created' | 'reset' | 'renamed' | 'disabled' | 'enabled' | 'deleted'

/** What every admin account action returns to its form. Passwords and Auth error text are never echoed. */
export type AdminActionState =
  | { status: 'idle' }
  | { status: 'done'; action: AdminAction; username?: string }
  | { status: 'error'; code: AdminActionCode; message: string }

/** One row of the admin account list (the `admin_accounts()` RPC). */
export type AdminAccount = {
  userId: string
  username: string | null
  createdAt: string
  lastSignInAt: string | null
  bannedUntil: string | null
  isAdmin: boolean
}

/** The admin account list, or an error with no database text. */
export type AdminAccountList = { status: 'loaded'; accounts: AdminAccount[] } | { status: 'error' }

/** Default copy for each error code; username and password problems use the sign-up field copy instead. */
export const ADMIN_ACCOUNT_COPY = {
  not_admin: 'Only an admin can do that.',
  invalid: 'Check the details and try again.',
  weak_password: LOGIN_COPY.passwordTooShort,
  taken: LOGIN_COPY.usernameUnavailable,
  admin_target: 'Admin accounts cannot be disabled or deleted.',
  not_found: 'That account no longer exists. Reload the list.',
  rate_limited: LOGIN_COPY.rateLimited,
  server_error: LOGIN_COPY.server,
} as const satisfies Record<AdminActionCode, string>

/** GoTrue ban length for Disable: 100 years, so the ban never lapses on its own (DL-0056). */
export const DISABLE_BAN_DURATION = '876000h'

/** The error code for a failed `auth.admin` call; anything unrecognised is server_error. */
export function adminAuthErrorCode(error: AuthErrorLike): AdminActionCode {
  // Same taken codes as signUpErrorMessage (auth-errors.ts): change both together.
  if (error?.code === 'email_exists' || error?.code === 'user_already_exists') return 'taken'
  if (error?.status === 429) return 'rate_limited'
  if (error?.status === 404 || error?.code === 'user_not_found') return 'not_found'
  return 'server_error'
}

/** Spec A3 section 5 strings for `/admin/users` (the action errors keep `ADMIN_ACCOUNT_COPY`). */
export const ADMIN_USERS_COPY = {
  title: 'Manage users',
  lead: 'Create accounts, reset passwords, rename, disable and delete accounts. A password you set is never shown again, so send it to the person privately.',
  accountsHeading: 'Accounts',
  createHeading: 'Create account',
  columns: { username: 'Username', status: 'Status', joined: 'Joined', lastSignIn: 'Last sign-in', shots: 'Shots' },
  adminBadge: 'Admin',
  active: 'Active',
  disabled: 'Disabled',
  never: 'Never',
  unknownUsername: 'Unknown username',
  thisAccount: 'this account',
  adminNote: 'Admin accounts cannot be disabled or deleted.',
  noUsernameNote: 'Rename this account before deleting it.',
  delete: 'Delete',
  deleteIntro: 'This removes the account and everything it owns:',
  deleteFinal: 'This cannot be undone.',
  deleteConfirm: 'Delete account',
  deleting: 'Deleting…',
  counting: 'Counting their Boards…',
  countFailed: "Couldn't count their Boards.",
  countAgain: 'Count again',
  typeToEnable: 'Type the username to enable Delete account.',
  empty: 'No accounts yet.',
  emptyNext: 'Create the first one below.',
  meLink: 'Manage users',
  reset: 'Reset password',
  rename: 'Rename',
  disable: 'Disable',
  enable: 'Enable',
  enabling: 'Enabling…',
  newPassword: 'New password',
  setPassword: 'Set password',
  setting: 'Setting…',
  newUsername: 'New username',
  renameHint: '3 to 20 letters, numbers or underscores. They sign in with the new username.',
  saveUsername: 'Save username',
  saving: 'Saving…',
  disableBody: "They can't sign in until you enable the account again, and an open session ends within the hour. Their Shots and Boards stay.",
  disableConfirm: 'Disable account',
  disabling: 'Disabling…',
  cancel: 'Cancel',
  usernameLabel: 'Username',
  usernameHint: "3 to 20 letters, numbers or underscores. Capitals don't matter.",
  passwordLabel: 'Password',
  passwordHint: 'At least 10 characters.',
  create: 'Create account',
  creating: 'Creating…',
  sameUsername: "That's already their username.",
  offline: LOGIN_COPY.offline,
} as const

const USERNAME_MESSAGES: readonly string[] = [LOGIN_COPY.usernameEmpty, LOGIN_COPY.usernameInvalid, ADMIN_USERS_COPY.sameUsername]

/** Disabled only while `bannedUntil` is set and later than `now`; a lapsed ban is Active. */
export function accountStatus(account: Pick<AdminAccount, 'bannedUntil'>, now: Date): 'active' | 'disabled' {
  return account.bannedUntil !== null && new Date(account.bannedUntil) > now ? 'disabled' : 'active'
}

/** A new array sorted by username A-Z; accounts without a username go last. */
export function sortAccounts<T extends Pick<AdminAccount, 'username'>>(accounts: readonly T[]): T[] {
  return [...accounts].sort((a, b) => {
    if (a.username === b.username) return 0
    if (a.username === null) return 1
    if (b.username === null) return -1
    return a.username < b.username ? -1 : 1
  })
}

/** Which form field an error belongs under; null means the form's alert line. */
export function adminErrorField(state: AdminActionState): 'username' | 'password' | null {
  if (state.status !== 'error') return null
  if (state.code === 'taken') return 'username'
  if (state.code === 'weak_password') return 'password'
  return state.code === 'invalid' && USERNAME_MESSAGES.includes(state.message) ? 'username' : null
}

/** The status line for a finished action. `rowUsername` is the account's name before the action. Never carries a password. */
export function successLine(state: AdminActionState, rowUsername: string | null): string {
  if (state.status !== 'done') return ''
  const who = rowUsername ?? ADMIN_USERS_COPY.thisAccount
  const subject = rowUsername ?? 'This account'
  switch (state.action) {
    case 'created':
      return `Account created for ${state.username ?? who}. Send the username and password to them privately; the password isn't shown again.`
    case 'reset':
      return `New password set for ${who}. Send it to them privately; their old password no longer works.`
    case 'renamed':
      return `${subject} is now ${state.username ?? ''}. Tell them their new username; they sign in with it from now on.`
    case 'disabled':
      return `${subject} is disabled. They can't sign in, and an open session ends within the hour.`
    case 'enabled':
      return `${subject} is enabled. They can sign in again.`
    case 'deleted':
      return `Deleted ${who}.`
  }
}

/** "17 October 2026": day month year in UTC, as the Shot dates. */
export function accountDateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** The field error the browser shows before anything is sent; null when the value passes (the server check is the rule). */
export function adminFieldCheck(field: 'username' | 'password', value: unknown): AdminActionState | null {
  if (field === 'password') {
    const problem = passwordProblem(value)
    return problem ? { status: 'error', code: 'weak_password', message: PASSWORD_ERRORS[problem] } : null
  }
  if (parseUsername(value) !== null) return null
  const empty = typeof value !== 'string' || value.trim() === ''
  return { status: 'error', code: 'invalid', message: empty ? LOGIN_COPY.usernameEmpty : LOGIN_COPY.usernameInvalid }
}

/** Why a Delete account did not happen (spec A4 section 5.4). */
export type DeleteAccountCode =
  | 'not_admin'
  | 'invalid'
  | 'mismatch'
  | 'admin_target'
  | 'not_found'
  | 'r2_error'
  | 'r2_unavailable'
  | 'recent_upload'
  | 'server_error'

/** What the Delete account action returns to its dialog. */
export type DeleteAccountState =
  | { status: 'idle' }
  | { status: 'done'; username: string }
  | { status: 'error'; code: DeleteAccountCode; message: string }

const R2_FAILED = "Couldn't delete all the photos. The account is still here and is now disabled; try again."

/**
 * The message for each Delete account error code. An R2 failure says the account is still there (spec A4 decision 1);
 * `server_error_disabled` is the server_error message once the disable step has run.
 */
export const DELETE_ACCOUNT_COPY = {
  not_admin: ADMIN_ACCOUNT_COPY.not_admin,
  invalid: ADMIN_ACCOUNT_COPY.invalid,
  mismatch: "That doesn't match the username. Type it exactly as shown.",
  admin_target: ADMIN_ACCOUNT_COPY.admin_target,
  not_found: ADMIN_ACCOUNT_COPY.not_found,
  r2_error: R2_FAILED,
  r2_unavailable: R2_FAILED,
  recent_upload: 'This account is now disabled. It started an upload in the last 11 minutes, so try again in 11 minutes.',
  server_error: ADMIN_ACCOUNT_COPY.server_error,
  server_error_disabled: 'Something went wrong. The account is still here and is now disabled; try again.',
} as const satisfies Record<DeleteAccountCode | 'server_error_disabled', string>

const count = (n: number) => n.toLocaleString('en-GB')

/** "3 Shots, and every photo they uploaded", singular for one. */
export function deleteShotsLine(n: number): string {
  return `${count(n)} ${n === 1 ? 'Shot' : 'Shots'}, and every photo they uploaded`
}

/** The Boards item of the delete dialog: zero has no second sentence. */
export function deleteBoardsLine(n: number): string {
  if (n === 0) return '0 Boards they created.'
  if (n === 1) return '1 Board they created. It disappears for every member; members keep their own Shots.'
  return `${count(n)} Boards they created. They disappear for every member; members keep their own Shots.`
}
