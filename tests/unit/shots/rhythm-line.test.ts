import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog, NextUp } from '@/domains/learning'

// P5 composition: RhythmLine in the app shell. A failed read renders nothing; the zero link reuses the cached Up next
// loader; counts 1 to 4 never load it. The real Rhythm component renders; only data sources are mocked.
const m = vi.hoisted(() => ({
  loadCatalog: vi.fn(),
  loadProgress: vi.fn(),
  nextUp: vi.fn(),
  currentGearProfile: vi.fn(),
  loadGearProfiles: vi.fn(),
  assignmentWall: vi.fn(),
  myRhythm: vi.fn(),
}))
vi.mock('@/domains/identity', () => ({ currentGearProfile: m.currentGearProfile, loadGearProfiles: m.loadGearProfiles }))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  myRhythm: m.myRhythm,
  assignmentWall: m.assignmentWall,
  fillSlots: (shots: unknown[], n: number) => ({ slots: Array.from({ length: n }, (_, i) => shots[i] ?? null) }),
}))
vi.mock('@/domains/learning', async (orig) => ({ ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: m.loadCatalog, loadProgress: m.loadProgress, nextUp: m.nextUp }))

const { RhythmLine } = await import('../../../src/app/(app)/_components/up-next')

const NEXT: NextUp = {
  assignment: { slug: 'c/d', href: '/learn/c/assignments/d', title: 'Leading lines', kind: 'drill', kindLabel: 'Drill', shotsRequired: 2, shotsLabel: 'shots', complete: false },
  lesson: null,
  courseTitle: 'Course C',
  practise: false,
}
const result = (count: 0 | 1 | 2 | 3 | 4) => ({ weeks: [count >= 4, count >= 3, count >= 2, count >= 1] as const, count })
const links = (html: string) => [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((x) => [x[1], (x[2] ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim()])
const render = async (props: { href?: string } = {}) => renderToStaticMarkup((await RhythmLine(props)) as never)
const loaders = () => [m.loadCatalog, m.loadProgress, m.nextUp, m.currentGearProfile, m.loadGearProfiles, m.assignmentWall]

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  m.myRhythm.mockReset().mockResolvedValue(result(0))
  m.loadCatalog.mockReset().mockResolvedValue({ profiles: [], courses: [], lessons: [], assignments: [], tips: [] } as Catalog)
  m.loadProgress.mockReset().mockResolvedValue({ readLessons: new Set(), completedAssignments: new Set(), readOrder: [] })
  m.currentGearProfile.mockReset().mockResolvedValue({ status: 'none' })
  m.loadGearProfiles.mockReset().mockResolvedValue([])
  m.nextUp.mockReset().mockReturnValue(NEXT)
  m.assignmentWall.mockReset().mockResolvedValue([])
})

describe('RhythmLine', () => {
  it('renders nothing when myRhythm rejects, and does not throw', async () => {
    m.myRhythm.mockRejectedValue(new Error('boom'))
    expect(await RhythmLine({})).toBeNull()
    expect(loaders().some((f) => f.mock.calls.length > 0)).toBe(false)
  })

  it('at zero with a next assignment: "Ready when you are" and an "Up next: <title>" link to its href', async () => {
    const html = await render()
    expect(html).toContain('Ready when you are')
    expect(links(html)).toEqual([['/learn/c/assignments/d', 'Up next: Leading lines']])
  })

  it('at zero with nothing next: text only, no link', async () => {
    m.nextUp.mockReturnValue(null)
    const html = await render()
    expect(html).toContain('Ready when you are')
    expect(links(html)).toEqual([])
  })

  it('at zero when the Up next load fails: text only, no link, no throw', async () => {
    m.loadCatalog.mockRejectedValue(new Error('catalog down'))
    const html = await render()
    expect(html).toContain('Ready when you are')
    expect(links(html)).toEqual([])
  })

  it.each([1, 2, 3, 4] as const)('count %i never loads the next assignment', async (count) => {
    m.myRhythm.mockResolvedValue(result(count))
    const html = await render()
    expect(html).toContain(`${count} of the last 4 weeks`)
    expect(loaders().map((f) => f.mock.calls.length)).toEqual([0, 0, 0, 0, 0, 0])
    expect(html).not.toContain('Up next')
  })

  it('passes href through: count 2 on Learn home is one link to /shots; without href it is plain text', async () => {
    m.myRhythm.mockResolvedValue(result(2))
    expect(links(await render({ href: '/shots' }))).toEqual([['/shots', '2 of the last 4 weeks, My shots']])
    expect(links(await render())).toEqual([])
  })
})
