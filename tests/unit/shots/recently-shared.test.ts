import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { learnHomeModel, LearnHomeView, shotWalls, type Catalog } from '@/domains/learning'
import { shotKeys, type RecentItem } from '@/domains/shots'
import { db, OTHER_ID, r2, resetR2, SHOT_A, SHOT_B, USER_ID } from './support'

// E7: "Recently shared by friends" on Learn home. Contract (src/domains/shots, all re-exported from `@/domains/shots`):
//   recentlyShared(limit = 8): Promise<WallShot[]>  (server/everyone.ts) — everyoneWall's filters without the slug:
//     shots inner-joined to shot_links, .eq('is_shared', true).eq('is_hidden', false).neq('owner_id', user.id) on top of
//     RLS, newest first (created_at desc, then id desc), .limit(limit). Signed out: [] with no query. Errors throw (code-only log).
//   recentStrip(shots, drillOf) (domain/everyone.ts) — pure: each Shot's first assignment slug resolved by `drillOf`
//     (the route passes learning's catalog lookup); unknown drills are dropped. href = lightbox with
//     from = the drill page's Everyone tab; name "Shot by a member, <date>" (G2); caption = drill title.
//   RecentlyShared({ items }) (ui/RecentlyShared.tsx) — renders nothing for [].
// Supabase and R2 are mocked; tests/db/everyone-rls.test.ts runs recentlyShared against the real policies.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { recentlyShared, recentStrip, RecentlyShared, RECENT_COPY } = await import('@/domains/shots')

const SLUG = 'composition/follow-me'
const DRILL = { href: '/learn/composition/assignments/follow-me', title: 'Follow me' }
const row = (id: string, slugs = [SLUG]) => ({
  id,
  owner_id: OTHER_ID,
  created_at: '2026-10-12T10:00:00Z',
  taken_at: null,
  is_shared: true,
  is_hidden: false,
  shot_links: slugs.map((assignment_slug) => ({ assignment_slug })),
})
type Chain = { chain: [string, ...unknown[]][] }
const chainOf = (c: Chain, m: string) => c.chain.filter(([name]) => name === m)
const hasFilter = (c: Chain, m: string, col: string, value: unknown) => c.chain.some(([name, k, v]) => name === m && k === col && v === value)
const query = () => db.of('shots', 'select')[0]!

beforeEach(() => {
  db.reset()
  resetR2()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('recentlyShared', () => {
  it('returns [] and makes no query for a signed-out caller', async () => {
    db.reset(null)
    expect(await recentlyShared()).toEqual([])
    expect(db.calls).toEqual([])
  })

  it('reads shared, not hidden Shots of other users, with no slug filter, on top of RLS', async () => {
    db.results['shots.select'] = { rows: [] }
    await recentlyShared()
    const q = query()
    expect(String(chainOf(q, 'select')[0]?.[1])).toContain('shot_links!inner')
    expect(hasFilter(q, 'eq', 'is_shared', true)).toBe(true)
    expect(hasFilter(q, 'eq', 'is_hidden', false)).toBe(true)
    expect(hasFilter(q, 'neq', 'owner_id', USER_ID)).toBe(true)
    expect(q.chain.some(([, col]) => col === 'shot_links.assignment_slug')).toBe(false)
  })

  it('orders newest first and limits to 8 by default, or to the given limit', async () => {
    db.results['shots.select'] = { rows: [] }
    await recentlyShared()
    const orders = chainOf(query(), 'order').filter(([, , o]) => !(o as { referencedTable?: string } | undefined)?.referencedTable)
    expect(orders.map(([, col]) => col)).toEqual(['created_at', 'id'])
    for (const [, , opts] of orders) expect(opts).toMatchObject({ ascending: false })
    expect(chainOf(query(), 'limit')).toEqual([['limit', 8]])
    // The first link names the drill, so the embed order is fixed (not whatever Postgres returns).
    expect(query().chain).toContainEqual(['order', 'assignment_slug', { referencedTable: 'shot_links' }])
    db.reset()
    db.results['shots.select'] = { rows: [] }
    await recentlyShared(3)
    expect(chainOf(query(), 'limit')).toEqual([['limit', 3]])
  })

  it('selects no EXIF column at all', async () => {
    db.results['shots.select'] = { rows: [] }
    await recentlyShared()
    const cols = String(chainOf(query(), 'select')[0]?.[1])
    for (const c of ['lens', 'iso', 'aperture', 'shutter', 'focal_mm', 'gps', '*']) expect(cols).not.toContain(c)
  })

  it('returns WallShots with their link slugs, thumbs signed from the returned row owner key', async () => {
    db.results['shots.select'] = { rows: [row(SHOT_A, [SLUG, 'light/other'])] }
    expect(await recentlyShared()).toEqual([
      {
        id: SHOT_A,
        createdAt: '2026-10-12T10:00:00Z',
        takenAt: null,
        isShared: true,
        isHidden: false,
        assignmentSlugs: [SLUG, 'light/other'],
        thumbUrl: expect.stringContaining(shotKeys(OTHER_ID, SHOT_A).thumb),
      },
    ])
    for (const [k] of r2.signGet.mock.calls) expect(String(k)).not.toContain(SHOT_B)
  })

  it('throws, logging only the error code, when the query errors', async () => {
    db.results['shots.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await recentlyShared().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(r2.signGet).not.toHaveBeenCalled()
  })
})

describe('recentStrip', () => {
  const shot = (id: string, slugs: string[], thumbUrl: string | null = 'https://r2.test/t') => ({ id, createdAt: '2026-10-12T10:00:00Z', takenAt: null, assignmentSlugs: slugs, thumbUrl })
  const drillOf = (slug: string) => (slug === SLUG ? DRILL : null)

  it('names each Shot anonymously, captions it with its first drill and links to the lightbox from that drill’s Everyone tab', () => {
    expect(recentStrip([shot(SHOT_A, [SLUG, 'light/other'])], drillOf)).toEqual([
      {
        id: SHOT_A,
        thumbUrl: 'https://r2.test/t',
        name: 'Shot by a member, 12 October 2026',
        caption: 'Follow me',
        href: `/shots/${SHOT_A}?from=${encodeURIComponent(`${DRILL.href}?view=everyone#wall`)}`,
      },
    ])
  })

  it('drops a Shot whose first drill the catalog does not know, and one with no link', () => {
    expect(recentStrip([shot(SHOT_A, ['gone/drill']), shot(SHOT_B, [])], drillOf)).toEqual([])
  })
})

describe('RecentlyShared', () => {
  const item: RecentItem = { id: SHOT_A, thumbUrl: 'https://r2.test/t', name: 'Shot by a member, 12 October 2026', caption: 'Follow me', href: `/shots/${SHOT_A}?from=x` }
  const render = (items: RecentItem[]) => renderToStaticMarkup(createElement(RecentlyShared, { items }))

  it('renders nothing when there are no items (no empty state)', () => {
    expect(render([])).toBe('')
  })

  it('renders the heading, a list labelled by it, and each thumb as a link with an anonymous name and the drill caption', () => {
    const html = render([item])
    expect(RECENT_COPY.heading).toBe('Recently shared by friends')
    expect(html).toMatch(/<h2[^>]*id="recent-heading"[^>]*>Recently shared by friends<\/h2>/)
    expect(html).toContain('<section aria-labelledby="recent-heading"')
    expect(html).toMatch(/<ul role="list" aria-labelledby="recent-heading"/)
    expect(html).toContain(`href="/shots/${SHOT_A}?from=x"`)
    expect(html).toContain('alt="Shot by a member, 12 October 2026"')
    expect(html).toContain('Follow me')
  })

  it('shows the Image unavailable treatment, still named, when the thumb did not sign', () => {
    const html = render([{ ...item, thumbUrl: null }])
    expect(html).not.toContain('<img')
    expect(html).toContain('Shot by a member, 12 October 2026, image unavailable')
  })
})

describe('Learn home route seam', () => {
  const src = readFileSync(join(process.cwd(), 'src/app/(app)/learn/page.tsx'), 'utf8')

  it('reads recentlyShared in the same Promise.all as the catalog (no waterfall) and hides only the strip on failure', () => {
    const start = src.indexOf('Promise.all([')
    const all = src.slice(start, src.indexOf('\n  ])', start)) // the closing bracket on its own line, not a `.catch(() => [])`
    expect(all).toContain('recentlyShared()')
    expect(all).toMatch(/recentlyShared\(\)\.catch\(/)
  })

  it('passes the strip to LearnHomeView as its recent slot', () => {
    expect(src).toMatch(/recent=\{<RecentlyShared items=\{strip\} \/>\}/)
  })

  it('imports learning and shots through their public index only', () => {
    expect(src).not.toMatch(/@\/domains\/(learning|shots)\/(server|domain|ui)/)
    expect(src).toContain("from '@/domains/shots'")
  })
})

describe('LearnHomeView: recent slot (spec E7 §2.1)', () => {
  const empty = { profiles: [], courses: [], lessons: [], assignments: [], tips: [] } as unknown as Catalog
  const model = learnHomeModel(empty, { gear: 'camera' } as unknown as Parameters<typeof learnHomeModel>[1])
  const view = (extra: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(LearnHomeView, { model, ...extra }))

  it('renders after Bookmarks and before the Courses heading', () => {
    const h = view({ bookmarks: createElement('p', null, 'BOOKMARKS'), recent: createElement('p', null, 'RECENT-SLOT') })
    expect(h.indexOf('RECENT-SLOT')).toBeGreaterThan(h.indexOf('BOOKMARKS'))
    expect(h.indexOf('RECENT-SLOT')).toBeLessThan(h.indexOf('id="courses-heading"'))
  })

  it('is absent without the prop', () => {
    expect(view()).not.toContain('RECENT-SLOT')
  })
})

describe('shotWalls seam: the first wall is the assignment page (the strip relies on [0])', () => {
  const catalog = {
    profiles: ['phone'],
    courses: [{ slug: 'composition', order: 1, title: 'Composition', summary: 's', file: 'composition/course.md' }],
    lessons: [{ slug: 'composition/leading-lines', course: 'composition', title: 'Leading lines', order: 1, device: 'any', assignments: ['follow-me'], body: 'b', file: 'f.md' }],
    assignments: [{ slug: SLUG, course: 'composition', title: 'Follow me', kind: 'drill', covers: [], device: 'any', shots_required: 3, objective: 'o', constraint: 'c', brief: 'b', self_check: ['a', 'b', 'c'], body: '', file: 'a.md' }],
    tips: [],
  } as unknown as Catalog

  it('puts the assignment wall before the lessons that own it', () => {
    expect(shotWalls(catalog, [{ assignmentSlug: SLUG, techniques: [] }])[0]).toMatchObject(DRILL)
  })
})
