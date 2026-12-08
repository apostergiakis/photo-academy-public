'use server'
import { createClient } from '@/lib/supabase/server'
import { resolveZone, type HomeZoneState } from '../domain/zones'

const FAILED: HomeZoneState = { status: 'error' }

async function write(home_timezone: string | null): Promise<boolean> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return false
  // RLS limits the update to the caller's row; .select() exposes a silent no-op as zero rows.
  const { data, error } = await supabase.from('profiles').update({ home_timezone }).eq('id', user.id).select('id')
  if (error) {
    console.error('home zone write failed', { code: error.code })
    return false
  }
  return !!data && data.length > 0
}

/** Saves the caller's home zone (legacy names stored canonical); unlisted zones, no user, an RLS no-op or a DB failure return error. */
export async function saveHomeZone(zone: unknown): Promise<HomeZoneState> {
  const canonical = resolveZone(zone)
  if (!canonical) return FAILED
  return (await write(canonical)) ? { status: 'saved', zone: canonical } : FAILED
}

/** Clears the caller's home zone. */
export async function clearHomeZone(): Promise<HomeZoneState> {
  return (await write(null)) ? { status: 'cleared' } : FAILED
}
