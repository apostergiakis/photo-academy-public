import 'server-only'
import { redirect } from 'next/navigation'
import { verifiedUser } from './verified-user'

export type CurrentGearProfile = { status: 'loaded'; slug: string | null } | { status: 'error' }

/** The signed-in user's saved Gear profile slug (getUser, then an RLS-scoped read); redirects to /login when signed out. */
export async function currentGearProfile(): Promise<CurrentGearProfile> {
  const { supabase, user } = await verifiedUser()
  if (!user) redirect('/login') // the page checks itself: the proxy redirect is not the authorisation boundary (A2)

  const { data, error } = await supabase.from('profiles').select('gear_profile').eq('id', user.id).single()
  if (error) {
    console.error('currentGearProfile failed', { code: error.code })
    return { status: 'error' }
  }
  return { status: 'loaded', slug: data.gear_profile }
}
