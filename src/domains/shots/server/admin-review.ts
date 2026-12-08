import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { ReportQueueItem } from '../domain/admin-review'
import { shotImageUrls } from './shot-urls'

// Reads stay out of the 'use server' module: a server action is a public endpoint, these are not.
export type { ReportQueueItem, ResolveState } from '../domain/admin-review'
export { resolveShotReports } from './admin-review-action'

/** Open Reports the caller's RLS lets them read (admins only), grouped by Shot, oldest first report first, with a signed thumb each; never reads who reported. Signed out gives []; a failed read throws. */
export async function reportQueue(): Promise<ReportQueueItem[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  // ponytail: one read, PostgREST's 1000-row cap; page it if open reports ever approach that.
  const { data, error } = await supabase.from('reports').select('shot_id, reason, created_at').is('resolved_at', null).order('created_at', { ascending: true })
  if (error) {
    console.error('reportQueue failed', { code: error.code })
    throw new Error('reportQueue failed')
  }
  const groups = new Map<string, { firstReportedAt: string; reasons: Map<string, number>; count: number }>()
  for (const r of data) {
    const g = groups.get(r.shot_id) ?? { firstReportedAt: r.created_at, reasons: new Map<string, number>(), count: 0 }
    g.count += 1
    g.reasons.set(r.reason, (g.reasons.get(r.reason) ?? 0) + 1)
    groups.set(r.shot_id, g)
  }
  if (groups.size === 0) return []
  const urls = await shotImageUrls([...groups.keys()])
  return [...groups].map(([shotId, g]) => ({
    shotId,
    thumbUrl: urls.get(shotId)?.thumb ?? null,
    reasons: [...g.reasons].map(([reason, count]) => ({ reason, count })),
    reportCount: g.count,
    firstReportedAt: g.firstReportedAt,
  }))
}

/** How many Shots have open Reports the caller can read (what the queue shows); 0 signed out or when RLS returns none; a failed read throws so the Me link can drop the count. */
export async function openReportCount(): Promise<number> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return 0
  const { data, error } = await supabase.from('reports').select('shot_id').is('resolved_at', null)
  if (error) {
    console.error('openReportCount failed', { code: error.code })
    throw new Error('openReportCount failed')
  }
  return new Set(data.map((r) => r.shot_id)).size
}
