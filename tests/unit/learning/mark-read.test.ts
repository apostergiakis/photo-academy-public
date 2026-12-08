import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog, Lesson } from '@/domains/learning'
import { db, USER_ID } from '../shots/support'

// markLessonRead is a public endpoint (secure-coding A2): FormData check, Zod, getUser() (never getSession, which
// the recorder primes with a forged user), exact catalog membership, then an insert that ignores duplicates.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))
const catalogMock = vi.hoisted(() => ({ loadCatalog: vi.fn() }))
vi.mock('@/domains/learning/server/catalog', () => catalogMock)
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }))
vi.mock('next/cache', () => ({ ...cache, revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { markLessonRead } = await import('@/domains/learning')

const lesson = (slug: string): Lesson => ({ slug, course: slug.split('/')[0] ?? '', title: slug, order: 1, device: 'any', assignments: [], body: 'b', file: `${slug}.md` })
const catalog: Catalog = { profiles: [], courses: [], assignments: [], tips: [], lessons: [lesson('c1/leading-lines'), lesson('c1/framing')] }
const UPSERT_OPTS = { onConflict: 'user_id,lesson_slug', ignoreDuplicates: true }
const form = (fields: Record<string, string | Blob>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const idle = { status: 'idle' } as const
const writes = () => db.calls.filter((c) => c.table === 'lesson_progress')
const upserts = () => db.of('lesson_progress', 'upsert')

beforeEach(() => {
  db.reset()
  cache.revalidatePath.mockReset()
  catalogMock.loadCatalog.mockReset().mockResolvedValue(catalog)
})

describe('markLessonRead', () => {
  it('records the lesson once for the verified user, ignoring duplicates, refreshes Learn and answers read', async () => {
    expect(await markLessonRead(idle, form({ lesson: 'c1/leading-lines' }))).toEqual({ status: 'read' })
    expect(upserts()).toHaveLength(1)
    expect(upserts()[0]?.chain).toContainEqual(['upsert', [{ user_id: USER_ID, lesson_slug: 'c1/leading-lines' }], UPSERT_OPTS])
    expect(cache.revalidatePath).toHaveBeenCalledWith('/learn', 'layout')
  })

  it('answers read again for a lesson that is already read (the upsert ignores the duplicate)', async () => {
    expect(await markLessonRead({ status: 'read' }, form({ lesson: 'c1/framing' }))).toEqual({ status: 'read' })
    expect(upserts()).toHaveLength(1)
  })

  it('takes the user from getUser, never from a form field', async () => {
    await markLessonRead(idle, form({ lesson: 'c1/framing', user_id: '00000000-0000-4000-8000-0000000000ff', read_at: '2000-01-01' }))
    expect(upserts()[0]?.payload).toEqual([{ user_id: USER_ID, lesson_slug: 'c1/framing' }])
  })

  it.each([null, undefined, 'c1/framing', { lesson: 'c1/framing' }, ['c1/framing'], 42])('answers error for non-FormData input %j and writes nothing', async (input) => {
    // @ts-expect-error deliberately the wrong type: server actions receive untrusted input
    expect(await markLessonRead(idle, input)).toEqual({ status: 'error' })
    expect(writes()).toHaveLength(0)
    expect(cache.revalidatePath).not.toHaveBeenCalled()
  })

  it('answers error and writes nothing when the lesson field is missing, empty, not text, or over 100 characters', async () => {
    for (const fd of [
      form({}),
      form({ lesson: '' }),
      form({ lesson: new Blob(['c1/framing']) }),
      form({ lesson: `c1/${'a'.repeat(98)}` }),
    ]) {
      expect(await markLessonRead(idle, fd)).toEqual({ status: 'error' })
    }
    expect(writes()).toHaveLength(0)
    expect(cache.revalidatePath).not.toHaveBeenCalled()
  })

  it.each(['c1/nope', 'framing', 'C1/framing', ' c1/framing', 'c1/framing ', 'c1/framing/', '../c1/framing', 'c1//framing', 'c2/framing', 'c1/assignment-slug'])(
    'answers error and writes nothing for the slug %j, which is not exactly a lesson in the catalog',
    async (slug) => {
      expect(await markLessonRead(idle, form({ lesson: slug }))).toEqual({ status: 'error' })
      expect(writes()).toHaveLength(0)
      expect(cache.revalidatePath).not.toHaveBeenCalled()
    },
  )

  it('answers error and writes nothing when getUser has no user, even though the session cookie looks valid', async () => {
    db.user = null
    expect(await markLessonRead(idle, form({ lesson: 'c1/framing' }))).toEqual({ status: 'error' })
    expect(writes()).toHaveLength(0)
    expect(cache.revalidatePath).not.toHaveBeenCalled()
  })

  it('answers error, and does not refresh, when the write fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    db.results['lesson_progress.upsert'] = { error: { code: '42501', message: 'denied' } }
    expect(await markLessonRead(idle, form({ lesson: 'c1/framing' }))).toEqual({ status: 'error' })
    expect(cache.revalidatePath).not.toHaveBeenCalled()
  })
})
