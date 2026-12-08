import { expect } from 'vitest'
import { admin, type TestUser } from './helpers'

// Shared helpers for the N1 notification tests. Contract (Blueprint 261019b N1, ADR 0041):
//   notifications (id, user_id, kind, actor_id, board_id, push_due, pushed_at, read_at, created_at)
//   public.my_notifications() -> (id, kind, actor_name, board_name, target_path, read_at, created_at), caller's rows only
//   public.mark_notifications_read(p_id uuid default null), public.actor_username(p_user_id uuid) (service_role only)
// admin() here ARRANGES and READS STATE BACK (what a trigger wrote, whether a refused write changed anything). Every
// access assertion goes through a signed-in client or anon().

export const SLOW = 120_000
export const PERMISSION_DENIED = '42501'
export const MY_NOTIFICATION_COLUMNS = ['actor_name', 'board_name', 'created_at', 'id', 'kind', 'read_at', 'target_path']

export type NotificationRow = {
  id: string
  user_id: string
  kind: string
  actor_id: string
  board_id: string | null
  push_due: boolean
  pushed_at: string | null
  read_at: string | null
  created_at: string
}
export type MyNotification = {
  id: string
  kind: string
  actor_name: string | null
  board_name: string | null
  target_path: string | null
  read_at: string | null
  created_at: string
}

/** Arrange/read-back: the rows the triggers wrote for a user, oldest first. */
export async function rowsFor(u: TestUser, kind?: string): Promise<NotificationRow[]> {
  let q = admin().from('notifications').select('*').eq('user_id', u.id).order('created_at', { ascending: true })
  if (kind) q = q.eq('kind', kind)
  const { data, error } = await q
  expect(error).toBeNull()
  return (data ?? []) as NotificationRow[]
}

export async function rowsOfActor(actor: TestUser): Promise<NotificationRow[]> {
  const { data, error } = await admin().from('notifications').select('*').eq('actor_id', actor.id)
  expect(error).toBeNull()
  return (data ?? []) as NotificationRow[]
}

export async function rowById(id: string): Promise<NotificationRow | undefined> {
  const { data, error } = await admin().from('notifications').select('*').eq('id', id)
  expect(error).toBeNull()
  return ((data ?? []) as NotificationRow[])[0]
}

export async function myNotifications(u: TestUser): Promise<MyNotification[]> {
  const { data, error } = await u.client.rpc('my_notifications')
  expect(error).toBeNull()
  return data as MyNotification[]
}

export const sendRequest = (by: TestUser, to: TestUser) => by.client.rpc('send_friend_request', { p_username: to.username })
export const respondRequest = (by: TestUser, to: TestUser, accept: boolean) =>
  by.client.rpc('respond_friend_request', { p_username: to.username, p_accept: accept })
export const undoDecline = (by: TestUser, to: TestUser) => by.client.rpc('undo_decline', { p_username: to.username })
export const removeFriend = (by: TestUser, to: TestUser) => by.client.rpc('remove_friend', { p_username: to.username })

/** send_friend_request as the real RPC; the answer must be the given one. */
export async function sendExpect(by: TestUser, to: TestUser, answer: string) {
  const { data, error } = await sendRequest(by, to)
  expect(error).toBeNull()
  expect(data).toBe(answer)
}
export async function respondOk(by: TestUser, to: TestUser, accept: boolean) {
  expect((await respondRequest(by, to, accept)).error).toBeNull()
}
