'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { parseThemeChoice, type AppearanceState } from '../domain/theme'

const FAILED: AppearanceState = { status: 'error' }

/** Saves the caller's accent or scheme (one per submit); bad input, no user, an RLS no-op or a DB failure return error. */
export async function updateAppearance(_prev: AppearanceState, formData: FormData): Promise<AppearanceState> {
  if (!(formData instanceof FormData)) return FAILED
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return FAILED

  const choice = parseThemeChoice({ theme_accent: formData.get('theme_accent'), theme_scheme: formData.get('theme_scheme') })
  if (!choice) return FAILED

  const patch = choice.field === 'accent' ? { theme_accent: choice.value } : { theme_scheme: choice.value }
  // RLS limits the update to the caller's row; .select() exposes a silent no-op as zero rows.
  const { data, error } = await supabase.from('profiles').update(patch).eq('id', user.id).select('id')
  if (error) {
    console.error('updateAppearance failed', { code: error.code })
    return FAILED
  }
  if (!data || data.length === 0) return FAILED
  // The layout puts the theme on <html>, so every page needs the new value, not just /me.
  revalidatePath('/', 'layout')
  return { status: 'saved', ...choice }
}
