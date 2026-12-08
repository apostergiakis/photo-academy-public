import 'server-only'
import { createClient } from '@/lib/supabase/server'

/** How many Boards the user created, through the admin-gated `admin_boards_created` RPC with the caller's client. Never a fake zero. */
export async function adminBoardsCreated(userId: string): Promise<{ status: 'loaded'; count: number } | { status: 'error' }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_boards_created', { p_user_id: userId })
  // The RPC returns a bigint, which supabase-js may hand over as a numeric string.
  const count = typeof data === 'number' ? data : typeof data === 'string' && /^\d+$/.test(data) ? Number(data) : NaN
  if (error || !Number.isSafeInteger(count) || count < 0) {
    console.error('adminBoardsCreated failed', { code: error?.code })
    return { status: 'error' }
  }
  return { status: 'loaded', count }
}
