import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lessonPageModel } from '@/domains/learning'
import { LessonView } from '@/domains/learning/ui/views'
import { camera, catalog, phone, progress } from './practise-fixtures'
import { links, words } from './nav-fixtures'

// E3 design spec §2.5, §3.5, §7, §9 (J9): "See what friends shot (N)" on the lesson page.
// Contract:
//  - LessonView (and so PractiseStep and the rail's AssignmentList) takes `friends?: Record<assignmentSlug, { href: string; count: number }>`,
//    keyed by the full slug (`p0/d-b1`). An entry with count >= 1 renders the link "See what friends shot (N)" to `href`; a missing
//    entry or count 0 renders nothing, no gap. Learning never imports shots: the route builds the map.
//  - The lesson route calls `everyoneCount(slug)` (imported from `@/domains/shots`, never `shots/server`) for the lesson's assignments,
//    and passes `friends` with `href = <assignment href>?view=everyone#wall`, only for count >= 1. A rejected count leaves that
//    assignment out and the page still renders (everyoneCount degrades to 0 itself, but the route must not rely on it).
//  - Drill card: one link under "Open drill", for the card's drill only. Rail: under each assignment row with a count.
const mocks = vi.hoisted(() => ({ everyoneCount: vi.fn(), lessonWall: vi.fn(), catalog: {} as unknown, gear: { status: 'loaded', slug: 'nikon-z30' } as unknown }))

vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') } }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  currentGearProfile: async () => mocks.gear,
  loadGearProfiles: async () => [
    { slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' },
    { slug: 'phone', name: 'Phone', device: 'phone' },
  ],
}))
vi.mock('@/domains/learning', async (orig) => ({
  ...(await orig<typeof import('@/domains/learning')>()),
  loadCatalog: async () => mocks.catalog,
  loadProgress: async () => ({ readLessons: new Set<string>(), completedAssignments: new Set<string>(), readOrder: [] }),
  loadBookmarks: async () => [],
}))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), lessonWall: mocks.lessonWall, everyoneCount: mocks.everyoneCount }))
mocks.catalog = catalog

const { default: Page } = await import('@/app/(app)/learn/[course]/[lesson]/page')

type Friends = Record<string, { href: string; count: number }>
const pageFriends = async (lesson: string) => {
  const el = (await Page({ params: Promise.resolve({ course: 'p0', lesson }) })) as ReactElement<{ children: ReactElement<{ friends?: Friends }>[] }>
  return el.props.children[0]!.props.friends
}

beforeEach(() => {
  mocks.everyoneCount.mockReset().mockResolvedValue(0)
  mocks.lessonWall.mockReset().mockResolvedValue([])
  mocks.gear = { status: 'loaded', slug: 'nikon-z30' }
})

describe('lesson route: friends map', () => {
  it('asks everyoneCount once per assignment of the lesson, by full slug', async () => {
    await pageFriends('b')
    expect(mocks.everyoneCount.mock.calls.map(([s]) => s)).toEqual(expect.arrayContaining(['p0/d-b1', 'p0/d-b2']))
    for (const [s] of mocks.everyoneCount.mock.calls) expect(typeof s).toBe('string')
  })

  it('links each assignment with a count of 1 or more to its Everyone tab, and leaves out a count of 0', async () => {
    mocks.everyoneCount.mockImplementation(async (slug: string) => (slug === 'p0/d-b1' ? 2 : 0))
    const friends = await pageFriends('b')
    expect(friends?.['p0/d-b1']).toEqual({ href: '/learn/p0/assignments/d-b1?view=everyone#wall', count: 2 })
    expect(friends?.['p0/d-b2']).toBeUndefined()
  })

  it('has no entries at all when every count is 0 (no link, no gap)', async () => {
    expect(Object.keys((await pageFriends('b')) ?? {})).toEqual([])
  })

  it('fails quietly: a rejected count drops that link and the lesson still renders', async () => {
    mocks.everyoneCount.mockImplementation(async (slug: string) => {
      if (slug === 'p0/d-b1') throw new Error('secret-db-text')
      return 3
    })
    const friends = await pageFriends('b')
    expect(friends?.['p0/d-b1']).toBeUndefined()
    expect(friends?.['p0/d-b2']).toEqual({ href: '/learn/p0/assignments/d-b2?view=everyone#wall', count: 3 })
  })

  it('does not pass a count that is not a positive integer', async () => {
    mocks.everyoneCount.mockImplementation(async (slug: string) => (slug === 'p0/d-b1' ? Number.NaN : -1))
    expect(Object.keys((await pageFriends('b')) ?? {})).toEqual([])
  })

  it('gets the count from `@/domains/shots` and never imports shots/server (ADR 0014)', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/(app)/learn/[course]/[lesson]/page.tsx'), 'utf8')
    expect(src).toMatch(/import\s*\{[^}]*\beveryoneCount\b[^}]*\}\s*from\s*'@\/domains\/shots'/)
    expect(src).not.toMatch(/shots\/server/)
  })
})

describe('LessonView: See what friends shot (N)', () => {
  const MARK = createElement('form', { id: 'mark-slot' }, createElement('button', { type: 'button' }, 'Mark as read'))
  function view(path: string, gear = camera, friends?: Friends) {
    const [c, l] = path.split('/') as [string, string]
    const m = lessonPageModel(catalog, c, l, gear, progress())
    if (!m) throw new Error('model')
    return renderToStaticMarkup(createElement(LessonView, { model: m, endOfLesson: MARK, ...(friends ? { friends } : {}) }))
  }
  const region = (html: string, heading: string) => new RegExp(`<section\\b[^>]*aria-labelledby="[^"]*"[^>]*>(?:(?!</section>).)*?<h2\\b[^>]*>${heading}</h2>.*?</section>`, 's').exec(html)?.[0] ?? ''
  const friendLinks = (html: string) => links(html).filter((l) => /^See what friends shot/.test(l.name))
  const A = { 'p0/d-a': { href: '/learn/p0/assignments/d-a?view=everyone#wall', count: 1 } }

  it('drill card: a link "See what friends shot (1)" to the Everyone tab, after "Open drill"', () => {
    const step = region(view('p0/a', camera, A), 'Now practise it')
    expect(friendLinks(step)).toEqual([{ name: 'See what friends shot (1)', href: '/learn/p0/assignments/d-a?view=everyone#wall' }])
    expect(step.indexOf('Open drill')).toBeLessThan(step.indexOf('See what friends shot'))
    expect(friendLinks(step)[0]!.href).toMatch(/\?view=everyone#wall$/)
  })

  it('rail: the same link under its assignment row, in the Assignments region', () => {
    const rail = region(view('p0/a', camera, A), 'Assignments')
    expect(rail).not.toBe('')
    expect(friendLinks(rail)).toEqual([{ name: 'See what friends shot (1)', href: '/learn/p0/assignments/d-a?view=everyone#wall' }])
    expect(rail.indexOf('Assignment d-a')).toBeLessThan(rail.indexOf('See what friends shot'))
  })

  it('shows the count N in the name', () => {
    const html = view('p0/a', camera, { 'p0/d-a': { href: '/learn/p0/assignments/d-a?view=everyone#wall', count: 12 } })
    expect(friendLinks(html).map((l) => l.name)).toEqual(['See what friends shot (12)', 'See what friends shot (12)'])
  })

  it.each([
    ['no friends prop', undefined],
    ['an empty map', {}],
    ['a count of 0', { 'p0/d-a': { href: '/learn/p0/assignments/d-a?view=everyone#wall', count: 0 } }],
    ['an entry for another assignment', { 'p0/d-b1': { href: '/learn/p0/assignments/d-b1?view=everyone#wall', count: 4 } }],
  ])('renders no link for %s', (_n, friends) => {
    const html = view('p0/a', camera, friends as Friends | undefined)
    expect(friendLinks(html)).toEqual([])
    expect(words(html)).not.toContain('See what friends shot')
  })

  it('drill card: only the card drill gets a link; the other drills of the lesson get theirs in the rail only', () => {
    const f: Friends = {
      'p0/d-b1': { href: '/learn/p0/assignments/d-b1?view=everyone#wall', count: 2 },
      'p0/d-b2': { href: '/learn/p0/assignments/d-b2?view=everyone#wall', count: 5 },
    }
    const html = view('p0/b', camera, f)
    expect(friendLinks(region(html, 'Now practise it'))).toHaveLength(1)
    expect(friendLinks(region(html, 'Assignments')).map((l) => l.name)).toEqual(['See what friends shot (2)', 'See what friends shot (5)'])
  })

  it('has no drill-card link when the lesson is hidden for the gear (no practise step)', () => {
    const f: Friends = { 'p0/d-cam': { href: '/learn/p0/assignments/d-cam?view=everyone#wall', count: 3 } }
    const html = view('p0/d', phone, f)
    expect(html).not.toContain('id="practise"')
    expect(friendLinks(region(html, 'Now practise it'))).toEqual([])
  })
})
