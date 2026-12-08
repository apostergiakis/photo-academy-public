import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog } from '@/domains/learning'
import type { ShotPair } from '@/domains/shots/domain/pairs'

// P3: the pages hand the UI what the pair reads say. /shots/[id]: pairs are fetched (pairFor, from the public index) only when
// shotDetail says the viewer owns the shot. /shots: pick mode is real only when pairSource finds an own shot; a crafted pairWith is dropped.
const SHOT = '11111111-1111-4111-8111-111111111111'
const OTHER_SHOT = '22222222-2222-4222-8222-222222222222'
const mocks = vi.hoisted(() => ({ shotDetail: vi.fn(), pairFor: vi.fn(), notFound: vi.fn(), myShots: vi.fn(), shotCount: vi.fn(), myPairs: vi.fn(), pairSource: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: mocks.notFound }))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  shotDetail: mocks.shotDetail,
  pairFor: mocks.pairFor,
  myShots: mocks.myShots,
  shotCount: mocks.shotCount,
  myPairs: mocks.myPairs,
  pairSource: mocks.pairSource,
}))
vi.mock('@/domains/learning', async (orig) => ({ ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: async () => ({ profiles: [], courses: [], lessons: [], assignments: [], tips: [] }) satisfies Catalog }))

const { default: LightboxPage } = await import('@/app/(app)/shots/[id]/page')
const { default: ShotsPage } = await import('@/app/(app)/shots/page')

const pairs: ShotPair[] = [
  { id: 'p1', createdAt: '2026-07-01T00:00:00Z', before: { id: OTHER_SHOT, takenAt: null, createdAt: '2026-01-01T00:00:00Z', thumbUrl: null }, after: { id: SHOT, takenAt: null, createdAt: '2026-02-01T00:00:00Z', thumbUrl: null } },
]
const detail = (extra: object) => ({ id: SHOT, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, fullUrl: null, links: [], spinIds: [], note: null, ...extra })

/** The first element in the returned tree that has the named prop. */
function findProps(node: unknown, prop: string): Record<string, unknown> | null {
  if (!node || typeof node !== 'object') return null
  const el = node as { props?: Record<string, unknown> }
  if (el.props && prop in el.props) return el.props
  const kids = el.props?.children
  for (const k of Array.isArray(kids) ? kids : [kids]) {
    const hit = findProps(k, prop)
    if (hit) return hit
  }
  return null
}

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset()
  mocks.pairFor.mockResolvedValue(pairs)
  mocks.myShots.mockResolvedValue([])
  mocks.shotCount.mockResolvedValue(0)
  mocks.myPairs.mockResolvedValue(pairs)
  mocks.pairSource.mockResolvedValue(null)
})

describe('/shots/[id] page: pairs only for the owner', () => {
  const props = async () =>
    findProps(await LightboxPage({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({}) }), 'model')!

  it('fetches the shot\'s pairs and passes them to the lightbox for the owner', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ isOwner: true }))
    expect((await props()).pairs).toEqual(pairs)
    expect(mocks.pairFor).toHaveBeenCalledWith(SHOT)
  })

  it('does not fetch pairs for a non-owner and passes none', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ isOwner: false }))
    const p = await props()
    expect(mocks.pairFor).not.toHaveBeenCalled()
    expect(p.pairs ?? []).toEqual([])
  })
})

describe('/shots page: pick mode and the Pairs section', () => {
  const run = async (params: Record<string, string | string[] | undefined>) => {
    const tree = await ShotsPage({ searchParams: Promise.resolve(params) })
    return findProps(tree, 'filters')!
  }

  it('a valid own pairWith turns pick mode on (source passed with its date), reads no pairs, and keeps pairWith in the filters', async () => {
    mocks.pairSource.mockResolvedValue({ id: SHOT, takenAt: '2026-03-03T10:00:00Z', createdAt: '2026-03-01T00:00:00Z' })
    const p = await run({ pairWith: SHOT })
    expect(mocks.pairSource).toHaveBeenCalledWith(SHOT)
    expect(p.pairWith).toMatchObject({ id: SHOT, date: '3 March 2026' })
    expect(mocks.myPairs).not.toHaveBeenCalled()
  })

  it('a pairWith that is not an own shot (pairSource null) is dropped: normal archive, pairs read, no source passed', async () => {
    const p = await run({ pairWith: OTHER_SHOT })
    expect(p.pairWith ?? null).toBeNull()
    expect(mocks.myPairs).toHaveBeenCalled()
    expect((p.filters as { pairWith?: string | null }).pairWith ?? null).toBeNull()
  })

  it.each([['not-a-uuid'], [''], [['', SHOT]], [[SHOT, OTHER_SHOT]]])('a bad pairWith %j never reaches a database read', async (pairWith) => {
    const p = await run({ pairWith })
    expect(mocks.pairSource).not.toHaveBeenCalled()
    expect(p.pairWith ?? null).toBeNull()
  })

  it('passes the pairs and the shot total to the archive outside pick mode', async () => {
    mocks.shotCount.mockResolvedValue(3)
    const p = await run({})
    expect(p.pairs).toEqual(pairs)
    expect(p.pairsFailed ?? false).toBe(false)
  })

  it('a failed pairs read sets pairsFailed and the archive still renders', async () => {
    mocks.myPairs.mockRejectedValue(new Error('myPairs failed'))
    mocks.shotCount.mockResolvedValue(3)
    const p = await run({})
    expect(p.pairsFailed).toBe(true)
    expect(p.items).toEqual([])
  })
})
