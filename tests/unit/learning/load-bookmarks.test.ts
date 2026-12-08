import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, USER_ID } from '../shots/support'

// loadBookmarks reads only the verified user's own rows; signed out gives [], a DB error throws without leaking detail.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))
// React's request-scoped cache is a no-op outside a render, so each call hits the recorder.
const { loadBookmarks } = await import('@/domains/learning/server/bookmarks')

beforeEach(() => {
  db.reset()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

describe('loadBookmarks', () => {
  it('returns the rows for the getUser id, filtered by user_id', async () => {
    const rows = [{ lesson_slug: 'c1/a', created_at: '2026-10-16T10:00:00Z' }]
    db.results['lesson_bookmarks.select'] = { rows }
    expect(await loadBookmarks()).toEqual(rows)
    const chain = db.calls[0]?.chain ?? []
    expect(chain).toContainEqual(['select', 'lesson_slug, created_at'])
    expect(chain).toContainEqual(['eq', 'user_id', USER_ID])
  })

  it('returns [] without querying when signed out', async () => {
    db.reset(null)
    expect(await loadBookmarks()).toEqual([])
    expect(db.calls).toHaveLength(0)
  })

  it('throws on a DB error, logging only the code', async () => {
    db.results['lesson_bookmarks.select'] = { error: { code: '42501', message: 'secret-detail' } }
    await expect(loadBookmarks()).rejects.toThrow('loadBookmarks failed')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-detail')
  })
})
