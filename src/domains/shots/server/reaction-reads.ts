import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { ReactionPrompt } from '../domain/reactions'
import { reactionPrompts } from './reaction-prompts'
import { failed } from './walls'

// Only granted columns are selected (prompt_key, shot_id): reactor_id and created_at would answer 42501, and are never shown.

/** Distinct prompts reacted on an own Shot, in prompt-file order; never counts, never names. Unknown keys are dropped. */
export async function ownerReactions(shotId: string): Promise<ReactionPrompt[]> {
  const given = new Set(await keysOn(shotId, 'ownerReactions'))
  return (await reactionPrompts()).filter((p) => given.has(p.key))
}

async function keysOn(shotId: string, what: string): Promise<string[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('reactions').select('prompt_key').eq('shot_id', shotId)
  if (error) failed(what, error)
  return data.map((r) => r.prompt_key)
}

/** The viewer's own Reaction keys on one Shot (RLS scopes the rows to the reactor). */
export const myReactions = (shotId: string) => keysOn(shotId, 'myReactions')

/** Which of the viewer's own Shots have any Reaction: a yes/no per Shot, no counts. */
export async function ownReactedShotIds(shotIds: string[]): Promise<Set<string>> {
  if (shotIds.length === 0) return new Set()
  const supabase = await createClient()
  const { data, error } = await supabase.from('reactions').select('shot_id').in('shot_id', shotIds)
  if (error) failed('ownReactedShotIds', error)
  return new Set(data.map((r) => r.shot_id))
}
