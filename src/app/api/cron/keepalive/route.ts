import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { serverEnv } from '@/lib/env'
import { isAuthorized } from './is-authorized'

/** Daily read that keeps the hosted Supabase project active. Vercel cron sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request): Promise<Response> {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, CRON_SECRET } = serverEnv()
  if (!isAuthorized(request.headers.get('authorization'), CRON_SECRET)) return new Response(null, { status: 401 })

  try {
    const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    // keepalive() is a committed `select 1`, so it counts as database activity; a denied table read would roll back.
    const { data, error } = await supabase.rpc('keepalive')
    if (!error && data === 1) return new Response('ok', { status: 200 })
    console.error('keepalive failed', { code: error?.code })
  } catch {
    console.error('keepalive failed', { code: 'fetch' })
  }
  return new Response('keep-alive failed', { status: 502 })
}
