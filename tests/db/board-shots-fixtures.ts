import { expect } from 'vitest'
import { boardSettingsFixtures } from '../fixtures/board-settings'
import { cellsFor, createBoard } from './boards-fixtures'
import { admin, type TestUser } from './helpers'
import { createShotArgs, grantUpload } from './shots-fixtures'

/** SQLSTATE B3's create_shot raises for "board closed or not a member" (one error, so it is not a membership oracle). */
export const BOARD_NOT_POSTABLE = 'PB001'
export const FOREIGN_KEY_VIOLATION = '23503'

/** A bingo 3x3 Board with nine cells, created by the user. */
export async function bingoBoard(u: TestUser): Promise<string> {
  const bingo = boardSettingsFixtures(new Date()).valid.find((f) => f.label === 'bingo 3, pool 9')
  if (!bingo) throw new Error('fixture missing')
  return createBoard(u, bingo.settings, cellsFor(9))
}

/** The Board's cell ids as a member reads them, in grid order. */
export async function cellIds(u: TestUser, boardId: string): Promise<string[]> {
  const { data, error } = await u.client.from('board_cells').select('id').eq('board_id', boardId).order('position')
  expect(error).toBeNull()
  return (data ?? []).map((r) => (r as { id: string }).id)
}

export type BoardLinkEl = { board_id: string; board_cell_id?: string }
export const boardEl = (board_id: string, board_cell_id?: string): BoardLinkEl =>
  board_cell_id ? { board_id, board_cell_id } : { board_id }

/**
 * The real path: grant, then create_shot with the given link elements. Returns the Shot id. Fails the calling test
 * (not just a denial) when the call errors, so use it only to arrange a Shot the caller may post.
 */
export async function postShot(
  u: TestUser,
  links: Record<string, unknown>[],
  o: { shared?: boolean } = {},
): Promise<string> {
  const id = await grantUpload(u)
  const { error } = await u.client.rpc('create_shot', createShotArgs(id, { p_links: links, p_is_shared: o.shared ?? false }))
  expect(error).toBeNull()
  return id
}

/** Arrange only (service role): link rows of a Shot, for read-back. */
export async function adminLinkRows(shotId: string) {
  const { data } = await admin().from('shot_links').select('assignment_slug, spin_id, board_id, board_cell_id').eq('shot_id', shotId)
  return (data ?? []) as { assignment_slug: string | null; spin_id: string | null; board_id: string | null; board_cell_id: string | null }[]
}

export async function adminShotOwner(shotId: string): Promise<string | null> {
  const { data } = await admin().from('shots').select('owner_id').eq('id', shotId)
  return (data?.[0] as { owner_id: string } | undefined)?.owner_id ?? null
}
