import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, ownShot, PERMISSION_DENIED } from './shots-fixtures'

// Red first: before the migration PostgREST answers PGRST205 and every test fails.
// admin() arranges data, reads state back after a denial and counts rows for the cascades; it never asserts access.

let a: TestUser
let b: TestUser
let shotOfA: string
let shotOfB: string

const note = (shot_id: string, owner_id: string, self_critique = 'Horizon is tilted; crop it next time.') => ({ shot_id, owner_id, self_critique })
const adminNote = async (shotId: string) => (await admin().from('shot_notes').select('*').eq('shot_id', shotId)).data ?? []

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  shotOfA = await ownShot(a)
  shotOfB = await ownShot(b)
})

describe('shot_notes: owner', () => {
  it('the owner adds a self-critique note to their own shot and reads it back', async () => {
    const ins = await a.client.from('shot_notes').insert(note(shotOfA, a.id))
    expect(ins.error).toBeNull()
    const { data, error } = await a.client.from('shot_notes').select('*').eq('shot_id', shotOfA)
    expect(error).toBeNull()
    expect(data).toEqual([note(shotOfA, a.id)])
  })

  it('the owner updates the self-critique text', async () => {
    const { error } = await a.client.from('shot_notes').update({ self_critique: 'Better: sharper subject.' }).eq('shot_id', shotOfA)
    expect(error).toBeNull()
    expect((await adminNote(shotOfA))[0]?.self_critique).toBe('Better: sharper subject.')
  })

  // Contract for P2 (P1 decision): PostgREST's upsert puts every supplied column in DO UPDATE SET, and Postgres needs
  // UPDATE privilege on each of them even when no row conflicts. Least privilege keeps update on self_critique only,
  // so the full-row upsert is refused and P2 saves with update-then-insert: update where shot_id = X; if 0 rows, insert.
  it('the owner cannot upsert a full note row (column grant); update-then-insert saves it', async () => {
    const shot = await ownShot(a)
    const upsert = await a.client.from('shot_notes').upsert(note(shot, a.id, 'first'), { onConflict: 'shot_id' })
    expect(upsert.error?.code).toBe(PERMISSION_DENIED)
    expect(await adminNote(shot)).toEqual([])

    const save = async (text: string) => {
      const upd = await a.client.from('shot_notes').update({ self_critique: text }).eq('shot_id', shot).select('shot_id')
      expect(upd.error).toBeNull()
      if (upd.data?.length === 0) expect((await a.client.from('shot_notes').insert(note(shot, a.id, text))).error).toBeNull()
    }
    await save('first')
    expect(await adminNote(shot)).toEqual([note(shot, a.id, 'first')])
    await save('second')
    expect(await adminNote(shot)).toEqual([note(shot, a.id, 'second')])
  })

  it('the owner deletes their note', async () => {
    const shot = await ownShot(a)
    await a.client.from('shot_notes').insert(note(shot, a.id))
    const { error } = await a.client.from('shot_notes').delete().eq('shot_id', shot)
    expect(error).toBeNull()
    expect(await adminNote(shot)).toEqual([])
  })

  it('a note has exactly one row per shot', async () => {
    const dup = await a.client.from('shot_notes').insert(note(shotOfA, a.id, 'again'))
    expect(dup.error?.code).toBe('23505')
  })
})

describe('shot_notes: self_critique length CHECK', () => {
  it.each([['empty', ''], ['281 characters', 'x'.repeat(281)]])('rejects a %s note', async (_n, text) => {
    const shot = await ownShot(a)
    const { error } = await a.client.from('shot_notes').insert(note(shot, a.id, text))
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await adminNote(shot)).toEqual([])
  })

  it.each([['1 character', 'x'], ['280 characters', 'x'.repeat(280)]])('accepts a %s note', async (_n, text) => {
    const shot = await ownShot(a)
    expect((await a.client.from('shot_notes').insert(note(shot, a.id, text))).error).toBeNull()
  })

  it('rejects updating a note to empty or to 281 characters', async () => {
    for (const text of ['', 'x'.repeat(281)]) {
      const { error } = await a.client.from('shot_notes').update({ self_critique: text }).eq('shot_id', shotOfA)
      expect(error?.code).toBe(CHECK_VIOLATION)
    }
    expect((await adminNote(shotOfA))[0]?.self_critique).toBe('Better: sharper subject.')
  })
})

describe('shot_notes: another user', () => {
  it("reads none of the owner's notes", async () => {
    expect((await adminNote(shotOfA)).length).toBe(1)
    const byShot = await b.client.from('shot_notes').select('*').eq('shot_id', shotOfA)
    expect(byShot.error).toBeNull()
    expect(byShot.data).toEqual([])
    const all = await b.client.from('shot_notes').select('shot_id')
    expect(all.error).toBeNull()
    expect(all.data?.map((r) => r.shot_id)).not.toContain(shotOfA)
  })

  it("cannot update the owner's note", async () => {
    await b.client.from('shot_notes').update({ self_critique: 'pwned' }).eq('shot_id', shotOfA)
    expect((await adminNote(shotOfA))[0]?.self_critique).toBe('Better: sharper subject.')
  })

  it("cannot delete the owner's note", async () => {
    await b.client.from('shot_notes').delete().eq('shot_id', shotOfA)
    expect(await adminNote(shotOfA)).toHaveLength(1)
  })

  it("cannot add a note to the owner's shot", async () => {
    const shot = await ownShot(a)
    const { error } = await b.client.from('shot_notes').insert(note(shot, b.id))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminNote(shot)).toEqual([])
  })

  it("cannot add a note to the owner's shot with the owner's owner_id", async () => {
    const shot = await ownShot(a)
    const { error } = await b.client.from('shot_notes').insert(note(shot, a.id))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminNote(shot)).toEqual([])
  })

  it('cannot add a note with the owner as owner_id to their own shot (identity spoof)', async () => {
    const { error } = await b.client.from('shot_notes').insert(note(shotOfB, a.id))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminNote(shotOfB)).toEqual([])
  })

  it("the owner cannot add a note to another user's shot, even as themselves", async () => {
    const { error } = await a.client.from('shot_notes').insert(note(shotOfB, a.id))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminNote(shotOfB)).toEqual([])
  })

  it('cannot upsert over the owner’s note', async () => {
    await b.client.from('shot_notes').upsert(note(shotOfA, b.id, 'pwned'), { onConflict: 'shot_id' })
    expect(await adminNote(shotOfA)).toEqual([note(shotOfA, a.id, 'Better: sharper subject.')])
  })

  it('still adds a note to their own shot (the denials are the policy, not the query)', async () => {
    expect((await b.client.from('shot_notes').insert(note(shotOfB, b.id))).error).toBeNull()
    expect((await b.client.from('shot_notes').select('shot_id').eq('shot_id', shotOfB)).data).toHaveLength(1)
  })
})

// G9 (PRD 7): sharing widens who reads the shot, never its note; the note policy reads its own owner_id.
describe('shot_notes: viewer of a shared shot', () => {
  it("reads the owner's shared shot but not its note", async () => {
    const shot = await ownShot(a)
    expect((await a.client.from('shot_notes').insert(note(shot, a.id))).error).toBeNull()
    expect((await a.client.from('shots').update({ is_shared: true }).eq('id', shot).select('id')).data).toEqual([{ id: shot }])
    expect((await b.client.from('shots').select('id').eq('id', shot)).data).toEqual([{ id: shot }])
    const read = await b.client.from('shot_notes').select('*').eq('shot_id', shot)
    expect(read.error).toBeNull()
    expect(read.data).toEqual([])
    expect(await adminNote(shot)).toHaveLength(1)
  })
})

describe('shot_notes: protected columns', () => {
  it.each([['owner_id'], ['shot_id']])('the owner cannot update %s (column grant)', async (col) => {
    const patch = col === 'owner_id' ? { owner_id: b.id } : { shot_id: shotOfB }
    const { error } = await a.client.from('shot_notes').update(patch).eq('shot_id', shotOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminNote(shotOfA)).toEqual([note(shotOfA, a.id, 'Better: sharper subject.')])
  })
})

describe('shot_notes: anonymous', () => {
  it('cannot select, insert, update or delete', async () => {
    const c = anon()
    expect((await c.from('shot_notes').select('shot_id')).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_notes').insert(note(shotOfA, a.id, 'anon'))).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_notes').update({ self_critique: 'anon' }).eq('shot_id', shotOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('shot_notes').delete().eq('shot_id', shotOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminNote(shotOfA)).toEqual([note(shotOfA, a.id, 'Better: sharper subject.')])
  })
})

describe('shot_notes: cascade', () => {
  it('deleting the shot (as the owner) removes its note', async () => {
    const shot = await ownShot(a)
    await a.client.from('shot_notes').insert(note(shot, a.id))
    expect(await adminNote(shot)).toHaveLength(1)
    expect((await a.client.from('shots').delete().eq('id', shot)).error).toBeNull()
    expect(await adminNote(shot)).toEqual([])
  })

  it("deleting the user removes all of the user's notes", async () => {
    const u = await makeUser()
    const s1 = await ownShot(u)
    const s2 = await ownShot(u)
    expect((await u.client.from('shot_notes').insert([note(s1, u.id), note(s2, u.id)])).error).toBeNull()
    expect((await admin().from('shot_notes').select('shot_id').eq('owner_id', u.id)).data).toHaveLength(2)
    expect((await admin().auth.admin.deleteUser(u.id)).error).toBeNull()
    expect((await admin().from('shot_notes').select('shot_id').eq('owner_id', u.id)).data).toEqual([])
  })
})
