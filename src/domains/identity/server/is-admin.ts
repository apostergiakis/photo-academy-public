import 'server-only'
import { unstable_rethrow } from 'next/navigation'
import { verifiedUser } from './verified-user'

/** Whether the signed-in user is an admin: their own `profiles.is_admin` under RLS. Fails closed (false when signed out, on error, or for anything but true); it only decides what is shown, RLS and the RPC are the gate. */
export async function isAdmin(): Promise<boolean> {
  try {
    const { supabase, user } = await verifiedUser()
    if (!user) return false
    const { data, error } = await supabase.from('profiles').select('is_admin').eq('id', user.id).maybeSingle()
    if (error) {
      console.error('isAdmin failed', { code: error.code })
      return false
    }
    return data?.is_admin === true
  } catch (e) {
    unstable_rethrow(e) // Next's own control-flow errors (cookies() during prerender) must reach Next
    console.error('isAdmin failed')
    return false
  }
}
