import { beforeAll, describe, expect, it } from 'vitest'
import { INVALID_ZONE_NAMES } from '../fixtures/zones/invalid-zone-names'
import { admin, anon, makeUser, type TestUser } from './helpers'

// profiles.home_timezone text null, CHECK (char_length <= 64 AND ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){1,2}$'); select and
// update granted to authenticated, nothing to anon; the existing owner policies cover the rows.
// Access is asserted only through a signed-in user's anon-key client or anon(); admin() creates users and, once, reads
// back the stored value to prove another user's update changed nothing.
// Red first: before the migration PostgREST answers 42703 (column does not exist) for every query naming home_timezone.
// The list of real zones is the action's job (home-zone.test.ts); the DB checks the shape only.

const PERMISSION_DENIED = '42501'
const CHECK_VIOLATION = '23514'

let a: TestUser
let b: TestUser

const read = (u: TestUser, id = u.id) => u.client.from('profiles').select('home_timezone').eq('id', id)
const set = (u: TestUser, id: string, home_timezone: string | null) =>
  u.client.from('profiles').update({ home_timezone }).eq('id', id).select('home_timezone')
const stored = async (id: string) => (await admin().from('profiles').select('home_timezone').eq('id', id).single()).data
const reset = async (u: TestUser, value: string | null = null) => {
  const { error } = await set(u, u.id, value)
  expect(error).toBeNull()
}

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
})

describe('profiles.home_timezone: owner', () => {
  it('a new account has no Home zone (null)', async () => {
    const u = await makeUser()
    const { data, error } = await read(u)
    expect(error).toBeNull()
    expect(data).toEqual([{ home_timezone: null }])
  })

  it('the owner updates their Home zone and reads it back', async () => {
    const { data, error } = await set(a, a.id, 'Europe/Athens')
    expect(error).toBeNull()
    expect(data).toEqual([{ home_timezone: 'Europe/Athens' }])
    expect((await read(a)).data).toEqual([{ home_timezone: 'Europe/Athens' }])
    await reset(a)
  })

  it('the owner clears their Home zone to null', async () => {
    await reset(a, 'Asia/Kolkata')
    const { data, error } = await set(a, a.id, null)
    expect(error).toBeNull()
    expect(data).toEqual([{ home_timezone: null }])
    expect((await read(a)).data).toEqual([{ home_timezone: null }])
  })

  it('accepts three-segment names and +/- characters (pattern shape)', async () => {
    for (const zone of ['America/Argentina/Buenos_Aires', 'Etc/GMT+5', 'Etc/GMT-14']) {
      const { error } = await set(a, a.id, zone)
      expect(error, zone).toBeNull()
    }
    await reset(a)
  })

  it('accepts a well-formed name that is not a listed zone (the list is the action’s job)', async () => {
    const { data, error } = await set(a, a.id, 'Mars/Olympus')
    expect(error).toBeNull()
    expect(data).toEqual([{ home_timezone: 'Mars/Olympus' }])
    await reset(a)
  })

  it('accepts a name of exactly 64 characters and rejects 65', async () => {
    const ok = 'Europe/' + 'x'.repeat(57)
    expect(ok).toHaveLength(64)
    expect((await set(a, a.id, ok)).error).toBeNull()
    const tooLong = ok + 'x'
    expect((await set(a, a.id, tooLong)).error?.code).toBe(CHECK_VIOLATION)
    expect((await read(a)).data).toEqual([{ home_timezone: ok }])
    await reset(a)
  })

  it("the owner's select('*') still works under column-level grants and includes home_timezone", async () => {
    const { data, error } = await a.client.from('profiles').select('*').eq('id', a.id)
    expect(error).toBeNull()
    expect(Object.keys(data?.[0] ?? {})).toContain('home_timezone')
  })

  it.each(INVALID_ZONE_NAMES.map((n) => [n]))('the CHECK rejects the invalid name %j', async (name) => {
    await reset(a, 'Asia/Kolkata')
    const { error } = await set(a, a.id, name)
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect((await read(a)).data).toEqual([{ home_timezone: 'Asia/Kolkata' }])
    await reset(a)
  })
})

describe('profiles.home_timezone: another user', () => {
  it("cannot read the owner's Home zone", async () => {
    await reset(a, 'Europe/Athens')
    const { data, error } = await read(b, a.id)
    expect(error).toBeNull()
    expect(data).toEqual([])
    await reset(a)
  })

  it("cannot update the owner's Home zone (zero rows) and leaves it unchanged", async () => {
    await reset(a, 'Europe/Athens')
    const { data, error } = await set(b, a.id, 'Asia/Kolkata')
    expect(error).toBeNull()
    expect(data).toEqual([])
    expect(await stored(a.id)).toEqual({ home_timezone: 'Europe/Athens' })
    await reset(a)
  })

  it("cannot clear the owner's Home zone", async () => {
    await reset(a, 'Europe/Athens')
    const { data, error } = await set(b, a.id, null)
    expect(error).toBeNull()
    expect(data).toEqual([])
    expect(await stored(a.id)).toEqual({ home_timezone: 'Europe/Athens' })
    await reset(a)
  })

  it('sees only their own Home zone in an unfiltered select', async () => {
    await reset(a, 'Europe/Athens')
    await reset(b, 'Asia/Kolkata')
    const { data, error } = await b.client.from('profiles').select('home_timezone')
    expect(error).toBeNull()
    expect(data).toEqual([{ home_timezone: 'Asia/Kolkata' }])
    await reset(a)
    await reset(b)
  })
})

describe('profiles.home_timezone: anonymous client', () => {
  it('cannot read a Home zone', async () => {
    await reset(a, 'Europe/Athens')
    const { data, error } = await anon().from('profiles').select('home_timezone').eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data ?? []).toEqual([])
    await reset(a)
  })

  it('cannot update a Home zone', async () => {
    await reset(a, 'Europe/Athens')
    const { error } = await anon().from('profiles').update({ home_timezone: 'Asia/Kolkata' }).eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(a.id)).toEqual({ home_timezone: 'Europe/Athens' })
    await reset(a)
  })

  it('cannot clear a Home zone', async () => {
    await reset(a, 'Europe/Athens')
    const { error } = await anon().from('profiles').update({ home_timezone: null }).eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(a.id)).toEqual({ home_timezone: 'Europe/Athens' })
    await reset(a)
  })
})
