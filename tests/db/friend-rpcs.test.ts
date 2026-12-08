import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED, QUOTA_EXCEEDED } from './shots-fixtures'

// Red first (F1): before the friendships migration PostgREST answers PGRST202 (function missing) for every RPC, so
// every test here fails (a positive on `error` null, a negative on its expected errcode).
// Contract (f1-contract.md): send_friend_request(p_username) -> sent | not_found | self | already_friends |
// already_requested | accepted; respond_friend_request(p_username, p_accept); undo_decline(p_username);
// remove_friend(p_username); my_friends() -> (username, display_name, state, since), never a user id;
// incoming_friend_request_count(). Errors: 22023 malformed username (not counted), 53400 rate or quota,
// P0001 friend_request_invalid, 42501 signed out. Every call below uses the argument shapes server/friends.ts uses.
// Each describe uses its own fresh users: the lookup limit is per user (30 per hour), and every well-formed send counts.

const SLOW = 60_000
const INVALID = 'P0001'
const MALFORMED = '22023'

type Row = { username: string; display_name: string | null; state: string; since: string }
const send = (u: TestUser, name: string) => u.client.rpc('send_friend_request', { p_username: name })
const respond = (u: TestUser, name: string, accept: boolean) =>
  u.client.rpc('respond_friend_request', { p_username: name, p_accept: accept })
const undo = (u: TestUser, name: string) => u.client.rpc('undo_decline', { p_username: name })
const remove = (u: TestUser, name: string) => u.client.rpc('remove_friend', { p_username: name })
const list = async (u: TestUser): Promise<Row[]> => {
  const { data, error } = await u.client.rpc('my_friends')
  expect(error).toBeNull()
  return data as Row[]
}
const count = async (u: TestUser) => {
  const { data, error } = await u.client.rpc('incoming_friend_request_count')
  expect(error).toBeNull()
  return data as number
}
const sends = async (u: TestUser, name: string) => {
  const { data, error } = await send(u, name)
  expect(error).toBeNull()
  return data as string
}
const states = async (u: TestUser) => (await list(u)).map((r) => `${r.username}:${r.state}`)
type Tuple<N extends number, T extends TestUser[] = []> = T['length'] extends N ? T : Tuple<N, [TestUser, ...T]>
const users = <N extends number>(n: N) => Promise.all(Array.from({ length: n }, () => makeUser())) as Promise<Tuple<N>>
const setName = async (u: TestUser, display_name: string) =>
  expect((await u.client.from('profiles').update({ display_name }).eq('id', u.id)).error).toBeNull()
const befriend = async (x: TestUser, y: TestUser) => {
  expect(await sends(x, y.username)).toBe('sent')
  expect((await respond(y, x.username, true)).error).toBeNull()
}

describe('send_friend_request: a request, as the other member sees it', () => {
  let a: TestUser
  let b: TestUser
  let c: TestUser

  beforeAll(async () => {
    ;[a, b, c] = await users(3)
    await setName(a, 'Anna Test')
    await setName(b, 'Ben Test')
  }, SLOW)

  it('accepts a username in any case with surrounding whitespace and answers sent', async () => {
    expect(await sends(a, `  ${b.username.toUpperCase()} `)).toBe('sent')
  })

  it('B sees one incoming row with the sender\'s username and display name', async () => {
    expect(await list(b)).toEqual([expect.objectContaining({ username: a.username, display_name: 'Anna Test', state: 'incoming' })])
  })

  it('A sees one requested row and no display name for B (the sender only typed the username)', async () => {
    expect(await list(a)).toEqual([expect.objectContaining({ username: b.username, display_name: null, state: 'requested' })])
  })

  it('a third user C gets nothing from my_friends', async () => {
    expect(await list(c)).toEqual([])
  })

  it('counts the request for the addressee only', async () => {
    expect(await count(b)).toBe(1)
    expect(await count(a)).toBe(0)
    expect(await count(c)).toBe(0)
  })

  it('the requester\'s repeat answers already_requested and changes nothing', async () => {
    expect(await sends(a, b.username)).toBe('already_requested')
    expect(await states(a)).toEqual([`${b.username}:requested`])
    expect(await count(b)).toBe(1)
  })

  it('C cannot answer a request that is not addressed to them (P0001), and nothing changes', async () => {
    expect((await respond(c, a.username, true)).error?.code).toBe(INVALID)
    expect(await states(b)).toEqual([`${a.username}:incoming`])
  })

  it('the requester cannot accept their own request (P0001)', async () => {
    expect((await respond(a, b.username, true)).error?.code).toBe(INVALID)
    expect(await states(a)).toEqual([`${b.username}:requested`])
  })

  it('accept makes both see friend, with both display names, and clears the count', async () => {
    expect((await respond(b, a.username, true)).error).toBeNull()
    expect(await list(a)).toEqual([expect.objectContaining({ username: b.username, display_name: 'Ben Test', state: 'friend' })])
    expect(await list(b)).toEqual([expect.objectContaining({ username: a.username, display_name: 'Anna Test', state: 'friend' })])
    expect(await count(b)).toBe(0)
    expect(await list(c)).toEqual([])
  })

  it('a send between friends answers already_friends from either side', async () => {
    expect(await sends(a, b.username)).toBe('already_friends')
    expect(await sends(b, a.username)).toBe('already_friends')
  })

  it('answering a request that is already accepted is P0001', async () => {
    expect((await respond(b, a.username, true)).error?.code).toBe(INVALID)
    expect((await respond(b, a.username, false)).error?.code).toBe(INVALID)
    expect(await states(b)).toEqual([`${a.username}:friend`])
  })
})

describe('decline and undo_decline (DL-0052, G4)', () => {
  let a: TestUser
  let b: TestUser
  let c: TestUser

  beforeAll(async () => {
    ;[a, b, c] = await users(3)
    await setName(a, 'Anna Decl')
    expect(await sends(a, b.username)).toBe('sent')
  }, SLOW)

  it('decline leaves A seeing requested and B seeing declined, with no display names', async () => {
    expect((await respond(b, a.username, false)).error).toBeNull()
    expect(await list(a)).toEqual([expect.objectContaining({ username: b.username, display_name: null, state: 'requested' })])
    expect(await list(b)).toEqual([expect.objectContaining({ username: a.username, display_name: null, state: 'declined' })])
    expect(await count(b)).toBe(0)
  })

  it('A\'s repeat on the declined row answers already_requested and B still sees declined', async () => {
    expect(await sends(a, b.username)).toBe('already_requested')
    expect(await states(b)).toEqual([`${a.username}:declined`])
    expect(await states(a)).toEqual([`${b.username}:requested`])
  })

  it('A (the requester) cannot undo the decline (P0001)', async () => {
    expect((await undo(a, b.username)).error?.code).toBe(INVALID)
    expect(await states(b)).toEqual([`${a.username}:declined`])
  })

  it('a stranger cannot undo the decline (P0001)', async () => {
    expect((await undo(c, a.username)).error?.code).toBe(INVALID)
    expect((await undo(c, b.username)).error?.code).toBe(INVALID)
  })

  it('B cannot decline a second time (P0001: the row is no longer pending)', async () => {
    expect((await respond(b, a.username, false)).error?.code).toBe(INVALID)
    expect((await respond(b, a.username, true)).error?.code).toBe(INVALID)
  })

  it('undo_decline by B shows the request as incoming again, with the sender\'s display name', async () => {
    expect((await undo(b, a.username)).error).toBeNull()
    expect(await list(b)).toEqual([expect.objectContaining({ username: a.username, display_name: 'Anna Decl', state: 'incoming' })])
    expect(await states(a)).toEqual([`${b.username}:requested`])
    expect(await count(b)).toBe(1)
  })

  it('undo_decline on a pending request (nothing to undo) is P0001', async () => {
    expect((await undo(b, a.username)).error?.code).toBe(INVALID)
  })

  it('accept then works', async () => {
    expect((await respond(b, a.username, true)).error).toBeNull()
    expect(await states(a)).toEqual([`${b.username}:friend`])
    expect(await states(b)).toEqual([`${a.username}:friend`])
  })

  it('undo_decline on an accepted friendship is P0001', async () => {
    expect((await undo(b, a.username)).error?.code).toBe(INVALID)
    expect((await undo(a, b.username)).error?.code).toBe(INVALID)
    expect(await states(b)).toEqual([`${a.username}:friend`])
  })

  it('after declining, B sending to A answers accepted and both see friend', async () => {
    const [x, y] = await users(2)
    expect(await sends(x, y.username)).toBe('sent')
    expect((await respond(y, x.username, false)).error).toBeNull()
    expect(await sends(y, x.username)).toBe('accepted')
    expect(await states(x)).toEqual([`${y.username}:friend`])
    expect(await states(y)).toEqual([`${x.username}:friend`])
  }, SLOW)
})

describe('a decline is silent to the requester (DL-0052)', () => {
  it('A\'s my_friends row and A\'s send result are identical before the decline, after it and after undo_decline', async () => {
    const [a, b] = await users(2)
    expect(await sends(a, b.username)).toBe('sent')
    const snapshot = async () => ({ row: (await list(a)).find((r) => r.username === b.username), sendResult: await sends(a, b.username) })
    const before = await snapshot()
    expect(before.row).toMatchObject({ username: b.username, state: 'requested', display_name: null })
    expect(before.sendResult).toBe('already_requested')
    expect((await respond(b, a.username, false)).error).toBeNull()
    const declined = await snapshot()
    expect((await undo(b, a.username)).error).toBeNull()
    const undone = await snapshot()
    // All four fields, `since` included: a changing timestamp would tell A that B responded.
    expect(declined).toEqual(before)
    expect(undone).toEqual(before)
  }, SLOW)
})

describe('mutual request', () => {
  it('B sending to A while A to B is pending answers accepted and both see friend', async () => {
    const [a, b] = await users(2)
    expect(await sends(a, b.username)).toBe('sent')
    expect(await sends(b, a.username)).toBe('accepted')
    expect(await states(a)).toEqual([`${b.username}:friend`])
    expect(await states(b)).toEqual([`${a.username}:friend`])
    expect(await count(a)).toBe(0)
    expect(await count(b)).toBe(0)
  }, SLOW)
})

describe('send_friend_request: lookups', () => {
  it('answers not_found for an unknown username and self for the caller\'s own, whatever the case', async () => {
    const [a] = await users(1)
    expect(await sends(a, `zz_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`)).toBe('not_found')
    expect(await sends(a, a.username)).toBe('self')
    expect(await sends(a, ` ${a.username.toUpperCase()} `)).toBe('self')
    expect(await list(a)).toEqual([])
  }, SLOW)

  it('is refused for a signed-out client (42501)', async () => {
    expect((await send({ client: anon() } as TestUser, 'ben_test')).error?.code).toBe(PERMISSION_DENIED)
  })
})

// The lookup is an equality on the derived email, never LIKE: `_` is a LIKE wildcard and a valid username character, so a
// LIKE would let "q_x_" find the member "qaxb". Soft-deleted users (auth.users.deleted_at) must not be found either.
describe('send_friend_request: the lookup is an exact match on live users', () => {
  const rand = () => Math.random().toString(36).slice(2, 7)
  const createNamed = async (username: string) => {
    const created = await admin().auth.admin.createUser({ email: `${username}@users.invalid`, password: `pw-${crypto.randomUUID()}`, email_confirm: true })
    if (created.error || !created.data.user) throw new Error(`createUser failed: ${created.error?.message}`)
    return created.data.user.id
  }

  it('an underscore is not a wildcard: "<p>_<s>" is not_found while "<p>x<s>" exists, and the exact name is found', async () => {
    const [a] = await users(1)
    const p = `q${rand()}`
    const s = rand()
    await createNamed(`${p}x${s}`)
    expect(await sends(a, `${p}_${s}`)).toBe('not_found')
    expect(await sends(a, `${p}x${s}`)).toBe('sent')
  }, SLOW)

  // auth.admin.deleteUser(id, true) also obfuscates the email, so this passes even without the `deleted_at is null`
  // filter: it pins the behaviour, not the filter. The filter itself (deleted_at set, email intact) cannot be reached
  // from here (the suite runs in a container with no database connection and PostgREST does not expose the auth
  // schema): tests/db/friend-lookup-deleted.sh covers it.
  it('a soft-deleted user is not found', async () => {
    const [a] = await users(1)
    const name = `gone_${rand()}${rand()}`
    const id = await createNamed(name)
    expect(await sends(a, name)).toBe('sent') // live: found
    expect((await remove(a, name)).error).toBeNull()
    expect((await admin().auth.admin.deleteUser(id, true)).error).toBeNull()
    expect(await sends(a, name)).toBe('not_found')
  }, SLOW)
})

describe('send_friend_request: malformed usernames', () => {
  const bad: [string, string][] = [
    ['too short', 'a'],
    ['21 characters', 'a'.repeat(21)],
    ['an at sign', 'ann@x'],
    ['an inner space', 'ann b'],
    ['empty', ''],
    ['only spaces', '   '],
    ['KELVIN SIGN U+212A in Kim', 'Kim'],
    ['KELVIN SIGN after an ASCII K', 'KKim'],
    ['Cyrillic a in Ann', 'Ann'.replace('A', 'А')],
    ['Cyrillic a lower-case', 'аnn_x'],
    ['dotted capital I U+0130', 'Klİm'],
    ['a hyphen', 'ann-x'],
  ]

  it.each(bad)('rejects %s with 22023 and never echoes it', async (_label, input) => {
    const [a] = await users(1)
    const { data, error } = await send(a, input)
    expect(error?.code).toBe(MALFORMED)
    expect(data).toBeNull()
    // Inputs under 3 characters can occur inside the fixed word USERNAME_INVALID by chance, so they prove nothing.
    if (input.trim().length >= 3) expect(error?.message).not.toContain(input.trim())
  }, SLOW)

  it('malformed calls do not count toward the lookup limit: 12 of them leave all 30 lookups available', async () => {
    const [a] = await users(1)
    for (const [, input] of bad) expect((await send(a, input)).error?.code).toBe(MALFORMED)
    for (let i = 0; i < 30; i++) expect(await sends(a, `zz_none_${i}`)).toBe('not_found')
    expect((await send(a, 'zz_none_31')).error?.code).toBe(QUOTA_EXCEEDED)
  }, SLOW)
})

describe('send_friend_request: rate limits', () => {
  it('the 31st lookup in an hour raises 53400, not-found lookups included; the first 30 succeed', async () => {
    const [a, b] = await users(2)
    for (let i = 0; i < 29; i++) expect(await sends(a, `zz_gone_${i}`)).toBe('not_found')
    // The 30th lookup is a real one: it still succeeds, and the 31st (a real user too) is refused.
    expect(await sends(a, b.username)).toBe('sent')
    const refused = await send(a, b.username)
    expect(refused.error?.code).toBe(QUOTA_EXCEEDED)
    expect(refused.data).toBeNull()
    expect((await send(a, `zz_gone_after`)).error?.code).toBe(QUOTA_EXCEEDED)
  }, SLOW)

  it('the limit is per user: another user is unaffected', async () => {
    const [a, other] = await users(2)
    for (let i = 0; i < 30; i++) expect(await sends(a, `zz_gone_${i}`)).toBe('not_found')
    expect((await send(a, 'zz_gone_31')).error?.code).toBe(QUOTA_EXCEEDED)
    expect(await sends(other, 'zz_gone_0')).toBe('not_found')
  }, SLOW)

  it('more than 20 outgoing pending requests raises 53400; answering one frees a slot', async () => {
    const [sender, ...targets] = await users(22)
    for (const t of targets.slice(0, 20)) expect(await sends(sender, t.username)).toBe('sent')
    const refused = await send(sender, targets[20].username)
    expect(refused.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await states(targets[20])).toEqual([])
    // 21 lookups so far: this is the pending cap, not the lookup limit.
    expect((await respond(targets[0], sender.username, true)).error).toBeNull()
    expect(await sends(sender, targets[20].username)).toBe('sent')
  }, 120_000)
})

describe('respond_friend_request', () => {
  it('answering when there is no request at all is P0001', async () => {
    const [a, b] = await users(2)
    expect((await respond(b, a.username, true)).error?.code).toBe(INVALID)
    expect((await respond(b, 'zz_nobody', true)).error?.code).toBe(INVALID)
  }, SLOW)
})

describe('remove_friend', () => {
  it.each(['requester', 'addressee'] as const)('the %s removes an accepted friend and both lists are empty', async (who) => {
    const [a, b] = await users(2)
    await befriend(a, b)
    const [actor, other] = who === 'requester' ? [a, b] : [b, a]
    expect((await remove(actor, other.username)).error).toBeNull()
    expect(await list(a)).toEqual([])
    expect(await list(b)).toEqual([])
    // Gone for good: a fresh request works again.
    expect(await sends(a, b.username)).toBe('sent')
  }, SLOW)

  it('the requester withdraws their own pending request; both lists are empty and the count clears', async () => {
    const [a, b] = await users(2)
    expect(await sends(a, b.username)).toBe('sent')
    expect((await remove(a, b.username)).error).toBeNull()
    expect(await list(a)).toEqual([])
    expect(await list(b)).toEqual([])
    expect(await count(b)).toBe(0)
  }, SLOW)

  // DL-0052: a decline is silent. The requester's Withdraw must not reveal it, so it succeeds identically on a
  // pending and on a declined row.
  it('the requester withdraws a declined request exactly as a pending one: no error, row gone for both', async () => {
    const [a, b] = await users(2)
    expect(await sends(a, b.username)).toBe('sent')
    const pending = await remove(a, b.username)
    expect(await sends(a, b.username)).toBe('sent')
    expect((await respond(b, a.username, false)).error).toBeNull()
    expect(await states(b)).toEqual([`${a.username}:declined`])
    const declined = await remove(a, b.username)
    expect(declined.error).toBeNull()
    expect({ error: declined.error, data: declined.data }).toEqual({ error: pending.error, data: pending.data })
    expect(await list(a)).toEqual([])
    expect(await list(b)).toEqual([])
    expect(await count(b)).toBe(0)
  }, SLOW)

  // Contract change (Amendment 2, rework round 1), not an edit to make a red test pass: the first rule said a fresh
  // send after withdrawing a declined request is a NEW pending request (B sees incoming). That would let a requester
  // re-notify someone who declined, so the declined row is only marked withdrawn: A's repeat is ignored (G4), B still
  // sees declined, and B's count stays 0.
  const declinedThenWithdrawn = async () => {
    const [a, b] = await users(2)
    expect(await sends(a, b.username)).toBe('sent')
    expect((await respond(b, a.username, false)).error).toBeNull()
    expect((await remove(a, b.username)).error).toBeNull()
    return { a, b }
  }

  it('a withdrawn declined request is gone from both lists and B\'s count is 0', async () => {
    const { a, b } = await declinedThenWithdrawn()
    expect(await list(a)).toEqual([])
    expect(await list(b)).toEqual([])
    expect(await count(b)).toBe(0)
  }, SLOW)

  it('after withdrawing a declined request, A\'s resend answers sent but B sees declined again, not incoming, and the count stays 0', async () => {
    const { a, b } = await declinedThenWithdrawn()
    expect(await sends(a, b.username)).toBe('sent')
    expect(await states(a)).toEqual([`${b.username}:requested`])
    expect(await states(b)).toEqual([`${a.username}:declined`])
    expect(await count(b)).toBe(0)
  }, SLOW)

  it('on a withdrawn row B\'s undo_decline is P0001 and A\'s remove_friend is P0001, and nothing reappears', async () => {
    const { a, b } = await declinedThenWithdrawn()
    expect((await undo(b, a.username)).error?.code).toBe(INVALID)
    expect((await remove(a, b.username)).error?.code).toBe(INVALID)
    expect((await remove(b, a.username)).error?.code).toBe(INVALID)
    expect(await list(a)).toEqual([])
    expect(await list(b)).toEqual([])
    expect(await count(b)).toBe(0)
  }, SLOW)

  it('on a withdrawn row B sending to A answers sent (no auto-accept): A sees incoming from B, B sees requested', async () => {
    const { a, b } = await declinedThenWithdrawn()
    expect(await sends(b, a.username)).toBe('sent')
    expect(await states(a)).toEqual([`${b.username}:incoming`])
    expect(await states(b)).toEqual([`${a.username}:requested`])
    expect(await count(a)).toBe(1)
    expect(await count(b)).toBe(0)
    // And it is a live request: A can accept it.
    expect((await respond(a, b.username, true)).error).toBeNull()
    expect(await states(b)).toEqual([`${a.username}:friend`])
  }, SLOW)

  it('the decliner cannot remove a declined row (P0001): they use undo_decline', async () => {
    const [a, b] = await users(2)
    expect(await sends(a, b.username)).toBe('sent')
    expect((await respond(b, a.username, false)).error).toBeNull()
    expect((await remove(b, a.username)).error?.code).toBe(INVALID)
    expect(await states(b)).toEqual([`${a.username}:declined`])
    expect(await states(a)).toEqual([`${b.username}:requested`])
  }, SLOW)

  it('the addressee cannot use remove_friend to drop a pending request (P0001): they decline it', async () => {
    const [a, b] = await users(2)
    expect(await sends(a, b.username)).toBe('sent')
    expect((await remove(b, a.username)).error?.code).toBe(INVALID)
    expect(await states(b)).toEqual([`${a.username}:incoming`])
  }, SLOW)

  it('a non-party gets P0001 and the friendship stays', async () => {
    const [a, b, c] = await users(3)
    await befriend(a, b)
    expect((await remove(c, a.username)).error?.code).toBe(INVALID)
    expect((await remove(c, b.username)).error?.code).toBe(INVALID)
    expect(await states(a)).toEqual([`${b.username}:friend`])
    expect(await states(b)).toEqual([`${a.username}:friend`])
  }, SLOW)

  it('removing someone you have no relationship with is P0001', async () => {
    const [a, b] = await users(2)
    expect((await remove(a, b.username)).error?.code).toBe(INVALID)
  }, SLOW)
})

describe('my_friends: what leaves the database', () => {
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  let h: TestUser
  let f: TestUser
  let inc: TestUser
  let req: TestUser
  let dec: TestUser
  let rej: TestUser
  let rows: Row[]

  beforeAll(async () => {
    ;[h, f, inc, req, dec, rej] = await users(6)
    for (const u of [h, f, inc, req, dec, rej]) await setName(u, `Name ${u.username.slice(-4)}`)
    // A home_timezone on every profile: it must never appear in a friend row.
    for (const u of [h, f, inc, req, dec, rej]) expect((await u.client.from('profiles').update({ home_timezone: 'Europe/Athens' }).eq('id', u.id)).error).toBeNull()
    await befriend(h, f) // friend
    expect(await sends(inc, h.username)).toBe('sent') // incoming
    expect(await sends(h, req.username)).toBe('sent') // requested
    expect(await sends(dec, h.username)).toBe('sent')
    expect((await respond(h, dec.username, false)).error).toBeNull() // declined (h declined dec)
    expect(await sends(h, rej.username)).toBe('sent')
    expect((await respond(rej, h.username, false)).error).toBeNull() // requested (rej declined h)
    rows = await list(h)
  }, SLOW)

  it('lists one row per relationship with the contract state', () => {
    expect(Object.fromEntries(rows.map((r) => [r.username, r.state]))).toEqual({
      [f.username]: 'friend',
      [inc.username]: 'incoming',
      [req.username]: 'requested',
      [dec.username]: 'declined',
      [rej.username]: 'requested',
    })
  })

  it('every row has exactly the keys display_name, since, state, username', () => {
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(['display_name', 'since', 'state', 'username'])
  })

  it('no value in any row, for any of the six users, looks like a uuid', async () => {
    for (const u of [h, f, inc, req, dec, rej]) expect(JSON.stringify(await list(u))).not.toMatch(UUID)
  })

  it('no row, for any user, carries an email, a home_timezone or another profile column', async () => {
    for (const u of [h, f, inc, req, dec, rej]) {
      const own = await list(u)
      const text = JSON.stringify(own)
      expect(text).not.toContain('@')
      expect(text).not.toContain('users.invalid')
      expect(text).not.toContain('Europe/Athens')
      for (const r of own) {
        expect(r).not.toHaveProperty('home_timezone')
        expect(r).not.toHaveProperty('is_admin')
        expect(r).not.toHaveProperty('gear_profile')
        expect(r.username).toMatch(/^[a-z0-9_]{3,20}$/)
      }
    }
  })

  it('display_name is set for friend and incoming only, and null for requested and declined', () => {
    for (const r of rows) {
      if (r.state === 'friend' || r.state === 'incoming') expect(r.display_name).toMatch(/^Name /)
      else expect(r.display_name).toBeNull()
    }
  })

  it('since is a timestamp for every row', () => {
    for (const r of rows) expect(Number.isNaN(Date.parse(r.since))).toBe(false)
  })

  it('rows with the same state are ordered by username', () => {
    const requested = rows.filter((r) => r.state === 'requested').map((r) => r.username)
    expect(requested).toEqual([...requested].sort())
  })

  it('the other side of each pair sees the mirrored state', async () => {
    expect(await states(f)).toEqual([`${h.username}:friend`])
    expect(await states(inc)).toEqual([`${h.username}:requested`])
    expect(await states(req)).toEqual([`${h.username}:incoming`])
    expect(await states(dec)).toEqual([`${h.username}:requested`])
    expect(await states(rej)).toEqual([`${h.username}:declined`])
  })
})

describe('signed-out clients', () => {
  const calls: [string, () => PromiseLike<{ error: { code: string } | null }>][] = [
    ['send_friend_request', () => anon().rpc('send_friend_request', { p_username: 'ben_test' })],
    ['respond_friend_request', () => anon().rpc('respond_friend_request', { p_username: 'ben_test', p_accept: true })],
    ['undo_decline', () => anon().rpc('undo_decline', { p_username: 'ben_test' })],
    ['remove_friend', () => anon().rpc('remove_friend', { p_username: 'ben_test' })],
    ['my_friends', () => anon().rpc('my_friends')],
    ['incoming_friend_request_count', () => anon().rpc('incoming_friend_request_count')],
  ]

  it.each(calls)('%s is denied (42501)', async (_name, run) => {
    expect((await run()).error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('private function privileges', () => {
  type Privilege = { function_name: string; is_trigger: boolean; authenticated_can_execute: boolean; anon_can_execute: boolean }

  it('private.are_friends exists and neither authenticated nor anon can execute it', async () => {
    const { data, error } = await admin().rpc('private_function_privileges')
    expect(error).toBeNull()
    const row = (data as Privilege[]).find((r) => r.function_name === 'are_friends')
    expect(row).toBeDefined()
    expect(row).toMatchObject({ authenticated_can_execute: false, anon_can_execute: false })
  })

  it('private.friend_target (the username lookup helper) exists and neither authenticated nor anon can execute it', async () => {
    const { data, error } = await admin().rpc('private_function_privileges')
    expect(error).toBeNull()
    const row = (data as Privilege[]).find((r) => r.function_name === 'friend_target')
    expect(row).toBeDefined()
    expect(row).toMatchObject({ authenticated_can_execute: false, anon_can_execute: false })
  })
})

// Amendment 3 (rework round 2): a withdrawn-then-resent request is indistinguishable from a deleted-then-new one, and
// the 20-request cap counts what the requester sees as `requested` (pending or declined, not withdrawn), on every path
// that creates or revives a requester row. Each test uses fresh users (the lookup limit is 30 per user per hour).
describe('withdraw and resend: a declined row looks like a pending one', () => {
  const run = async (kind: 'pending' | 'declined') => {
    const [a, b] = await users(2)
    expect(await sends(a, b.username)).toBe('sent')
    const sinceOf = async () => (await list(a)).find((r) => r.username === b.username)?.since ?? ''
    const first = Date.parse(await sinceOf())
    if (kind === 'declined') expect((await respond(b, a.username, false)).error).toBeNull()
    await new Promise((r) => setTimeout(r, 100))
    expect((await remove(a, b.username)).error).toBeNull()
    const resend = await sends(a, b.username)
    return { resend, state: await states(a), since: Date.parse(await sinceOf()) - first, b, a }
  }

  it('the same resend result and a fresh `since` (at least 100 ms after the first request) in both cases', async () => {
    const pending = await run('pending')
    const declined = await run('declined')
    expect(pending.resend).toBe('sent')
    expect(declined.resend).toBe(pending.resend)
    expect(declined.state).toEqual([`${declined.b.username}:requested`])
    expect(pending.state).toEqual([`${pending.b.username}:requested`])
    // Relative to the first request, not the client clock: the container clock may differ from the test host's.
    expect(pending.since).toBeGreaterThanOrEqual(100)
    expect(declined.since).toBeGreaterThanOrEqual(100)
  }, 120_000)
})

describe('the outgoing cap counts what the requester sees', () => {
  it('19 pending + 1 declined outgoing requests is at the cap (53400); withdrawing the declined one frees a slot', async () => {
    const [sender, ...targets] = await users(22)
    for (const t of targets.slice(0, 20)) expect(await sends(sender, t.username)).toBe('sent')
    expect((await respond(targets[0], sender.username, false)).error).toBeNull()
    const refused = await send(sender, targets[20].username)
    expect(refused.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await states(targets[20])).toEqual([])
    expect((await remove(sender, targets[0].username)).error).toBeNull()
    expect(await sends(sender, targets[20].username)).toBe('sent')
  }, 120_000)

  it('the decliner takeover path is capped too: X at 20 visible requests sending to a requester who withdrew is refused and the row is unchanged', async () => {
    const [x, y, ...targets] = await users(22)
    expect(await sends(y, x.username)).toBe('sent')
    expect((await respond(x, y.username, false)).error).toBeNull()
    expect((await remove(y, x.username)).error).toBeNull() // withdrawn: invisible to both
    for (const t of targets) expect(await sends(x, t.username)).toBe('sent')
    // One of the 20 declines: 19 pending + 1 declined, so only a cap that counts declined rows refuses the takeover.
    expect((await respond(targets[0], x.username, false)).error).toBeNull()
    const refused = await send(x, y.username)
    expect(refused.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await list(y)).toEqual([])
    expect((await list(x)).map((r) => r.username)).not.toContain(y.username)
    expect(await count(x)).toBe(0)
    // Positive twin: with a slot free the same send takes over the row.
    expect((await remove(x, targets[0].username)).error).toBeNull()
    expect(await sends(x, y.username)).toBe('sent')
    expect(await states(y)).toEqual([`${x.username}:incoming`])
  }, 120_000)

  it('the withdrawn-resend path is capped too: a requester at 20 visible requests resending on a withdrawn row is refused', async () => {
    const [r, d, ...targets] = await users(22)
    expect(await sends(r, d.username)).toBe('sent')
    expect((await respond(d, r.username, false)).error).toBeNull()
    expect((await remove(r, d.username)).error).toBeNull() // withdrawn
    for (const t of targets) expect(await sends(r, t.username)).toBe('sent')
    expect((await respond(targets[0], r.username, false)).error).toBeNull() // 19 pending + 1 declined, as above
    const refused = await send(r, d.username)
    expect(refused.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await list(d)).toEqual([])
    expect((await list(r)).map((x) => x.username)).not.toContain(d.username)
    // Positive twin: with a slot free the resend revives the row, and the decliner sees declined again.
    expect((await remove(r, targets[0].username)).error).toBeNull()
    expect(await sends(r, d.username)).toBe('sent')
    expect(await states(d)).toEqual([`${r.username}:declined`])
  }, 120_000)
})
