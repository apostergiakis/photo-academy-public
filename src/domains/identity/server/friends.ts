import 'server-only'
import type { Database } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/server'
import { parseFriendOutcome, parseFriendState, type Friend, type FriendError, type FriendRequestOutcome } from '../domain/friends'
import { parseUsername } from '../domain/username'

// Typed wrappers over the friendship RPCs (migration `friendships`, F1). The database re-checks every rule; these
// validate at the boundary and map errcodes to result codes. Never log a username or a DB message (code only).

type Fns = Database['public']['Functions']
type Fail = { ok: false; error: FriendError }
const fail = (error: FriendError): Fail => ({ ok: false, error })

function mapError(where: string, error: { code: string; message: string }): Fail {
  if (error.code === '53400') return fail('limit_reached')
  if (error.code === 'P0001' && error.message === 'friend_request_invalid') return fail('request_invalid')
  if (error.code === '22023') return fail('invalid_username')
  console.error(`${where} failed`, { code: error.code }) // code only: messages can carry row data
  return fail('server_error')
}

/** A user-scoped client for the signed-in user, or null when signed out. */
async function signedIn() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user ? supabase : null
}

/** Sends a Friend request to a username (or accepts theirs); reports the outcome. */
export async function sendFriendRequest(username: unknown): Promise<{ ok: true; outcome: FriendRequestOutcome } | Fail> {
  const name = parseUsername(username)
  if (!name) return fail('invalid_username')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { data, error } = await supabase.rpc('send_friend_request', { p_username: name } satisfies Fns['send_friend_request']['Args'])
  if (error) return mapError('sendFriendRequest', error)
  const outcome = parseFriendOutcome(data)
  if (!outcome) {
    console.error('sendFriendRequest failed', { code: 'unknown_outcome' })
    return fail('server_error')
  }
  return { ok: true, outcome }
}

/** The addressee accepts or declines a pending request. */
export async function respondFriendRequest(username: unknown, accept: unknown): Promise<{ ok: true } | Fail> {
  const name = parseUsername(username)
  if (!name || typeof accept !== 'boolean') return fail('invalid_username')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { error } = await supabase.rpc('respond_friend_request', { p_username: name, p_accept: accept } satisfies Fns['respond_friend_request']['Args'])
  if (error) return mapError('respondFriendRequest', error)
  return { ok: true }
}

/** The decliner takes a declined request back to pending. */
export async function undoDecline(username: unknown): Promise<{ ok: true } | Fail> {
  const name = parseUsername(username)
  if (!name) return fail('invalid_username')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { error } = await supabase.rpc('undo_decline', { p_username: name } satisfies Fns['undo_decline']['Args'])
  if (error) return mapError('undoDecline', error)
  return { ok: true }
}

/** Ends a friendship, or cancels the caller's own pending request. */
export async function removeFriend(username: unknown): Promise<{ ok: true } | Fail> {
  const name = parseUsername(username)
  if (!name) return fail('invalid_username')
  const supabase = await signedIn()
  if (!supabase) return fail('unauthenticated')
  const { error } = await supabase.rpc('remove_friend', { p_username: name } satisfies Fns['remove_friend']['Args'])
  if (error) return mapError('removeFriend', error)
  return { ok: true }
}

/** The caller's friends and requests, ordered by state then username. Signed out gives []. */
export async function myFriends(): Promise<Friend[]> {
  const supabase = await signedIn()
  if (!supabase) return []
  const { data, error } = await supabase.rpc('my_friends')
  if (error) {
    console.error('myFriends failed', { code: error.code })
    throw new Error('myFriends failed')
  }
  return (data ?? []).flatMap((row) => {
    const state = parseFriendState(row.state)
    // display_name is nullable in SQL though the generated type says string
    const displayName: string | null = row.display_name
    return state ? [{ username: row.username, displayName, state, since: row.since }] : []
  })
}

/** How many pending requests wait on the caller. Signed out gives 0. */
export async function incomingFriendRequestCount(): Promise<number> {
  const supabase = await signedIn()
  if (!supabase) return 0
  const { data, error } = await supabase.rpc('incoming_friend_request_count')
  if (error) {
    console.error('incomingFriendRequestCount failed', { code: error.code })
    throw new Error('incomingFriendRequestCount failed')
  }
  return data ?? 0
}
