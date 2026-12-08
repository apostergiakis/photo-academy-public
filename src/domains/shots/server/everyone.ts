import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { WallShot } from '../domain/walls'
import { asShots, failed, withThumbs } from './walls'

/** A wall Shot plus the settings the Everyone caption shows; nothing else of the EXIF leaves the database. */
export type EveryoneShot = WallShot & { deviceType: 'camera' | 'phone'; aperture: number | null; shutter: string | null; focalMm: number | null }

/** Other members' shared, not hidden Shots on one assignment, newest first, with signed thumbs (filters on top of RLS; signed out gives []). */
export async function everyoneWall(assignmentSlug: string, device: 'all' | 'camera' | 'phone'): Promise<EveryoneShot[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const base = supabase
    .from('shots')
    .select('id, created_at, taken_at, is_shared, is_hidden, device_type, aperture, shutter, focal_mm, shot_links!inner(assignment_slug)')
    .eq('shot_links.assignment_slug', assignmentSlug)
    .eq('is_shared', true)
    .eq('is_hidden', false)
    .neq('owner_id', user.id)
  // Only the two known values reach the query; anything else is "all".
  const { data, error } = await (device === 'camera' || device === 'phone' ? base.eq('device_type', device) : base).order('created_at', { ascending: false }).order('id', { ascending: false })
  if (error) failed('everyoneWall', error)
  const shots = await withThumbs(asShots(data))
  return shots.map((s, i) => {
    const r = data[i]!
    return { ...s, deviceType: r.device_type === 'phone' ? 'phone' : 'camera', aperture: r.aperture, shutter: r.shutter, focalMm: r.focal_mm }
  })
}

/** How many Shots Everyone shows for an assignment (same filters as the wall); 0 when signed out or unreadable, so a rail link never breaks a page. */
export async function everyoneCount(assignmentSlug: string): Promise<number> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return 0
  const { count, error } = await supabase
    .from('shots')
    .select('id, shot_links!inner(assignment_slug)', { count: 'exact', head: true })
    .eq('shot_links.assignment_slug', assignmentSlug)
    .eq('is_shared', true)
    .eq('is_hidden', false)
    .neq('owner_id', user.id)
  if (error) {
    console.error('everyoneCount failed', { code: error.code })
    return 0
  }
  return count ?? 0
}

/** The newest shared, not hidden Shots of other members on any assignment, for the Learn home strip (everyoneWall's filters without the slug; signed out gives []). */
export async function recentlyShared(limit = 8): Promise<WallShot[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase
    .from('shots')
    .select('id, created_at, taken_at, is_shared, is_hidden, shot_links!inner(assignment_slug)')
    .eq('is_shared', true)
    .eq('is_hidden', false)
    .neq('owner_id', user.id)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .order('assignment_slug', { referencedTable: 'shot_links' }) // the first link names the drill: keep it stable across loads
    .limit(limit)
  if (error) failed('recentlyShared', error)
  return withThumbs(asShots(data))
}
