'use server'
import 'server-only'
import { refresh } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { GuessResult } from '../domain/guess-model'

// Guess the Technique (design spec B8 §7). A public endpoint: it authenticates and validates itself, and the database decides
// whether the member may guess (RLS on technique_guesses). Right or wrong is never decided here; nothing but ok/error returns.
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*\/[a-z0-9]+(-[a-z0-9]+)*$/ // same shape as private.valid_techniques
const input = z.object({ shotId: z.uuid(), technique: z.string().max(100).regex(SLUG) })

/** Records the signed-in member's one guess for a Shot. */
export async function guessTechniqueAction(raw: unknown): Promise<GuessResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthenticated' }
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  try {
    const { error } = await supabase.from('technique_guesses').insert({ shot_id: parsed.data.shotId, guesser_id: user.id, technique: parsed.data.technique })
    // refresh() re-renders the open page from the server: the stored guess reveals the answer, or the page shows it is gone.
    if (!error || error.code === '23505') { // 23505: guessed in another tab, the stored guess wins
      refresh()
      return { ok: true }
    }
    if (error.code === '42501') {
      refresh()
      return { ok: false, error: 'not_guessable' }
    }
    console.error('guessTechnique failed', { code: error.code }) // the code only: never the message, shot or technique
  } catch {
    console.error('guessTechnique failed', { code: 'thrown' })
  }
  return { ok: false, error: 'server_error' }
}
