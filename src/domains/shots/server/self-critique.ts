'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { selfCritiqueSchema, type SaveSelfCritiqueResult } from '../domain/self-critique'

const FAILED: SaveSelfCritiqueResult = { ok: false, error: 'failed' }

/** Saves, edits or (for empty text) clears the caller's Self-critique on one of their Shots; errors never echo the note or the id. */
export async function saveSelfCritique(shotId: unknown, text: unknown): Promise<SaveSelfCritiqueResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthenticated' }
  const parsed = selfCritiqueSchema.safeParse({ shotId, text })
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const { shotId: id, text: note } = parsed.data

  // Update first, insert on zero rows. Never upsert: the update grant is self_critique only, so a full-row upsert is refused (42501).
  const update = () => supabase.from('shot_notes').update({ self_critique: note }).eq('shot_id', id).eq('owner_id', user.id).select('shot_id')
  try {
    if (note === '') {
      const { error } = await supabase.from('shot_notes').delete().eq('shot_id', id).eq('owner_id', user.id)
      if (error) throw error
    } else {
      const first = await update()
      if (first.error) throw first.error
      if (first.data.length === 0) {
        const { error } = await supabase.from('shot_notes').insert({ shot_id: id, owner_id: user.id, self_critique: note })
        if (error) {
          if (error.code !== '23505') throw error
          // A concurrent first save won the insert: update its row, once.
          const retry = await update()
          if (retry.error) throw retry.error
          if (retry.data.length === 0) throw new Error('retry matched no row')
        }
      }
    }
  } catch (e) {
    console.error('saveSelfCritique failed', { code: typeof e === 'object' && e !== null && 'code' in e ? e.code : undefined }) // no text: it may carry the note
    return FAILED
  }
  revalidatePath(`/shots/${id}`)
  return { ok: true }
}
