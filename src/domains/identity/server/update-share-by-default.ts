'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { parseShareDefaultChoice, type ShareDefaultState } from '../domain/share-default'

const FAILED: ShareDefaultState = { status: 'error' }

/**
 * Saves the caller's share-by-default setting. Other form keys are ignored; the write is exactly { share_by_default }.
 * It never touches shots: the setting only pre-selects the upload sheet switch.
 */
export async function updateShareByDefault(_prev: ShareDefaultState, formData: FormData): Promise<ShareDefaultState> {
  if (!(formData instanceof FormData)) return FAILED
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return FAILED

  const on = parseShareDefaultChoice(formData.get('share_by_default'))
  if (on === null) return FAILED

  // RLS limits the update to the caller's row; .select() exposes a silent no-op as zero rows.
  const { data, error } = await supabase.from('profiles').update({ share_by_default: on }).eq('id', user.id).select('id')
  if (error) {
    console.error('updateShareByDefault failed', { code: error.code })
    return FAILED
  }
  if (!data || data.length === 0) return FAILED
  // Me and the (app) layout (UploadSheet's shareByDefault) both read it.
  revalidatePath('/', 'layout')
  return { status: 'saved', on }
}
