import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, createShotArgs, grantUpload, NUMERIC_OVERFLOW, ownShot, PERMISSION_DENIED, QUOTA_EXCEEDED, UNIQUE_VIOLATION } from './shots-fixtures'

// Red first: before the migration PostgREST answers PGRST205 (table not in schema cache) and every test fails.
// Access is asserted through anon-key clients only. admin() arranges the quota fill and reads state back after a denial.

let a: TestUser
let b: TestUser
let shotOfA: string

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  shotOfA = await ownShot(a)
})

describe('shots: select', () => {
  it('the owner reads their own shot', async () => {
    const { data, error } = await a.client.from('shots').select('id, owner_id, device_type').eq('id', shotOfA)
    expect(error).toBeNull()
    expect(data).toEqual([{ id: shotOfA, owner_id: a.id, device_type: 'camera' }])
  })

  it('a shot row has no key or GPS column, and exposes only the E1 sharing flags beyond the EXIF whitelist', async () => {
    const { data, error } = await a.client.from('shots').select('*').eq('id', shotOfA)
    expect(error).toBeNull()
    expect(Object.keys(data?.[0] ?? {}).sort()).toEqual(
      ['aperture', 'created_at', 'device_type', 'focal_mm', 'id', 'is_hidden', 'is_shared', 'iso', 'lens', 'owner_id', 'shutter', 'taken_at'],
    )
  })

  it("another user reads none of the owner's shots", async () => {
    const byId = await b.client.from('shots').select('id').eq('id', shotOfA)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([])
    const all = await b.client.from('shots').select('id')
    expect(all.error).toBeNull()
    expect(all.data?.map((r) => r.id)).not.toContain(shotOfA)
  })

  it('an anonymous client cannot read shots', async () => {
    const { data, error } = await anon().from('shots').select('id').eq('id', shotOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data ?? []).toEqual([])
  })
})

describe('shots: insert (grant-gated)', () => {
  it('the owner inserts a shot with every EXIF whitelist field once they hold a grant', async () => {
    const id = await grantUpload(a)
    const { error } = await a.client.from('shots').insert({
      id, owner_id: a.id, device_type: 'phone', taken_at: '2026-10-01T08:30:00Z',
      aperture: 1.8, shutter: '1/250', iso: 200, focal_mm: 26, lens: 'main camera',
    })
    expect(error).toBeNull()
    const { data } = await a.client.from('shots').select('iso, focal_mm, shutter').eq('id', id)
    expect(data).toEqual([{ iso: 200, focal_mm: 26, shutter: '1/250' }])
  })

  it('rejects a shot whose id has no grant of the caller', async () => {
    const id = crypto.randomUUID()
    const { error } = await a.client.from('shots').insert({ id, owner_id: a.id, device_type: 'camera' })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('shots').select('id').eq('id', id)).data).toEqual([])
  })

  it("rejects a shot using another user's grant", async () => {
    const id = await grantUpload(a)
    const { error } = await b.client.from('shots').insert({ id, owner_id: b.id, device_type: 'camera' })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('shots').select('id').eq('id', id)).data).toEqual([])
  })

  it('rejects a shot owned by another user even when the caller holds the grant', async () => {
    const id = await grantUpload(b)
    const { error } = await b.client.from('shots').insert({ id, owner_id: a.id, device_type: 'camera' })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('shots').select('id').eq('id', id)).data).toEqual([])
  })

  it('an anonymous client cannot insert a shot', async () => {
    const { error } = await anon().from('shots').insert({ id: crypto.randomUUID(), owner_id: a.id, device_type: 'camera' })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it.each(['hacker', 'DSLR', ''])('the CHECK rejects device_type %j', async (device_type) => {
    const id = await grantUpload(a)
    const { error } = await a.client.from('shots').insert({ id, owner_id: a.id, device_type })
    expect(error?.code).toBe(CHECK_VIOLATION)
  })

  // Characterisation: length CHECKs (migration 20261016054504) already exist, so these pass on arrival.
  it.each([['shutter', 64], ['lens', 200]])('the CHECK accepts %s of %i chars and rejects one more', async (col, max) => {
    const okId = await grantUpload(a)
    const ok = await a.client.from('shots').insert({ id: okId, owner_id: a.id, device_type: 'camera', [col]: 'x'.repeat(max) })
    expect(ok.error).toBeNull()
    const badId = await grantUpload(a)
    const bad = await a.client.from('shots').insert({ id: badId, owner_id: a.id, device_type: 'camera', [col]: 'x'.repeat(max + 1) })
    expect(bad.error?.code).toBe(CHECK_VIOLATION)
    expect((await admin().from('shots').select('id').eq('id', badId)).data).toEqual([])
  })

  // RED until the bounds migration: numeric/int EXIF columns are unbounded, so one user could store huge values.
  // Contract: aperture numeric(5,2) > 0 and not NaN; focal_mm numeric(6,2) > 0 and not NaN; iso > 0.
  // Oversize may surface as 22003 (numeric overflow from numeric(p,s)) or 23514 (CHECK); either is accepted there.
  const OVERSIZE = [CHECK_VIOLATION, NUMERIC_OVERFLOW]
  const insertWith = async (patch: Record<string, unknown>) => {
    const id = await grantUpload(a)
    const res = await a.client.from('shots').insert({ id, owner_id: a.id, device_type: 'camera', ...patch })
    const stored = (await admin().from('shots').select('id').eq('id', id)).data ?? []
    return { error: res.error, stored }
  }
  describe.each([
    { col: 'aperture', reject: [0, -1, 'NaN'], oversize: [1e6, '1' + '0'.repeat(99)], accept: [1.4, 0.95, 22] },
    { col: 'focal_mm', reject: [0, -1, 'NaN'], oversize: [1e6, '1' + '0'.repeat(99)], accept: [4.25, 50, 600] },
    { col: 'iso', reject: [0, -100], oversize: [], accept: [100, 409600] },
  ])('numeric bound on $col', ({ col, reject, oversize, accept }) => {
    it.each(reject)('rejects %j', async (v) => {
      const { error, stored } = await insertWith({ [col]: v })
      expect(error?.code).toBe(CHECK_VIOLATION)
      expect(stored).toEqual([])
    })
    it.each(oversize)('rejects the oversized %j', async (v) => {
      const { error, stored } = await insertWith({ [col]: v })
      expect(OVERSIZE).toContain(error?.code)
      expect(stored).toEqual([])
    })
    it.each(accept)('accepts %j', async (v) => {
      const { error, stored } = await insertWith({ [col]: v })
      expect(error).toBeNull()
      expect(stored).toHaveLength(1)
    })
  })

  it('rejects a second shot with an existing id', async () => {
    const { error } = await a.client.from('shots').insert({ id: shotOfA, owner_id: a.id, device_type: 'camera' })
    expect(error?.code).toBe(UNIQUE_VIOLATION)
  })

  it.each(['gps', 'latitude', 'object_key'])('has no %s column to write', async (col) => {
    const id = await grantUpload(a)
    const { error } = await a.client.from('shots').insert({ id, owner_id: a.id, device_type: 'camera', [col]: 'x' })
    expect(error).not.toBeNull()
  })
})

describe('shots: update (is_shared only; the sharing update is covered in sharing-rls.test.ts)', () => {
  it.each([{ device_type: 'phone' }, { iso: 6400 }, { owner_id: 'b' }])('the owner cannot update %j', async (patch) => {
    const value = patch.owner_id === 'b' ? { owner_id: b.id } : patch
    const { error } = await a.client.from('shots').update(value).eq('id', shotOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    const row = (await admin().from('shots').select('owner_id, device_type, iso').eq('id', shotOfA).single()).data
    expect(row).toEqual({ owner_id: a.id, device_type: 'camera', iso: null })
  })

  it("another user cannot update the owner's shot", async () => {
    const { error } = await b.client.from('shots').update({ device_type: 'phone' }).eq('id', shotOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('shots').select('device_type').eq('id', shotOfA).single()).data?.device_type).toBe('camera')
  })

  it('an anonymous client cannot update a shot', async () => {
    const { error } = await anon().from('shots').update({ device_type: 'phone' }).eq('id', shotOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('shots: delete', () => {
  it('another user deletes nothing of the owner', async () => {
    await b.client.from('shots').delete().eq('id', shotOfA)
    expect((await admin().from('shots').select('id').eq('id', shotOfA)).data).toHaveLength(1)
  })

  it('an anonymous client cannot delete a shot', async () => {
    const { error } = await anon().from('shots').delete().eq('id', shotOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('shots').select('id').eq('id', shotOfA)).data).toHaveLength(1)
  })

  it('the owner deletes their own shot', async () => {
    const id = await ownShot(a)
    const { error } = await a.client.from('shots').delete().eq('id', id)
    expect(error).toBeNull()
    expect((await a.client.from('shots').select('id').eq('id', id)).data).toEqual([])
    expect((await admin().from('shots').select('id').eq('id', id)).data).toEqual([])
  })
})

describe('shots: quota (2,000 per user, enforced by private.enforce_shot_quota)', () => {
  // The limit is a constant in the trigger. The fixture fills the user to 1,999 with ONE service-role bulk insert
  // (arrange only: it bypasses RLS and the grant gate, but the quota trigger still fires), then the user's own
  // inserts cross the limit through RLS.
  const FILL = 1999
  let q: TestUser
  let lastId: string // the user's own 2,000th shot (has a grant, so a create_shot retry passes the insert policy)

  beforeAll(async () => {
    q = await makeUser()
    const rows = Array.from({ length: FILL }, () => ({ id: crypto.randomUUID(), owner_id: q.id, device_type: 'phone' }))
    const { error } = await admin().from('shots').insert(rows)
    expect(error).toBeNull()
  }, 120_000)

  it('accepts the 2,000th shot and rejects the 2,001st', async () => {
    const last = await grantUpload(q)
    lastId = last
    const ok = await q.client.from('shots').insert({ id: last, owner_id: q.id, device_type: 'phone' })
    expect(ok.error).toBeNull()

    const over = await grantUpload(q)
    const denied = await q.client.from('shots').insert({ id: over, owner_id: q.id, device_type: 'phone' })
    expect(denied.error?.code).toBe(QUOTA_EXCEEDED)
    expect(denied.error?.message).toMatch(/quota/i)
    expect((await admin().from('shots').select('id').eq('id', over)).data).toEqual([])
    // owner_id filter: the quota counts own rows only, and E3 lets q read other users' shared Shots too
    const { count } = await q.client.from('shots').select('id', { count: 'exact', head: true }).eq('owner_id', q.id)
    expect(count).toBe(2000)
  }, 60_000)

  it('at exactly 2,000 shots a create_shot retry of an existing id succeeds, a new id still hits the quota', async () => {
    // Characterisation of the trigger's "id exists" skip: without it the retry would raise 53400 before on conflict.
    const retry = await q.client.rpc('create_shot', createShotArgs(lastId))
    expect(retry.error).toBeNull()
    const fresh = await grantUpload(q)
    const over = await q.client.rpc('create_shot', createShotArgs(fresh))
    expect(over.error?.code).toBe(QUOTA_EXCEEDED)
    expect((await admin().from('shots').select('id').eq('id', fresh)).data).toEqual([])
  })

  it("one user's full quota does not block another user", async () => {
    const { error } = await b.client.from('shots').insert({ id: await grantUpload(b), owner_id: b.id, device_type: 'camera' })
    expect(error).toBeNull()
  })

  it('deleting a shot frees a slot under the quota', async () => {
    const one = (await q.client.from('shots').select('id').eq('owner_id', q.id).limit(1)).data?.[0]?.id
    expect((await q.client.from('shots').delete().eq('id', one ?? '')).error).toBeNull()
    const id = await grantUpload(q)
    expect((await q.client.from('shots').insert({ id, owner_id: q.id, device_type: 'phone' })).error).toBeNull()
  }, 60_000)
})
