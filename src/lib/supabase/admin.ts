import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { serverEnv } from '@/lib/env'

/**
 * Creates the secret-key client, or null when the key is not configured. The secret key bypasses RLS and has
 * exactly these permitted call sites: identity's sign-up action, to create the account after the invite check
 * (ADR 0019); identity's server/admin-accounts.ts, for createUser and updateUserById (ADR 0040); identity's
 * server/admin-delete.ts, for deleteUser only (ADR 0042); and identity's server/dispatch.ts, the push dispatcher
 * (ADR 0041). Any other use needs a new ADR.
 */
export function createAdminClient(): SupabaseClient | null {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = serverEnv()
  if (!SUPABASE_SECRET_KEY) return null
  return createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
