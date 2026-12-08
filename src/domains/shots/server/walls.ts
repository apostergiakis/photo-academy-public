import 'server-only'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { LightboxShot } from '../domain/lightbox-model'
import { mergeWall, type WallShot } from '../domain/walls'
import { r2FailureCode } from './r2-failure'
import { shotImageUrls } from './shot-urls'

export type ShotDetail = LightboxShot & {
  links: { assignmentSlug: string; techniques: string[] }[]
  fullUrl: string | null
  isOwner: boolean
  /** The Spins this shot is linked to; the owner's only (spins are owner-only), [] for anyone else. */
  spinIds: string[]
  /** B6: the Boards this Shot is linked to (any the viewer can see; the page names only the ones they are a member of). */
  boardIds: string[]
  /** B6: who took it, for "Shot by <name>" from a board wall. */
  ownerId: string
  /** The viewer's own Self-critique; null for a non-owner (never read) or when none is saved. */
  note: string | null
}

const WALL_COLUMNS = 'id, created_at, taken_at, is_shared, is_hidden, shot_links!inner(assignment_slug)'

/** Signed URLs for rows RLS already returned; an R2 failure (or missing config) degrades to no URLs, not an error page. */
export async function signedUrls(ids: string[]) {
  try {
    return await shotImageUrls(ids)
  } catch (e) {
    console.error('wall signing failed', { code: r2FailureCode(e) })
    return new Map<string, { full: string; thumb: string }>()
  }
}

type WallRow = { id: string; created_at: string; taken_at: string | null; is_shared: boolean; is_hidden: boolean; shot_links: { assignment_slug?: string | null }[] }

export const asShots = (rows: WallRow[]): WallShot[] =>
  rows.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    takenAt: r.taken_at,
    isShared: r.is_shared,
    isHidden: r.is_hidden,
    assignmentSlugs: r.shot_links.flatMap((l) => (l.assignment_slug ? [l.assignment_slug] : [])),
    thumbUrl: null,
  }))

export async function withThumbs(shots: WallShot[]): Promise<WallShot[]> {
  const urls = await signedUrls(shots.map((s) => s.id))
  return shots.map((s) => ({ ...s, thumbUrl: urls.get(s.id)?.thumb ?? null }))
}

export function failed(what: string, error: { code?: string }): never {
  console.error(`${what} failed`, { code: error.code })
  throw new Error(`${what} failed`)
}

/** The caller's own Shots linked to one assignment, in posting order, with signed thumbs (owner_id filter on top of RLS; signed out gives []). */
export async function assignmentWall(assignmentSlug: string): Promise<WallShot[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase
    .from('shots')
    .select(WALL_COLUMNS)
    .eq('owner_id', user.id)
    .eq('shot_links.assignment_slug', assignmentSlug)
    .order('created_at')
    .order('id')
  if (error) failed('assignmentWall', error)
  return withThumbs(asShots(data))
}

/** The caller's own Shots linked to one Spin, oldest first, with signed thumbs (owner_id filter on top of RLS); a non-uuid or signed out gives []. */
export async function spinWall(spinId: unknown): Promise<WallShot[]> {
  const id = z.uuid().safeParse(spinId)
  if (!id.success) return []
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase
    .from('shots')
    .select(WALL_COLUMNS)
    .eq('owner_id', user.id)
    .eq('shot_links.spin_id', id.data)
    .order('created_at')
    .order('id')
  if (error) failed('spinWall', error)
  return withThumbs(asShots(data))
}

/**
 * One Board's Shots, oldest first, with signed thumbs: `members` is every member's Shots on the Board, `mine` only the
 * caller's. A non-uuid, signed out or a caller who is not a member of the Board gives [] (shared Shots are readable by
 * everyone under E3, so RLS alone would list a non-member the Board's shared Shots; the membership check is only so no
 * wall renders for them, RLS stays the access control).
 */
export async function boardWall(boardId: unknown, scope: 'members' | 'mine' = 'members'): Promise<WallShot[]> {
  const id = z.uuid().safeParse(boardId)
  if (!id.success) return []
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const member = await supabase.from('board_members').select('user_id').eq('board_id', id.data).eq('user_id', user.id).maybeSingle()
  if (member.error) failed('boardWall', member.error)
  if (!member.data) return []
  const base = supabase.from('shots').select(WALL_COLUMNS).eq('shot_links.board_id', id.data)
  const { data, error } = await (scope === 'mine' ? base.eq('owner_id', user.id) : base).order('created_at').order('id')
  if (error) failed('boardWall', error)
  return withThumbs(asShots(data))
}

/**
 * Who posted each Shot on one Board and which Bingo cell its link marks, in posting order, ids only (nothing is signed): the board page groups and counts with it
 * next to boardWall's thumbs. The caller has already read the Board under RLS; the rows are the Shots RLS lets them see. Throws when the read fails.
 */
export async function boardShotOwners(boardId: unknown): Promise<{ id: string; ownerId: string; cellId: string | null }[]> {
  const id = z.uuid().safeParse(boardId)
  if (!id.success) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('shots').select('id, owner_id, shot_links!inner(board_id, board_cell_id)').eq('shot_links.board_id', id.data).order('created_at').order('id')
  if (error) failed('boardShotOwners', error)
  return data.map((s) => ({ id: s.id, ownerId: s.owner_id, cellId: s.shot_links[0]?.board_cell_id ?? null }))
}

/**
 * For each of the caller's Spins in `spinIds` that has Shots: the first two thumb URLs in posting order (null = did not
 * sign) and the Shot count. A Spin with no Shots is absent. Reads only the caller's own Shots (owner_id on top of RLS).
 */
export async function spinThumbs(spinIds: readonly string[]): Promise<Record<string, { urls: (string | null)[]; count: number }>> {
  const ids = z.array(z.uuid()).safeParse(spinIds)
  if (!ids.success || ids.data.length === 0) return {}
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return {}
  const { data, error } = await supabase
    .from('shots')
    .select('id, shot_links!inner(spin_id)')
    .eq('owner_id', user.id)
    .in('shot_links.spin_id', ids.data)
    .order('created_at')
    .order('id')
  if (error) failed('spinThumbs', error)
  const bySpin = new Map<string, string[]>()
  for (const s of data) for (const l of s.shot_links) if (l.spin_id) bySpin.set(l.spin_id, [...(bySpin.get(l.spin_id) ?? []), s.id])
  const urls = await signedUrls([...new Set([...bySpin.values()].flatMap((shots) => shots.slice(0, 2)))])
  return Object.fromEntries([...bySpin].map(([spin, shots]) => [spin, { urls: shots.slice(0, 2).map((id) => urls.get(id)?.thumb ?? null), count: shots.length }]))
}

/** A lesson's wall: shots linked to its drills, plus shots tagged with the lesson as a technique (capstones). */
export async function lessonWall(lessonSlug: string, assignmentSlugs: string[]): Promise<WallShot[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const byTechnique = supabase
    .from('shots')
    .select('id, created_at, taken_at, is_shared, is_hidden, shot_links!inner(assignment_slug, techniques)')
    .eq('owner_id', user.id)
    .contains('shot_links.techniques', [lessonSlug])
    .order('created_at')
    .order('id')
  const byDrill =
    assignmentSlugs.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from('shots').select(WALL_COLUMNS).eq('owner_id', user.id).in('shot_links.assignment_slug', assignmentSlugs).order('created_at').order('id')
  const [a, b] = await Promise.all([byDrill, byTechnique])
  if (a.error) failed('lessonWall', a.error)
  if (b.error) failed('lessonWall', b.error)
  return withThumbs(mergeWall(asShots(a.data), asShots(b.data)))
}

/** One Shot the caller can read, with its links and a signed full-size URL; null for a bad id or no readable row. */
export async function shotDetail(id: unknown): Promise<ShotDetail | null> {
  const parsed = z.uuid().safeParse(id)
  if (!parsed.success) return null
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('shots')
    .select('id, owner_id, created_at, taken_at, is_shared, is_hidden, device_type, aperture, shutter, iso, focal_mm, lens, shot_links(assignment_slug, techniques, spin_id, board_id)')
    .eq('id', parsed.data)
    .maybeSingle()
  if (error) failed('shotDetail', error)
  if (!data) return null
  const urls = await signedUrls([data.id])
  const { shot_links, device_type, owner_id, ...shot } = data
  const isOwner = user?.id === owner_id
  let note: string | null = null
  if (user && isOwner) {
    const { data: row, error: noteError } = await supabase.from('shot_notes').select('self_critique').eq('shot_id', data.id).eq('owner_id', user.id).maybeSingle()
    if (noteError) failed('shotDetail note', noteError)
    note = row?.self_critique ?? null
  }
  return {
    ...shot,
    isOwner,
    ownerId: owner_id,
    boardIds: shot_links.flatMap((l) => (l.board_id ? [l.board_id] : [])),
    note,
    device_type: device_type === 'phone' ? 'phone' : 'camera',
    links: shot_links.flatMap((l) => (l.assignment_slug ? [{ assignmentSlug: l.assignment_slug, techniques: l.techniques }] : [])),
    spinIds: isOwner ? shot_links.flatMap((l) => (l.spin_id ? [l.spin_id] : [])) : [],
    fullUrl: urls.get(data.id)?.full ?? null,
  }
}
