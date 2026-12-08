import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog, Lesson } from '@/domains/learning'
import { db, USER_ID } from '../shots/support'

// toggleBookmark is a public endpoint (secure-coding A2): FormData check, Zod, getUser() (never getSession, which
// the recorder primes with a forged user), exact catalog membership, then insert-ignore-duplicates or delete.
// `bookmarked` is the DESIRED state, so repeating a request is idempotent.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))
const catalogMock = vi.hoisted(() => ({ loadCatalog: vi.fn() }))
vi.mock('@/domains/learning/server/catalog', () => catalogMock)
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }))
vi.mock('next/cache', () => ({ ...cache, revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { toggleBookmark } = await import('@/domains/learning')

const lesson = (slug: string): Lesson => ({ slug, course: slug.split('/')[0] ?? '', title: slug, order: 1, device: 'any', assignments: [], body: 'b', file: `${slug}.md` })
const catalog: Catalog = { profiles: [], courses: [], assignments: [], tips: [], lessons: [lesson('c1/leading-lines'), lesson('c1/framing')] }
const UPSERT_OPTS = { onConflict: 'user_id,lesson_slug', ignoreDuplicates: true }
const form = (fields: Record<string, string | Blob>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const idle = { status: 'idle' } as const
const writes = () => db.calls.filter((c) => c.table === 'lesson_bookmarks')
const upserts = () => db.of('lesson_bookmarks', 'upsert')
const deletes = () => db.of('lesson_bookmarks', 'delete')

beforeEach(() => {
  db.reset()
  cache.revalidatePath.mockReset()
  catalogMock.loadCatalog.mockReset().mockResolvedValue(catalog)
})

describe('toggleBookmark: saving', () => {
  it('bookmarked=true stores the lesson once for the verified user, ignoring duplicates, refreshes Learn and answers saved', async () => {
    expect(await toggleBookmark(idle, form({ lesson: 'c1/leading-lines', bookmarked: 'true' }))).toEqual({ status: 'saved' })
    expect(writes()).toHaveLength(1)
    expect(upserts()).toHaveLength(1)
    expect(upserts()[0]?.chain).toContainEqual(['upsert', [{ user_id: USER_ID, lesson_slug: 'c1/leading-lines' }], UPSERT_OPTS])
    expect(cache.revalidatePath).toHaveBeenCalledWith('/learn', 'layout')
  })

  it('is idempotent: the same desired state twice answers saved both times with the same single write shape', async () => {
    const fd = () => form({ lesson: 'c1/framing', bookmarked: 'true' })
    expect(await toggleBookmark(idle, fd())).toEqual({ status: 'saved' })
    expect(await toggleBookmark({ status: 'saved' }, fd())).toEqual({ status: 'saved' })
    expect(upserts()).toHaveLength(2)
    expect(writes()).toHaveLength(2) // no other write kind
    expect(upserts()[1]?.chain).toEqual(upserts()[0]?.chain)
  })

  it('takes the user from getUser, never from a form field, and writes no other column', async () => {
    await toggleBookmark(idle, form({ lesson: 'c1/framing', bookmarked: 'true', user_id: '00000000-0000-4000-8000-0000000000ff', created_at: '2000-01-01' }))
    expect(upserts()[0]?.payload).toEqual([{ user_id: USER_ID, lesson_slug: 'c1/framing' }])
  })
})

describe('toggleBookmark: removing', () => {
  it('bookmarked=false deletes only that user\'s row for that lesson, refreshes Learn and answers removed', async () => {
    expect(await toggleBookmark({ status: 'saved' }, form({ lesson: 'c1/leading-lines', bookmarked: 'false' }))).toEqual({ status: 'removed' })
    expect(writes()).toHaveLength(1)
    expect(deletes()).toHaveLength(1)
    const chain = deletes()[0]?.chain ?? []
    expect(chain).toContainEqual(['delete'])
    expect(chain).toContainEqual(['eq', 'user_id', USER_ID])
    expect(chain).toContainEqual(['eq', 'lesson_slug', 'c1/leading-lines'])
    expect(upserts()).toHaveLength(0)
    expect(cache.revalidatePath).toHaveBeenCalledWith('/learn', 'layout')
  })

  it('is idempotent: removing twice (the second finds no row) answers removed both times with the same delete shape', async () => {
    const fd = () => form({ lesson: 'c1/framing', bookmarked: 'false' })
    expect(await toggleBookmark(idle, fd())).toEqual({ status: 'removed' })
    expect(await toggleBookmark({ status: 'removed' }, fd())).toEqual({ status: 'removed' })
    expect(deletes()).toHaveLength(2)
    expect(writes()).toHaveLength(2)
    expect(deletes()[1]?.chain).toEqual(deletes()[0]?.chain)
  })

  it('filters the delete by the getUser id, never by a form field', async () => {
    await toggleBookmark(idle, form({ lesson: 'c1/framing', bookmarked: 'false', user_id: '00000000-0000-4000-8000-0000000000ff' }))
    const chain = deletes()[0]?.chain ?? []
    expect(chain).toContainEqual(['eq', 'user_id', USER_ID])
    expect(JSON.stringify(chain)).not.toContain('0000000000ff')
  })
})

describe('toggleBookmark: rejecting', () => {
  const rejected = () => {
    expect(writes()).toHaveLength(0)
    expect(cache.revalidatePath).not.toHaveBeenCalled()
  }

  it.each([null, undefined, 'c1/framing', { lesson: 'c1/framing', bookmarked: 'true' }, ['c1/framing'], 42])('answers error for non-FormData input %j and writes nothing', async (input) => {
    // @ts-expect-error deliberately the wrong type: server actions receive untrusted input
    expect(await toggleBookmark(idle, input)).toEqual({ status: 'error' })
    rejected()
  })

  it('answers error and writes nothing when the lesson field is missing, empty, not text, or over 100 characters', async () => {
    for (const fd of [
      form({ bookmarked: 'true' }),
      form({ lesson: '', bookmarked: 'true' }),
      form({ lesson: new Blob(['c1/framing']), bookmarked: 'true' }),
      form({ lesson: `c1/${'a'.repeat(98)}`, bookmarked: 'true' }),
      form({ lesson: `c1/${'a'.repeat(98)}`, bookmarked: 'false' }),
    ]) {
      expect(await toggleBookmark(idle, fd)).toEqual({ status: 'error' })
    }
    rejected()
  })

  it.each(['c1/nope', 'framing', 'C1/framing', ' c1/framing', 'c1/framing ', 'c1/framing/', '../c1/framing', 'c1//framing', 'c2/framing', 'c1/assignment-slug'])(
    'answers error and writes nothing for the slug %j, which is not exactly a lesson in the catalog (both desired states)',
    async (slug) => {
      expect(await toggleBookmark(idle, form({ lesson: slug, bookmarked: 'true' }))).toEqual({ status: 'error' })
      expect(await toggleBookmark(idle, form({ lesson: slug, bookmarked: 'false' }))).toEqual({ status: 'error' })
      rejected()
    },
  )

  it.each(['', 'TRUE', 'False', '1', '0', 'yes', 'on', ' true', 'true ', 'true,false', 'null', 'undefined'])(
    'answers error and writes nothing for bookmarked=%j (only the exact strings true and false are accepted)',
    async (value) => {
      expect(await toggleBookmark(idle, form({ lesson: 'c1/framing', bookmarked: value }))).toEqual({ status: 'error' })
      rejected()
    },
  )

  it('answers error and writes nothing when bookmarked is missing or not text', async () => {
    expect(await toggleBookmark(idle, form({ lesson: 'c1/framing' }))).toEqual({ status: 'error' })
    expect(await toggleBookmark(idle, form({ lesson: 'c1/framing', bookmarked: new Blob(['true']) }))).toEqual({ status: 'error' })
    rejected()
  })

  it('answers error and writes nothing when getUser has no user, even though the session cookie looks valid', async () => {
    db.user = null
    expect(await toggleBookmark(idle, form({ lesson: 'c1/framing', bookmarked: 'true' }))).toEqual({ status: 'error' })
    expect(await toggleBookmark(idle, form({ lesson: 'c1/framing', bookmarked: 'false' }))).toEqual({ status: 'error' })
    rejected()
  })

  it.each([
    ['saving', 'true', 'lesson_bookmarks.upsert'],
    ['removing', 'false', 'lesson_bookmarks.delete'],
  ])('answers error, does not refresh, and logs only the error code when %s fails', async (_name, bookmarked, key) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    db.results[key] = { error: { code: '42501', message: 'secret-detail: row violates policy' } }
    expect(await toggleBookmark(idle, form({ lesson: 'c1/framing', bookmarked }))).toEqual({ status: 'error' })
    expect(cache.revalidatePath).not.toHaveBeenCalled()
    const logged = JSON.stringify(log.mock.calls)
    expect(logged).toContain('42501')
    expect(logged).not.toContain('secret-detail')
    log.mockRestore()
  })
})
