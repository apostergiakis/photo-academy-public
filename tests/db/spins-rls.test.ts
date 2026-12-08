import { beforeAll, describe, expect, it } from 'vitest'
import { anon, makeUser, type TestUser } from './helpers'
import { adminRows, spin } from './challenges-fixtures'
import { PERMISSION_DENIED } from './shots-fixtures'
import { spinBodySchema, toSpinRow } from '@/domains/challenges/domain/spin-body'

// Red first: before the migration PostgREST answers PGRST205 and every test fails.
// Spins are owner-only and immutable: select and insert for the owner, no update or delete for anyone.
// admin() only reads state back after a denial.

let a: TestUser
let b: TestUser
let spinOfA: ReturnType<typeof spin>

const adminSpin = (id: string) => adminRows('spins', 'id', id)

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  spinOfA = spin(a, { modifier_ref: 'modifiers/from-low', modifier_text: 'From a low angle' })
  expect((await a.client.from('spins').insert(spinOfA)).error).toBeNull()
})

describe('spins: owner', () => {
  it('the owner reads their own spin back with its snapshot', async () => {
    const { data, error } = await a.client
      .from('spins')
      .select('id, owner_id, prompt_ref, prompt_text, modifier_ref, modifier_text')
      .eq('id', spinOfA.id)
    expect(error).toBeNull()
    expect(data).toEqual([{
      id: spinOfA.id, owner_id: a.id, prompt_ref: 'subjects/red', prompt_text: 'Something red',
      modifier_ref: 'modifiers/from-low', modifier_text: 'From a low angle',
    }])
  })

  it('the owner inserts a spin from a user Prompt (uuid ref) with a timer', async () => {
    const at = new Date()
    const row = spin(a, { prompt_ref: crypto.randomUUID(), spun_at: at.toISOString(), timer_ends_at: new Date(at.getTime() + 30 * 60_000).toISOString() })
    expect((await a.client.from('spins').insert(row)).error).toBeNull()
    expect((await a.client.from('spins').select('id').eq('id', row.id)).data).toEqual([{ id: row.id }])
  })

  // Contract pin (S4): the row the route's mapper produces is exactly what the table accepts and returns.
  it('the owner inserts exactly the row toSpinRow(validBody) produces and reads it back', async () => {
    const at = new Date()
    const body = spinBodySchema.parse({
      id: crypto.randomUUID(),
      owner: a.id,
      promptRef: 'subjects/red',
      promptText: 'Something red',
      modifierRef: 'modifiers/from-low',
      modifierText: 'From a low angle',
      spunAt: at.toISOString(),
      timerEndsAt: new Date(at.getTime() + 60 * 60_000).toISOString(),
    })
    const row = toSpinRow(body)
    expect((await a.client.from('spins').insert(row)).error).toBeNull()
    const { data, error } = await a.client
      .from('spins')
      .select('id, owner_id, prompt_ref, prompt_text, modifier_ref, modifier_text, spun_at, timer_ends_at')
      .eq('id', body.id)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]).toMatchObject({ id: body.id, owner_id: a.id, prompt_ref: 'subjects/red', prompt_text: 'Something red', modifier_ref: 'modifiers/from-low', modifier_text: 'From a low angle' })
    expect(new Date(data?.[0]?.spun_at).getTime()).toBe(at.getTime())
    expect(new Date(data?.[0]?.timer_ends_at).getTime()).toBe(at.getTime() + 60 * 60_000)
    // The same mapper output for another user's id is the identity spoof the policy denies (negative twin).
    const spoof = toSpinRow({ ...body, id: crypto.randomUUID(), owner: b.id })
    expect((await a.client.from('spins').insert(spoof)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminSpin(spoof.id)).toEqual([])
  })

  it('the owner cannot set created_at (column grant: the hourly limit counts it)', async () => {
    const row = spin(a, { created_at: '2020-01-01T00:00:00Z' })
    expect((await a.client.from('spins').insert(row)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminSpin(row.id)).toEqual([])
  })
})

describe('spins: nobody updates or deletes', () => {
  it.each([['owner'], ['other user'], ['anonymous']])('the %s cannot update a spin', async (who) => {
    const c = who === 'owner' ? a.client : who === 'other user' ? b.client : anon()
    const before = await adminSpin(spinOfA.id)
    for (const patch of [{ prompt_text: 'pwned' }, { owner_id: b.id }, { spun_at: new Date().toISOString() }]) {
      const { error } = await c.from('spins').update(patch).eq('id', spinOfA.id)
      expect(error?.code).toBe(PERMISSION_DENIED)
    }
    expect(await adminSpin(spinOfA.id)).toEqual(before)
  })

  it.each([['owner'], ['other user'], ['anonymous']])('the %s cannot delete a spin', async (who) => {
    const c = who === 'owner' ? a.client : who === 'other user' ? b.client : anon()
    const { error } = await c.from('spins').delete().eq('id', spinOfA.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminSpin(spinOfA.id)).toHaveLength(1)
  })
})

describe('spins: another user', () => {
  it("reads none of the owner's spins", async () => {
    const byId = await b.client.from('spins').select('id').eq('id', spinOfA.id)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([])
    const all = await b.client.from('spins').select('id')
    expect(all.error).toBeNull()
    expect(all.data?.map((r) => r.id)).not.toContain(spinOfA.id)
  })

  // The exact select challenges' spinPrompts runs (lightbox names a shot's spins): RLS, not the app, hides foreign spins.
  it("gets no prompt for the owner's spin id from the spinPrompts select, while the owner does", async () => {
    const ids = [spinOfA.id]
    const mine = await a.client.from('spins').select('id, prompt_text').in('id', ids)
    expect(mine.error).toBeNull()
    expect(mine.data).toEqual([{ id: spinOfA.id, prompt_text: 'Something red' }])
    const theirs = await b.client.from('spins').select('id, prompt_text').in('id', ids)
    expect(theirs.error).toBeNull()
    expect(theirs.data).toEqual([])
    expect((await anon().from('spins').select('id, prompt_text').in('id', ids)).error?.code).toBe(PERMISSION_DENIED)
  })

  it('cannot insert a spin owned by the owner (identity spoof)', async () => {
    const row = { ...spin(b), owner_id: a.id }
    const { error } = await b.client.from('spins').insert(row)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminSpin(row.id)).toEqual([])
  })

  it("cannot overwrite the owner's spin by reusing its id", async () => {
    const before = await adminSpin(spinOfA.id)
    await b.client.from('spins').insert({ ...spin(b, { prompt_text: 'pwned' }), id: spinOfA.id })
    await b.client.from('spins').upsert({ ...spin(b, { prompt_text: 'pwned' }), id: spinOfA.id }, { onConflict: 'id', ignoreDuplicates: true })
    await b.client.from('spins').upsert({ ...spin(b, { prompt_text: 'pwned' }), id: spinOfA.id }, { onConflict: 'id' })
    expect(await adminSpin(spinOfA.id)).toEqual(before)
  })

  it('still inserts and reads their own spin (the denials are the policy, not the query)', async () => {
    const row = spin(b)
    expect((await b.client.from('spins').insert(row)).error).toBeNull()
    expect((await b.client.from('spins').select('owner_id').eq('id', row.id)).data).toEqual([{ owner_id: b.id }])
  })
})

describe('spins: anonymous', () => {
  it('cannot select or insert', async () => {
    const c = anon()
    expect((await c.from('spins').select('id')).error?.code).toBe(PERMISSION_DENIED)
    const row = spin(a)
    expect((await c.from('spins').insert(row)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminSpin(row.id)).toEqual([])
  })
})
