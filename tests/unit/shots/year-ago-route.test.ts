import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog } from '@/domains/learning'

// P4: /shots hands the card to ArchiveView. Assumed prop: ArchiveView { yearAgo?: { id, takenAt, createdAt, thumbUrl, title }[] }, where `title` is the
// assignment title (wallShotTitle over the shot's link slugs) or "Your shot". The card is not read in pick mode, and a failed read never takes the archive down.
const SHOT = '11111111-1111-4111-8111-111111111111'
const mocks = vi.hoisted(() => ({ myShots: vi.fn(), shotCount: vi.fn(), myPairs: vi.fn(), pairSource: vi.fn(), myYearAgo: vi.fn() }))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), ...mocks }))
vi.mock('@/domains/learning', async (orig) => ({ ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: async () => ({ profiles: [], courses: [], lessons: [], assignments: [], tips: [] }) satisfies Catalog }))

const { default: ShotsPage } = await import('@/app/(app)/shots/page')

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
const run = async (params: Record<string, string | string[] | undefined> = {}) => findProps(await ShotsPage({ searchParams: Promise.resolve(params) }), 'filters')!
const kept = { id: SHOT, takenAt: '2025-10-17T08:00:00Z', createdAt: '2026-10-01T00:00:00Z', thumbUrl: 'https://r2.test/t', assignmentSlugs: [] }

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset()
  mocks.myShots.mockResolvedValue([])
  mocks.shotCount.mockResolvedValue(1)
  mocks.myPairs.mockResolvedValue([])
  mocks.pairSource.mockResolvedValue(null)
  mocks.myYearAgo.mockResolvedValue([kept])
})

describe('/shots page: the A year ago card', () => {
  it('reads the card and passes the items with an assignment-title-or-"Your shot" title', async () => {
    const p = await run()
    expect(mocks.myYearAgo).toHaveBeenCalledTimes(1)
    expect(p.yearAgo).toEqual([{ id: SHOT, takenAt: '2025-10-17T08:00:00Z', createdAt: '2026-10-01T00:00:00Z', thumbUrl: 'https://r2.test/t', title: 'Your shot' }])
  })

  it('passes nothing when the read is empty', async () => {
    mocks.myYearAgo.mockResolvedValue([])
    expect((await run()).yearAgo ?? []).toEqual([])
  })

  it('does not read the card in pick mode (a valid own pairWith) and passes none', async () => {
    mocks.pairSource.mockResolvedValue({ id: SHOT, takenAt: null, createdAt: '2026-03-01T00:00:00Z' })
    const p = await run({ pairWith: SHOT })
    expect(mocks.myYearAgo).not.toHaveBeenCalled()
    expect(p.yearAgo ?? []).toEqual([])
  })

  it('a crafted pairWith that is not an own shot does not switch the card off', async () => {
    await run({ pairWith: SHOT })
    expect(mocks.myYearAgo).toHaveBeenCalledTimes(1)
  })

  it('a rejected card read does not take the archive down and passes no card', async () => {
    mocks.myYearAgo.mockRejectedValue(new Error('read failed'))
    const p = await run()
    expect(p.yearAgo ?? []).toEqual([])
    expect(p.total).toBe(1)
  })
})
