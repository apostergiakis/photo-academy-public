import 'server-only'
import { createClient } from '@/lib/supabase/server'

// Kept out of guess.ts: every export of a 'use server' file is a public endpoint, and this read is for server components only.

/** The signed-in viewer's own stored guess (technique slug) for a Shot, or null (also when signed out); throws when the read fails. */
export async function myGuess(shotId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  // RLS already limits the rows to the viewer's own; the guesser_id filter is defence in depth.
  const { data, error } = await supabase.from('technique_guesses').select('technique').eq('shot_id', shotId).eq('guesser_id', user.id).maybeSingle()
  if (error) throw new Error(`myGuess failed (${error.code})`)
  return data?.technique ?? null
}
