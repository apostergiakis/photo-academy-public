import 'server-only'
import { cache } from 'react'
import { resolveZone } from '../domain/zones'
import { verifiedUser } from './verified-user'

/** The signed-in user's saved home zone (getUser, then an RLS-scoped read); null when unset, signed out or on error. */
export const homeZone = cache(async (): Promise<string | null> => {
  const { supabase, user } = await verifiedUser()
  if (!user) return null
  const { data, error } = await supabase.from('profiles').select('home_timezone').eq('id', user.id).single()
  if (error) {
    console.error('homeZone failed', { code: error.code })
    return null
  }
  // The DB CHECK accepts any well-formed name; only a listed canonical zone leaves this function.
  return resolveZone(data.home_timezone)
})
