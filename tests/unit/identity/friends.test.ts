import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FRIENDS_COPY, friendOutcomeMessage, type FriendRequestOutcome } from '@/domains/identity/domain/friends'

// Red first (F1): domain/friends.ts and server/friends.ts do not exist ("Failed to resolve import").
// Contract: the six send outcomes map to copy (Blueprint 261017c section 3), and the server wrappers validate the
// username with parseUsername BEFORE any RPC, authenticate with getUser(), pass exact RPC argument shapes, and map
// errcodes: 53400 limit_reached, P0001 friend_request_invalid request_invalid, 22023 invalid_username, else server_error.
// The Supabase client is a recorder with canned RPC results; no database.
const rpc = vi.hoisted(() => ({
  user: null as { id: string } | null,
  calls: [] as { fn: string; args: unknown }[],
  result: { data: null, error: null } as { data: unknown; error: { code: string; message: string } | null },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: rpc.user }, error: null }) },
    rpc: async (fn: string, args: unknown) => {
      rpc.calls.push({ fn, args })
      return rpc.result
    },
  }),
}))

const { sendFriendRequest, respondFriendRequest, undoDecline, removeFriend, myFriends, incomingFriendRequestCount } =
  await import('@/domains/identity/server/friends')

const USER = '00000000-0000-4000-8000-000000000001'
const fails = (code: string, message: string) => {
  rpc.result = { data: null, error: { code, message } }
}
const succeeds = (data: unknown) => {
  rpc.result = { data, error: null }
}

let logged: unknown[][]
beforeEach(() => {
  rpc.user = { id: USER }
  rpc.calls = []
  rpc.result = { data: null, error: null }
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => vi.restoreAllMocks())

describe('friendOutcomeMessage', () => {
  it('words the three outcomes the Blueprint fixes', () => {
    expect(friendOutcomeMessage('sent', 'ben')).toBe('Request sent to ben')
    expect(friendOutcomeMessage('not_found', 'benn')).toBe('No member with that username. Check the spelling.')
    expect(friendOutcomeMessage('accepted', 'anna')).toBe('You and anna are friends')
  })

  it.each<FriendRequestOutcome>(['sent', 'not_found', 'self', 'already_friends', 'already_requested', 'accepted'])(
    '%s has a non-empty message',
    (outcome) => {
      expect(friendOutcomeMessage(outcome, 'ben').length).toBeGreaterThan(0)
    },
  )

  it('the self, already_friends and already_requested messages are distinct from each other', () => {
    const msgs = (['self', 'already_friends', 'already_requested'] as const).map((o) => friendOutcomeMessage(o, 'ben'))
    expect(new Set(msgs).size).toBe(3)
  })

  it('names the other member in already_friends and already_requested, not in self', () => {
    expect(friendOutcomeMessage('already_friends', 'ben')).toContain('ben')
    expect(friendOutcomeMessage('already_requested', 'ben')).toContain('ben')
    expect(friendOutcomeMessage('self', 'ben')).not.toContain('ben')
  })

  it('exposes FRIENDS_COPY for the page to reuse', () => {
    expect(FRIENDS_COPY).toBeDefined()
  })
})

describe('sendFriendRequest', () => {
  it('trims and lower-cases the username and calls send_friend_request with { p_username }', async () => {
    succeeds('sent')
    expect(await sendFriendRequest('  Ben ')).toEqual({ ok: true, outcome: 'sent' })
    expect(rpc.calls).toEqual([{ fn: 'send_friend_request', args: { p_username: 'ben' } }])
  })

  it.each(['sent', 'not_found', 'self', 'already_friends', 'already_requested', 'accepted'])('passes the %s outcome through', async (o) => {
    succeeds(o)
    expect(await sendFriendRequest('ben')).toEqual({ ok: true, outcome: o })
  })

  it.each([undefined, null, 42, {}, '', 'a', 'ab', 'x'.repeat(21), 'ann@x', 'ann b', 'Kim', 'KKim', 'Kimа', 'аnn'])(
    'rejects %j as invalid_username without calling the database',
    async (bad) => {
      expect(await sendFriendRequest(bad)).toEqual({ ok: false, error: 'invalid_username' })
      expect(rpc.calls).toEqual([])
    },
  )

  it('is unauthenticated, with no RPC call, when signed out', async () => {
    rpc.user = null
    expect(await sendFriendRequest('ben')).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })

  it('an unknown outcome string from the database is a server_error, never passed to the UI', async () => {
    succeeds('hacked')
    expect(await sendFriendRequest('ben')).toEqual({ ok: false, error: 'server_error' })
  })
})

// One row per wrapper that can fail at the database.
const calls: [string, () => Promise<{ ok: boolean }>][] = [
  ['sendFriendRequest', () => sendFriendRequest('ben')],
  ['respondFriendRequest', () => respondFriendRequest('ben', true)],
  ['undoDecline', () => undoDecline('ben')],
  ['removeFriend', () => removeFriend('ben')],
]

describe('friend wrappers: errcode mapping', () => {
  describe.each(calls)('%s', (_name, run) => {
    it.each([
      ['53400', 'friend limit', 'limit_reached'],
      ['P0001', 'friend_request_invalid', 'request_invalid'],
      ['22023', 'username_invalid', 'invalid_username'],
      ['P0001', 'some other raise', 'server_error'],
      ['XX000', 'internal', 'server_error'],
      ['42501', 'permission denied', 'server_error'],
    ])('%s "%s" is %s', async (code, message, expected) => {
      fails(code, message)
      expect(await run()).toEqual({ ok: false, error: expected })
    })

    it('never logs the username or the database message', async () => {
      fails('XX000', 'secret detail about ben')
      await run()
      const text = JSON.stringify(logged)
      expect(text).not.toContain('ben')
      expect(text).not.toContain('secret detail')
    })
  })
})

describe('respondFriendRequest, undoDecline, removeFriend', () => {
  it.each([true, false])('respondFriendRequest sends { p_username, p_accept: %s }', async (accept) => {
    expect(await respondFriendRequest(' Ben', accept)).toEqual({ ok: true })
    expect(rpc.calls).toEqual([{ fn: 'respond_friend_request', args: { p_username: 'ben', p_accept: accept } }])
  })

  it.each(['yes', 1, null, undefined, 'true'])('respondFriendRequest refuses non-boolean accept %j without calling the database', async (accept) => {
    const result = await respondFriendRequest('ben', accept)
    expect(result.ok).toBe(false)
    expect(rpc.calls).toEqual([])
  })

  it('undoDecline sends { p_username }', async () => {
    expect(await undoDecline('BEN')).toEqual({ ok: true })
    expect(rpc.calls).toEqual([{ fn: 'undo_decline', args: { p_username: 'ben' } }])
  })

  it('removeFriend sends { p_username }', async () => {
    expect(await removeFriend('Ben ')).toEqual({ ok: true })
    expect(rpc.calls).toEqual([{ fn: 'remove_friend', args: { p_username: 'ben' } }])
  })

  it.each([
    ['respondFriendRequest', (u: unknown) => respondFriendRequest(u, true)],
    ['undoDecline', (u: unknown) => undoDecline(u)],
    ['removeFriend', (u: unknown) => removeFriend(u)],
  ])('%s rejects a malformed username without calling the database', async (_n, run) => {
    for (const bad of ['a', 'ann@x', 'x'.repeat(21), 'Kim', null, 7]) {
      expect(await run(bad)).toEqual({ ok: false, error: 'invalid_username' })
    }
    expect(rpc.calls).toEqual([])
  })

  it.each([
    ['respondFriendRequest', () => respondFriendRequest('ben', true)],
    ['undoDecline', () => undoDecline('ben')],
    ['removeFriend', () => removeFriend('ben')],
  ])('%s is unauthenticated when signed out', async (_n, run) => {
    rpc.user = null
    expect(await run()).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })
})

describe('myFriends', () => {
  it('maps snake_case rows to camelCase Friend values', async () => {
    succeeds([
      { username: 'ben', display_name: 'Ben B', state: 'friend', since: '2026-10-18T10:00:00Z' },
      { username: 'cleo', display_name: null, state: 'requested', since: '2026-10-18T11:00:00Z' },
    ])
    expect(await myFriends()).toEqual([
      { username: 'ben', displayName: 'Ben B', state: 'friend', since: '2026-10-18T10:00:00Z' },
      { username: 'cleo', displayName: null, state: 'requested', since: '2026-10-18T11:00:00Z' },
    ])
    expect(rpc.calls.map((c) => c.fn)).toEqual(['my_friends'])
  })

  it('returns [] for a null result and for a signed-out caller without calling the database', async () => {
    succeeds(null)
    expect(await myFriends()).toEqual([])
    rpc.calls = []
    rpc.user = null
    expect(await myFriends()).toEqual([])
    expect(rpc.calls).toEqual([])
  })

  it('throws on a database error', async () => {
    fails('XX000', 'boom')
    await expect(myFriends()).rejects.toThrow()
  })
})

describe('incomingFriendRequestCount', () => {
  it('returns the number from incoming_friend_request_count', async () => {
    succeeds(3)
    expect(await incomingFriendRequestCount()).toBe(3)
    expect(rpc.calls.map((c) => c.fn)).toEqual(['incoming_friend_request_count'])
  })

  it('is 0 when signed out, without calling the database', async () => {
    rpc.user = null
    expect(await incomingFriendRequestCount()).toBe(0)
    expect(rpc.calls).toEqual([])
  })

  it('throws on a database error', async () => {
    fails('XX000', 'boom')
    await expect(incomingFriendRequestCount()).rejects.toThrow()
  })
})
