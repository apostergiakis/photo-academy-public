import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog, NextUp } from '@/domains/learning'

// Rework C: the Up next / Continue composition in the app shell. Both views render nothing when nextUp is null or
// anything in loadUpNext throws (design spec §3 "nothing next", "error"); the Learn page and sidebar keep rendering.
const m = vi.hoisted(() => ({
  loadCatalog: vi.fn(),
  loadProgress: vi.fn(),
  nextUp: vi.fn(),
  currentGearProfile: vi.fn(),
  loadGearProfiles: vi.fn(),
  assignmentWall: vi.fn(),
}))
vi.mock('@/domains/identity', () => ({ currentGearProfile: m.currentGearProfile, loadGearProfiles: m.loadGearProfiles }))
vi.mock('@/domains/shots', () => ({
  assignmentWall: m.assignmentWall,
  fillSlots: (shots: unknown[], n: number) => ({ slots: Array.from({ length: n }, (_, i) => shots[i] ?? null) }),
}))
vi.mock('@/domains/learning', async (orig) => ({ ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: m.loadCatalog, loadProgress: m.loadProgress, nextUp: m.nextUp }))

const { UpNext, ContinueCard } = await import('../../../src/app/(app)/_components/up-next')

const NEXT: NextUp = {
  assignment: { slug: 'c/d', href: '/learn/c/assignments/d', title: 'Drill D', kind: 'drill', kindLabel: 'Drill', shotsRequired: 2, shotsLabel: 'shots', complete: false },
  lesson: null,
  courseTitle: 'Course C',
  practise: false,
}
const empty = { profiles: [], courses: [], lessons: [], assignments: [], tips: [] } as Catalog

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  m.loadCatalog.mockReset().mockResolvedValue(empty)
  m.loadProgress.mockReset().mockResolvedValue({ readLessons: new Set(), completedAssignments: new Set(), readOrder: [] })
  m.currentGearProfile.mockReset().mockResolvedValue({ status: 'none' })
  m.loadGearProfiles.mockReset().mockResolvedValue([])
  m.nextUp.mockReset().mockReturnValue(NEXT)
  m.assignmentWall.mockReset().mockResolvedValue([{ thumbUrl: 'https://r2.test/t' }])
})

describe('UpNext and ContinueCard composition', () => {
  it('UpNext renders the Up next card with the learner\'s shot in the first slot', async () => {
    const html = renderToStaticMarkup((await UpNext()) as never)
    expect(html).toContain('aria-label="Up next"')
    expect(html).toContain('Drill · 1 shot to go')
    expect(html).toContain('src="https://r2.test/t"')
  })

  it('ContinueCard renders the Continue card from the same data', async () => {
    const html = renderToStaticMarkup((await ContinueCard()) as never)
    expect(html).toContain('aria-label="Continue"')
    expect(html).toContain('Drill D')
  })

  it.each([['UpNext', UpNext], ['ContinueCard', ContinueCard]] as const)('%s renders nothing when nextUp is null', async (_n, view) => {
    m.nextUp.mockReturnValue(null)
    expect(await view()).toBeNull()
    expect(m.assignmentWall).not.toHaveBeenCalled()
  })

  it.each([
    ['loadCatalog', () => m.loadCatalog.mockRejectedValue(new Error('db down secret'))],
    ['loadProgress', () => m.loadProgress.mockRejectedValue(new Error('db down secret'))],
    ['assignmentWall', () => m.assignmentWall.mockRejectedValue(new Error('db down secret'))],
  ])('both views render nothing, without throwing or logging the message, when %s throws', async (_n, arrange) => {
    arrange()
    expect(await UpNext()).toBeNull()
    expect(await ContinueCard()).toBeNull()
    expect(JSON.stringify((console.error as unknown as { mock: { calls: unknown[] } }).mock.calls)).not.toContain('db down secret')
  })
})
