import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { ArchiveFilters } from '../domain/archive'
import type { WallShot } from '../domain/walls'
import { asShots, failed, withThumbs } from './walls'

/** The caller's own Shots, newest first, with signed thumbs. Course matches the assignment slug prefix, so those filters join the links (inner); no filter keeps unlinked Shots. */
export async function myShots(filters: ArchiveFilters): Promise<WallShot[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const joined = filters.course !== null || filters.assignment !== null || !!filters.board
  let query = supabase
    .from('shots')
    .select(joined ? 'id, created_at, taken_at, is_shared, is_hidden, shot_links!inner(assignment_slug)' : 'id, created_at, taken_at, is_shared, is_hidden, shot_links(assignment_slug)')
    .eq('owner_id', user.id)
  // The course slug must be a catalog course (parseArchiveFilters); catalog slugs are folder names, so a `_` or `%` in one
  // would widen the match, but only within the caller's own Shots (owner filter and RLS).
  if (filters.course !== null) query = query.like('shot_links.assignment_slug', `${filters.course}/%`)
  if (filters.assignment !== null) query = query.eq('shot_links.assignment_slug', filters.assignment)
  if (filters.board) query = query.eq('shot_links.board_id', filters.board)
  if (filters.device !== null) query = query.eq('device_type', filters.device)
  if (filters.shared) query = query.eq('is_shared', true)
  const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
  if (error) failed('myShots', error)
  // ponytail: all own Shots (at most 2,000) in one page with lazy thumbs; paginate if a full archive is slow on a phone.
  return withThumbs(asShots(data))
}

/** How many Shots the caller owns; null when signed out or the count fails (Me shows its error line, the layout still renders). */
export async function shotCount(): Promise<number | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { count, error } = await supabase.from('shots').select('id', { count: 'exact', head: true }).eq('owner_id', user.id)
  if (error) {
    console.error('shotCount failed', { code: error.code })
    return null
  }
  return count
}

/** How many of the caller's own Shots are shared (hidden ones included, as the Shared filter); null when signed out or the count fails. */
export async function sharedShotCount(): Promise<number | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { count, error } = await supabase.from('shots').select('id', { count: 'exact', head: true }).eq('owner_id', user.id).eq('is_shared', true)
  if (error) {
    console.error('sharedShotCount failed', { code: error.code })
    return null
  }
  return count
}
