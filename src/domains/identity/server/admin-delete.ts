import 'server-only'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import type { DeleteAccountCode } from '../domain/admin-accounts'
import { isAdmin } from './is-admin'
import { verifiedUser } from './verified-user'

// ADR 0042: the one call site of the Auth admin deleteUser. Deliberately NOT 'use server', so no endpoint deletes an Auth
// user; only the route-level delete action calls deleteAuthUser, after the R2 purge succeeded.

type Refusal = { status: 'error'; code: Extract<DeleteAccountCode, 'not_admin' | 'invalid' | 'admin_target' | 'not_found' | 'server_error'> }

/** Whether the target is an admin, through the admin-gated `admin_target_is_admin` RPC; fails closed on anything but a boolean. */
export async function isAdminTarget(userId: string): Promise<{ status: 'loaded'; isAdmin: boolean } | { status: 'error' }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_target_is_admin', { p_user_id: userId })
  if (error || typeof data !== 'boolean') {
    console.error('isAdminTarget failed', { code: error?.code })
    return { status: 'error' }
  }
  return { status: 'loaded', isAdmin: data }
}

/** One account's username, read through the admin-gated `admin_accounts` RPC with the caller's client. */
export async function accountUsername(
  userId: string,
): Promise<{ status: 'loaded'; username: string | null } | { status: 'not_found' } | { status: 'error' }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_accounts').eq('user_id', userId)
  if (error) {
    console.error('accountUsername failed', { code: error.code })
    return { status: 'error' }
  }
  const row = data[0]
  return row ? { status: 'loaded', username: row.username } : { status: 'not_found' }
}

/**
 * Deletes the Auth user (rows cascade). Re-checks getUser, is_admin and the admin-target refusal before the
 * service-role client exists. The caller must have purged the account's R2 objects first.
 */
export async function deleteAuthUser(userId: string): Promise<{ status: 'done' } | Refusal> {
  const { user } = await verifiedUser()
  if (!user || !(await isAdmin())) return { status: 'error', code: 'not_admin' }
  const id = z.uuid().safeParse(userId)
  if (!id.success) return { status: 'error', code: 'invalid' }
  const target = await isAdminTarget(id.data)
  if (target.status === 'error') return { status: 'error', code: 'server_error' }
  if (target.isAdmin) return { status: 'error', code: 'admin_target' }

  const admin = createAdminClient()
  if (!admin) {
    console.error('deleteAuthUser: SUPABASE_SECRET_KEY is not set')
    return { status: 'error', code: 'server_error' }
  }
  try {
    const { error } = await admin.auth.admin.deleteUser(id.data)
    if (error) {
      console.error('deleteAuthUser failed', { status: error.status, code: error.code }) // never the message
      return { status: 'error', code: error.status === 404 || error.code === 'user_not_found' ? 'not_found' : 'server_error' }
    }
  } catch {
    console.error('deleteAuthUser failed')
    return { status: 'error', code: 'server_error' }
  }
  return { status: 'done' }
}
