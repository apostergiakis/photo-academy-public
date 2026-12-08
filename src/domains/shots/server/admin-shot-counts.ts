import 'server-only'
import { createClient } from '@/lib/supabase/server'

/** Shots per account for `/admin/users`, or an error with no database text. */
export type AdminShotCounts = { status: 'loaded'; counts: Record<string, number> } | { status: 'error' }

/** Shot count per owner from the admin-gated `admin_shot_counts()` RPC, with the caller's client. An account with no Shots is absent from `counts`. */
export async function adminShotCounts(): Promise<AdminShotCounts> {
  const supabase = await createClient()
  // count: 'exact' because PostgREST silently truncates at max_rows; a short list must fail, never show as complete.
  const { data, error, count } = await supabase.rpc('admin_shot_counts', undefined, { count: 'exact' })
  if (error || count === null || count !== data.length) {
    console.error('adminShotCounts failed', { code: error?.code })
    return { status: 'error' }
  }
  return { status: 'loaded', counts: Object.fromEntries(data.map((row) => [row.owner_id, row.shot_count])) }
}
