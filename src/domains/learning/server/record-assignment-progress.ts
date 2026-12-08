import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { isComplete } from '../domain/progress'
import { loadCatalog } from './catalog'

/** Records every assignment whose linked-shot count reached `shots_required`; idempotent, so a retried confirm is safe. */
export async function recordAssignmentProgress(
  linked: { assignmentSlug: string; count: number }[],
): Promise<{ ok: true } | { ok: false; error: 'unauthenticated' | 'server_error' }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthenticated' }
  const catalog = await loadCatalog()
  // Exact slug lookup: the counts come from shot_links rows, which may name slugs content no longer has.
  const rows = linked.flatMap((l) => {
    const a = catalog.assignments.find((x) => x.slug === l.assignmentSlug)
    return a && isComplete(l.count, a.shots_required) ? [{ user_id: user.id, assignment_slug: a.slug }] : []
  })
  if (rows.length === 0) return { ok: true }
  // ON CONFLICT DO NOTHING: the table grants INSERT only, so completed_at can never be rewritten.
  const { error } = await supabase.from('assignment_progress').upsert(rows, { onConflict: 'user_id,assignment_slug', ignoreDuplicates: true })
  if (error) {
    console.error('recordAssignmentProgress failed', { code: error.code })
    return { ok: false, error: 'server_error' }
  }
  return { ok: true }
}
