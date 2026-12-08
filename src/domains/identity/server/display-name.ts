'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { parseDisplayName, type DisplayNameState } from '../domain/display-name'

async function save(input: unknown): Promise<{ ok: boolean; cleared: boolean }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, cleared: false }
  const parsed = parseDisplayName(typeof input === 'object' && input !== null && 'displayName' in input ? input.displayName : undefined)
  if (!parsed.ok) return { ok: false, cleared: false }
  // The patch is exactly { display_name }; RLS limits it to the caller's row and .select() exposes a no-op as zero rows.
  const { data, error } = await supabase.from('profiles').update({ display_name: parsed.value }).eq('id', user.id).select('id')
  if (error) {
    console.error('updateDisplayName failed', { code: error.code })
    return { ok: false, cleared: false }
  }
  if (!data || data.length === 0) return { ok: false, cleared: false }
  revalidatePath('/', 'layout') // Me and the board pages read it
  return { ok: true, cleared: parsed.value === null }
}

/** Saves the caller's display name on their own profile row; an empty string clears it. */
export async function updateDisplayNameAction(input: { displayName: string }): Promise<{ ok: boolean }> {
  return { ok: (await save(input)).ok }
}

/** The Me form's action (works without JavaScript): the same write, from the form's `displayName` field. */
export async function updateDisplayNameForm(_prev: DisplayNameState, formData: FormData): Promise<DisplayNameState> {
  if (!(formData instanceof FormData)) return { status: 'error' }
  const displayName = formData.get('displayName')
  if (!parseDisplayName(displayName).ok) return { status: 'invalid' }
  const result = await save({ displayName })
  return result.ok ? { status: 'saved', cleared: result.cleared } : { status: 'error' }
}
