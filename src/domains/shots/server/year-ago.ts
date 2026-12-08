import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { PairCandidate } from '../domain/pairs'
import { yearAgoShots, yearAgoWindow } from '../domain/year-ago'
import { shotImageUrls } from './shot-urls'

export type YearAgoShot = PairCandidate & { assignmentSlugs: string[]; thumbUrl: string | null }

/** The caller's shots from around today's date last year (owner filter, G6 applied, at most 3, nearest first) with signed thumbnails; [] on any read failure. */
export async function myYearAgo(now: Date = new Date()): Promise<YearAgoShot[]> {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { from, to } = yearAgoWindow(now)
    // The window by taken_at, or by created_at when taken_at is null; the pure filter then applies G6 and the cap.
    const range = `and(taken_at.gte.${from},taken_at.lt.${to}),and(taken_at.is.null,created_at.gte.${from},created_at.lt.${to})`
    const [shots, pairs] = await Promise.all([
      supabase.from('shots').select('id, created_at, taken_at, shot_links(assignment_slug)').eq('owner_id', user.id).or(range),
      supabase.from('shot_pairs').select('before_shot_id').eq('owner_id', user.id),
    ])
    if (shots.error || pairs.error) {
      console.error('myYearAgo failed', { code: (shots.error ?? pairs.error)?.code })
      return []
    }
    const candidates = shots.data.map((r) => ({
      id: r.id,
      takenAt: r.taken_at,
      createdAt: r.created_at,
      assignmentSlugs: r.shot_links.flatMap((l) => (l.assignment_slug ? [l.assignment_slug] : [])),
    }))
    const kept = yearAgoShots(candidates, pairs.data.map((p) => ({ before: { id: p.before_shot_id } })), now)
    if (kept.length === 0) return []
    const urls = await shotImageUrls(kept.map((s) => s.id))
    return kept.map((s) => ({ ...s, thumbUrl: urls.get(s.id)?.thumb ?? null }))
  } catch {
    console.error('myYearAgo failed')
    return []
  }
}
