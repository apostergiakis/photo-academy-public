'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { ReactionState } from '../domain/reactions'
import { reactionPrompts } from './reaction-prompts'

const input = z.object({ shotId: z.uuid(), promptKey: z.string(), on: z.enum(['1', '0']) })

/** Sets (`on=1`) or retracts (`on=0`) the caller's Reaction on another member's Shot. Sending the wanted state makes a retry or double tap safe. RLS refuses an own, private or hidden Shot (42501, `gone`). */
export async function toggleReaction(_prev: ReactionState, formData: FormData): Promise<ReactionState> {
  if (!(formData instanceof FormData)) return { status: 'invalid' }
  const parsed = input.safeParse({ shotId: formData.get('shotId'), promptKey: formData.get('promptKey'), on: formData.get('on') })
  if (!parsed.success || !(await reactionPrompts()).some((p) => p.key === parsed.data.promptKey)) return { status: 'invalid' }
  const { shotId, promptKey, on } = parsed.data
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { status: 'unauthenticated' }
  // No .select() and no reactor_id filter: the reactor holds no read grant on that column, and the policy scopes the rows.
  const { error } =
    on === '1'
      ? await supabase.from('reactions').insert({ shot_id: shotId, prompt_key: promptKey })
      : await supabase.from('reactions').delete().eq('shot_id', shotId).eq('prompt_key', promptKey)
  if (error && !(on === '1' && error.code === '23505')) {
    if (on === '1' && error.code === '42501') return { status: 'gone' }
    console.error('toggleReaction failed', { code: error.code }) // code only: DB messages can carry row data
    return { status: 'error' }
  }
  revalidatePath('/', 'layout') // the owner's marker and list
  return { status: on === '1' ? 'on' : 'off' }
}
