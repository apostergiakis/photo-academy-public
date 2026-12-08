import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { catalog } from '../learning/practise-fixtures'

// E5 design spec §2.3, §3.3 (J6), route half: the archive (/shots) and the lesson page's own-shots wall set `feedback: true` on an own
// thumb exactly when its id is in `ownReactedShotIds(ids)`. The assignment page's My shots tab is pinned in assignment-wall-route.test.ts.
// Contract: both routes import `ownReactedShotIds` from '@/domains/shots' (index.ts must export it), call it once with the ids of the
// own Shots they show, and add `feedback: true` (never false, never a count) to those items only. A rejected read means no markers
// anywhere and the page still renders.
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'
const mocks = vi.hoisted(() => ({
  ownReactedShotIds: vi.fn(), myShots: vi.fn(), shotCount: vi.fn(), myPairs: vi.fn(), pairSource: vi.fn(),
  lessonWall: vi.fn(), everyoneCount: vi.fn(), catalog: {} as unknown,
}))

vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  currentGearProfile: async () => ({ status: 'loaded', slug: 'nikon-z30' }),
  loadGearProfiles: async () => [{ slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' }],
}))
vi.mock('@/domains/learning', async (orig) => ({
  ...(await orig<typeof import('@/domains/learning')>()),
  loadCatalog: async () => mocks.catalog,
  loadProgress: async () => ({ readLessons: new Set<string>(), completedAssignments: new Set<string>(), readOrder: [] }),
  loadBookmarks: async () => [],
}))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  ownReactedShotIds: mocks.ownReactedShotIds,
  myShots: mocks.myShots,
  shotCount: mocks.shotCount,
  myPairs: mocks.myPairs,
  pairSource: mocks.pairSource,
  lessonWall: mocks.lessonWall,
  everyoneCount: mocks.everyoneCount,
}))
mocks.catalog = catalog

const { default: ShotsPage } = await import('@/app/(app)/shots/page')
const { default: LessonPage } = await import('@/app/(app)/learn/[course]/[lesson]/page')

type Item = { id: string; feedback?: true; share?: unknown }
const shot = (id: string) => ({ id, thumbUrl: `https://r2.test/${id}`, takenAt: null, createdAt: '2026-10-12T10:00:00Z', isShared: true, isHidden: false, assignmentSlugs: ['p0/d-b1'] })
const archiveShot = (id: string) => ({ ...shot(id), created_at: '2026-10-12T10:00:00Z', taken_at: null, is_shared: true, hidden: false })

/** First element in the unrendered tree (children and element-valued props such as `wall`) whose props satisfy `pred`. */
function find(node: ReactNode, pred: (p: Record<string, unknown>) => boolean): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(node)) return node.map((n) => find(n, pred)).find(Boolean) ?? null
  if (!isValidElement<Record<string, unknown>>(node)) return null
  if (pred(node.props)) return node
  return find(node.props.children as ReactNode, pred) ?? find(node.props.wall as ReactNode, pred)
}
const itemsOf = (el: ReactNode) => (find(el, (p) => Array.isArray(p.items))?.props.items ?? null) as Item[] | null
const feedbackOf = (items: Item[] | null) => (items ?? []).map((i) => [i.id, i.feedback])

beforeEach(() => {
  for (const m of [mocks.ownReactedShotIds, mocks.myShots, mocks.shotCount, mocks.myPairs, mocks.pairSource, mocks.lessonWall, mocks.everyoneCount]) m.mockReset()
  mocks.ownReactedShotIds.mockResolvedValue(new Set())
  mocks.myShots.mockResolvedValue([])
  mocks.shotCount.mockResolvedValue(0)
  mocks.myPairs.mockResolvedValue([])
  mocks.pairSource.mockResolvedValue(null)
  mocks.lessonWall.mockResolvedValue([])
  mocks.everyoneCount.mockResolvedValue(0)
})

describe('/shots (My shots archive): the Feedback marker', () => {
  const route = async () => (await ShotsPage({ searchParams: Promise.resolve({}) })) as ReactElement
  beforeEach(() => mocks.myShots.mockResolvedValue([archiveShot(A), archiveShot(B), archiveShot(C)]))

  it('asks ownReactedShotIds once with the ids of the Shots it shows', async () => {
    await route()
    expect(mocks.ownReactedShotIds).toHaveBeenCalledTimes(1)
    expect([...(mocks.ownReactedShotIds.mock.calls[0]![0] as string[])].sort()).toEqual([A, B, C])
  })

  it('flags exactly the Shots in the set with feedback: true, and leaves the others without the key', async () => {
    mocks.ownReactedShotIds.mockResolvedValue(new Set([A, C]))
    expect(feedbackOf(itemsOf(await route()))).toEqual([[A, true], [B, undefined], [C, true]])
  })

  it('flags nothing when no Shot has feedback', async () => {
    expect(feedbackOf(itemsOf(await route())).every(([, f]) => f === undefined)).toBe(true)
  })

  it('ignores an id in the set that the page does not show', async () => {
    mocks.ownReactedShotIds.mockResolvedValue(new Set(['99999999-9999-4999-8999-999999999999']))
    expect(feedbackOf(itemsOf(await route())).every(([, f]) => f === undefined)).toBe(true)
  })

  it('a rejected read means no markers anywhere, and the grid still renders', async () => {
    mocks.ownReactedShotIds.mockRejectedValue(new Error('boom'))
    const items = itemsOf(await route())
    expect(mocks.ownReactedShotIds).toHaveBeenCalled() // the failing read is really on the path
    expect(items).toHaveLength(3)
    expect(items!.every((i) => i.feedback === undefined)).toBe(true)
  })

  it('keeps the share flags on the items next to the marker', async () => {
    mocks.ownReactedShotIds.mockResolvedValue(new Set([A]))
    expect(itemsOf(await route())!.every((i) => i.share !== undefined)).toBe(true)
  })
})

describe('lesson page: the own-shots wall Feedback marker', () => {
  const route = async () => (await LessonPage({ params: Promise.resolve({ course: 'p0', lesson: 'b' }) })) as ReactElement
  beforeEach(() => mocks.lessonWall.mockResolvedValue([shot(A), shot(B)]))

  it('asks ownReactedShotIds once with the ids on the wall', async () => {
    await route()
    expect(mocks.ownReactedShotIds).toHaveBeenCalledTimes(1)
    expect([...(mocks.ownReactedShotIds.mock.calls[0]![0] as string[])].sort()).toEqual([A, B])
  })

  it('flags exactly the Shots in the set with feedback: true', async () => {
    mocks.ownReactedShotIds.mockResolvedValue(new Set([B]))
    expect(feedbackOf(itemsOf(await route()))).toEqual([[A, undefined], [B, true]])
  })

  it('flags nothing when the set is empty', async () => {
    expect(feedbackOf(itemsOf(await route())).every(([, f]) => f === undefined)).toBe(true)
  })

  it('a rejected read means no markers, and the wall still renders', async () => {
    mocks.ownReactedShotIds.mockRejectedValue(new Error('boom'))
    const items = itemsOf(await route())
    expect(mocks.ownReactedShotIds).toHaveBeenCalled() // the failing read is really on the path
    expect(items).toHaveLength(2)
    expect(items!.every((i) => i.feedback === undefined)).toBe(true)
  })
})
