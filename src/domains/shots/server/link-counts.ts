import 'server-only'
import { createClient } from '@/lib/supabase/server'

/** For each assignment this shot links to, how many of the caller's own shots link to it; signed out gives []. */
export async function ownLinkCounts(shotId: string): Promise<{ assignmentSlug: string; count: number }[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const mine = await supabase.from('shot_links').select('assignment_slug').eq('shot_id', shotId)
  if (mine.error) return fail(mine.error)
  // A spin link has a null slug: it is not an assignment, so it never counts toward progress.
  const slugs = [...new Set(mine.data.flatMap((r) => (r.assignment_slug ? [r.assignment_slug] : [])))]
  if (slugs.length === 0) return []
  // Scoped to owner_id explicitly, not just by RLS: shot_links reads widen in later PRDs and completion is sticky.
  const own = await supabase
    .from('shots')
    .select('id, shot_links!inner(assignment_slug)')
    .eq('owner_id', user.id)
    .in('shot_links.assignment_slug', slugs)
  if (own.error) return fail(own.error)
  return slugs.map((assignmentSlug) => ({
    assignmentSlug,
    count: own.data.filter((s) => s.shot_links.some((l) => l.assignment_slug === assignmentSlug)).length,
  }))
}

function fail(error: { code?: string }): never {
  console.error('ownLinkCounts failed', { code: error.code })
  throw new Error('ownLinkCounts failed')
}
