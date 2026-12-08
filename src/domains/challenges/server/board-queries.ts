import 'server-only'
import { createClient } from '@/lib/supabase/server'
import type { BoardMetaKind } from '../domain/board-form-model'
import { boardStatus, boardTimerEndsAt } from '../domain/boards'
import type { PoolDeck, TargetMember, TargetViewMode } from '../domain/member-targets-model'

// Reads for the Boards pages, through the user's client: RLS limits every row to Boards the user is a member of.

const LIST_COLUMNS = 'id, name, ends_at, closed_at, created_at, board_members(count)'
const BOARD_COLUMNS = 'id, owner_id, name, shared_target_text, extra_credit_text, shots_required, ends_at, closed_at, timer_minutes, target_mode, grid_size, board_members(count)'

const isoOrNull = (d: string | null) => (d === null ? null : new Date(d))

/** The signed-in user's Boards, open first and then closed, each group newest first; throws when the read fails. */
export async function myBoards(now: Date = new Date()) {
  const supabase = await createClient()
  const { data, error } = await supabase.from('boards').select(LIST_COLUMNS).order('created_at', { ascending: false })
  if (error) throw new Error(`myBoards failed (${error.code})`)
  const rows = data.map((b) => ({
    id: b.id,
    name: b.name,
    members: b.board_members[0]?.count ?? 0,
    endsAt: b.ends_at,
    closed: boardStatus({ closedAt: isoOrNull(b.closed_at), endsAt: isoOrNull(b.ends_at), timerEndsAt: null }, now).status === 'closed',
  }))
  return [...rows.filter((r) => !r.closed), ...rows.filter((r) => r.closed)]
}

/** One Board by id, or null when it is absent or the user is not a member (RLS); throws when the read fails. */
export async function boardDetail(id: string, now: Date = new Date()) {
  const supabase = await createClient()
  const { data, error } = await supabase.from('boards').select(BOARD_COLUMNS).eq('id', id).maybeSingle()
  if (error) throw new Error(`boardDetail failed (${error.code})`)
  if (!data) return null
  return {
    id: data.id,
    ownerId: data.owner_id,
    name: data.name,
    sharedTargetText: data.shared_target_text,
    extraCreditText: data.extra_credit_text,
    shotsRequired: data.shots_required,
    endsAt: data.ends_at,
    targetMode: data.target_mode === 'grid' || data.target_mode === 'separate' ? data.target_mode : ('same' as const),
    gridSize: data.grid_size === 3 ? (3 as const) : data.grid_size === 5 ? (5 as const) : null,
    members: data.board_members[0]?.count ?? 0,
    closed: boardStatus({ closedAt: isoOrNull(data.closed_at), endsAt: isoOrNull(data.ends_at), timerEndsAt: null }, now).status === 'closed',
  }
}

/** The Board's invite code, or null for anyone but its creator (board_codes is owner-select only); throws when the read fails. */
export async function boardInviteCode(boardId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('board_codes').select('code').eq('board_id', boardId).maybeSingle()
  if (error) throw new Error(`boardInviteCode failed (${error.code})`) // code only, never the row
  return data?.code ?? null
}

export type BoardTargets = {
  /** For the meta line: same target, separate targets or Blind Swap. */
  kind: BoardMetaKind
  /** The card mode, or null for a Board with one shared target. */
  mode: TargetViewMode | null
  /** Members with their target, name and whether they have a board Shot; empty when `mode` is null. */
  members: TargetMember[]
  /** True once the Blind Swap has started (boards.swap_started_at is set). */
  swapStarted: boolean
  /** The member the viewer spins for (their own board_swaps row), or null. */
  swapMemberId: string | null
  deckRefs: string[]
}

// Both columns are nullable in SQL though the generated type says string; a member the RPC does not list has neither.
const namesOf = (n: { username: string | null; display_name: string | null } | undefined) =>
  ({ username: n?.username ?? null, displayName: n?.display_name ?? null })

const isMode = (v: string | null): v is TargetViewMode => v === 'spin' || v === 'creator' || v === 'self' || v === 'swap'

/**
 * How a Board's targets look to `viewerId`, all through the viewer's own RLS: members and their targets, names via
 * board_member_names, who has a board Shot, and the viewer's swap pairing. Null when the Board is absent; throws when a read fails.
 */
export async function boardTargets(boardId: string, viewerId: string): Promise<BoardTargets | null> {
  const supabase = await createClient()
  const board = await supabase.from('boards').select('target_mode, assign_mode, deck_refs, swap_started_at').eq('id', boardId).maybeSingle()
  if (board.error) throw new Error(`boardTargets failed (${board.error.code})`)
  if (!board.data) return null
  const { target_mode: targetMode, assign_mode: assign, deck_refs: deckRefs } = board.data
  const mode = targetMode === 'separate' && isMode(assign) ? assign : null
  if (mode === null) return { kind: 'same', mode, members: [], swapStarted: false, swapMemberId: null, deckRefs }

  const [members, names, shots, swap] = await Promise.all([
    supabase.from('board_members').select('user_id, joined_at, target_text').eq('board_id', boardId),
    supabase.rpc('board_member_names', { p_board_id: boardId }),
    supabase.from('shots').select('owner_id, shot_links!inner(board_id)').eq('shot_links.board_id', boardId),
    supabase.from('board_swaps').select('member_id').eq('board_id', boardId).eq('spinner_id', viewerId).maybeSingle(),
  ])
  for (const r of [members, names, shots, swap]) if (r.error) throw new Error(`boardTargets failed (${r.error.code})`)
  const nameOf = new Map((names.data ?? []).map((n) => [n.user_id, n]))
  const withShot = new Set((shots.data ?? []).map((s) => s.owner_id))
  const rows = members.data ?? []
  return {
    kind: mode === 'swap' ? 'swap' : 'separate',
    mode,
    members: rows.map((m) => ({
      userId: m.user_id,
      ...namesOf(nameOf.get(m.user_id)),
      joinedAt: m.joined_at,
      targetText: m.target_text,
      hasShot: withShot.has(m.user_id),
    })),
    swapStarted: board.data.swap_started_at !== null,
    swapMemberId: swap.data?.member_id ?? null,
    deckRefs,
  }
}

/** The Board's stored Prompt pool (board_prompts, readable by members) grouped by deck slug for the creator's editor; throws when the read fails. */
export async function boardPool(boardId: string): Promise<PoolDeck[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('board_prompts').select('ref, text').eq('board_id', boardId)
  if (error) throw new Error(`boardPool failed (${error.code})`)
  const decks = new Map<string, PoolDeck>()
  for (const { ref, text } of data) {
    const slug = ref.split('/')[0] ?? ref
    const deck = decks.get(slug) ?? { title: slug, prompts: [] }
    decks.set(slug, { ...deck, prompts: [...deck.prompts, { ref, text }] })
  }
  return [...decks.values()]
}

/** When the Board's timer ends (G8: counted from creation), as an ISO instant; null when it has no timer or is absent. Throws when the read fails. */
export async function boardTimerEnd(boardId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('boards').select('created_at, timer_minutes').eq('id', boardId).maybeSingle()
  if (error) throw new Error(`boardTimerEnd failed (${error.code})`)
  return data ? (boardTimerEndsAt(new Date(data.created_at), data.timer_minutes)?.toISOString() ?? null) : null
}

/** Every member with their name, for a Board with one shared target (the separate modes get theirs from boardTargets); no targets, no Shots. Throws when a read fails. */
export async function boardRoster(boardId: string): Promise<TargetMember[]> {
  const supabase = await createClient()
  const [members, names] = await Promise.all([
    supabase.from('board_members').select('user_id, joined_at').eq('board_id', boardId),
    supabase.rpc('board_member_names', { p_board_id: boardId }),
  ])
  for (const r of [members, names]) if (r.error) throw new Error(`boardRoster failed (${r.error.code})`)
  const nameOf = new Map((names.data ?? []).map((n) => [n.user_id, n]))
  return (members.data ?? []).map((m) => ({ userId: m.user_id, ...namesOf(nameOf.get(m.user_id)), joinedAt: m.joined_at, targetText: null, hasShot: false }))
}

/** The Boards in `ids` the user is a member of, with their names (RLS drops the rest); throws when the read fails. */
export async function boardNames(ids: readonly string[]): Promise<{ id: string; name: string }[]> {
  if (ids.length === 0) return []
  const supabase = await createClient()
  const { data, error } = await supabase.from('boards').select('id, name').in('id', [...ids])
  if (error) throw new Error(`boardNames failed (${error.code})`)
  return data
}

/** A member's display name, else their username, as the Board's members see it; null when neither (or the viewer is no member). Throws when the read fails. */
export async function boardMemberName(boardId: string, userId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('board_member_names', { p_board_id: boardId })
  if (error) throw new Error(`boardMemberName failed (${error.code})`)
  const { username, displayName } = namesOf(data.find((n) => n.user_id === userId))
  return displayName?.trim() || username
}

/** What the Boards list adds to each row, keyed by Board id: the Board's kind, Shots each, the viewer's target and how many board Shots they posted. Throws when a read fails. */
export async function boardRowExtras(viewerId: string): Promise<Map<string, { mode: 'same' | 'separate' | 'grid'; required: number; targetText: string | null; mine: number }>> {
  const supabase = await createClient()
  const [boards, mine, shots] = await Promise.all([
    supabase.from('boards').select('id, target_mode, shots_required, shared_target_text'),
    supabase.from('board_members').select('board_id, target_text').eq('user_id', viewerId),
    supabase.from('shots').select('shot_links!inner(board_id)').eq('owner_id', viewerId).not('shot_links.board_id', 'is', null),
  ])
  for (const r of [boards, mine, shots]) if (r.error) throw new Error(`boardRowExtras failed (${r.error.code})`)
  const own = new Map((mine.data ?? []).map((m) => [m.board_id, m.target_text]))
  const posted = new Map<string, number>()
  for (const s of shots.data ?? []) for (const l of s.shot_links) if (l.board_id) posted.set(l.board_id, (posted.get(l.board_id) ?? 0) + 1)
  return new Map(
    (boards.data ?? []).map((b) => {
      const mode = b.target_mode === 'separate' || b.target_mode === 'grid' ? b.target_mode : 'same'
      return [b.id, { mode, required: b.shots_required, targetText: mode === 'separate' ? (own.get(b.id) ?? null) : b.shared_target_text, mine: posted.get(b.id) ?? 0 }]
    }),
  )
}

/** The Board's Bingo cells in `position` order, read under the member's RLS (board_cells: members read); throws when the read fails. */
export async function boardCells(boardId: string): Promise<{ id: string; position: number; text: string }[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('board_cells').select('id, position, prompt_text').eq('board_id', boardId).order('position')
  if (error) throw new Error(`boardCells failed (${error.code})`)
  return data.map((c) => ({ id: c.id, position: c.position, text: c.prompt_text }))
}
