import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog } from '@/domains/learning'

// E3 rework round 1 (characterisation: passes on the current route, which had no test). The assignment page's glue:
// `view`/`device` parsing from async searchParams, the Back link (`from`) keeping the device filter, a failing
// `everyoneWall` swapping in the error line while the page still renders, My shots thumbs marked `duplicate`, and `shown`.
const COURSE = 'composition'
const ASSIGNMENT = 'follow-me'
const SLUG = `${COURSE}/${ASSIGNMENT}`
const WALL = `/learn/${COURSE}/assignments/${ASSIGNMENT}`
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const mocks = vi.hoisted(() => ({ assignmentWall: vi.fn(), everyoneCount: vi.fn(), everyoneWall: vi.fn(), ownReactedShotIds: vi.fn(), catalog: {} as unknown }))

vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  currentGearProfile: async () => ({ status: 'loaded', slug: 'phone' }),
  loadGearProfiles: async () => [{ slug: 'phone', name: 'Phone', device: 'phone' }],
}))
vi.mock('@/domains/learning', async (orig) => ({
  ...(await orig<typeof import('@/domains/learning')>()),
  loadCatalog: async () => mocks.catalog,
  loadProgress: async () => ({ readLessons: new Set<string>(), completedAssignments: new Set<string>(), readOrder: [] }),
}))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  assignmentWall: mocks.assignmentWall,
  everyoneCount: mocks.everyoneCount,
  everyoneWall: mocks.everyoneWall,
  ownReactedShotIds: mocks.ownReactedShotIds,
}))

const { default: Page } = await import('@/app/(app)/learn/[course]/assignments/[assignment]/page')

mocks.catalog = {
  profiles: ['phone'],
  courses: [{ slug: COURSE, order: 1, title: 'Composition', summary: 's', file: 'composition/course.md' }],
  lessons: [],
  assignments: [
    { slug: SLUG, course: COURSE, title: 'Follow me', kind: 'drill', covers: [], device: 'any', shots_required: 3, objective: 'o', constraint: 'c', brief: 'b', self_check: ['q1', 'q2', 'q3'], body: '', file: 'composition/assignments/follow-me.md' },
  ],
  tips: [],
} satisfies Catalog

const mine = (id: string) => ({ id, thumbUrl: `https://r2.test/${id}`, taken_at: null, created_at: '2026-10-12T10:00:00Z', is_shared: false, hidden: false })
const theirs = (id: string) => ({ id, thumbUrl: `https://r2.test/${id}`, takenAt: null, createdAt: '2026-10-12T10:00:00Z', deviceType: 'phone', aperture: null, shutter: null, focalMm: null })

type Query = { view?: string | string[]; device?: string | string[] }
/** Depth-first search of an unrendered element tree (children and the `wall.extras` prop) for an element whose props match. */
function find(node: ReactNode, pred: (p: Record<string, unknown>) => boolean): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(node)) return node.map((n) => find(n, pred)).find(Boolean) ?? null
  if (!isValidElement<Record<string, unknown>>(node)) return null
  if (pred(node.props)) return node
  const wall = node.props.wall as { extras?: ReactNode } | undefined
  return find(node.props.children as ReactNode, pred) ?? find(wall?.extras, pred)
}
const route = async (query: Query) => (await Page({ params: Promise.resolve({ course: COURSE, assignment: ASSIGNMENT }), searchParams: Promise.resolve(query) })) as ReactElement
const gridOf = (el: ReactElement) => find(el, (p) => typeof p.slug === 'string' && 'wallHref' in p)
/** The async Everyone grid resolved (renderToStaticMarkup cannot await it) and rendered to HTML. */
const html = async (query: Query) => {
  const grid = gridOf(await route(query))
  if (!grid) throw new Error('no Everyone grid in the tree')
  return renderToStaticMarkup((await (grid.type as (p: unknown) => Promise<ReactNode>)(grid.props)) as ReactElement)
}
const hrefs = (h: string) => [...h.matchAll(/<a\b[^>]*href="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'))
const thumbHrefs = (h: string) => hrefs(h).filter((x) => x.startsWith('/shots/'))
const fromOf = (href: string) => new URL(href, 'http://x').searchParams.get('from')

beforeEach(() => {
  mocks.assignmentWall.mockReset().mockResolvedValue([])
  mocks.everyoneCount.mockReset().mockResolvedValue(2)
  mocks.everyoneWall.mockReset().mockResolvedValue([theirs(A), theirs(B)])
  mocks.ownReactedShotIds.mockReset().mockResolvedValue(new Set())
})

describe('assignment page: My shots view', () => {
  it('?view=mine renders the viewer’s shots as ThumbGrid items without the duplicate id, and never reads the Everyone wall', async () => {
    mocks.assignmentWall.mockResolvedValue([mine(A), mine(B)])
    const grid = find(await route({ view: 'mine' }), (p) => Array.isArray(p.items) && p.wallHref === WALL)
    expect(grid).not.toBeNull()
    expect((grid!.props.items as { id: string; duplicate?: true }[]).map((i) => [i.id, i.duplicate])).toEqual([[A, true], [B, true]])
    expect(grid!.props.columns).toBe(4)
    expect(mocks.everyoneWall).not.toHaveBeenCalled()
    // Negative: the Everyone grid is not in the tree on My shots.
    expect(gridOf(await route({ view: 'mine' }))).toBeNull()
  })

  it('My shots with no shots shows the My shots empty line (shown is the real count), and no grid', async () => {
    const el = await route({ view: 'mine' })
    expect(find(el, (p) => Array.isArray(p.items))).toBeNull()
    expect(renderToStaticMarkup(find(el, (p) => 'section' in p)!)).toContain('No shots yet. Tap an empty frame above to post one.')
  })

  it('My shots ignores ?device (the filter is not carried to My shots)', async () => {
    mocks.assignmentWall.mockResolvedValue([mine(A)])
    const el = await route({ view: 'mine', device: 'phone' })
    expect(find(el, (p) => Array.isArray(p.items))).not.toBeNull()
    expect(mocks.everyoneWall).not.toHaveBeenCalled()
  })
})

describe('assignment page: Everyone view', () => {
  it.each([
    ['no query', {}],
    ['?view=everyone', { view: 'everyone' }],
  ])('%s asks everyoneWall for (slug, all) and renders its shots, not the My shots grid', async (_n, q) => {
    mocks.assignmentWall.mockResolvedValue([mine(A)])
    const el = await route(q)
    expect(find(el, (p) => Array.isArray(p.items))).toBeNull()
    const out = await html(q)
    expect(mocks.everyoneWall).toHaveBeenCalledTimes(1)
    expect(mocks.everyoneWall).toHaveBeenCalledWith(SLUG, 'all')
    expect(thumbHrefs(out)).toHaveLength(2)
  })

  it('?device=phone passes phone, and every thumb’s `from` carries the device filter so Back keeps it', async () => {
    const out = await html({ view: 'everyone', device: 'phone' })
    expect(mocks.everyoneWall).toHaveBeenCalledWith(SLUG, 'phone')
    const t = thumbHrefs(out)
    expect(t).toHaveLength(2)
    for (const h of t) expect(fromOf(h)).toBe(`${WALL}?view=everyone&device=phone`)
  })

  it('with no device, `from` is the plain Everyone tab (no device parameter)', async () => {
    const t = thumbHrefs(await html({ view: 'everyone' }))
    for (const h of t) expect(fromOf(h)).toBe(`${WALL}?view=everyone`)
  })

  it('device alone (no view) is still the Everyone tab with that filter', async () => {
    await html({ device: 'camera' })
    expect(mocks.everyoneWall).toHaveBeenCalledWith(SLUG, 'camera')
  })

  it.each([
    ['unknown', 'drone'],
    ['empty', ''],
    ['repeated', ['phone', 'phone']],
    ['wrong case', 'Phone'],
  ])('a %s device falls back to all, and `from` has no device', async (_n, device) => {
    const t = thumbHrefs(await html({ view: 'everyone', device }))
    expect(mocks.everyoneWall).toHaveBeenCalledWith(SLUG, 'all')
    for (const h of t) expect(fromOf(h)).toBe(`${WALL}?view=everyone`)
  })

  it.each([
    ['unknown', 'friends'],
    ['empty', ''],
    ['repeated', ['mine', 'mine']],
    ['wrong case', 'Mine'],
  ])('a %s view falls back to Everyone, not My shots', async (_n, view) => {
    mocks.assignmentWall.mockResolvedValue([mine(A)])
    const q = { view } as Query
    expect(find(await route(q), (p) => Array.isArray(p.items))).toBeNull()
    await html(q)
    expect(mocks.everyoneWall).toHaveBeenCalledWith(SLUG, 'all')
  })
})

describe('assignment page: a failing everyoneWall', () => {
  it('shows "Couldn\u2019t load shots from friends." with a retry to the same tab, and the frame slots still render', async () => {
    mocks.everyoneWall.mockRejectedValue(new Error('secret-db-text'))
    const el = await route({ view: 'everyone', device: 'phone' })
    const err = await html({ view: 'everyone', device: 'phone' })
    expect(err).toContain('Couldn&#x27;t load shots from friends.')
    expect(err).not.toContain('secret-db-text')
    expect(hrefs(err)).toEqual(['?view=everyone&device=phone#wall'])
    expect(thumbHrefs(err)).toEqual([])
    // The route itself resolved: the view and its three frame slots are there (the error is only in place of the grid).
    const view = find(el, (p) => 'model' in p && 'wall' in p)
    expect((view!.props.wall as { slots: unknown[] }).slots).toHaveLength(3)
  })

  it('a healthy everyoneWall shows no error line (negative)', async () => {
    expect(await html({ view: 'everyone' })).not.toContain('load shots from friends')
  })

  it('a failing everyoneCount degrades the tab label, not the page', async () => {
    mocks.everyoneCount.mockRejectedValue(new Error('x'))
    await expect(route({ view: 'everyone' })).resolves.toBeTruthy()
  })
})

// E5 (design spec §2.3, §3.3, J6): the My shots tab marks own thumbs that carry a Reaction. Contract: the page calls
// `ownReactedShotIds(ids)` (from '@/domains/shots') once with the ids of the Shots in the My shots grid and adds `feedback: true` to exactly
// those items. The Everyone tab never reads or shows it, the frame slots never carry it, and a rejected read means no markers.
describe('assignment page: the Feedback marker (J6)', () => {
  const feedbackOf = async (query: Query) => ((find(await route(query), (p) => Array.isArray(p.items) && p.wallHref === WALL)?.props.items ?? []) as { id: string; feedback?: true }[]).map((i) => [i.id, i.feedback])
  beforeEach(() => mocks.assignmentWall.mockResolvedValue([mine(A), mine(B)]))

  it('My shots: asks ownReactedShotIds once with the ids in the grid and flags exactly the ones in the set', async () => {
    mocks.ownReactedShotIds.mockResolvedValue(new Set([B]))
    expect(await feedbackOf({ view: 'mine' })).toEqual([[A, undefined], [B, true]])
    expect(mocks.ownReactedShotIds).toHaveBeenCalledTimes(1)
    expect([...(mocks.ownReactedShotIds.mock.calls[0]![0] as string[])].sort()).toEqual([A, B])
  })

  it('My shots: flags nothing when the set is empty', async () => {
    expect((await feedbackOf({ view: 'mine' })).every(([, f]) => f === undefined)).toBe(true)
  })

  it('My shots: a rejected read means no markers, and the grid still renders', async () => {
    mocks.ownReactedShotIds.mockRejectedValue(new Error('boom'))
    const items = await feedbackOf({ view: 'mine' })
    expect(mocks.ownReactedShotIds).toHaveBeenCalled() // the failing read is really on the path
    expect(items).toHaveLength(2)
    expect(items.every(([, f]) => f === undefined)).toBe(true)
  })

  it('the frame slots never carry the marker, even for a Shot in the set', async () => {
    mocks.ownReactedShotIds.mockResolvedValue(new Set([A, B]))
    const view = find(await route({ view: 'mine' }), (p) => 'wall' in p && 'model' in p)
    const slots = ((view?.props.wall as { slots: unknown[] }).slots ?? []) as Record<string, unknown>[]
    expect(slots.length).toBeGreaterThan(0)
    for (const s of slots) expect('feedback' in s).toBe(false)
  })

  it('Everyone: never reads the set and renders no marker, even if every Shot were in it', async () => {
    mocks.ownReactedShotIds.mockResolvedValue(new Set([A, B]))
    const out = await html({ view: 'everyone' })
    expect(mocks.ownReactedShotIds).not.toHaveBeenCalled()
    expect(out).not.toContain('Feedback')
    expect(out).not.toMatch(/Has feedback/)
  })
})
