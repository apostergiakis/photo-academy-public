import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadCatalog } from '@/domains/learning'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, PERMISSION_DENIED } from './shots-fixtures'

// N3 Lesson bookmarks. Red first: before the lesson_bookmarks migration PostgREST answers PGRST205 and every test
// fails, because each denial test first arranges a row through the owner's own client and expects that to work.
// Every access assertion and every read-back after a denial runs through an anon-key client (the owner reads their
// own rows back). admin() only creates users (makeUser), and deletes and reads back one user for the cascade case.
//
// Contract: owner select, insert-as-self and delete policies; grant select(all columns), insert(user_id,
// lesson_slug), delete. No UPDATE privilege; created_at is not insertable. Unlike progress, a bookmark can be removed.

const OPTS = { onConflict: 'user_id,lesson_slug', ignoreDuplicates: true }

let a: TestUser
let b: TestUser
let catalogLesson: string
let n = 0
const fresh = () => `c1/b-${Date.now().toString(36)}-${n++}`

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  const c = await loadCatalog(join(process.cwd(), 'content'))
  const first = c.lessons[0]
  if (!first) throw new Error('the catalog has no lessons')
  catalogLesson = first.slug
}, 30_000)

const row = (u: TestUser, lesson_slug: string, extra: Record<string, unknown> = {}) => ({ user_id: u.id, lesson_slug, ...extra })

/** Owner arranges one bookmark through their own client: the positive twin every denial test relies on. */
async function give(u: TestUser, slug = fresh()) {
  const { error } = await u.client.from('lesson_bookmarks').insert(row(u, slug))
  expect(error).toBeNull()
  return slug
}

/** The owner's own view of one bookmark (RLS lets them read it). */
async function ownRows(u: TestUser, slug: string) {
  const { data, error } = await u.client.from('lesson_bookmarks').select('*').eq('lesson_slug', slug)
  expect(error).toBeNull()
  return data ?? []
}

describe('lesson_bookmarks', () => {
  describe('owner', () => {
    it('bookmarks a real catalog lesson, reads it back with a server-set created_at, and removes it', async () => {
      const u = await makeUser()
      await give(u, catalogLesson)
      const rows = await ownRows(u, catalogLesson)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ user_id: u.id, lesson_slug: catalogLesson })
      expect(Number.isNaN(Date.parse(String(rows[0]?.created_at)))).toBe(false)

      const del = await u.client.from('lesson_bookmarks').delete({ count: 'exact' }).eq('user_id', u.id).eq('lesson_slug', catalogLesson)
      expect(del.error).toBeNull()
      expect(del.count).toBe(1)
      expect(await ownRows(u, catalogLesson)).toEqual([])
    })

    it('a second upsert with ignoreDuplicates leaves one row and the original created_at (ON CONFLICT DO NOTHING)', async () => {
      const slug = fresh()
      const first = await a.client.from('lesson_bookmarks').upsert(row(a, slug), OPTS)
      expect(first.error).toBeNull()
      const before = await ownRows(a, slug)
      expect(before).toHaveLength(1)
      await new Promise((r) => setTimeout(r, 25))
      const second = await a.client.from('lesson_bookmarks').upsert(row(a, slug), OPTS)
      expect(second.error).toBeNull()
      const after = await ownRows(a, slug)
      expect(after).toHaveLength(1)
      expect(after[0]?.created_at).toBe(before[0]?.created_at)
    })

    it('the CHECK rejects a bare lesson stem (no course)', async () => {
      const { error } = await a.client.from('lesson_bookmarks').insert(row(a, 'exposure-basics'))
      expect(error?.code).toBe(CHECK_VIOLATION)
    })

    it('the CHECK rejects a slug over 100 characters, and accepts one of exactly 100', async () => {
      const over = await a.client.from('lesson_bookmarks').insert(row(a, `a/${'b'.repeat(99)}`))
      expect(over.error?.code).toBe(CHECK_VIOLATION)
      await give(a, `a/${'b'.repeat(98)}`)
    })

    it('cannot set created_at on insert: the column is not granted', async () => {
      const slug = fresh()
      const { error } = await a.client.from('lesson_bookmarks').insert(row(a, slug, { created_at: '2000-01-01T00:00:00Z' }))
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(await ownRows(a, slug)).toEqual([])
      await give(a, slug) // twin: the same insert without created_at works
    })

    it('cannot update their own bookmark: there is no UPDATE privilege', async () => {
      const slug = await give(a)
      const before = (await ownRows(a, slug))[0]?.created_at
      const ts = await a.client.from('lesson_bookmarks').update({ created_at: '2000-01-01T00:00:00Z' }).eq('lesson_slug', slug)
      expect(ts.error?.code).toBe(PERMISSION_DENIED)
      const moved = await a.client.from('lesson_bookmarks').update({ lesson_slug: fresh() }).eq('lesson_slug', slug)
      expect(moved.error?.code).toBe(PERMISSION_DENIED)
      const after = await ownRows(a, slug)
      expect(after).toHaveLength(1)
      expect(after[0]?.created_at).toBe(before)
    })
  })

  describe('another signed-in user', () => {
    it("cannot read the owner's bookmarks", async () => {
      const slug = await give(a)
      expect(await ownRows(a, slug)).toHaveLength(1)
      const bySlug = await b.client.from('lesson_bookmarks').select('*').eq('lesson_slug', slug)
      expect(bySlug.error).toBeNull()
      expect(bySlug.data).toEqual([])
      const byUser = await b.client.from('lesson_bookmarks').select('*').eq('user_id', a.id)
      expect(byUser.error).toBeNull()
      expect(byUser.data).toEqual([])
    })

    it("cannot insert or upsert a bookmark with the owner's user_id", async () => {
      const slug = fresh()
      const ins = await b.client.from('lesson_bookmarks').insert(row(a, slug))
      expect(ins.error?.code).toBe(PERMISSION_DENIED)
      const up = await b.client.from('lesson_bookmarks').upsert(row(a, slug), OPTS)
      expect(up.error?.code).toBe(PERMISSION_DENIED)
      expect(await ownRows(a, slug)).toEqual([])
    })

    it("cannot delete the owner's bookmark: zero rows affected and it is still there", async () => {
      const slug = await give(a)
      const del = await b.client.from('lesson_bookmarks').delete({ count: 'exact' }).eq('user_id', a.id).eq('lesson_slug', slug)
      expect(del.error).toBeNull()
      expect(del.count).toBe(0)
      expect(await ownRows(a, slug)).toHaveLength(1)
    })

    it("cannot update the owner's bookmark", async () => {
      const slug = await give(a)
      const before = (await ownRows(a, slug))[0]?.created_at
      const up = await b.client.from('lesson_bookmarks').update({ lesson_slug: fresh() }).eq('user_id', a.id).eq('lesson_slug', slug)
      expect(up.error?.code).toBe(PERMISSION_DENIED)
      const after = await ownRows(a, slug)
      expect(after).toHaveLength(1)
      expect(after[0]?.created_at).toBe(before)
    })

    it('bookmarks and reads their own lesson, independent of the owner (positive twin)', async () => {
      const slug = await give(b)
      expect(await ownRows(b, slug)).toHaveLength(1)
    })
  })

  describe('anonymous client', () => {
    it('reads nothing, while the owner can read the same bookmark', async () => {
      const slug = await give(a)
      expect(await ownRows(a, slug)).toHaveLength(1)
      const res = await anon().from('lesson_bookmarks').select('*').eq('lesson_slug', slug)
      expect(res.error?.code).toBe(PERMISSION_DENIED)
      expect(res.data ?? []).toEqual([])
    })

    it('cannot insert, even for an existing user_id', async () => {
      const slug = fresh()
      const { error } = await anon().from('lesson_bookmarks').insert(row(a, slug))
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(await ownRows(a, slug)).toEqual([])
      await give(a, slug) // the table exists and the owner can write it
    })

    it('cannot update or delete', async () => {
      const slug = await give(a)
      const before = (await ownRows(a, slug))[0]?.created_at
      const up = await anon().from('lesson_bookmarks').update({ created_at: '2000-01-01T00:00:00Z' }).eq('lesson_slug', slug)
      expect(up.error?.code).toBe(PERMISSION_DENIED)
      const del = await anon().from('lesson_bookmarks').delete().eq('lesson_slug', slug)
      expect(del.error?.code).toBe(PERMISSION_DENIED)
      const after = await ownRows(a, slug)
      expect(after).toHaveLength(1)
      expect(after[0]?.created_at).toBe(before)
    })
  })

  describe('user deletion', () => {
    it("removes a deleted user's bookmarks (on delete cascade) and leaves other users' bookmarks", async () => {
      const gone = await makeUser()
      const slug = await give(gone)
      const kept = await give(a)
      expect(await ownRows(gone, slug)).toHaveLength(1)
      const del = await admin().auth.admin.deleteUser(gone.id) // arrange
      expect(del.error).toBeNull()
      // State read-back, not an access assertion: the deleted user has no session left to read with.
      const left = await admin().from('lesson_bookmarks').select('lesson_slug').eq('user_id', gone.id)
      expect(left.error).toBeNull()
      expect(left.data).toEqual([])
      expect(await ownRows(a, kept)).toHaveLength(1)
    })
  })
})
