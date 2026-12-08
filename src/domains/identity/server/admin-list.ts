import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { AdminAccountList } from '../domain/admin-accounts'

/**
 * Every account for the admin list, read through the is_admin-gated `admin_accounts()` RPC with the caller's
 * client, never the service role. Not a server action: pages call it on the server.
 */
export async function listAccounts(): Promise<AdminAccountList> {
  const supabase = await createClient()
  // count: 'exact' because PostgREST silently truncates at max_rows; a short list must fail, never show as complete.
  const { data, error, count } = await supabase.rpc('admin_accounts', undefined, { count: 'exact' })
  if (error || count === null || count !== data.length) {
    console.error('listAccounts failed', { code: error?.code })
    return { status: 'error' }
  }
  return {
    status: 'loaded',
    accounts: data.map((row) => ({
      userId: row.user_id,
      username: row.username,
      createdAt: row.created_at,
      lastSignInAt: row.last_sign_in_at,
      bannedUntil: row.banned_until,
      isAdmin: row.is_admin,
    })),
  }
}
