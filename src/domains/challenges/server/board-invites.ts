import 'server-only'
import { z } from 'zod'
import type { Database } from '@/lib/database.types'
import { parseUsername } from '@/domains/identity'
import type { BoardInvite, InvitableFriend } from '../domain/board-invites'
import { fail, mapError, signedIn, type Fail } from './boards'

// Typed wrappers over the board invite RPCs (migration `board_invites`, F3). The database re-checks every rule; these
// validate at the boundary. A malformed Board id or username is the same `board_invite_invalid` the database gives.
// Never log or return a username or a DB message.

type Fns = Database['public']['Functions']
const idSchema = z.uuid()
const invalid = () => fail('board_invite_invalid')

/** The owner invites an accepted Friend to the Board; inviting again is ok. */
export async function inviteToBoard(boardId: unknown, username: unknown): Promise<{ ok: true } | Fail> {
  const id = idSchema.safeParse(boardId)
  const name = parseUsername(username)
  if (!id.success || !name) return invalid()
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { error } = await supabase.rpc('invite_to_board', { p_board_id: id.data, p_username: name } satisfies Fns['invite_to_board']['Args'])
  return error ? mapError('inviteToBoard', error) : { ok: true }
}

/** The invitee declines an invite; no invite is ok. */
export async function declineBoardInvite(boardId: unknown): Promise<{ ok: true } | Fail> {
  const id = idSchema.safeParse(boardId)
  if (!id.success) return invalid()
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { error } = await supabase.rpc('decline_board_invite', { p_board_id: id.data } satisfies Fns['decline_board_invite']['Args'])
  return error ? mapError('declineBoardInvite', error) : { ok: true }
}

/** The owner withdraws a pending invite; no invite is ok. */
export async function cancelBoardInvite(boardId: unknown, username: unknown): Promise<{ ok: true } | Fail> {
  const id = idSchema.safeParse(boardId)
  const name = parseUsername(username)
  if (!id.success || !name) return invalid()
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { error } = await supabase.rpc('cancel_board_invite', { p_board_id: id.data, p_username: name } satisfies Fns['cancel_board_invite']['Args'])
  return error ? mapError('cancelBoardInvite', error) : { ok: true }
}

/** The invitee joins the Board an invite names; returns the Board id. */
export async function acceptBoardInvite(boardId: unknown): Promise<{ ok: true; boardId: string } | Fail> {
  const id = idSchema.safeParse(boardId)
  if (!id.success) return invalid()
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { data, error } = await supabase.rpc('accept_board_invite', { p_board_id: id.data } satisfies Fns['accept_board_invite']['Args'])
  return error ? mapError('acceptBoardInvite', error) : { ok: true, boardId: data }
}

/** The owner's accepted Friends who are not members of the Board, each invitable or already invited; [] signed out. */
export async function boardInvitableFriends(boardId: unknown): Promise<InvitableFriend[]> {
  const id = idSchema.safeParse(boardId)
  if (!id.success) return []
  const supabase = await signedIn()
  if (!supabase) return []
  const { data, error } = await supabase.rpc('board_invitable_friends', { p_board_id: id.data } satisfies Fns['board_invitable_friends']['Args'])
  if (error) {
    console.error('boardInvitableFriends failed', { code: error.code })
    throw new Error('boardInvitableFriends failed')
  }
  return data.map((r) => ({ username: r.username, displayName: r.display_name, state: r.state === 'invited' ? 'invited' : 'invitable' }))
}

/** The signed-in user's pending Board invites, newest first; [] signed out. */
export async function myBoardInvites(): Promise<BoardInvite[]> {
  const supabase = await signedIn()
  if (!supabase) return []
  const { data, error } = await supabase.rpc('my_board_invites')
  if (error) {
    console.error('myBoardInvites failed', { code: error.code })
    throw new Error('myBoardInvites failed')
  }
  return data.map((r) => ({
    boardId: r.board_id,
    boardName: r.board_name,
    inviterUsername: r.inviter_username,
    inviterDisplayName: r.inviter_display_name,
    createdAt: r.created_at,
  }))
}

/** How many Board invites wait for the signed-in user; 0 signed out. Throws on a database error (the layout catches). */
export async function pendingBoardInviteCount(): Promise<number> {
  const supabase = await signedIn()
  if (!supabase) return 0
  const { data, error } = await supabase.rpc('pending_board_invite_count')
  if (error) {
    console.error('pendingBoardInviteCount failed', { code: error.code })
    throw new Error('pendingBoardInviteCount failed')
  }
  return data
}
