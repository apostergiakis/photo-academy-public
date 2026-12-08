import { expect } from 'vitest'
import type { AssignMode } from '@/domains/challenges/domain/boards'
import { boardSettingsFixtures } from '../fixtures/board-settings'
import { admin, type TestUser } from './helpers'
import type { BoardSettings } from '@/domains/challenges'

/** The B1 valid fixture for a label. */
export function fixture(label: string): BoardSettings {
  const f = boardSettingsFixtures(new Date()).valid.find((v) => v.label === label)
  if (!f) throw new Error(`fixture missing: ${label}`)
  return f.settings
}

/** 'plain, separate, <mode>' for the three non-swap modes; 'blind swap' for swap (B1's AssignMode list). */
export const ASSIGN_MODES: readonly AssignMode[] = ['spin', 'creator', 'self', 'swap']
export const settingsFor = (mode: AssignMode): BoardSettings =>
  fixture(mode === 'swap' ? 'blind swap' : `plain, separate, ${mode}`)

export const TARGET_LOCKED = 'target_locked'
export const SWAP_STARTED = 'swap_started'
export const POOL_EMPTY = 'pool_empty'
export const POOL_SET = 'pool_set'
/** set_board_pool's cap on the snapshot size (free tier). */
export const MAX_POOL = 2000

/** Prompt refs shaped like built-in refs; the text is distinct per ref. */
export const REFS = ['colours/red', 'colours/blue', 'colours/green', 'colours/yellow', 'colours/purple'] as const
export const textOf = (ref: string) => `Prompt ${ref}`
/** A valid ref that is never in a test pool. */
export const NOT_IN_POOL = 'colours/orange'

/** The first n REFS as set_board_pool input. */
export const poolOf = (n: number = REFS.length) => REFS.slice(0, n).map((ref) => ({ ref, text: textOf(ref) }))

export const setPool = (by: { client: TestUser['client'] }, boardId: string, prompts: unknown) =>
  by.client.rpc('set_board_pool', { p_board_id: boardId, p_prompts: prompts })
/** Arrange: the owner snapshots the first n REFS as the Board's pool. */
export async function withPool(owner: TestUser, boardId: string, n: number = REFS.length): Promise<void> {
  expect((await setPool(owner, boardId, poolOf(n))).error).toBeNull()
}

/** set_member_target has no text argument: the text always comes from board_prompts. */
export const setTargetArgs = (boardId: string, memberId: string, ref: string | null, source: string) => ({
  p_board_id: boardId, p_member_id: memberId, p_ref: ref, p_source: source,
})
/** Creator mode: pick a ref from the pool. Drawn sources pass ref null (or a ref, to prove it is refused). */
export const setTarget = (by: { client: TestUser['client'] }, boardId: string, memberId: string, ref: string | null, source: string) =>
  by.client.rpc('set_member_target', setTargetArgs(boardId, memberId, ref, source))
/** Drawn sources (spin, self, swap): the database draws the ref. */
export const draw = (by: { client: TestUser['client'] }, boardId: string, memberId: string, source: string) =>
  setTarget(by, boardId, memberId, null, source)

export const startSwap = (by: { client: TestUser['client'] }, boardId: string) =>
  by.client.rpc('start_swap', { p_board_id: boardId })

export type TargetRow = { target_ref: string | null; target_text: string | null; target_source: string | null }
/** Arrange/read-back only (service role): a member's stored target. */
export async function targetOf(boardId: string, userId: string): Promise<TargetRow> {
  const { data, error } = await admin().from('board_members').select('target_ref, target_text, target_source')
    .eq('board_id', boardId).eq('user_id', userId).single()
  expect(error).toBeNull()
  return data as TargetRow
}
export const NO_TARGET: TargetRow = { target_ref: null, target_text: null, target_source: null }

/** A drawn target is a pool ref with the pool's text and the given source. */
export function expectDrawn(row: TargetRow, source: string, pool: readonly string[] = REFS) {
  expect(pool).toContain(row.target_ref)
  expect(row.target_text).toBe(textOf(row.target_ref!))
  expect(row.target_source).toBe(source)
}

/** Arrange/read-back only (service role): the Board's swap pairs. */
export async function adminSwaps(boardId: string) {
  const { data } = await admin().from('board_swaps').select('spinner_id, member_id').eq('board_id', boardId)
  return ((data ?? []) as { spinner_id: string; member_id: string }[]).sort((a, b) => a.spinner_id.localeCompare(b.spinner_id))
}

/** Arrange/read-back only (service role): who spins for this member. */
export async function spinnerFor(boardId: string, memberId: string): Promise<string> {
  const row = (await adminSwaps(boardId)).find((r) => r.member_id === memberId)
  if (!row) throw new Error('no swap row for member')
  return row.spinner_id
}
