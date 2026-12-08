import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY
if (!url || !anonKey) throw new Error('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set for DB tests')

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }

/** Service-role client: ARRANGE ONLY (create users). Never assert access through it: it bypasses RLS. */
export const admin = (): SupabaseClient => {
  const key = process.env.SUPABASE_SECRET_KEY
  if (!key) throw new Error('SUPABASE_SECRET_KEY must be set to arrange DB tests')
  return createClient(url, key, noSession)
}

/** A signed-out client with the public publishable key. */
export const anon = (): SupabaseClient => createClient(url, anonKey, noSession)

export type TestUser = { id: string; username: string; client: SupabaseClient }

/**
 * Creates a user the way sign-up does (ADR 0018/0019: `<username>@users.invalid`, confirmed, service role) and
 * returns an anon-key client signed in as that user, so every query runs under RLS.
 */
export async function makeUser(): Promise<TestUser> {
  const username = `db_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const email = `${username}@users.invalid`
  const password = `pw-${crypto.randomUUID()}`
  const created = await admin().auth.admin.createUser({ email, password, email_confirm: true })
  if (created.error || !created.data.user) throw new Error(`createUser failed: ${created.error?.message}`)
  const client = anon()
  const signedIn = await client.auth.signInWithPassword({ email, password })
  if (signedIn.error) throw new Error(`sign-in failed: ${signedIn.error.message}`)
  return { id: created.data.user.id, username, client }
}
