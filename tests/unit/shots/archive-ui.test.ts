import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Destination } from '@/domains/shots/domain/upload-sheet-model'
import { ArchiveView, type ArchiveViewProps } from '@/domains/shots/ui/ArchiveView'
import { StorageSection } from '@/domains/shots/ui/StorageSection'

// L8 design spec §2, §3, §5, §6, §9, rendered to static HTML. Props are the test-writer's proposal for the
// presentational components (the implementer owns them after this and may reshape the props, keeping the markup).
// The page, loading.tsx and error.tsx are not rendered here; the verifier checks them by hand.
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')

const courses = [{ slug: 'composition', title: 'Composition' }, { slug: 'light', title: 'Light' }]
const destinations: Destination[] = [
  { slug: 'composition/follow-me', title: 'Follow me', courseTitle: 'Composition', kind: 'drill', covers: [] },
  { slug: 'composition/frame-it', title: 'Frame it', courseTitle: 'Composition', kind: 'checkpoint', covers: [] },
  { slug: 'light/golden-hour', title: 'Golden hour', courseTitle: 'Light', kind: 'capstone', covers: [] },
]
const items = [
  { id: A, thumbUrl: 'https://r2.test/a', name: 'Follow me, 12 October 2026' },
  { id: B, thumbUrl: null, name: 'Your shot, 11 October 2026' },
  { id: C, thumbUrl: 'https://r2.test/c', name: 'Golden hour, 10 October 2026' },
]
const none = { course: null, assignment: null, device: null, shared: false } // E1 adds `shared` to ArchiveFilters
const props = (over: Partial<ArchiveViewProps> = {}): ArchiveViewProps => ({ items, total: 3, totalKnown: true, filters: none, courses, destinations, ...over })
const render = (over: Partial<ArchiveViewProps> = {}) => renderToStaticMarkup(createElement(ArchiveView, props(over)))

const tagOf = (html: string, re: RegExp) => re.exec(html)?.[0] ?? ''
const options = (html: string, name: string) => {
  const select = new RegExp(`<select\\b[^>]*name="${name}"[^>]*>([\\s\\S]*?)</select>`).exec(html)?.[1] ?? ''
  return [...select.matchAll(/<option\b([^>]*)>([^<]*)<\/option>/g)].map((m) => ({ attrs: m[1] ?? '', label: text(m[2] ?? ''), selected: /\bselected\b/.test(m[1] ?? ''), value: /value="([^"]*)"/.exec(m[1] ?? '')?.[1] }))
}

describe('ArchiveView: default (own Shots, no filter)', () => {
  it('renders one h1 "My shots", then the count line, then the filter form, then the grid, in that order', () => {
    const html = render()
    expect(html.match(/<h1\b/g)).toHaveLength(1)
    expect(html).toMatch(/<h1[^>]*>My shots<\/h1>/)
    const at = (s: string) => html.indexOf(s)
    expect(at('3 shots')).toBeGreaterThan(at('My shots'))
    expect(at('<form')).toBeGreaterThan(at('3 shots'))
    expect(at('<ul')).toBeGreaterThan(at('<form'))
  })

  it('shows "3 shots", singular "1 shot" for one, and no "of" when unfiltered', () => {
    expect(render()).toContain('3 shots')
    expect(render()).not.toMatch(/\d of \d/)
    expect(render({ items: [items[0]!], total: 1 })).toMatch(/>1 shot</)
  })

  it('has a "Your shots" list with one link per Shot, in the given order, to the lightbox with from=/shots and the shot anchor id', () => {
    const html = render()
    expect(html).toMatch(/<ul[^>]*aria-label="Your shots"/)
    expect(html.match(/<li\b/g)).toHaveLength(3)
    expect(html.indexOf(`id="shot-${A}"`)).toBeLessThan(html.indexOf(`id="shot-${B}"`))
    expect(html.indexOf(`id="shot-${B}"`)).toBeLessThan(html.indexOf(`id="shot-${C}"`))
    for (const id of [A, B, C]) expect(html).toContain(`href="/shots/${id}?from=%2Fshots"`)
  })

  it('names each thumb by its alt (assignment title or "Your shot", then date), and shows Image unavailable for a null thumb, still a link', () => {
    const html = render()
    expect(html).toMatch(/<img[^>]*alt="Follow me, 12 October 2026"/)
    expect(html).toMatch(/<img[^>]*alt="Golden hour, 10 October 2026"/)
    expect(html).toContain('Image unavailable')
    expect(html).toContain('Your shot, 11 October 2026, image unavailable')
    expect(html.match(/<img/g)).toHaveLength(2)
    expect(html).toContain(`href="/shots/${B}?from=%2Fshots"`)
  })

  it('lazy-loads the thumbs', () => {
    expect(render()).toMatch(/<img[^>]*loading="lazy"/)
  })

  it('does not show Clear filters, the empty text or the no-match text', () => {
    const html = text(render())
    expect(html).not.toContain('Clear filters')
    expect(html).not.toContain('No shots yet.')
    expect(html).not.toContain('No shots match these filters.')
  })
})

describe('ArchiveView: filter form', () => {
  it('is a GET form to /shots named "Filter shots" with an explicit Apply filters submit button (no auto-submit)', () => {
    const html = render()
    const form = tagOf(html, /<form\b[^>]*>/)
    expect(form).toContain('aria-label="Filter shots"')
    expect(form).toMatch(/method="get"/i)
    expect(form).toContain('action="/shots"')
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Apply filters<\/button>/)
    expect(html).not.toMatch(/onchange/i)
  })

  it('has three named selects, each with a visible label tied by for/id: Course, Assignment, Device', () => {
    const html = render()
    for (const [name, label] of [['course', 'Course'], ['assignment', 'Assignment'], ['device', 'Device']] as const) {
      const select = tagOf(html, new RegExp(`<select\\b[^>]*name="${name}"[^>]*>`))
      const id = /\bid="([^"]+)"/.exec(select)?.[1]
      expect(id, `${name} select id`).toBeTruthy()
      expect(html).toMatch(new RegExp(`<label[^>]*for="${id}"[^>]*>${label}</label>`))
    }
  })

  it('offers "All courses" with value "" first, then every course by title', () => {
    const o = options(render(), 'course')
    expect(o.map((x) => [x.value, x.label])).toEqual([['', 'All courses'], ['composition', 'Composition'], ['light', 'Light']])
  })

  it('offers "All assignments" first, then every assignment (no narrowing by course) grouped by course title, as "Title · Kind"', () => {
    const html = render({ filters: { ...none, course: 'composition' } })
    const o = options(html, 'assignment')
    expect(o.map((x) => [x.value, x.label])).toEqual([
      ['', 'All assignments'],
      ['composition/follow-me', 'Follow me · Drill'],
      ['composition/frame-it', 'Frame it · Checkpoint'],
      ['light/golden-hour', 'Golden hour · Capstone'],
    ])
    expect(html).toMatch(/<optgroup[^>]*label="Composition"/)
    expect(html).toMatch(/<optgroup[^>]*label="Light"/)
  })

  it('offers "All devices", Camera and Phone for the device', () => {
    expect(options(render(), 'device').map((x) => [x.value, x.label])).toEqual([['', 'All devices'], ['camera', 'Camera'], ['phone', 'Phone']])
  })

  it('selects "All ..." in every select when no filter is set', () => {
    const html = render()
    for (const name of ['course', 'assignment', 'device']) expect(options(html, name).filter((o) => o.selected).map((o) => o.value)).toEqual([''])
  })

  it('shows the URL’s filters as the selected options', () => {
    const html = render({ filters: { course: 'light', assignment: 'light/golden-hour', device: 'phone' }, items: [items[2]!] })
    expect(options(html, 'course').find((o) => o.selected)?.value).toBe('light')
    expect(options(html, 'assignment').find((o) => o.selected)?.value).toBe('light/golden-hour')
    expect(options(html, 'device').find((o) => o.selected)?.value).toBe('phone')
  })

  it('escapes a hostile course title and assignment title as text', () => {
    const html = render({
      courses: [{ slug: 'composition', title: '<script>alert(1)</script>' }],
      destinations: [{ ...destinations[0]!, title: '<img src=x onerror=alert(1)>', courseTitle: '<script>alert(1)</script>' }],
    })
    expect(html).not.toContain('<script>')
    expect(html).not.toMatch(/<img[^>]*onerror/)
  })
})

describe('ArchiveView: filtered', () => {
  const filtered = (over: Partial<ArchiveViewProps> = {}) => render({ filters: { ...none, device: 'phone' }, items: [items[1]!], total: 3, ...over })

  it('shows "1 of 3 shots" and a Clear filters link to /shots', () => {
    const html = filtered()
    expect(html).toContain('1 of 3 shots')
    expect(html).toMatch(/<a[^>]*href="\/shots"[^>]*>Clear filters<\/a>/)
  })

  it('says "1 of 1 shot" when the only Shot matches a filter', () => {
    expect(filtered({ items: [items[0]!], total: 1 })).toContain('1 of 1 shot')
  })

  it('counts a filter that matches everything as "3 of 3 shots" (it is still filtered)', () => {
    expect(filtered({ items, total: 3 })).toContain('3 of 3 shots')
  })
})

describe('ArchiveView: no matches', () => {
  const html = () => text(render({ filters: { course: 'composition', assignment: 'light/golden-hour', device: null }, items: [], total: 3 }))

  it('keeps the form, shows "No shots match these filters." and a Clear filters link, with no grid', () => {
    const h = html()
    expect(h).toContain('<form')
    expect(h).toContain('No shots match these filters.')
    expect(h).toMatch(/<a[^>]*href="\/shots"[^>]*>Clear filters<\/a>/)
    expect(h).not.toContain('<ul')
    expect(h).toContain('0 of 3 shots')
  })
  it('does not show the empty-archive invitation', () => {
    expect(html()).not.toContain('No shots yet.')
    expect(html()).not.toContain('Post your first shot')
  })
})

describe('ArchiveView: empty archive', () => {
  const html = () => text(render({ items: [], total: 0 }))

  it('invites the first Shot, linking to ?post (the L5 sheet)', () => {
    const h = html()
    expect(h).toContain('No shots yet. Post your first shot for a drill and it shows here.')
    expect(h).toMatch(/<a[^>]*href="[^"]*\?post[^"]*"[^>]*>Post your first shot<\/a>/)
  })
  it('replaces the count line, the form and the grid; the h1 stays', () => {
    const h = html()
    expect(h).toMatch(/<h1[^>]*>My shots<\/h1>/)
    expect(h).not.toContain('<form')
    expect(h).not.toContain('<ul')
    expect(h).not.toContain('<select')
    expect(h).not.toMatch(/\d+ (of \d+ )?shots?/)
    expect(h).not.toContain('Clear filters')
  })
})

describe('StorageSection (Me: Sharing and Storage)', () => {
  // E2: StorageSection takes the required props `shareSwitch: ReactNode` and `sharedCount: number | null`.
  const SWITCH = 'SWITCH-SLOT'
  const props = (used: number | null, sharedCount: number | null = 0) => ({ used, sharedCount, shareSwitch: createElement('div', null, SWITCH) })
  const render = (used: number | null, sharedCount: number | null = 0) =>
    text(renderToStaticMarkup(createElement(StorageSection, props(used, sharedCount))))
  const region = (html: string, name: string) => {
    const id = new RegExp(`<h2[^>]*id="([^"]+)"[^>]*>${name}</h2>`).exec(html)?.[1]
    return new RegExp(`<section[^>]*aria-labelledby="${id}"[^>]*>([\\s\\S]*?)</section>`).exec(html)?.[1] ?? ''
  }
  const WARN = "You're close to the limit of 2,000 shots. Delete shots you no longer need to make room."
  const FULL = "You've reached the limit of 2,000 shots. Delete shots to post new ones."
  const COUNT_FAILED = "Couldn't load your storage. Reload to try again."

  it('CHANGED (E2: region Privacy becomes Sharing, L8 open question 4): has two labelled regions, Sharing then Storage, each headed by an h2', () => {
    const html = render(10)
    expect(html.match(/<h2\b/g)).toHaveLength(2)
    expect(region(html, 'Sharing')).not.toBe('')
    expect(region(html, 'Storage')).not.toBe('')
    expect(html.indexOf('>Sharing<')).toBeLessThan(html.indexOf('>Storage<'))
  })

  it('states the fixed Location line in Sharing whatever the count: Location, Always removed from every shot., Removed', () => {
    for (const used of [0, 1999, null]) {
      const r = region(render(used), 'Sharing')
      expect(r).toContain('Location')
      expect(r).toContain('Always removed from every shot.')
      expect(r).toContain('Removed')
    }
  })

  it('Sharing order: h2, the share switch slot, the shared count line, then the Location row', () => {
    const r = region(render(10, 3), 'Sharing')
    const at = (s: string) => r.indexOf(s)
    expect(at(SWITCH)).toBeGreaterThanOrEqual(0)
    expect(at('3 shots shared')).toBeGreaterThan(at(SWITCH))
    expect(at('Location')).toBeGreaterThan(at('3 shots shared'))
  })

  it('does not put the switch slot or the count line in Storage', () => {
    const r = region(render(10, 3), 'Storage')
    expect(r).not.toContain(SWITCH)
    expect(r).not.toContain('shots shared')
  })

  it.each([
    [0, 'No shots shared yet.', null],
    [1, '1 shot shared', 'Show it'],
    [5, '5 shots shared', 'Show them'],
    [null, "Couldn't count your shared shots.", 'Show shared shots'],
  ])('count %s shows "%s" with link %s to /shots?shared=1', (n, line, label) => {
    const html = render(10, n)
    expect(region(html, 'Sharing')).toContain(line)
    const link = /<a[^>]*href="\/shots\?shared=1"[^>]*>([^<]*)<\/a>/.exec(html)
    expect(link?.[1] ?? null).toBe(label)
  })

  it('a shared count never leaks into the Storage used-of-limit line', () => {
    expect(region(render(1234, 5), 'Storage')).toContain('1,234 of 2,000 shots')
  })

  it.each([[0, '0 of 2,000 shots'], [1, '1 of 2,000 shots'], [1234, '1,234 of 2,000 shots'], [1600, '1,600 of 2,000 shots'], [2000, '2,000 of 2,000 shots']])(
    'shows the real count %i as "%s" in Storage',
    (used, label) => {
      expect(region(render(used), 'Storage')).toContain(label)
    },
  )

  it('draws a meter that is aria-hidden (the count line carries the value), filled to used / 2,000 and capped at 100%', () => {
    const fill = (used: number) => region(render(used), 'Storage')
    expect(fill(1600)).toMatch(/aria-hidden="true"[^>]*>|<[^>]*aria-hidden="true"/)
    expect(fill(1000)).toMatch(/50(\.0+)?%/)
    expect(fill(1600)).toMatch(/80(\.0+)?%/)
    expect(fill(2000)).toMatch(/100(\.0+)?%/)
    expect(fill(2500)).toMatch(/100(\.0+)?%/)
    expect(fill(2500)).not.toMatch(/125(\.0+)?%/)
    expect(fill(0)).toMatch(/[:\s]0(\.0+)?%/)
  })

  it('shows no warning and no link at 0, 1 and 1,599 Shots', () => {
    for (const used of [0, 1, 1599]) {
      const html = render(used)
      expect(html).not.toContain(WARN)
      expect(html).not.toContain(FULL)
      expect(html).not.toContain('Go to My shots')
    }
  })

  it.each([1600, 1601, 1999])('warns calmly at %i Shots, with a Go to My shots link to /shots, and not the full line', (used) => {
    const html = render(used)
    expect(region(html, 'Storage')).toContain(WARN)
    expect(html).not.toContain(FULL)
    expect(html).toMatch(/<a[^>]*href="\/shots"[^>]*>Go to My shots<\/a>/)
  })

  it('does not use role=alert for the warning (it is read in page order)', () => {
    expect(render(1700)).not.toContain('role="alert"')
  })

  it.each([2000, 2001])('says the limit is reached at %i Shots (the full line replaces the warning), still with the link', (used) => {
    const html = render(used)
    expect(region(html, 'Storage')).toContain(FULL)
    expect(html).not.toContain(WARN)
    expect(html).toMatch(/<a[^>]*href="\/shots"[^>]*>Go to My shots<\/a>/)
  })

  it('shows "Couldn’t load your storage" instead of the count and meter when the count failed (null), and keeps Sharing', () => {
    const html = render(null)
    const storage = region(html, 'Storage')
    expect(storage).toContain(COUNT_FAILED)
    expect(storage).not.toMatch(/of 2,000 shots/)
    expect(storage).not.toContain('aria-hidden="true"')
    expect(html).not.toContain(WARN)
    expect(region(html, 'Sharing')).toContain('Always removed from every shot.')
  })

  it('never shows a percentage or an error code', () => {
    for (const used of [0, 1600, 2000, null]) expect(render(used)).not.toMatch(/\d\s?%(?!\s*[;"])/)
  })
})

// B6 (spec §2.9, §3.8, §5.7, §9). Props are the test-writer's proposal: `boards?: { id; name; closed }[]`, the viewer's Boards in
// the order to show (open first, then closed). Red first: ArchiveView has no Board select yet.
describe('ArchiveView: Board filter', () => {
  const BOARD = '66666666-6666-4666-8666-666666666666'
  const OLD = '77777777-7777-4777-8777-777777777777'
  const boards = [{ id: BOARD, name: 'Sunday walk', closed: false }, { id: OLD, name: 'Old walk', closed: true }]
  const names = (html: string) => [...html.matchAll(/<select\b[^>]*name="([^"]+)"/g)].map((m) => m[1])

  it('has a Board select with a visible label tied by for/id, "All boards" first, then each Board, closed ones marked', () => {
    const html = render({ boards })
    const select = tagOf(html, /<select\b[^>]*name="board"[^>]*>/)
    const id = /\bid="([^"]+)"/.exec(select)?.[1]
    expect(id, 'board select id').toBeTruthy()
    expect(html).toMatch(new RegExp(`<label[^>]*for="${id}"[^>]*>Board</label>`))
    expect(options(html, 'board').map((x) => [x.value, x.label])).toEqual([['', 'All boards'], [BOARD, 'Sunday walk'], [OLD, 'Old walk · Closed']])
  })

  it('sits after Assignment and before Device', () => {
    expect(names(render({ boards }))).toEqual(['course', 'assignment', 'board', 'device'])
  })

  it('selects "All boards" with no filter, and the filtered Board when set', () => {
    expect(options(render({ boards }), 'board').filter((o) => o.selected).map((o) => o.value)).toEqual([''])
    expect(options(render({ boards, filters: { ...none, board: BOARD }, items: [items[0]!] }), 'board').find((o) => o.selected)?.value).toBe(BOARD)
  })

  it.each([['absent', undefined], ['empty', []]])('renders no Board select when the learner is on no Board (%s)', (_n, b) => {
    const html = render({ boards: b })
    expect(html).not.toContain('name="board"')
    expect(html).not.toContain('All boards')
    expect(names(html)).toEqual(['course', 'assignment', 'device'])
  })

  it('counts a Board filter as filtered: "1 of 3 shots" and a Clear filters link', () => {
    const html = render({ boards, filters: { ...none, board: BOARD }, items: [items[0]!] })
    expect(html).toContain('1 of 3 shots')
    expect(html).toContain('Clear filters')
    expect(render({ boards })).not.toContain('Clear filters')
  })

  it('escapes a hostile Board name as text', () => {
    const html = render({ boards: [{ id: BOARD, name: '<img src=x onerror=alert(1)>', closed: false }] })
    expect(html).not.toContain('<img src=x')
    expect(text(html)).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })
})
