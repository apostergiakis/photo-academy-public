import { expect } from 'vitest'
import type { BoardSettings, Snapshot } from '@/domains/challenges'
import { boardCodeArgs, removeBoardMemberArgs, toCreateBoardArgs } from '@/domains/challenges/domain/board-rpc'
import { VALID_BOARD_SETTINGS } from '../fixtures/board-settings'
import { admin, makeUser, type TestUser } from './helpers'

/** The one generic join error (DL-0045): wrong, regenerated, closed or full all look the same. */
export const BOARD_CODE_INVALID = 'board_code_invalid'
export const OWNER_CANNOT_LEAVE = 'board_owner_cannot_leave'
export const RAISED = 'P0001'

const first = VALID_BOARD_SETTINGS[0]
if (!first) throw new Error('VALID_BOARD_SETTINGS is empty')
/** 'plain, same target' from B1's shared fixtures. */
export const PLAIN: BoardSettings = first.settings

/** Distinct Bingo cells, in grid order. */
export const cellsFor = (n: number): Snapshot[] =>
  Array.from({ length: n }, (_, i) => ({ ref: `colours/cell-${i + 1}`, text: `Cell ${i + 1}` }))

/** The user creates a Board through the RPC (the only way in) and gets its id. */
export async function createBoard(u: TestUser, settings: BoardSettings = PLAIN, cells: Snapshot[] = []): Promise<string> {
  const { data, error } = await u.client.rpc('create_board', toCreateBoardArgs(settings, cells))
  expect(error).toBeNull()
  expect(typeof data).toBe('string')
  return data as string
}

/** The creator reads their Board code (owner-only table). */
export async function boardCode(owner: TestUser, boardId: string): Promise<string> {
  const { data, error } = await owner.client.from('board_codes').select('code').eq('board_id', boardId).single()
  expect(error).toBeNull()
  return (data as { code: string }).code
}

export async function joinBoard(u: TestUser, code: string): Promise<void> {
  const { error } = await u.client.rpc('join_board', boardCodeArgs(code))
  expect(error).toBeNull()
}

export async function removeMember(by: TestUser, boardId: string, userId: string): Promise<void> {
  const { error } = await by.client.rpc('remove_board_member', removeBoardMemberArgs(boardId, userId))
  expect(error).toBeNull()
}

/** Arrange only (service role): moves the Board's dates into the past so ends_at has passed. */
export async function endBoard(boardId: string): Promise<void> {
  const day = 86_400_000
  const { error } = await admin()
    .from('boards')
    .update({ created_at: new Date(Date.now() - 2 * day).toISOString(), ends_at: new Date(Date.now() - day).toISOString() })
    .eq('id', boardId)
  expect(error).toBeNull()
}

/** Arrange only (service role): sets closed_at. */
export async function closeBoardAsAdmin(boardId: string): Promise<void> {
  expect((await admin().from('boards').update({ closed_at: new Date().toISOString() }).eq('id', boardId)).error).toBeNull()
}

export type Cast = { creator: TestUser; member: TestUser; removed: TestUser; leaver: TestUser; outsider: TestUser }

/**
 * The truth-table cast on one Board: the creator, a member, a member the creator removed, a member who left, and
 * a signed-in non-member. The removed member and the leaver were members first, so their denials are removals.
 */
export async function castBoard(settings: BoardSettings = PLAIN, cells: Snapshot[] = []) {
  const [creator, member, removed, leaver, outsider] = await Promise.all([
    makeUser(), makeUser(), makeUser(), makeUser(), makeUser(),
  ])
  const cast: Cast = { creator, member, removed, leaver, outsider }
  const boardId = await createBoard(creator, settings, cells)
  const code = await boardCode(creator, boardId)
  for (const u of [member, removed, leaver]) await joinBoard(u, code)
  await removeMember(creator, boardId, removed.id)
  await removeMember(leaver, boardId, leaver.id)
  return { ...cast, boardId, code }
}
