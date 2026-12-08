import 'server-only'
import { createClient } from '@/lib/supabase/server'

/** When the user last got an upload grant, through the admin-gated `admin_last_grant_at` RPC with the caller's client; null when never. */
export async function adminLastGrantAt(userId: string): Promise<{ status: 'loaded'; at: string | null } | { status: 'error' }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_last_grant_at', { p_user_id: userId })
  // The generated type says string, but the RPC returns null for no grants; anything unparseable fails closed.
  const at: unknown = data
  if (error || (at !== null && (typeof at !== 'string' || Number.isNaN(Date.parse(at))))) {
    console.error('adminLastGrantAt failed', { code: error?.code })
    return { status: 'error' }
  }
  return { status: 'loaded', at }
}
