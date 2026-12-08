'use server'
import 'server-only'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import type { createClient } from '@/lib/supabase/server'
import {
  ADMIN_ACCOUNT_COPY,
  adminAuthErrorCode,
  DISABLE_BAN_DURATION,
  type AdminAction,
  type AdminActionCode,
  type AdminActionState,
} from '../domain/admin-accounts'
import type { AuthErrorLike } from '../domain/auth-errors'
import { PASSWORD_ERRORS, passwordProblem } from '../domain/credentials'
import { LOGIN_COPY } from '../domain/login-state'
import { parseUsername, toAuthEmail } from '../domain/username'
import { isAdmin } from './is-admin'
import { verifiedUser } from './verified-user'

// ADR 0040/0042: this file is the call site of the service-role client for createUser and updateUserById; deleteUser
// lives in admin-delete.ts, which is not an endpoint. Every auth.admin call runs after getUser() and isAdmin() on the
// caller in the same request; reads never use it.

type Caller = Awaited<ReturnType<typeof createClient>>
type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>

const UserId = z.uuid()

const fail = (code: AdminActionCode, message: string = ADMIN_ACCOUNT_COPY[code]): AdminActionState => ({
  status: 'error',
  code,
  message,
})

/** FormData guard, then the caller's verified user and is_admin; returns the caller client or the refusal. */
async function adminCaller(formData: unknown): Promise<{ supabase: Caller; callerId: string } | AdminActionState> {
  if (!(formData instanceof FormData)) return fail('invalid')
  const { supabase, user } = await verifiedUser()
  if (!user) return fail('not_admin')
  if (!(await isAdmin())) return fail('not_admin')
  return { supabase, callerId: user.id }
}

function parsedUserId(formData: FormData): string | null {
  const parsed = UserId.safeParse(formData.get('userId'))
  return parsed.success ? parsed.data : null
}

function usernameOrFail(formData: FormData): string | AdminActionState {
  const raw = formData.get('username')
  const username = parseUsername(raw)
  if (username) return username
  return fail('invalid', typeof raw === 'string' && raw.trim() !== '' ? LOGIN_COPY.usernameInvalid : LOGIN_COPY.usernameEmpty)
}

function passwordOrFail(formData: FormData): string | AdminActionState {
  const raw = formData.get('password')
  const problem = passwordProblem(raw)
  if (problem || typeof raw !== 'string') return fail('weak_password', PASSWORD_ERRORS[problem ?? 'empty'])
  return raw
}

/**
 * Creates the service-role client and makes the one auth.admin call. Logs status and code only, never messages,
 * which can echo a password.
 */
async function authAdmin(
  name: string,
  action: AdminAction,
  call: (admin: AdminClient) => Promise<{ error: AuthErrorLike | null }>,
  username?: string,
  endsCallerSession = false,
): Promise<AdminActionState> {
  const admin = createAdminClient()
  if (!admin) {
    console.error(`${name}: SUPABASE_SECRET_KEY is not set`)
    return fail('server_error')
  }
  try {
    const { error } = await call(admin)
    if (error) {
      console.error(`${name} failed`, { status: error.status, code: error.code })
      return fail(adminAuthErrorCode(error))
    }
  } catch {
    console.error(`${name} failed`)
    return fail('server_error')
  }
  // Supabase revokes the caller's sessions when they change their own password, so the post-action render could
  // not refresh cookies: send them to sign in. redirect() throws, and sits outside the try/catch above.
  if (endsCallerSession) redirect('/login')
  else revalidatePath('/admin/users')
  return username === undefined ? { status: 'done', action } : { status: 'done', action, username }
}

/** Creates an account with a username and password (email confirmed, no mail sent). Admin only. */
export async function createAccount(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const gate = await adminCaller(formData)
  if ('status' in gate) return gate
  const username = usernameOrFail(formData)
  if (typeof username !== 'string') return username
  const password = passwordOrFail(formData)
  if (typeof password !== 'string') return password
  return authAdmin(
    'createAccount',
    'created',
    (admin) => admin.auth.admin.createUser({ email: toAuthEmail(username), password, email_confirm: true }),
    username,
  )
}

/** Sets a new password on the target account. Admin only. */
export async function resetPassword(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const gate = await adminCaller(formData)
  if ('status' in gate) return gate
  const userId = parsedUserId(formData)
  if (!userId) return fail('invalid')
  const password = passwordOrFail(formData)
  if (typeof password !== 'string') return password
  return authAdmin(
    'resetPassword',
    'reset',
    (admin) => admin.auth.admin.updateUserById(userId, { password }),
    undefined,
    userId === gate.callerId,
  )
}

/**
 * Renames the target account by changing its auth address; refuses a username another account holds.
 * Admin only.
 */
export async function renameAccount(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const gate = await adminCaller(formData)
  if ('status' in gate) return gate
  const userId = parsedUserId(formData)
  if (!userId) return fail('invalid')
  const username = usernameOrFail(formData)
  if (typeof username !== 'string') return username
  // GoTrue answers a rename onto a taken address with an uncoded 500, so "taken" is decided here, through the
  // is_admin-gated RPC. A rename racing this check still hits that 500 and returns server_error: safe, just less exact.
  const { data, error } = await gate.supabase.rpc('admin_accounts').eq('username', username)
  if (error) {
    console.error('renameAccount pre-check failed', { code: error.code })
    return fail('server_error')
  }
  if (data.some((row) => row.user_id !== userId)) return fail('taken')
  return authAdmin(
    'renameAccount',
    'renamed',
    (admin) => admin.auth.admin.updateUserById(userId, { email: toAuthEmail(username), email_confirm: true }),
    username,
  )
}

/** Bans the target account from signing in; refuses an admin account. Admin only. */
export async function disableAccount(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const gate = await adminCaller(formData)
  if ('status' in gate) return gate
  const userId = parsedUserId(formData)
  if (!userId) return fail('invalid')
  const { data, error } = await gate.supabase.rpc('admin_target_is_admin', { p_user_id: userId })
  if (error) {
    console.error('disableAccount target check failed', { code: error.code })
    return fail('server_error')
  }
  if (data === true) return fail('admin_target')
  if (data !== false) return fail('server_error') // fail closed on anything but an explicit "not an admin"
  return authAdmin('disableAccount', 'disabled', (admin) =>
    admin.auth.admin.updateUserById(userId, { ban_duration: DISABLE_BAN_DURATION }),
  )
}

/** Lifts the ban on the target account. Admin only. */
export async function enableAccount(_prev: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const gate = await adminCaller(formData)
  if ('status' in gate) return gate
  const userId = parsedUserId(formData)
  if (!userId) return fail('invalid')
  return authAdmin('enableAccount', 'enabled', (admin) => admin.auth.admin.updateUserById(userId, { ban_duration: 'none' }))
}
