import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { communityShot, PERMISSION_DENIED, uniqueSlug } from './shots-fixtures'

// Red first (F1): before the friendships migration the RPCs answer PGRST202 (function missing), so the arrange step in
// the "friendships table" describe fails and every test under it fails with it; nothing there can pass vacuously
// because the table is absent. Contract: `friendships` has RLS enabled, NO policies and NO grants for anon or
// authenticated (revoke all): every read and write goes through the RPCs, so no client ever holds another user's id.
// `private.friend_lookups` and `private.are_friends` are unreachable by users. Access is asserted through anon-key
// clients; admin() arranges and reads state back (to prove a refused write changed nothing).

const SLOW = 30_000
const lowHigh = (x: string, y: string) => (x < y ? { user_low: x, user_high: y } : { user_low: y, user_high: x })
const rowOf = async (x: TestUser, y: TestUser) => {
  const { user_low, user_high } = lowHigh(x.id, y.id)
  const { data, error } = await admin().from('friendships').select('*').eq('user_low', user_low).eq('user_high', user_high)
  expect(error).toBeNull()
  return data ?? []
}
const send = (u: TestUser, name: string) => u.client.rpc('send_friend_request', { p_username: name })
/** A denied select is either an empty list (RLS) or a permission error (no grant): never a row. */
const expectNoRows = (res: { data: unknown; error: { code: string } | null }) => {
  expect(res.data ?? []).toEqual([])
  if (res.error) expect(res.error.code).toBe(PERMISSION_DENIED)
}

describe('friendships table: no client reads or writes it directly', () => {
  let a: TestUser // requester of a pending row to b, and of an accepted row with d
  let b: TestUser // addressee of the pending row
  let c: TestUser // stranger
  let d: TestUser // addressee of the accepted row

  beforeAll(async () => {
    ;[a, b, c, d] = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser()])
    expect((await send(a, b.username)).error).toBeNull()
    expect((await send(a, d.username)).error).toBeNull()
    expect((await d.client.rpc('respond_friend_request', { p_username: a.username, p_accept: true })).error).toBeNull()
    // Positive twin: the rows exist, so every empty read below is the grant or policy, not a missing row.
    expect((await rowOf(a, b)).map((r) => r.status)).toEqual(['pending'])
    expect((await rowOf(a, d)).map((r) => r.status)).toEqual(['accepted'])
  }, SLOW)

  it.each(['requester', 'addressee', 'stranger'] as const)('%s reads zero friendships rows (pending and accepted exist)', async (who) => {
    const u = { requester: a, addressee: b, stranger: c }[who]
    expectNoRows(await u.client.from('friendships').select('*'))
    expectNoRows(await u.client.from('friendships').select('user_low, user_high, requester_id, status'))
  })

  it('the accepted friend reads zero rows too', async () => {
    expectNoRows(await d.client.from('friendships').select('*'))
  })

  it('a signed-out client reads zero rows', async () => {
    expectNoRows(await anon().from('friendships').select('*'))
  })

  it('a filtered read for the user\'s own pair still returns nothing', async () => {
    expectNoRows(await a.client.from('friendships').select('*').eq('requester_id', a.id))
    expectNoRows(await b.client.from('friendships').select('*').eq('user_high', b.id))
  })

  it.each(['requester', 'addressee', 'stranger'] as const)('%s cannot insert a row, not even an accepted one for themselves', async (who) => {
    const u = { requester: a, addressee: b, stranger: c }[who]
    const e = await makeUser() // nobody has a row with e, so the check below is on the insert alone
    const res = await u.client.from('friendships').insert({ ...lowHigh(u.id, e.id), requester_id: u.id, status: 'accepted' })
    expect(res.error).not.toBeNull()
    expect(await rowOf(u, e)).toHaveLength(0)
  }, SLOW)

  it('a signed-out client cannot insert a row', async () => {
    const e = await makeUser()
    const res = await anon().from('friendships').insert({ ...lowHigh(a.id, e.id), requester_id: a.id, status: 'accepted' })
    expect(res.error).not.toBeNull()
    expect(await rowOf(a, e)).toHaveLength(0)
  }, SLOW)

  it('the addressee cannot accept a request by updating the row; the requester cannot accept their own', async () => {
    await b.client.from('friendships').update({ status: 'accepted' }).eq('requester_id', a.id)
    await a.client.from('friendships').update({ status: 'accepted' }).eq('requester_id', a.id)
    expect((await rowOf(a, b)).map((r) => r.status)).toEqual(['pending'])
  })

  it('a party cannot flip requester_id or status of an accepted row', async () => {
    await d.client.from('friendships').update({ requester_id: d.id, status: 'declined' }).eq('user_low', lowHigh(a.id, d.id).user_low)
    await a.client.from('friendships').update({ status: 'pending' }).eq('user_low', lowHigh(a.id, d.id).user_low)
    const [row] = await rowOf(a, d)
    expect(row).toMatchObject({ requester_id: a.id, status: 'accepted' })
  })

  it('a stranger and a signed-out client cannot update a row', async () => {
    await c.client.from('friendships').update({ status: 'declined' }).eq('requester_id', a.id)
    await anon().from('friendships').update({ status: 'declined' }).eq('requester_id', a.id)
    expect((await rowOf(a, b)).map((r) => r.status)).toEqual(['pending'])
    expect((await rowOf(a, d)).map((r) => r.status)).toEqual(['accepted'])
  })

  it.each(['requester', 'addressee', 'stranger', 'anon'] as const)('%s cannot delete a row directly', async (who) => {
    const client = { requester: a.client, addressee: b.client, stranger: c.client, anon: anon() }[who]
    await client.from('friendships').delete().eq('requester_id', a.id)
    expect(await rowOf(a, b)).toHaveLength(1)
    expect(await rowOf(a, d)).toHaveLength(1)
  })

  // Pins "no grants" (revoke all), not just "no policy": with a grant and RLS but no policy a select would still return
  // [] and a write would affect zero rows, so the zero-rows assertions above cannot tell the two apart. A missing
  // grant is a permission error (42501) for every operation.
  it.each(['authenticated', 'anon'] as const)('%s has no table privilege: select, insert, update and delete are permission denied (42501)', async (who) => {
    const client = who === 'authenticated' ? a.client : anon()
    const e = await makeUser()
    expect((await client.from('friendships').select('*')).error?.code).toBe(PERMISSION_DENIED)
    expect((await client.from('friendships').insert({ ...lowHigh(a.id, e.id), requester_id: a.id, status: 'pending' })).error?.code).toBe(PERMISSION_DENIED)
    expect((await client.from('friendships').update({ status: 'accepted' }).eq('requester_id', a.id)).error?.code).toBe(PERMISSION_DENIED)
    expect((await client.from('friendships').delete().eq('requester_id', a.id)).error?.code).toBe(PERMISSION_DENIED)
    expect(await rowOf(a, e)).toHaveLength(0)
    expect((await rowOf(a, b)).map((r) => r.status)).toEqual(['pending'])
  }, SLOW)

  it('private.are_friends cannot be called by a user or a signed-out client, from either schema', async () => {
    const args = { a: a.id, b: d.id }
    for (const client of [a.client, c.client, anon()]) {
      expect((await client.schema('private').rpc('are_friends', args)).error).not.toBeNull()
      const viaPublic = await client.rpc('are_friends', args)
      expect(viaPublic.error).not.toBeNull()
      expect(viaPublic.data).toBeNull()
    }
  })
})

// private.friend_lookups holds no grants: PostgREST does not expose the private schema, so a client read proves
// nothing (it fails whether or not a grant exists). The catalog audit public.private_table_privileges() (service role
// only, like private_function_privileges) reports the real anon/authenticated privileges of every private table.
describe('private tables: no privilege for users', () => {
  type TablePrivilege = { table_name: string; anon_has_any: boolean; authenticated_has_any: boolean }

  it('private.friend_lookups is listed and neither authenticated nor anon holds any privilege on it', async () => {
    const { data, error } = await admin().rpc('private_table_privileges')
    expect(error).toBeNull()
    const row = (data as TablePrivilege[]).find((r) => r.table_name === 'friend_lookups')
    expect(row).toEqual({ table_name: 'friend_lookups', anon_has_any: false, authenticated_has_any: false })
  })

  it('the table audit itself is service-role only: authenticated and anon are denied (42501)', async () => {
    const user = await makeUser()
    expect((await user.client.rpc('private_table_privileges')).error?.code).toBe(PERMISSION_DENIED)
    expect((await anon().rpc('private_table_privileges')).error?.code).toBe(PERMISSION_DENIED)
  }, SLOW)
})

// Verification-required test (Blueprint F1): a non-owner reads owner_id of a Shot shared to Everyone (E3 policy
// "shots: everyone reads shared"). That is WHY no friend RPC may return a user id: an id read from a shared Shot would
// let anyone map a Shot to the owner, so a friend RPC returning ids would hand out account identifiers for lookups.
// This needs no new schema, so it passes today by design (characterisation of existing behaviour).
describe('verification: owner_id of a shared Shot is readable by any signed-in user', () => {
  let owner: TestUser
  let reader: TestUser
  let shared: string
  let priv: string

  beforeAll(async () => {
    ;[owner, reader] = await Promise.all([makeUser(), makeUser()])
    const slug = uniqueSlug('f1-owner-id')
    shared = await communityShot(owner, { slug, shared: true })
    priv = await communityShot(owner, { slug, shared: false })
  }, SLOW)

  it('a non-owner reads owner_id of a Shot shared to Everyone', async () => {
    const { data, error } = await reader.client.from('shots').select('id, owner_id').eq('id', shared)
    expect(error).toBeNull()
    expect(data).toEqual([{ id: shared, owner_id: owner.id }])
  })

  it('the same non-owner reads nothing for the owner\'s private Shot', async () => {
    const { data } = await reader.client.from('shots').select('id, owner_id').eq('id', priv)
    expect(data).toEqual([])
  })
})
