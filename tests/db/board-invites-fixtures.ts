import { expect } from 'vitest'
import { boardIdArgs } from '@/domains/challenges/domain/board-rpc'
import { settingsFor, startSwap, withPool } from './board-targets-fixtures'
import { boardCode, createBoard, joinBoard, PLAIN } from './boards-fixtures'
import { makeUser, type TestUser } from './helpers'

// Shared arrange/act helpers for the F3 board-invite tests. Every call runs as a real user with the anon key; the
// argument shapes are the ones server/board-invites.ts will send (p_board_id, p_username).

export const BOARD_INVITE_INVALID = 'board_invite_invalid'
export const INVALID = 'P0001'
export const MALFORMED = '22023'
export const SLOW = 120_000

export type InviteRow = {
  board_id: string
  board_name: string
  inviter_username: string
  inviter_display_name: string | null
  created_at: string
}
export type InvitableRow = { username: string; display_name: string | null; state: string }

export const INVITE_COLUMNS = ['board_id', 'board_name', 'created_at', 'inviter_display_name', 'inviter_username']
export const INVITABLE_COLUMNS = ['display_name', 'state', 'username']

export const invite = (by: TestUser, boardId: string, username: string) =>
  by.client.rpc('invite_to_board', { p_board_id: boardId, p_username: username })
export const accept = (by: TestUser, boardId: string) => by.client.rpc('accept_board_invite', { p_board_id: boardId })
export const decline = (by: TestUser, boardId: string) => by.client.rpc('decline_board_invite', { p_board_id: boardId })
export const cancel = (by: TestUser, boardId: string, username: string) =>
  by.client.rpc('cancel_board_invite', { p_board_id: boardId, p_username: username })
export const closeBoardAs = (by: TestUser, boardId: string) => by.client.rpc('close_board', boardIdArgs(boardId))

export async function myInvites(u: TestUser): Promise<InviteRow[]> {
  const { data, error } = await u.client.rpc('my_board_invites')
  expect(error).toBeNull()
  return data as InviteRow[]
}
export async function inviteCount(u: TestUser): Promise<number> {
  const { data, error } = await u.client.rpc('pending_board_invite_count')
  expect(error).toBeNull()
  return data as number
}
export async function invitable(u: TestUser, boardId: string): Promise<InvitableRow[]> {
  const { data, error } = await u.client.rpc('board_invitable_friends', { p_board_id: boardId })
  expect(error).toBeNull()
  return data as InvitableRow[]
}
/** username to state, in the order the RPC returned them. */
export async function invitableStates(u: TestUser, boardId: string): Promise<string[]> {
  return (await invitable(u, boardId)).map((r) => `${r.username}:${r.state}`)
}
export async function isMember(u: TestUser, boardId: string): Promise<boolean> {
  const { data, error } = await u.client.from('board_members').select('user_id').eq('board_id', boardId).eq('user_id', u.id)
  expect(error).toBeNull()
  return (data ?? []).length === 1
}
/** How many members the owner can see on the Board (a member reads the Board's roster under RLS). */
export async function memberCount(owner: TestUser, boardId: string): Promise<number> {
  const { data, error } = await owner.client.from('board_members').select('user_id').eq('board_id', boardId)
  expect(error).toBeNull()
  return (data ?? []).length
}

/** `invalid` is a P0001 with the one message the wrapper maps; nothing about the cause leaks. */
export function expectInvalid(res: { error: { code: string; message: string } | null }) {
  expect(res.error?.code).toBe(INVALID)
  expect(res.error?.message).toBe(BOARD_INVITE_INVALID)
}

export const setName = async (u: TestUser, display_name: string) =>
  expect((await u.client.from('profiles').update({ display_name }).eq('id', u.id)).error).toBeNull()

/** Real friendship through the F1 RPCs: the requester sends, the accepter accepts. */
export async function befriend(requester: TestUser, accepter: TestUser) {
  expect((await requester.client.rpc('send_friend_request', { p_username: accepter.username })).error).toBeNull()
  expect((await accepter.client.rpc('respond_friend_request', { p_username: requester.username, p_accept: true })).error).toBeNull()
}

export const makeUsers = (n: number) => Promise.all(Array.from({ length: n }, () => makeUser()))

/** An owner with an open Plain Board and `n` accepted friends (each friend sent the request, the owner accepted). */
export async function scene(n: number) {
  const [owner, ...friends] = await makeUsers(n + 1)
  if (!owner) throw new Error('no owner')
  const boardId = await createBoard(owner, PLAIN)
  for (const f of friends) await befriend(f, owner)
  const code = await boardCode(owner, boardId)
  return { owner, friends, boardId, code }
}

/** A Blind Swap Board with a pool, the owner and `members` joined through the code (swap not started). */
export async function swapScene(owner: TestUser, members: TestUser[]) {
  const boardId = await createBoard(owner, settingsFor('swap'))
  await withPool(owner, boardId)
  const code = await boardCode(owner, boardId)
  for (const m of members) await joinBoard(m, code)
  return { boardId, code }
}

export { startSwap }
