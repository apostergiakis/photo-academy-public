import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { loadCatalog } from '@/domains/learning'
import { formatPromptRef, type Deck } from '../domain/decks'
import type { TargetResult } from '../domain/member-targets-model'
import { loadBuiltinDecks } from './builtin-decks'

// The shared steps behind the target actions (targets.ts) and the draw after create and join (create-board.ts). A module of
// its own because every export of a 'use server' file becomes a public endpoint. Callers have run getUser() already.

type Db = SupabaseClient<Database>
type Fns = Database['public']['Functions']
const fail = (error: Extract<TargetResult, { ok: false }>['error']): TargetResult => ({ ok: false, error })
const DRAWN = ['spin', 'self', 'swap']

/** Maps a database error to a result; the message is never logged or returned (it can carry row data). */
function mapError(where: string, error: { code: string; message: string }): 'not_allowed' | 'locked' | 'invalid' | 'unavailable' {
  if (error.code === '42501') return 'not_allowed'
  if (error.code === '23514' || error.code === '22P02') return 'invalid'
  if (error.code === 'P0001' && /target_locked|swap_started/.test(error.message)) return 'locked'
  console.error(`${where} failed`, { code: error.code })
  return 'unavailable'
}

async function readBoard(supabase: Db, boardId: string) {
  const { data, error } = await supabase
    .from('boards')
    .select('id, owner_id, assign_mode, target_mode, deck_refs')
    .eq('id', boardId)
    .maybeSingle()
  if (error) throw new Error(`readBoard failed (${error.code})`)
  return data
}

/** The Board's prompt decks among the built-in ones (D1): user deck uuids and unknown slugs are ignored. */
async function boardDecks(deckRefs: readonly string[]): Promise<Deck[]> {
  const builtin = await loadBuiltinDecks((await loadCatalog()).lessons)
  return deckRefs.flatMap((slug) => builtin.filter((d) => d.kind === 'prompt' && d.slug === slug))
}

/**
 * Asks the database to draw a target for `memberId` (spin, self or swap by the Board's assign mode; `only` narrows the mode).
 * SQL draws from the Board's stored pool, so no ref or text is sent (p_ref omitted). When the pool is missing, the Board's
 * owner (`callerId`) re-snapshots it from the Board's built-in decks and the draw is retried once.
 */
export async function drawTarget(supabase: Db, boardId: string, memberId: string, callerId: string, only: readonly string[] = DRAWN): Promise<TargetResult> {
  try {
    const board = await readBoard(supabase, boardId)
    if (!board) return fail('not_allowed')
    const mode = board.assign_mode
    if (board.target_mode !== 'separate' || mode === null || !DRAWN.includes(mode) || !only.includes(mode)) return fail('not_allowed')
    const args = { p_board_id: boardId, p_member_id: memberId, p_source: mode } satisfies Fns['set_member_target']['Args']
    let { error } = await supabase.rpc('set_member_target', args)
    if (error?.code === 'P0001' && /pool_empty/.test(error.message) && board.owner_id === callerId) {
      if (!(await setBoardPool(supabase, boardId, await boardDecks(board.deck_refs)))) return fail('unavailable')
      ;({ error } = await supabase.rpc('set_member_target', args))
    }
    return error ? fail(mapError('drawTarget', error)) : { ok: true }
  } catch (e) {
    console.error('drawTarget failed', { name: e instanceof Error ? e.name : 'unknown' })
    return fail('unavailable')
  }
}

/** Creator mode: asks SQL to store the Board's own Prompt text for `ref`; SQL checks the ref against the pool (23514 is invalid). */
export async function setTarget(supabase: Db, boardId: string, memberId: string, ref: string): Promise<TargetResult> {
  try {
    const board = await readBoard(supabase, boardId)
    if (!board || board.target_mode !== 'separate' || board.assign_mode !== 'creator') return fail('not_allowed')
    const args = { p_board_id: boardId, p_member_id: memberId, p_ref: ref, p_source: 'creator' } satisfies Fns['set_member_target']['Args']
    const { error } = await supabase.rpc('set_member_target', args)
    if (!error) return { ok: true }
    return fail(mapError('setTarget', error))
  } catch (e) {
    console.error('setTarget failed', { name: e instanceof Error ? e.name : 'unknown' })
    return fail('unavailable')
  }
}

/** Starts the Blind Swap; SQL pairs the members (a derangement) and re-checks the owner. */
export async function startSwap(supabase: Db, boardId: string): Promise<TargetResult> {
  try {
    const { error } = await supabase.rpc('start_swap', { p_board_id: boardId } satisfies Fns['start_swap']['Args'])
    return error ? fail(mapError('startSwap', error)) : { ok: true }
  } catch (e) {
    console.error('startSwap failed', { name: e instanceof Error ? e.name : 'unknown' })
    return fail('unavailable')
  }
}

/** Stores the Board's resolved built-in prompt pool (set_board_pool) so SQL can draw from it; false when it could not be stored. */
export async function setBoardPool(supabase: Db, boardId: string, decks: readonly Deck[]): Promise<boolean> {
  const seen = new Map<string, string>()
  for (const d of decks) for (const p of d.prompts) seen.set(formatPromptRef({ kind: 'builtin', deck: d.slug, key: p.key }), p.text)
  const p_prompts = [...seen].map(([ref, text]) => ({ ref, text }))
  const { error } = await supabase.rpc('set_board_pool', { p_board_id: boardId, p_prompts } satisfies Fns['set_board_pool']['Args'])
  if (error) console.error('setBoardPool failed', { code: error.code })
  return !error
}
