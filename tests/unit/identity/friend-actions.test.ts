import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F2): src/domains/identity/server/friend-actions.ts does not exist yet ('use server').
//
// PINNED CONTRACT. The actions are thin: authentication (getUser), the RPC and the error mapping live in F1's wrapper
// '@/domains/identity/server/friends' (mocked here); the action adds the form parsing, the Zod/parseUsername check at the
// boundary, the revalidation and the typed state. No action touches Supabase itself (createClient is a trap below).
//
//   sendFriendRequestAction(prev: SendFriendState, formData: FormData): Promise<SendFriendState>   (useActionState)
//     SendFriendState = { status: 'idle' } | { status: 'done'; result: SendResult; username: string }
//     reads field `username`; parseUsername (trim, lower-case, 3-20 of a-z 0-9 _); `username` in the state is the
//     NORMALISED name (the only echo), '' when none could be parsed.
//       missing / blank field                -> result 'empty', wrapper not called
//       not parseable, a File, not FormData  -> result 'invalid_username', wrapper not called
//       wrapper ok                           -> result = the outcome ('sent' | 'accepted' | 'already_friends' | ...)
//       wrapper error                        -> result = the FriendError ('limit_reached', 'unauthenticated', ...)
//       wrapper throws                       -> result 'server_error' (the action itself never throws)
//   respondFriendRequestAction(formData): Promise<{ result: RowResult }>   hidden `username`, `accept` 'true' | 'false'
//   undoDeclineAction(formData):          Promise<{ result: RowResult }>   hidden `username`
//   removeFriendAction(formData):         Promise<{ result: RowResult }>   hidden `username` (Remove friend and Withdraw)
//     RowResult here = 'ok' | 'invalid' | 'server_error' | 'unauthenticated' ('offline' is client-only).
//       wrapper ok -> 'ok'; request_invalid or invalid_username -> 'invalid'; unauthenticated -> 'unauthenticated';
//       server_error or limit_reached -> 'server_error'; malformed / missing username, File, non-FormData, or `accept`
//       other than exactly 'true' / 'false' -> 'invalid' with the wrapper not called; wrapper throws -> 'server_error'.
//   Revalidation: revalidatePath('/friends') AND revalidatePath('/', 'layout') after an ok result and after 'invalid'
//     (so the stale row refreshes); never after server_error, unauthenticated or a refused (unparsed) input. For send:
//     after 'sent' and 'accepted'; never after not_found, self or any error.
//   The username is never written to a log.
const USER = 'zed_q7'
const w = vi.hoisted(() => ({
  sendFriendRequest: vi.fn(),
  respondFriendRequest: vi.fn(),
  undoDecline: vi.fn(),
  removeFriend: vi.fn(),
  createClient: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
}))
vi.mock('@/domains/identity/server/friends', () => ({
  sendFriendRequest: w.sendFriendRequest,
  respondFriendRequest: w.respondFriendRequest,
  undoDecline: w.undoDecline,
  removeFriend: w.removeFriend,
  myFriends: vi.fn(),
  incomingFriendRequestCount: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: w.createClient }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { sendFriendRequestAction, respondFriendRequestAction, undoDeclineAction, removeFriendAction } = await import(
  '@/domains/identity/server/friend-actions'
)
const { revalidatePath } = await import('next/cache')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const IDLE = { status: 'idle' } as const
const send = (fd: unknown) => sendFriendRequestAction(IDLE, fd as FormData)
const revalidated = () => vi.mocked(revalidatePath).mock.calls
const refreshedBoth = () => {
  expect(revalidatePath).toHaveBeenCalledWith('/friends')
  expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
}
const logged = () =>
  JSON.stringify([
    ...vi.mocked(console.error).mock.calls,
    ...vi.mocked(console.warn).mock.calls,
    ...vi.mocked(console.log).mock.calls,
    ...vi.mocked(console.info).mock.calls,
  ])

// Usernames parseUsername must refuse: too short or long, symbols, spaces, a lookalike (Kelvin sign), an auth address,
// a uuid, markup, SQL, and an oversized string.
const MALFORMED = [
  'a',
  'ab',
  'x'.repeat(21),
  'x'.repeat(10_000),
  'ann@x.com',
  'ben smith',
  'bén',
  'Kate',
  'ben;drop table',
  '<script>alert(1)</script>',
  'anna@users.invalid',
  '00000000-0000-4000-8000-000000000001',
]

beforeEach(() => {
  for (const f of [w.sendFriendRequest, w.respondFriendRequest, w.undoDecline, w.removeFriend]) f.mockReset()
  w.sendFriendRequest.mockResolvedValue({ ok: true, outcome: 'sent' })
  w.respondFriendRequest.mockResolvedValue({ ok: true })
  w.undoDecline.mockResolvedValue({ ok: true })
  w.removeFriend.mockResolvedValue({ ok: true })
  // N2: the actions may ask who the caller is (getUser) to schedule a push; any table read or RPC is still a trap.
  w.from.mockReset().mockImplementation(() => {
    throw new Error('the actions must go through the friends wrapper')
  })
  w.rpc.mockReset().mockImplementation(() => {
    throw new Error('the actions must go through the friends wrapper')
  })
  w.createClient.mockReset().mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: null }, error: { message: 'no session' } }) },
    from: w.from,
    rpc: w.rpc,
  })
  vi.mocked(revalidatePath).mockClear()
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('sendFriendRequestAction', () => {
  it('normalises "Ben " to ben, calls the wrapper once with it, and returns the outcome with the normalised username', async () => {
    expect(await send(form({ username: 'Ben ' }))).toEqual({ status: 'done', result: 'sent', username: 'ben' })
    expect(w.sendFriendRequest).toHaveBeenCalledTimes(1)
    expect(w.sendFriendRequest).toHaveBeenCalledWith('ben')
  })

  it.each(['sent', 'accepted', 'already_friends', 'already_requested', 'not_found', 'self'] as const)(
    'passes the %s outcome through',
    async (outcome) => {
      w.sendFriendRequest.mockResolvedValue({ ok: true, outcome })
      expect(await send(form({ username: 'ben' }))).toEqual({ status: 'done', result: outcome, username: 'ben' })
    },
  )

  it.each(['sent', 'accepted'] as const)('revalidates /friends and the layout after %s (the list and badge changed)', async (outcome) => {
    w.sendFriendRequest.mockResolvedValue({ ok: true, outcome })
    await send(form({ username: 'ben' }))
    refreshedBoth()
  })

  it.each(['not_found', 'self'] as const)('does not revalidate after %s (nothing changed)', async (outcome) => {
    w.sendFriendRequest.mockResolvedValue({ ok: true, outcome })
    await send(form({ username: 'ben' }))
    expect(revalidated()).toEqual([])
  })

  it.each(['limit_reached', 'unauthenticated', 'server_error', 'invalid_username'] as const)(
    'maps the wrapper error %s to a done state with that result, and does not revalidate',
    async (error) => {
      w.sendFriendRequest.mockResolvedValue({ ok: false, error })
      expect(await send(form({ username: 'ben' }))).toEqual({ status: 'done', result: error, username: 'ben' })
      expect(revalidated()).toEqual([])
    },
  )

  it('turns a wrapper that throws into server_error instead of throwing, without revalidating or logging the username', async () => {
    w.sendFriendRequest.mockRejectedValue(new Error(`boom for ${USER}`))
    expect(await send(form({ username: USER }))).toEqual({ status: 'done', result: 'server_error', username: USER })
    expect(revalidated()).toEqual([])
    expect(logged()).not.toContain(USER)
  })

  it.each(['', '   ', '\t\n'])('a blank username %j is "empty" and the wrapper is not called', async (value) => {
    expect(await send(form({ username: value }))).toEqual({ status: 'done', result: 'empty', username: '' })
    expect(w.sendFriendRequest).not.toHaveBeenCalled()
    expect(revalidated()).toEqual([])
  })

  it('a missing username field is "empty" and the wrapper is not called', async () => {
    expect(await send(form({}))).toMatchObject({ status: 'done', result: 'empty' })
    expect(w.sendFriendRequest).not.toHaveBeenCalled()
  })

  // Probe what the boundary wrongly accepts before the RPC ever sees it.
  it.each(MALFORMED)('refuses the malformed username %j as invalid_username without calling the wrapper', async (value) => {
    const out = await send(form({ username: value }))
    expect(out).toMatchObject({ status: 'done', result: 'invalid_username' })
    expect(w.sendFriendRequest).not.toHaveBeenCalled()
    expect(revalidated()).toEqual([])
    expect(out).toHaveProperty('username', '') // the raw input is never echoed back
  })

  it('a File in the username field is invalid_username and the wrapper is not called', async () => {
    const fd = new FormData()
    fd.set('username', new File(['ben'], 'ben.txt'))
    expect(await send(fd)).toMatchObject({ status: 'done', result: 'invalid_username' })
    expect(w.sendFriendRequest).not.toHaveBeenCalled()
  })

  it.each([null, undefined, 'ben', { username: 'ben' }, ['username', 'ben']])(
    'the non-FormData argument %j does not throw and calls nothing',
    async (value) => {
      expect(await send(value)).toMatchObject({ status: 'done', result: 'invalid_username' })
      expect(w.sendFriendRequest).not.toHaveBeenCalled()
    },
  )

  it('ignores extra fields (id, user_id, requester_id, is_admin): the wrapper gets exactly the username', async () => {
    await send(form({ username: 'ben', id: 'x', user_id: 'x', requester_id: 'x', is_admin: 'true' }))
    expect(w.sendFriendRequest.mock.calls).toEqual([['ben']])
  })

  it('does not let the previous state leak into the result', async () => {
    const prev = { status: 'done', result: 'sent', username: 'old_one' } as const
    const out = await sendFriendRequestAction(prev, form({ username: 'ben' }))
    expect(out).toEqual({ status: 'done', result: 'sent', username: 'ben' })
  })

  it('never reads or writes Supabase directly', async () => {
    await send(form({ username: 'ben' }))
    expect(w.from).not.toHaveBeenCalled()
    expect(w.rpc).not.toHaveBeenCalled()
  })

  it('never logs the username, on success or on a wrapper error', async () => {
    await send(form({ username: USER }))
    w.sendFriendRequest.mockResolvedValue({ ok: false, error: 'server_error' })
    await send(form({ username: USER }))
    expect(logged()).not.toContain(USER)
  })
})

type RowCase = {
  name: string
  fn: (fd: unknown) => Promise<{ result: string }>
  wrapper: typeof w.sendFriendRequest
  valid: Record<string, string>
  args: unknown[]
}
const respond = (fd: unknown) => respondFriendRequestAction(fd as FormData)
const undo = (fd: unknown) => undoDeclineAction(fd as FormData)
const remove = (fd: unknown) => removeFriendAction(fd as FormData)
const CASES: RowCase[] = [
  { name: 'respondFriendRequestAction (accept)', fn: respond, wrapper: w.respondFriendRequest, valid: { username: 'anna', accept: 'true' }, args: ['anna', true] },
  { name: 'respondFriendRequestAction (decline)', fn: respond, wrapper: w.respondFriendRequest, valid: { username: 'anna', accept: 'false' }, args: ['anna', false] },
  { name: 'undoDeclineAction', fn: undo, wrapper: w.undoDecline, valid: { username: 'anna' }, args: ['anna'] },
  { name: 'removeFriendAction', fn: remove, wrapper: w.removeFriend, valid: { username: 'anna' }, args: ['anna'] },
]

describe.each(CASES)('$name', ({ fn, wrapper, valid, args }) => {
  it('calls the wrapper once with the parsed arguments, returns ok and revalidates /friends and the layout', async () => {
    expect(await fn(form(valid))).toEqual({ result: 'ok' })
    expect(wrapper).toHaveBeenCalledTimes(1)
    expect(wrapper.mock.calls[0]).toEqual(args)
    refreshedBoth()
  })

  it('normalises the username ("Anna " becomes anna) before the wrapper sees it', async () => {
    await fn(form({ ...valid, username: 'Anna ' }))
    expect(wrapper.mock.calls[0]).toEqual(args)
  })

  it('a stale or forged row (wrapper request_invalid) is "invalid" and still refreshes the list', async () => {
    wrapper.mockResolvedValue({ ok: false, error: 'request_invalid' })
    expect(await fn(form(valid))).toEqual({ result: 'invalid' })
    refreshedBoth()
  })

  it('the wrapper refusing the username (invalid_username) is "invalid"', async () => {
    wrapper.mockResolvedValue({ ok: false, error: 'invalid_username' })
    expect(await fn(form(valid))).toEqual({ result: 'invalid' })
  })

  it('unauthenticated is "unauthenticated" and does not revalidate', async () => {
    wrapper.mockResolvedValue({ ok: false, error: 'unauthenticated' })
    expect(await fn(form(valid))).toEqual({ result: 'unauthenticated' })
    expect(revalidated()).toEqual([])
  })

  it.each(['server_error', 'limit_reached'] as const)('%s is "server_error" and does not revalidate', async (error) => {
    wrapper.mockResolvedValue({ ok: false, error })
    expect(await fn(form(valid))).toEqual({ result: 'server_error' })
    expect(revalidated()).toEqual([])
  })

  it('a wrapper that throws is "server_error", not an exception, and the username is not logged', async () => {
    wrapper.mockRejectedValue(new Error('boom for anna'))
    expect(await fn(form(valid))).toEqual({ result: 'server_error' })
    expect(revalidated()).toEqual([])
    expect(logged()).not.toContain('anna')
  })

  it.each(MALFORMED)('refuses the malformed username %j as "invalid" without calling the wrapper', async (value) => {
    expect(await fn(form({ ...valid, username: value }))).toEqual({ result: 'invalid' })
    expect(wrapper).not.toHaveBeenCalled()
    expect(revalidated()).toEqual([])
  })

  it.each<Record<string, string>>([{}, { accept: valid.accept ?? 'true' }])('a missing username (%j) is "invalid" and nothing is called', async (fields) => {
    expect(await fn(form(fields))).toEqual({ result: 'invalid' })
    expect(wrapper).not.toHaveBeenCalled()
  })

  it('a File in the username field is "invalid" and nothing is called', async () => {
    const fd = form(valid)
    fd.set('username', new File(['anna'], 'anna.txt'))
    expect(await fn(fd)).toEqual({ result: 'invalid' })
    expect(wrapper).not.toHaveBeenCalled()
  })

  it.each([null, undefined, 'anna', { username: 'anna' }])('the non-FormData argument %j is "invalid" and does not throw', async (value) => {
    expect(await fn(value)).toEqual({ result: 'invalid' })
    expect(wrapper).not.toHaveBeenCalled()
  })

  it('ignores extra fields (id, user_id, requester_id): the wrapper gets exactly the parsed arguments', async () => {
    await fn(form({ ...valid, id: 'x', user_id: 'x', requester_id: 'x', is_admin: 'true' }))
    expect(wrapper.mock.calls).toEqual([args])
  })

  it('never reads or writes Supabase directly', async () => {
    await fn(form(valid))
    expect(w.from).not.toHaveBeenCalled()
    expect(w.rpc).not.toHaveBeenCalled()
  })

  it('never logs the username, on success or on a wrapper error', async () => {
    await fn(form({ ...valid, username: USER }))
    wrapper.mockResolvedValue({ ok: false, error: 'server_error' })
    await fn(form({ ...valid, username: USER }))
    expect(logged()).not.toContain(USER)
  })
})

describe('respondFriendRequestAction: the accept field', () => {
  it.each(['', 'yes', 'no', '1', '0', 'TRUE', 'False', ' true', 'true ', 'true,false', 'on', 'null', 'x'.repeat(10_000)])(
    'refuses accept=%j as "invalid" and calls nothing (never treated as false, so a malformed post cannot decline)',
    async (accept) => {
      expect(await respond(form({ username: 'anna', accept }))).toEqual({ result: 'invalid' })
      expect(w.respondFriendRequest).not.toHaveBeenCalled()
      expect(revalidated()).toEqual([])
    },
  )

  it('refuses a missing accept field as "invalid" and calls nothing', async () => {
    expect(await respond(form({ username: 'anna' }))).toEqual({ result: 'invalid' })
    expect(w.respondFriendRequest).not.toHaveBeenCalled()
  })

  it('refuses a File in the accept field as "invalid" and calls nothing', async () => {
    const fd = form({ username: 'anna' })
    fd.set('accept', new File(['true'], 'true.txt'))
    expect(await respond(fd)).toEqual({ result: 'invalid' })
    expect(w.respondFriendRequest).not.toHaveBeenCalled()
  })
})
