import 'server-only'
import { z } from 'zod'
import type { Database } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/server'
import { BOARD_CODE, boardCodeArgs, boardIdArgs, removeBoardMemberArgs, toCreateBoardArgs } from '../domain/board-rpc'
import { boardStatus, validateBoardSettings, type BoardError } from '../domain/boards'
import { MAX_PROMPT_REF_LENGTH, MAX_PROMPT_TEXT_LENGTH } from '../domain/limits'

// Typed wrappers over the boards RPCs (migration `boards`, B2). The database re-checks every rule; these validate
// at the boundary and map errcodes to result codes. Never log a Board code or a DB message (DL-0045).

export type { BoardError }
export type Fail = { ok: false; error: BoardError }
export const fail = (error: BoardError): Fail => ({ ok: false, error })

type Fns = Database['public']['Functions']
const cellsSchema = z
  .array(z.object({ ref: z.string().trim().min(1).max(MAX_PROMPT_REF_LENGTH), text: z.string().trim().min(1).max(MAX_PROMPT_TEXT_LENGTH) }))
  .max(25)
const codeSchema = z.string().regex(BOARD_CODE)
const idSchema = z.uuid()

export function mapError(where: string, error: { code: string; message: string }): Fail {
  if (error.code === 'P0001' && error.message === 'board_code_invalid') return fail('board_code_invalid')
  if (error.code === 'P0001' && error.message === 'board_owner_cannot_leave') return fail('owner_cannot_leave')
  if (error.code === 'P0001' && error.message === 'swap_started') return fail('swap_started') // expected refusal: leave and remove are blocked while an open Board's swap runs
  if (error.code === 'P0001' && error.message === 'board_invite_invalid') return fail('board_invite_invalid') // expected refusal for every invite failure (F3)
  if (error.code === '42501') return fail('forbidden')
  if (error.code === '53400') return fail('limit_reached')
  if (error.code === '23514' || error.code === '23505') return fail('invalid')
  console.error(`${where} failed`, { code: error.code }) // code only: messages can carry row data
  return fail('server_error')
}

/** A user-scoped client for the signed-in user, or null when signed out. */
export async function signedIn() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user ? supabase : null
}

/** The signed-in user's open Boards, newest first (RLS returns only Boards they are a member of; closed or ended ones are dropped). Signed out gives []. */
export async function openBoards(now = new Date()): Promise<{ id: string; name: string; createdAt: string }[]> {
  const supabase = await signedIn()
  if (!supabase) return []
  const { data, error } = await supabase.from('boards').select('id, name, created_at, ends_at, closed_at').is('closed_at', null).order('created_at', { ascending: false })
  if (error) {
    console.error('openBoards failed', { code: error.code })
    throw new Error('openBoards failed')
  }
  return data
    .filter((b) => boardStatus({ closedAt: null, endsAt: b.ends_at ? new Date(b.ends_at) : null, timerEndsAt: null }, now).status === 'open')
    .map((b) => ({ id: b.id, name: b.name, createdAt: b.created_at }))
}

/** Creates a Board (and its code and Bingo cells) owned by the signed-in user; returns its id. */
export async function createBoard(settings: unknown, cells: unknown = []): Promise<{ ok: true; boardId: string } | Fail> {
  const valid = validateBoardSettings(settings, new Date())
  const parsedCells = cellsSchema.safeParse(cells)
  if (!valid.ok || !parsedCells.success) return fail('invalid')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const args = toCreateBoardArgs(valid.settings, parsedCells.data) satisfies Fns['create_board']['Args']
  const { data, error } = await supabase.rpc('create_board', args)
  if (error) return mapError('createBoard', error)
  return { ok: true, boardId: data }
}

/** The Board a code would let the signed-in user join, or null for any code that would not (DL-0045). */
export async function joinBoardPreview(code: unknown): Promise<{ ok: true; board: { id: string; name: string } | null } | Fail> {
  const parsed = codeSchema.safeParse(code)
  if (!parsed.success) return { ok: true, board: null }
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { data, error } = await supabase.rpc('join_board_preview', boardCodeArgs(parsed.data) satisfies Fns['join_board_preview']['Args'])
  if (error) return mapError('joinBoardPreview', error)
  const row = data[0]
  return { ok: true, board: row ? { id: row.board_id, name: row.name } : null }
}

/** Joins the signed-in user to the code's Board (a member joining again is ok); returns the Board id. */
export async function joinBoard(code: unknown): Promise<{ ok: true; boardId: string } | Fail> {
  const parsed = codeSchema.safeParse(code)
  if (!parsed.success) return fail('board_code_invalid')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { data, error } = await supabase.rpc('join_board', boardCodeArgs(parsed.data) satisfies Fns['join_board']['Args'])
  if (error) return mapError('joinBoard', error)
  return { ok: true, boardId: data }
}

/** The owner replaces the Board code; the old one stops working at once. Returns the new code. */
export async function regenerateBoardCode(boardId: unknown): Promise<{ ok: true; code: string } | Fail> {
  const parsed = idSchema.safeParse(boardId)
  if (!parsed.success) return fail('invalid')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { data, error } = await supabase.rpc('regenerate_board_code', boardIdArgs(parsed.data) satisfies Fns['regenerate_board_code']['Args'])
  if (error) return mapError('regenerateBoardCode', error)
  return { ok: true, code: data }
}

/** The owner removes a member, or a member passes their own id to leave (the creator cannot leave). */
export async function removeBoardMember(boardId: unknown, userId: unknown): Promise<{ ok: true } | Fail> {
  const b = idSchema.safeParse(boardId)
  const u = idSchema.safeParse(userId)
  if (!b.success || !u.success) return fail('invalid')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const args = removeBoardMemberArgs(b.data, u.data) satisfies Fns['remove_board_member']['Args']
  const { error } = await supabase.rpc('remove_board_member', args)
  if (error) return mapError('removeBoardMember', error)
  return { ok: true }
}

/** The owner closes the Board (DL-0046); closing again is ok. */
export async function closeBoard(boardId: unknown): Promise<{ ok: true } | Fail> {
  const parsed = idSchema.safeParse(boardId)
  if (!parsed.success) return fail('invalid')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { error } = await supabase.rpc('close_board', boardIdArgs(parsed.data) satisfies Fns['close_board']['Args'])
  if (error) return mapError('closeBoard', error)
  return { ok: true }
}
