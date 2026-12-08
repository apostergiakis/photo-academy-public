import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, ownShot, PERMISSION_DENIED, UNIQUE_VIOLATION } from './shots-fixtures'

// Red first: before the migration PostgREST answers PGRST205 and every test fails.
// admin() arranges data, reads state back after a denial and counts rows for the cascades; it never asserts access.

let a: TestUser
let b: TestUser

const pair = (owner_id: string, before_shot_id: string, after_shot_id: string) => ({ owner_id, before_shot_id, after_shot_id })
const adminPairsOf = async (shotId: string) =>
  (await admin().from('shot_pairs').select('id').or(`before_shot_id.eq.${shotId},after_shot_id.eq.${shotId}`)).data ?? []
/** The owner creates a pair of two fresh own shots; returns its id and shots. */
async function ownPair(u: TestUser) {
  const before = await ownShot(u)
  const after = await ownShot(u)
  const { data, error } = await u.client.from('shot_pairs').insert(pair(u.id, before, after)).select('id').single()
  expect(error).toBeNull()
  return { id: data?.id as string, before, after }
}
const adminPair = async (id: string) => (await admin().from('shot_pairs').select('*').eq('id', id)).data ?? []

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
})

describe('shot_pairs: owner', () => {
  it('the owner pairs two of their own shots and reads the Pair back', async () => {
    const before = await ownShot(a)
    const after = await ownShot(a)
    const ins = await a.client.from('shot_pairs').insert(pair(a.id, before, after)).select('*').single()
    expect(ins.error).toBeNull()
    expect(ins.data).toMatchObject(pair(a.id, before, after))
    expect(ins.data?.id).toBeTruthy()
    expect(ins.data?.created_at).toBeTruthy()
    const { data, error } = await a.client.from('shot_pairs').select('*').eq('id', ins.data?.id)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
  })

  it('the owner deletes their Pair', async () => {
    const p = await ownPair(a)
    const { error } = await a.client.from('shot_pairs').delete().eq('id', p.id)
    expect(error).toBeNull()
    expect(await adminPair(p.id)).toEqual([])
  })

  it('an old shot is the before of two Pairs', async () => {
    const old = await ownShot(a)
    const n1 = await ownShot(a)
    const n2 = await ownShot(a)
    expect((await a.client.from('shot_pairs').insert(pair(a.id, old, n1))).error).toBeNull()
    expect((await a.client.from('shot_pairs').insert(pair(a.id, old, n2))).error).toBeNull()
  })

  it('refuses a second Pair with the same after shot', async () => {
    const p = await ownPair(a)
    const other = await ownShot(a)
    const { error } = await a.client.from('shot_pairs').insert(pair(a.id, other, p.after))
    expect(error?.code).toBe(UNIQUE_VIOLATION)
    expect(await adminPairsOf(p.after)).toHaveLength(1)
  })

  it('refuses a Pair of a shot with itself', async () => {
    const s = await ownShot(a)
    const { error } = await a.client.from('shot_pairs').insert(pair(a.id, s, s))
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminPairsOf(s)).toEqual([])
  })

  it('refuses a Pair of a shot that does not exist', async () => {
    const s = await ownShot(a)
    const { error } = await a.client.from('shot_pairs').insert(pair(a.id, s, crypto.randomUUID()))
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('nobody can update a Pair, not even the owner', async () => {
    const p = await ownPair(a)
    const third = await ownShot(a)
    const { error } = await a.client.from('shot_pairs').update({ before_shot_id: third }).eq('id', p.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    const owner = await a.client.from('shot_pairs').update({ owner_id: b.id }).eq('id', p.id)
    expect(owner.error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPair(p.id)).toMatchObject([pair(a.id, p.before, p.after)])
  })
})

describe('shot_pairs: server-set columns', () => {
  // Insert is granted on (owner_id, before_shot_id, after_shot_id) only; a client-planted created_at would fake the Pairs order.
  it.each([
    ['created_at', () => ({ created_at: '2000-01-01T00:00:00Z' })],
    ['id', () => ({ id: crypto.randomUUID() })],
  ])('refuses a Pair inserted with an explicit %s', async (_col, extra) => {
    const before = await ownShot(a)
    const after = await ownShot(a)
    const { error } = await a.client.from('shot_pairs').insert({ ...pair(a.id, before, after), ...extra() })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPairsOf(after)).toEqual([])
  })
})

describe('shot_pairs: foreign shots', () => {
  it.each([['own before, foreign after'], ['foreign before, own after']])('refuses a Pair with %s (inserted by the owner of one shot)', async (which) => {
    const own = await ownShot(a)
    const foreign = await ownShot(b)
    const [bef, aft] = which.startsWith('own') ? [own, foreign] : [foreign, own]
    const { error } = await a.client.from('shot_pairs').insert(pair(a.id, bef, aft))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPairsOf(own)).toEqual([])
    expect(await adminPairsOf(foreign)).toEqual([])
  })

  it.each([['own before, foreign after'], ['foreign before, own after']])('refuses a Pair with %s (inserted by the other user)', async (which) => {
    const ofA = await ownShot(a)
    const ofB = await ownShot(b)
    const [bef, aft] = which.startsWith('own') ? [ofB, ofA] : [ofA, ofB]
    const { error } = await b.client.from('shot_pairs').insert(pair(b.id, bef, aft))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPairsOf(ofA)).toEqual([])
  })

  it("refuses a Pair of two of the owner's shots with the owner's owner_id inserted by another user", async () => {
    const before = await ownShot(a)
    const after = await ownShot(a)
    const { error } = await b.client.from('shot_pairs').insert(pair(a.id, before, after))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPairsOf(before)).toEqual([])
  })

  it("refuses a Pair of the other user's shots with the other user's owner_id inserted by the owner", async () => {
    const before = await ownShot(b)
    const after = await ownShot(b)
    const { error } = await a.client.from('shot_pairs').insert(pair(b.id, before, after))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPairsOf(before)).toEqual([])
  })

  it('refuses a Pair of two foreign shots even with owner_id set to the inserter', async () => {
    const before = await ownShot(b)
    const after = await ownShot(b)
    const { error } = await a.client.from('shot_pairs').insert(pair(a.id, before, after))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPairsOf(before)).toEqual([])
  })

  it('still pairs their own shots (the denials are the policy, not the query)', async () => {
    const p = await ownPair(b)
    expect((await b.client.from('shot_pairs').select('id').eq('id', p.id)).data).toHaveLength(1)
  })
})

describe('shot_pairs: another user', () => {
  it("reads none of the owner's Pairs", async () => {
    const p = await ownPair(a)
    expect(await adminPair(p.id)).toHaveLength(1)
    const byId = await b.client.from('shot_pairs').select('*').eq('id', p.id)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([])
    const all = await b.client.from('shot_pairs').select('id')
    expect(all.error).toBeNull()
    expect(all.data?.map((r) => r.id)).not.toContain(p.id)
  })

  it("deletes nothing of the owner's Pairs", async () => {
    const p = await ownPair(a)
    await b.client.from('shot_pairs').delete().eq('id', p.id)
    expect(await adminPair(p.id)).toHaveLength(1)
  })
})

// G9 (PRD 7): sharing widens who reads the shots, never their Pair; the pair policy reads its own owner_id.
describe('shot_pairs: viewer of shared shots', () => {
  it("reads both of the owner's shared shots but not their Pair", async () => {
    const p = await ownPair(a)
    for (const id of [p.before, p.after]) expect((await a.client.from('shots').update({ is_shared: true }).eq('id', id).select('id')).data).toEqual([{ id }])
    expect((await b.client.from('shots').select('id').in('id', [p.before, p.after])).data).toHaveLength(2)
    const read = await b.client.from('shot_pairs').select('*').or(`before_shot_id.eq.${p.before},after_shot_id.eq.${p.after}`)
    expect(read.error).toBeNull()
    expect(read.data).toEqual([])
    expect(await adminPair(p.id)).toHaveLength(1)
  })
})

describe('shot_pairs: anonymous', () => {
  it('cannot select, insert, update or delete', async () => {
    const p = await ownPair(a)
    const c = anon()
    const before = await ownShot(a)
    const after = await ownShot(a)
    expect((await c.from('shot_pairs').select('id')).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_pairs').insert(pair(a.id, before, after))).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_pairs').update({ owner_id: a.id }).eq('id', p.id)).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_pairs').delete().eq('id', p.id)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPair(p.id)).toHaveLength(1)
    expect(await adminPairsOf(before)).toEqual([])
  })
})

describe('shot_pairs: cascade', () => {
  it.each([['before'], ['after']])('deleting the %s shot (as the owner) removes the Pair', async (which) => {
    const p = await ownPair(a)
    const victim = which === 'before' ? p.before : p.after
    expect((await a.client.from('shots').delete().eq('id', victim)).error).toBeNull()
    expect(await adminPair(p.id)).toEqual([])
  })

  it("deleting the user removes all of the user's Pairs", async () => {
    const u = await makeUser()
    const p1 = await ownPair(u)
    const p2 = await ownPair(u)
    expect((await admin().from('shot_pairs').select('id').eq('owner_id', u.id)).data).toHaveLength(2)
    expect((await admin().auth.admin.deleteUser(u.id)).error).toBeNull()
    expect(await adminPair(p1.id)).toEqual([])
    expect(await adminPair(p2.id)).toEqual([])
  })
})
