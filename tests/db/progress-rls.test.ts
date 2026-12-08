import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, PERMISSION_DENIED } from './shots-fixtures'

// L7 Progress. Red first: before the learning_progress migration PostgREST answers PGRST205 and every test fails,
// because each denial test first arranges a row through the owner's own client and expects that insert to work.
// admin() creates/deletes users and reads state back after a denial; it never asserts access.
//
// Contract: owner select + insert-as-self policies only; grant select(all columns) and insert(user_id, slug).
// The timestamp column is not insertable, there is no UPDATE or DELETE privilege (completion is sticky).
// The app writes with upsert({ onConflict, ignoreDuplicates: true }) = ON CONFLICT DO NOTHING.

const TABLES = [
  { table: 'lesson_progress', slugCol: 'lesson_slug', tsCol: 'read_at' },
  { table: 'assignment_progress', slugCol: 'assignment_slug', tsCol: 'completed_at' },
] as const

const MALFORMED = [
  'leading-lines', // a bare stem is not a catalog slug
  '/leading-lines', 'composition/', 'composition//leading-lines', 'a/b/c', 'Composition/leading-lines',
  'composition/leading_lines', 'composition/-a', 'a--b/c', 'composition/a--b', 'composition/leading lines', '../x', '', `a/${'b'.repeat(98)}x`,
]
const WELL_FORMED = ['composition/leading-lines', 'a/b', `a/${'b'.repeat(98)}`]

let a: TestUser
let b: TestUser
let n = 0
const fresh = () => `c1/s-${Date.now().toString(36)}-${n++}`

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
})

describe.each(TABLES)('$table', ({ table, slugCol, tsCol }) => {
  const row = (u: TestUser, slug: string, extra: Record<string, unknown> = {}) => ({ user_id: u.id, [slugCol]: slug, ...extra })
  /** Owner arranges one row through their own client: the positive twin every denial test relies on. */
  const give = async (u: TestUser, slug = fresh()) => {
    const { error } = await u.client.from(table).insert(row(u, slug))
    expect(error).toBeNull()
    return slug
  }
  const stored = async (userId: string, slug: string) =>
    (await admin().from(table).select('*').eq('user_id', userId).eq(slugCol, slug)).data ?? []

  describe('owner', () => {
    it('inserts a row for themselves and reads it back with a server-set timestamp', async () => {
      const slug = await give(a)
      const { data, error } = await a.client.from(table).select('*').eq(slugCol, slug)
      expect(error).toBeNull()
      expect(data).toHaveLength(1)
      expect(data?.[0]).toMatchObject({ user_id: a.id, [slugCol]: slug })
      expect(Number.isNaN(Date.parse(String(data?.[0]?.[tsCol])))).toBe(false)
    })

    it('a second upsert with ignoreDuplicates leaves one row and the original timestamp (ON CONFLICT DO NOTHING)', async () => {
      const slug = fresh()
      const opts = { onConflict: `user_id,${slugCol}`, ignoreDuplicates: true }
      const first = await a.client.from(table).upsert(row(a, slug), opts)
      expect(first.error).toBeNull()
      const before = await stored(a.id, slug)
      expect(before).toHaveLength(1)
      await new Promise((r) => setTimeout(r, 25))
      const second = await a.client.from(table).upsert(row(a, slug), opts)
      expect(second.error).toBeNull()
      const after = await stored(a.id, slug)
      expect(after).toHaveLength(1)
      expect(after[0]?.[tsCol]).toBe(before[0]?.[tsCol])
    })

    it('a plain second insert of the same slug is a unique violation (the pk is one row per user and slug)', async () => {
      const slug = await give(a)
      const { error } = await a.client.from(table).insert(row(a, slug))
      expect(error?.code).toBe('23505')
    })

    it.each(WELL_FORMED)('the CHECK accepts the well-formed slug %j', async (slug) => {
      const { error } = await a.client.from(table).insert(row(a, slug))
      // the slug may already exist from an earlier run of this user only if it is reused; users are fresh per file
      expect(error).toBeNull()
    })

    it.each(MALFORMED)('the CHECK rejects the malformed slug %j', async (slug) => {
      const { error } = await a.client.from(table).insert(row(a, slug))
      expect(error?.code).toBe(CHECK_VIOLATION)
    })

    it('cannot set the timestamp on insert: the column is not granted', async () => {
      const slug = fresh()
      const { error } = await a.client.from(table).insert(row(a, slug, { [tsCol]: '2000-01-01T00:00:00Z' }))
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(a.id, slug)).toEqual([])
      // twin: the same insert without the timestamp works
      await give(a, slug)
    })

    it('cannot update their own row: the timestamp stays as written', async () => {
      const slug = await give(a)
      const before = (await stored(a.id, slug))[0]?.[tsCol]
      await a.client.from(table).update({ [tsCol]: '2000-01-01T00:00:00Z' }).eq('user_id', a.id).eq(slugCol, slug)
      await a.client.from(table).update({ [slugCol]: fresh() }).eq('user_id', a.id).eq(slugCol, slug)
      const after = await stored(a.id, slug)
      expect(after).toHaveLength(1)
      expect(after[0]?.[tsCol]).toBe(before)
    })

    it('cannot delete their own row: completion is sticky', async () => {
      const slug = await give(a)
      await a.client.from(table).delete().eq('user_id', a.id).eq(slugCol, slug)
      expect(await stored(a.id, slug)).toHaveLength(1)
    })
  })

  describe('another signed-in user', () => {
    it("cannot read the owner's row", async () => {
      const slug = await give(a)
      expect(((await a.client.from(table).select('*').eq(slugCol, slug)).data ?? []).length).toBe(1)
      const { data, error } = await b.client.from(table).select('*').eq(slugCol, slug)
      expect(error).toBeNull()
      expect(data).toEqual([])
      expect((await b.client.from(table).select('*').eq('user_id', a.id)).data).toEqual([])
    })

    it("cannot insert a row with the owner's user_id", async () => {
      const slug = fresh()
      const { error } = await b.client.from(table).insert(row(a, slug))
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(a.id, slug)).toEqual([])
    })

    it("cannot upsert a row with the owner's user_id", async () => {
      const slug = fresh()
      const { error } = await b.client.from(table).upsert(row(a, slug), { onConflict: `user_id,${slugCol}`, ignoreDuplicates: true })
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(a.id, slug)).toEqual([])
    })

    it("cannot update or delete the owner's row", async () => {
      const slug = await give(a)
      const before = (await stored(a.id, slug))[0]?.[tsCol]
      await b.client.from(table).update({ [tsCol]: '2000-01-01T00:00:00Z' }).eq('user_id', a.id).eq(slugCol, slug)
      await b.client.from(table).delete().eq('user_id', a.id).eq(slugCol, slug)
      const after = await stored(a.id, slug)
      expect(after).toHaveLength(1)
      expect(after[0]?.[tsCol]).toBe(before)
    })

    it('inserts and reads their own row, independent of the owner (positive twin)', async () => {
      const slug = fresh()
      await give(b, slug)
      expect(((await b.client.from(table).select('*').eq(slugCol, slug)).data ?? []).length).toBe(1)
    })
  })

  describe('anonymous client', () => {
    it('reads nothing, while the owner can read the same row', async () => {
      const slug = await give(a)
      expect(((await a.client.from(table).select('*').eq(slugCol, slug)).data ?? []).length).toBe(1)
      const res = await anon().from(table).select('*').eq(slugCol, slug)
      expect(res.data ?? []).toEqual([])
    })

    it('cannot insert, even for an existing user_id', async () => {
      const slug = fresh()
      const { error } = await anon().from(table).insert(row(a, slug))
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(a.id, slug)).toEqual([])
      await give(a, slug) // the table exists and the owner can write it
    })

    it('cannot update or delete', async () => {
      const slug = await give(a)
      const before = (await stored(a.id, slug))[0]?.[tsCol]
      await anon().from(table).update({ [tsCol]: '2000-01-01T00:00:00Z' }).eq(slugCol, slug)
      await anon().from(table).delete().eq(slugCol, slug)
      const after = await stored(a.id, slug)
      expect(after).toHaveLength(1)
      expect(after[0]?.[tsCol]).toBe(before)
    })
  })

  describe('user deletion', () => {
    it('removes the rows of a deleted user (on delete cascade) and leaves other users rows', async () => {
      const gone = await makeUser()
      const slug = await give(gone)
      const keptSlug = await give(a)
      expect(await stored(gone.id, slug)).toHaveLength(1)
      const del = await admin().auth.admin.deleteUser(gone.id)
      expect(del.error).toBeNull()
      expect(await stored(gone.id, slug)).toEqual([])
      expect(await stored(a.id, keptSlug)).toHaveLength(1)
    })
  })
})
