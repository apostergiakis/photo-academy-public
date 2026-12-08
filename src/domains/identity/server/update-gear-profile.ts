'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { parseGearChoice, type GearPickerState } from '../domain/gear'
import { loadGearProfiles } from './gear-profiles'

const FAILED: GearPickerState = { status: 'error' }

/** Saves the caller's Gear profile (`none` clears it); an unknown slug, a missing user, an RLS no-op or a DB failure all return error. */
export async function updateGearProfile(_prev: GearPickerState, formData: FormData): Promise<GearPickerState> {
  if (!(formData instanceof FormData)) return FAILED
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return FAILED

  const allowed = (await loadGearProfiles()).map((p) => p.slug)
  const choice = parseGearChoice(formData.get('gear_profile'), allowed)
  if (!choice.ok) return FAILED
  const { slug } = choice

  // RLS limits the update to the caller's row; .select() exposes a silent no-op as zero rows.
  const { data, error } = await supabase.from('profiles').update({ gear_profile: slug }).eq('id', user.id).select('id')
  if (error) {
    console.error('updateGearProfile failed', { code: error.code })
    return FAILED
  }
  if (!data || data.length === 0) return FAILED
  revalidatePath('/me')
  revalidatePath('/learn', 'layout') // Learn filters by gear
  return { status: 'saved', slug }
}
