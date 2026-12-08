import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog } from '@/domains/learning'
import { BOARD_ID, BOARD_NAME } from '../../fixtures/board-page'

// L6 rework (characterisation: passes on the current route, which had no test). Lightbox route: unknown or
// unreadable id is a 404 before anything is signed, and `from` is only honoured as a string naming one of the
// shot's own walls.
const SHOT = '11111111-1111-4111-8111-111111111111'
const WALL = '/learn/composition/assignments/follow-me'
const mocks = vi.hoisted(() => ({ shotDetail: vi.fn(), shotImageUrls: vi.fn(), pairFor: vi.fn(), notFound: vi.fn(), catalog: {} as unknown }))

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), shotDetail: mocks.shotDetail, shotImageUrls: mocks.shotImageUrls, pairFor: mocks.pairFor }))
vi.mock('@/domains/learning', async (orig) => ({ ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: async () => mocks.catalog }))

const { default: Page } = await import('@/app/(app)/shots/[id]/page')

mocks.catalog = {
  profiles: ['phone'],
  courses: [{ slug: 'composition', order: 1, title: 'Composition', summary: 's', file: 'composition/course.md' }],
  lessons: [],
  assignments: [
    { slug: 'composition/follow-me', course: 'composition', title: 'Follow me', kind: 'drill', covers: [], device: 'any', shots_required: 3, objective: 'o', constraint: 'c', brief: 'b', self_check: ['q1', 'q2', 'q3'], body: '', file: 'composition/assignments/follow-me.md' },
  ],
  tips: [],
} satisfies Catalog

const detail = {
  id: SHOT, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null,
  fullUrl: 'https://r2.test/full', links: [{ assignmentSlug: 'composition/follow-me', techniques: [] }], spinIds: [],
  isOwner: true, note: null, // E3: the viewer is derived from isOwner, so the L6 cases below are the owner's
}
const render = async (from: string | string[] | undefined) => {
  const el = (await Page({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({ from }) })) as { props: { children: { props: { model: { back: string } } }[] } }
  return el.props.children[1]!.props.model.back
}

beforeEach(() => {
  mocks.shotDetail.mockReset()
  mocks.shotImageUrls.mockReset()
  mocks.pairFor.mockReset().mockResolvedValue([])
  mocks.notFound.mockReset().mockImplementation(() => {
    throw new Error('NEXT_NOT_FOUND')
  })
})

describe('/shots/[id] page', () => {
  it('passes the raw route id to shotDetail, which owns validation', async () => {
    mocks.shotDetail.mockResolvedValue(null)
    await Page({ params: Promise.resolve({ id: 'not-a-uuid' }), searchParams: Promise.resolve({}) }).catch(() => {})
    expect(mocks.shotDetail).toHaveBeenCalledWith('not-a-uuid')
  })
  it('honours a string `from` that is one of the shot’s own walls', async () => {
    mocks.shotDetail.mockResolvedValue(detail)
    expect(await render(WALL)).toBe(WALL)
  })
  it('ignores a `from` given as an array, even when it holds a valid wall', async () => {
    mocks.shotDetail.mockResolvedValue(detail)
    expect(await render([WALL, WALL])).toBe('/shots')
    expect(await render([WALL])).toBe('/shots')
  })
  it.each([[undefined], ['https://evil.example'], ['/learn/other/assignments/x'], ['']])('falls back to /shots for from=%j', async (from) => {
    mocks.shotDetail.mockResolvedValue(detail)
    expect(await render(from)).toBe('/shots')
  })
})

// E3 (spec §2.6, §3.5, §4, J10). The route for a Shot the viewer cannot read renders the "no longer shared" page instead of
// the bare 404, the same for an unshared, hidden, deleted or never-existing id (it never confirms a private Shot exists).
// `from` here cannot be matched against the Shot's own walls (an unreadable Shot has none), so it is matched against the
// catalog's assignment wall hrefs. Next only sets HTTP 404 through notFound(), which cannot carry `from`: see the hand-off note.
const gone = async (from?: string | string[]) => renderToStaticMarkup((await Page({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({ from }) })) as never)
const linkOf = (html: string, name: RegExp) => {
  const m = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].find((x) => name.test((x[2] ?? '').replace(/<[^>]*>/g, '').trim()))
  return m ? { name: (m[2] ?? '').replace(/<[^>]*>/g, '').trim(), href: (/href="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? '').replace(/&amp;/g, '&') } : null
}

describe('/shots/[id] page: a Shot the viewer cannot read (no longer shared)', () => {
  beforeEach(() => mocks.shotDetail.mockResolvedValue(null))

  it('renders one h1 "This shot is no longer shared", the explanation and the title, and signs and reads nothing', async () => {
    const html = await gone()
    expect([...html.matchAll(/<h1\b/g)]).toHaveLength(1)
    expect(html).toMatch(/<h1[^>]*>This shot is no longer shared<\/h1>/)
    expect(html).toContain('It may have been made private, hidden after a report, or deleted.')
    expect(html).toContain('This shot is no longer shared · Photo Academy')
    expect(mocks.shotImageUrls).not.toHaveBeenCalled()
    expect(mocks.pairFor).not.toHaveBeenCalled()
  })

  it('draws the icon aria-hidden and offers exactly one link', async () => {
    const html = await gone(WALL)
    expect(html).toMatch(/<svg\b[^>]*aria-hidden="true"/)
    expect([...html.matchAll(/<a\b/g)]).toHaveLength(1)
  })

  it('with `from` naming an assignment wall in the catalog: "Back to <title>" to its Everyone tab', async () => {
    const link = linkOf(await gone(WALL), /^Back to /)
    expect(link?.name).toBe('Back to Follow me')
    expect(link?.href).toBe(`${WALL}?view=everyone`)
  })

  it('keeps an allowed device filter from the wall query and drops everything else', async () => {
    expect(linkOf(await gone(`${WALL}?view=everyone&device=phone`), /^Back to /)?.href).toMatch(new RegExp(`^${WALL}\\?view=everyone(&device=phone)?$`))
    const forged = linkOf(await gone(`${WALL}?view=everyone&next=//evil.example&device=drone`), /^Back to /)
    expect(forged?.href).toBe(`${WALL}?view=everyone`)
  })

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['an assignment that is not in the catalog', '/learn/other/assignments/x'],
    ['an absolute URL', 'https://evil.example/learn/composition/assignments/follow-me'],
    ['a protocol-relative URL', '//evil.example'],
    ['a near-miss of a wall href', `${WALL}/`],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['an array holding a valid wall', [WALL, WALL]],
  ])('with `from` %s: "Go to Learn" to /learn and no redirect target taken from the query', async (_n, from) => {
    const html = await gone(from as string | undefined)
    expect(linkOf(html, /^Go to Learn$/)).toEqual({ name: 'Go to Learn', href: '/learn' })
    expect(html).not.toContain('evil.example')
    expect(html).not.toContain('javascript:')
    expect(linkOf(html, /^Back to /)).toBeNull()
  })

  it('is the same page for any unreadable id (nothing says whether the Shot exists)', async () => {
    const a = await gone()
    mocks.shotDetail.mockResolvedValue(null)
    const b = renderToStaticMarkup((await Page({ params: Promise.resolve({ id: 'not-a-uuid' }), searchParams: Promise.resolve({}) })) as never)
    expect(b).toBe(a)
  })
})

describe('/shots/[id] page: another viewer’s Shot', () => {
  const other = { ...detail, isOwner: false }
  const model = async (from: string | string[] | undefined) => {
    const el = (await Page({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({ from }) })) as { props: { children: { props: { model: { back: string; viewer: string } } }[] } }
    return el.props.children[1]!.props.model
  }
  beforeEach(() => mocks.shotDetail.mockResolvedValue(other))

  it('builds the other-viewer model (viewer other) and never reads the owner’s pairs', async () => {
    expect((await model(WALL)).viewer).toBe('other')
    expect(mocks.pairFor).not.toHaveBeenCalled()
  })

  it('builds the owner model for the owner', async () => {
    mocks.shotDetail.mockResolvedValue({ ...detail, isOwner: true, note: null })
    expect((await model(WALL)).viewer).toBe('owner')
    expect(mocks.pairFor).toHaveBeenCalledTimes(1)
  })

  it('sends Back to the Shot’s wall Everyone tab, keeping an allowed device', async () => {
    expect((await model(`${WALL}?view=everyone`)).back).toBe(`${WALL}?view=everyone`)
    expect((await model(`${WALL}?view=everyone&device=camera`)).back).toBe(`${WALL}?view=everyone&device=camera`)
  })

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['an absolute URL', 'https://evil.example'],
    ['a protocol-relative URL', '//evil.example'],
    ['a wall that is not one of the Shot’s own', '/learn/other/assignments/x?view=everyone'],
    ['an array, even holding a valid wall', [`${WALL}?view=everyone`]],
  ])('allow-lists `from`: %s falls back to the Shot’s own wall Everyone tab, never elsewhere', async (_n, from) => {
    expect((await model(from as string | undefined)).back).toBe(`${WALL}?view=everyone`)
  })

  it('goes Back to Learn when the Shot is on no assignment wall', async () => {
    mocks.shotDetail.mockResolvedValue({ ...other, links: [] })
    expect((await model(WALL)).back).toBe('/learn')
  })

  it('renders the member line, the Report control and none of the owner controls', async () => {
    const html = renderToStaticMarkup((await Page({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({ from: WALL }) })) as never)
    expect(html).toContain('Shot by a member')
    expect(html).toContain('Report')
    expect(html).not.toContain('role="switch"')
    expect(html).not.toContain('Delete shot')
  })
})

// B6 (spec §3.6, §10 (11)): a Shot the viewer cannot read, opened with `from=board:<id>` (a non-member, or a removed member).
// The page is the same E3 "no longer shared" page (HTTP 200, identical for every unreadable id), with one link to /boards, and it
// never names or confirms the Board: the Board is not read at all. Red first: today a board `from` gets "Go to Learn".
describe('/shots/[id] page: an unreadable Shot opened from a board wall', () => {
  beforeEach(() => mocks.shotDetail.mockResolvedValue(null))

  it.each([['the Members tab', `board:${BOARD_ID}`], ['My shots', `board:${BOARD_ID}:mine`]])('from %s: one link, "Go to Boards" to /boards', async (_n, from) => {
    const html = await gone(from)
    expect(linkOf(html, /^Go to Boards$/)).toEqual({ name: 'Go to Boards', href: '/boards' })
    expect([...html.matchAll(/<a\b/g)]).toHaveLength(1)
    expect(linkOf(html, /^Go to Learn$/)).toBeNull()
    expect(linkOf(html, /^Back to /)).toBeNull()
  })

  it('never names the Board, its id or the from value, and reads nothing about it', async () => {
    const html = await gone(`board:${BOARD_ID}`)
    expect(html).not.toContain(BOARD_NAME)
    expect(html).not.toContain(BOARD_ID)
    expect(html).toMatch(/<h1[^>]*>This shot is no longer shared<\/h1>/)
    expect(mocks.shotImageUrls).not.toHaveBeenCalled()
    expect(mocks.pairFor).not.toHaveBeenCalled()
  })

  it('is the same page whether or not the Board exists: any well-formed board id gives the same markup', async () => {
    expect(await gone('board:77777777-7777-4777-8777-777777777777')).toBe(await gone(`board:${BOARD_ID}`))
  })

  it.each([
    ['board: alone', 'board:'],
    ['a malformed id', 'board:not-a-uuid'],
    ['an unknown suffix', `board:${BOARD_ID}:everyone`],
    ['a query after the id', `board:${BOARD_ID}?next=//evil.example`],
    ['markup', `board:${BOARD_ID}<script>`],
    ['an array holding a valid value', [`board:${BOARD_ID}`]],
  ])('with %s, the plain "Go to Learn" and no Boards link', async (_n, from) => {
    const html = await gone(from as string)
    expect(linkOf(html, /^Go to Learn$/)).toEqual({ name: 'Go to Learn', href: '/learn' })
    expect(linkOf(html, /^Go to Boards$/)).toBeNull()
    expect(html).not.toContain('evil.example')
  })
})
