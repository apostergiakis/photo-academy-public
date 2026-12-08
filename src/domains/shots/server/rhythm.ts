import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { rhythm, type RhythmResult } from '../domain/rhythm'

const WINDOW_MS = 28 * 86_400_000

/** The signed-in user's rhythm over their linked Shots of the last 28 days; throws on a failed read so the route can drop the line. */
export async function myRhythm(): Promise<RhythmResult> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('unauthenticated')
  const now = new Date()
  const { data, error } = await supabase
    .from('shots')
    .select('created_at, shot_links!inner(assignment_slug)')
    .eq('owner_id', user.id)
    .gte('created_at', new Date(now.getTime() - WINDOW_MS).toISOString())
  if (error) throw new Error(error.message)
  return rhythm(data.map((r) => r.created_at), now)
}
