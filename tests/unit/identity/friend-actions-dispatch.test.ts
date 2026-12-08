import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N2): friend-actions.ts does not call after() yet.
//
// PINNED CONTRACT (Blueprint 261019b §4.3, ADR 0041, DL-0059). After a SUCCESSFUL event the action schedules
//   after(() => dispatchNotifications(user.id))
// where user.id comes from getUser() on the user-scoped client (never from the form), and the call is scheduled, not awaited.
//   sendFriendRequestAction     schedules exactly when the outcome is 'sent' or 'accepted' (the two that raise a row)
//   respondFriendRequestAction  schedules after an ok Accept (accept=true)
// Nothing is scheduled after a validation failure, an unauthenticated or server error, a thrown wrapper, or an outcome that
// raised nothing. (Decline, undo and remove are not asserted here: they raise no row.)
// The friends wrapper is mocked like friend-actions.test.ts; unlike that file, createClient answers getUser here, because the
// action now needs the caller's id.
const USER = '00000000-0000-4000-8000-0000000000c1'
const h = vi.hoisted(() => ({
  sendFriendRequest: vi.fn(),
  respondFriendRequest: vi.fn(),
  dispatchNotifications: vi.fn(),
  user: null as { id: string } | null,
  scheduled: [] as (() => unknown)[],
  afterThrows: false,
  clientFails: null as null | 'createClient' | 'getUser',
}))
vi.mock('@/domains/identity/server/friends', () => ({
  sendFriendRequest: h.sendFriendRequest,
  respondFriendRequest: h.respondFriendRequest,
  undoDecline: vi.fn(async () => ({ ok: true })),
  removeFriend: vi.fn(async () => ({ ok: true })),
  myFriends: vi.fn(),
  incomingFriendRequestCount: vi.fn(),
}))
vi.mock('@/domains/identity/server/dispatch', () => ({ dispatchNotifications: h.dispatchNotifications }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    if (h.clientFails === 'createClient') throw new Error('client down')
    return {
      auth: {
        getUser: async () => {
          if (h.clientFails === 'getUser') throw new Error('auth down')
          return { data: { user: h.user }, error: h.user ? null : { message: 'no session' } }
        },
      },
    }
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/server', async (orig) => ({ ...(await orig<object>()), after: (cb: () => unknown) => {
    if (h.afterThrows) throw new Error('after was called outside a request scope')
    h.scheduled.push(cb)
  },
}))

const { sendFriendRequestAction, respondFriendRequestAction } = await import('@/domains/identity/server/friend-actions')

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const IDLE = { status: 'idle' } as const
const send = (fd: unknown) => sendFriendRequestAction(IDLE, fd as FormData)
/** Runs what was scheduled, as Next does after the response. */
const runScheduled = async () => {
  for (const cb of h.scheduled.splice(0)) await cb()
}

beforeEach(() => {
  h.sendFriendRequest.mockReset().mockResolvedValue({ ok: true, outcome: 'sent' })
  h.respondFriendRequest.mockReset().mockResolvedValue({ ok: true })
  h.dispatchNotifications.mockReset().mockResolvedValue(undefined)
  h.user = { id: USER }
  h.scheduled = []
  h.afterThrows = false
  h.clientFails = null
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('sendFriendRequestAction dispatch', () => {
  it.each(['sent', 'accepted'] as const)('schedules one dispatch for the caller after a %s outcome, and does not run it inline', async (outcome) => {
    h.sendFriendRequest.mockResolvedValue({ ok: true, outcome })
    await send(form({ username: 'ben' }))
    expect(h.scheduled).toHaveLength(1)
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
    await runScheduled()
    expect(h.dispatchNotifications).toHaveBeenCalledTimes(1)
    expect(h.dispatchNotifications).toHaveBeenCalledWith(USER)
  })

  it('takes the actor id from getUser, never from the form', async () => {
    await send(form({ username: 'ben', userId: 'forged', actorId: 'forged', user_id: 'forged' }))
    await runScheduled()
    expect(h.dispatchNotifications).toHaveBeenCalledWith(USER)
    expect(h.dispatchNotifications).not.toHaveBeenCalledWith('forged')
  })

  it.each(['already_friends', 'already_requested', 'not_found', 'self'] as const)('schedules nothing after %s (no row was raised)', async (outcome) => {
    h.sendFriendRequest.mockResolvedValue({ ok: true, outcome })
    await send(form({ username: 'ben' }))
    expect(h.scheduled).toHaveLength(0)
  })

  it.each(['limit_reached', 'unauthenticated', 'server_error', 'invalid_username'] as const)('schedules nothing after the wrapper error %s', async (error) => {
    h.sendFriendRequest.mockResolvedValue({ ok: false, error })
    await send(form({ username: 'ben' }))
    expect(h.scheduled).toHaveLength(0)
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
  })

  it.each([
    ['a blank username', form({ username: '  ' })],
    ['a missing field', form({})],
    ['a malformed username', form({ username: 'ben;drop table' })],
    ['an email', form({ username: 'ann@x.com' })],
    ['something that is not FormData', { username: 'ben' }],
  ])('schedules nothing and calls nothing for %s', async (_n, input) => {
    await send(input)
    expect(h.scheduled).toHaveLength(0)
    expect(h.sendFriendRequest).not.toHaveBeenCalled()
  })

  it('schedules nothing when the wrapper throws', async () => {
    h.sendFriendRequest.mockRejectedValue(new Error('boom'))
    await send(form({ username: 'ben' }))
    expect(h.scheduled).toHaveLength(0)
  })
})

describe('respondFriendRequestAction dispatch', () => {
  it('schedules one dispatch for the caller after an ok Accept', async () => {
    await respondFriendRequestAction(form({ username: 'ben', accept: 'true', userId: 'forged' }))
    expect(h.scheduled).toHaveLength(1)
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
    await runScheduled()
    expect(h.dispatchNotifications).toHaveBeenCalledTimes(1)
    expect(h.dispatchNotifications).toHaveBeenCalledWith(USER)
  })

  it.each(['request_invalid', 'invalid_username', 'unauthenticated', 'server_error', 'limit_reached'] as const)(
    'schedules nothing when Accept fails with %s',
    async (error) => {
      h.respondFriendRequest.mockResolvedValue({ ok: false, error })
      await respondFriendRequestAction(form({ username: 'ben', accept: 'true' }))
      expect(h.scheduled).toHaveLength(0)
    },
  )

  it.each([
    ['a malformed username', form({ username: 'ben;drop', accept: 'true' })],
    ['a missing username', form({ accept: 'true' })],
    ['accept=maybe', form({ username: 'ben', accept: 'maybe' })],
    ['a missing accept', form({ username: 'ben' })],
    ['something that is not FormData', 'ben'],
  ])('schedules nothing and calls nothing for %s', async (_n, input) => {
    await respondFriendRequestAction(input as FormData)
    expect(h.scheduled).toHaveLength(0)
    expect(h.respondFriendRequest).not.toHaveBeenCalled()
  })

  it('schedules nothing when the wrapper throws', async () => {
    h.respondFriendRequest.mockRejectedValue(new Error('boom'))
    await respondFriendRequestAction(form({ username: 'ben', accept: 'true' }))
    expect(h.scheduled).toHaveLength(0)
  })
})

describe('a failed scheduling never changes the action result (CR-M2)', () => {
  // The event is already saved; a lost push is accepted (DL-0059). The result must be the one the wrapper gave.
  const breakers: [string, () => void][] = [
    ['after throws', () => void (h.afterThrows = true)],
    ['createClient rejects for the dispatch lookup', () => void (h.clientFails = 'createClient')],
    ['getUser rejects for the dispatch lookup', () => void (h.clientFails = 'getUser')],
  ]

  it.each(breakers)('send still returns its ok outcome when %s', async (_n, breakIt) => {
    breakIt()
    expect(await send(form({ username: 'ben' }))).toEqual({ status: 'done', result: 'sent', username: 'ben' })
    expect(h.dispatchNotifications).not.toHaveBeenCalled()
  })

  it.each(breakers)('send still returns accepted when %s', async (_n, breakIt) => {
    h.sendFriendRequest.mockResolvedValue({ ok: true, outcome: 'accepted' })
    breakIt()
    expect(await send(form({ username: 'ben' }))).toEqual({ status: 'done', result: 'accepted', username: 'ben' })
  })

  it.each(breakers)('Accept still returns ok when %s', async (_n, breakIt) => {
    breakIt()
    expect(await respondFriendRequestAction(form({ username: 'ben', accept: 'true' }))).toEqual({ result: 'ok' })
  })

  it('the page is still revalidated when scheduling fails', async () => {
    h.afterThrows = true
    await send(form({ username: 'ben' }))
    const { revalidatePath } = await import('next/cache')
    expect(revalidatePath).toHaveBeenCalledWith('/friends')
  })
})
