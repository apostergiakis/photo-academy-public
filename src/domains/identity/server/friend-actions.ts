'use server'
import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { parseUsername } from '../domain/username'
import type { RowResult, SendFriendState, SendResult } from '../domain/friends-page-model'
import type { FriendError } from '../domain/friends'
import { dispatchNotifications } from './dispatch'
import { removeFriend, respondFriendRequest, sendFriendRequest, undoDecline } from './friends'

type Wrapped = { ok: true } | { ok: false; error: FriendError }

const refresh = () => {
  revalidatePath('/friends')
  revalidatePath('/', 'layout') // the nav badge
}
/** Schedules the push for the event the caller just raised (id from getUser, never input). Best effort: it never fails the action. */
async function scheduleDispatch(): Promise<void> {
  try {
    const {
      data: { user },
    } = await (await createClient()).auth.getUser()
    if (user) after(() => dispatchNotifications(user.id))
  } catch {
    // the event stands; a lost push is accepted (DL-0059)
  }
}
const field = (formData: unknown, name: string) => (formData instanceof FormData ? formData.get(name) : null)
const done = (result: SendResult, username: string): SendFriendState => ({ status: 'done', result, username })

/** The Add a friend form's action: normalises the username, sends the request and returns the outcome for the page to word. */
export async function sendFriendRequestAction(_prev: SendFriendState, formData: FormData): Promise<SendFriendState> {
  const raw = field(formData, 'username')
  if (formData instanceof FormData && (raw === null || (typeof raw === 'string' && raw.trim() === ''))) return done('empty', '')
  const username = parseUsername(raw)
  if (!username) return done('invalid_username', '')
  try {
    const res = await sendFriendRequest(username)
    const result = res.ok ? res.outcome : res.error
    if (result === 'sent' || result === 'accepted') {
      refresh()
      await scheduleDispatch()
    }
    return done(result, username)
  } catch {
    return done('server_error', username) // no log: the message could carry the username
  }
}

async function row(
  username: string | null,
  call: (username: string) => Promise<Wrapped>,
  onOk?: () => Promise<void>,
): Promise<{ result: RowResult }> {
  if (!username) return { result: 'invalid' }
  try {
    const res = await call(username)
    if (res.ok) {
      refresh()
      await onOk?.()
      return { result: 'ok' }
    }
    if (res.error === 'request_invalid') {
      refresh() // stale row: show its real state
      return { result: 'invalid' }
    }
    if (res.error === 'invalid_username') return { result: 'invalid' }
    return { result: res.error === 'unauthenticated' ? 'unauthenticated' : 'server_error' }
  } catch {
    return { result: 'server_error' }
  }
}

/** Accept (`accept=true`) or Decline (`accept=false`) an incoming request; any other `accept` value is refused. */
export async function respondFriendRequestAction(formData: FormData): Promise<{ result: RowResult }> {
  const accept = field(formData, 'accept')
  const username = accept === 'true' || accept === 'false' ? parseUsername(field(formData, 'username')) : null
  return row(username, (u) => respondFriendRequest(u, accept === 'true'), accept === 'true' ? scheduleDispatch : undefined) // a decline raises nothing
}

/** Puts a declined request back under Requests. */
export async function undoDeclineAction(formData: FormData): Promise<{ result: RowResult }> {
  return row(parseUsername(field(formData, 'username')), undoDecline)
}

/** Removes a friend or withdraws a request (the same call). */
export async function removeFriendAction(formData: FormData): Promise<{ result: RowResult }> {
  return row(parseUsername(field(formData, 'username')), removeFriend)
}
