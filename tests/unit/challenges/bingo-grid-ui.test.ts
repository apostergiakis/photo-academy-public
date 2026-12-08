import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bingoCard, type BingoCardInput } from '@/domains/challenges/domain/bingo-grid-model'
import { ANNA, BEN, BOARD, CELLS, CELLS_5, cid, flat, imgs, links, linkNamed, plain, postHref, shotHref, sid, tags, attr, TEXTS } from './bingo-support'

// Red first (B7, design spec B7-bingo.md §2.3, §3.2, §4, §6, §9): BingoGrid is a stub that throws. Static server render only (no
// DOM, no effects), like board-page-ui.test.ts. Pinned props (the spec says "from a bingoCard result"; the rest is the
// test-writer's contract, also written in the stub):
//   <BingoGrid variant="own" boardId card={bingoCard(...)} marksFailed? />   the whole card section
//   <BingoGrid variant="small" boardId card label="Anna's card" />            a read-only card for the wall
// bingoCard itself is pinned in bingo-grid-model.test.ts; here it only feeds the component, so a failure there shows there.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: vi.fn() }))
const { BingoGrid } = await import('@/domains/challenges/ui/BingoGrid')

const input = (over: Partial<BingoCardInput> = {}): BingoCardInput => ({
  boardId: BOARD, size: 3, cells: CELLS, shots: [], memberId: ANNA, viewerId: ANNA, closed: false, thumbs: new Map(), ...over,
})
const marks = (positions: number[], owner = ANNA, first = 1) => positions.map((p, i) => ({ id: sid(first + i), ownerId: owner, cellId: cid(p) }))
const thumbsFor = (n: number) => new Map(Array.from({ length: n }, (_, i) => [sid(i + 1), `https://r2.test/t${i + 1}`] as const))

const own = (over: Partial<BingoCardInput> = {}, extra: { marksFailed?: boolean } = {}) =>
  renderToStaticMarkup(createElement(BingoGrid, { variant: 'own', boardId: BOARD, card: bingoCard(input(over)), ...extra }))
const small = (over: Partial<BingoCardInput> = {}, label = "Anna's card") =>
  renderToStaticMarkup(createElement(BingoGrid, { variant: 'small', boardId: BOARD, card: bingoCard(input(over)), label }))
const cellList = (html: string) => tags(html, 'ol').find((o) => (attr(o.attrs, 'aria-label') ?? '').startsWith('Your card,'))
const lis = (html: string) => tags(cellList(html)?.inner ?? '', 'li')

describe('BingoGrid own: the card section', () => {
  let html = ''
  beforeEach(() => {
    html = own()
  })
  it('is a section named by its h2 "Your card": id "card", aria-labelledby the heading, the heading focusable by script (tabindex -1)', () => {
    const section = tags(html, 'section')[0]!
    expect(attr(section.attrs, 'id')).toBe('card')
    const h2 = tags(html, 'h2')[0]!
    expect(plain(h2.inner)).toBe('Your card')
    expect(attr(section.attrs, 'aria-labelledby')).toBe(attr(h2.attrs, 'id'))
    expect(attr(h2.attrs, 'tabindex')).toBe('-1')
  })
  it('has exactly one h2 and no other heading, no kicker', () => {
    expect(tags(html, 'h2')).toHaveLength(1)
    for (const h of ['h1', 'h3', 'h4']) expect(tags(html, h)).toHaveLength(0)
  })
  it('the card is an ordered list named "Your card, 3 by 3" with 9 items', () => {
    expect(attr(cellList(html)!.attrs, 'aria-label')).toBe('Your card, 3 by 3')
    expect(lis(html)).toHaveLength(9)
  })
  it('an empty card: summary "0 of 9 marked", the open help line, no headline', () => {
    expect(plain(html)).toContain('0 of 9 marked')
    expect(plain(html)).toContain('Tap a prompt to post a shot for it. Mark 3 in a row, column or diagonal for a line. Only your shots mark your card.')
    expect(plain(html)).not.toMatch(/Line!|Full card/)
  })
  it('a 5 x 5 card has 25 items and is named "Your card, 5 by 5"', () => {
    const h5 = own({ size: 5, cells: CELLS_5 })
    expect(attr(cellList(h5)!.attrs, 'aria-label')).toBe('Your card, 5 by 5')
    expect(lis(h5)).toHaveLength(25)
    expect(plain(h5)).toContain('Mark 5 in a row')
  })
  it('has one live region (role="status"), empty on the first render: nothing is announced until a mark is added', () => {
    const status = [...html.matchAll(/<(\w+)\b[^>]*\brole="status"[^>]*>([\s\S]*?)<\/\1>/g)]
    expect(status).toHaveLength(1)
    expect(flat(status[0]![2] ?? '')).toBe('')
  })
})

describe('BingoGrid own: empty cells (open Board)', () => {
  let html = ''
  beforeEach(() => {
    html = own()
  })
  it('each cell is one link in row order, named "<Prompt>, post a shot", to the upload sheet with the Board and the cell', () => {
    const cells = links(cellList(html)!.inner)
    expect(cells.map((l) => l.name)).toEqual(TEXTS.map((t) => `${t}, post a shot`))
    expect(cells.map((l) => l.href)).toEqual(CELLS.map((c) => postHref(c.position)))
  })
  it('every list item holds exactly one link, so tab order is the row-major order of the card', () => {
    for (const li of lis(html)) expect(links(li.inner)).toHaveLength(1)
  })
  it('the only links in the card section are the cells (nothing before them in tab order)', () => {
    expect(links(html)).toHaveLength(9)
  })
  it('does not draw a photo in an empty cell', () => {
    expect(imgs(html)).toEqual([])
  })
  it('the icons are hidden from the accessibility tree: no svg without aria-hidden', () => {
    for (const svg of tags(html, 'svg')) expect(attr(svg.attrs, 'aria-hidden')).toBe('true')
  })
})

describe('BingoGrid own: marked cells', () => {
  let html = ''
  beforeEach(() => {
    html = own({ shots: marks([0, 4]), thumbs: thumbsFor(2) })
  })
  it('a marked cell is a link named "<Prompt>, marked" to its Shot, coming Back to the card, with id card-<shotId>', () => {
    const cell = linkNamed(html, 'Something red, marked')!
    expect(cell.href).toBe(shotHref(1))
    expect(cell.id).toBe(`card-${sid(1)}`)
    expect(linkNamed(html, 'Something small, marked')?.href).toBe(shotHref(2))
  })
  it('its photo fills the cell and is decorative (alt=""): the name carries "marked"', () => {
    const cell = linkNamed(html, 'Something red, marked')!
    expect(imgs(cell.inner)).toEqual([{ src: 'https://r2.test/t1', alt: '' }])
  })
  it('does not draw the Prompt as visible text in a marked cell (the photo is the cell); it is in the name', () => {
    const cell = linkNamed(html, 'Something red, marked')!
    const hidden = tags(cell.inner, 'span').filter((s) => /srOnly|sr-only|visually/i.test(attr(s.attrs, 'class') ?? ''))
    const visible = flat(cell.inner.replace(/<span\b[^>]*(?:srOnly|sr-only|visually)[^>]*>[\s\S]*?<\/span>/gi, ''))
    expect(attr(cell.attrs, 'aria-label') !== undefined || hidden.length > 0).toBe(true)
    expect(visible).not.toContain('Something red')
  })
  it('the cells still in play stay post links', () => {
    expect(linkNamed(html, 'Window light, post a shot')?.href).toBe(postHref(1))
    expect(links(html)).toHaveLength(9)
  })
  it('a thumb that did not sign draws no photo, and the cell is still the marked link', () => {
    const unsigned = own({ shots: marks([0]), thumbs: new Map([[sid(1), null]]) })
    const cell = linkNamed(unsigned, 'Something red, marked')!
    expect(cell.href).toBe(shotHref(1))
    expect(imgs(cell.inner)).toEqual([])
  })
  it('the summary counts the marks', () => {
    expect(plain(html)).toContain('2 of 9 marked')
  })
})

describe("BingoGrid own: one member's marks are not another's", () => {
  it('Ben\'s Shot in "Something red" leaves Anna\'s cell a post link, with no "marked" link on her card', () => {
    const html = own({ shots: marks([0], BEN), thumbs: thumbsFor(1) })
    expect(linkNamed(html, 'Something red, post a shot')?.href).toBe(postHref(0))
    expect(linkNamed(html, /, marked$/)).toBeUndefined()
    expect(imgs(html)).toEqual([])
    expect(plain(html)).toContain('0 of 9 marked')
    expect(plain(html)).not.toMatch(/Line!|Full card/)
  })
  it('Ben\'s full row is no line on Anna\'s card', () => {
    const html = own({ shots: marks([3, 4, 5], BEN) })
    expect(plain(html)).not.toContain('Line!')
  })
})

describe('BingoGrid own: Line! and Full card', () => {
  it('a line: the headline "Line!" and the summary names it', () => {
    const html = own({ shots: marks([3, 4, 5]), thumbs: thumbsFor(3) })
    expect(plain(html)).toContain('Line!')
    expect(plain(html)).toMatch(/3 of 9 marked · Row 2/)
    expect(plain(html)).not.toContain('Full card')
  })
  it('two lines are both named in the summary', () => {
    expect(plain(own({ shots: marks([0, 1, 2, 5, 8]) }))).toContain('5 of 9 marked · Row 1 · Column 3')
  })
  it('the full card: "Full card", "9 of 9 marked" and the full help line; every cell a photo link, none a post link', () => {
    const html = own({ shots: marks([0, 1, 2, 3, 4, 5, 6, 7, 8]), thumbs: thumbsFor(9) })
    expect(plain(html)).toContain('Full card')
    expect(plain(html)).toContain('9 of 9 marked')
    expect(plain(html)).toContain('Every prompt is marked. Your shots are on the board wall.')
    expect(plain(html)).not.toContain('Tap a prompt to post a shot')
    expect(links(html).every((l) => l.name.endsWith(', marked'))).toBe(true)
    expect(imgs(html)).toHaveLength(9)
  })
  it('the headline is a paragraph, not a heading (the card section has a single h2)', () => {
    const html = own({ shots: marks([3, 4, 5]) })
    expect(tags(html, 'h2')).toHaveLength(1)
    expect(tags(html, 'p').some((p) => plain(p.inner) === 'Line!')).toBe(true)
  })
  it('nothing is marked as a line by an outline: the lines are named in words only (no extra links or items)', () => {
    expect(lis(own({ shots: marks([3, 4, 5]) }))).toHaveLength(9)
  })
})

describe('BingoGrid own: a closed Board', () => {
  let html = ''
  beforeEach(() => {
    html = own({ closed: true, shots: marks([0]), thumbs: thumbsFor(1) })
  })
  it('has no post link: empty cells are plain list items named "<Prompt>, not marked"', () => {
    expect(links(html).filter((l) => /, post a shot$/.test(l.name))).toEqual([])
    expect(links(html).map((l) => l.name)).toEqual(['Something red, marked'])
    const item = lis(html)[1]!
    expect(links(item.inner)).toHaveLength(0)
    expect(flat(item.inner)).toContain('Window light, not marked')
  })
  it('marked cells still open their Shot', () => {
    expect(linkNamed(html, 'Something red, marked')?.href).toBe(shotHref(1))
  })
  it('says the card stays as it is, and drops the how-to-post help', () => {
    expect(plain(html)).toContain('The board is closed, so your card stays as it is.')
    expect(plain(html)).not.toContain('Tap a prompt')
  })
  it('keeps the card\'s list and its 9 items, and the earned summary', () => {
    expect(lis(html)).toHaveLength(9)
    expect(plain(html)).toContain('1 of 9 marked')
  })
})

describe('BingoGrid own: the marks could not be read', () => {
  let html = ''
  beforeEach(() => {
    html = own({}, { marksFailed: true })
  })
  it('shows "Couldn\'t load your marks." with a Try again link back to the card', () => {
    expect(plain(html)).toContain("Couldn't load your marks.")
    expect(linkNamed(html, 'Try again')?.href).toBe(`/boards/${BOARD}#card`)
  })
  it('still draws every prompt, each a post link, and shows no headline or summary', () => {
    expect(lis(html)).toHaveLength(9)
    expect(links(cellList(html)!.inner).map((l) => l.name)).toEqual(TEXTS.map((t) => `${t}, post a shot`))
    expect(plain(html)).not.toMatch(/of 9 marked|Line!|Full card/)
  })
  it('on a closed Board the prompts are text, not links, and the alert is still shown', () => {
    const closed = own({ closed: true }, { marksFailed: true })
    expect(links(cellList(closed)!.inner)).toEqual([])
    expect(plain(closed)).toContain("Couldn't load your marks.")
  })
  it('is absent when the marks loaded', () => {
    expect(plain(own())).not.toContain("Couldn't load your marks.")
    expect(linkNamed(own(), 'Try again')).toBeUndefined()
  })
})

describe('BingoGrid own: Prompt text is text, never HTML', () => {
  const hostile = '<img src=x onerror=alert(1)>'
  it('escapes a hostile Prompt in the cell and in its name', () => {
    const cells = CELLS.map((c) => (c.position === 0 ? { ...c, text: hostile } : c))
    const html = own({ cells })
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(linkNamed(html, `${hostile}, post a shot`)).toBeDefined()
  })
  it('escapes it in a marked cell\'s name, and in a small card', () => {
    const cells = CELLS.map((c) => (c.position === 0 ? { ...c, text: hostile } : c))
    expect(own({ cells, shots: marks([0]) })).not.toContain('<img src=x')
    expect(small({ cells, memberId: BEN, shots: marks([0], BEN) })).not.toContain('<img src=x')
  })
})

describe('BingoGrid small: the read-only card on the wall', () => {
  let html = ''
  beforeEach(() => {
    html = small({ memberId: BEN, shots: marks([0, 1], BEN), thumbs: thumbsFor(2) }, "Ben's card")
  })
  it('is an ordered list named by the label, with one item per prompt', () => {
    const ol = tags(html, 'ol').find((o) => attr(o.attrs, 'aria-label') === "Ben's card")
    expect(ol).toBeDefined()
    expect(tags(ol!.inner, 'li')).toHaveLength(9)
  })
  it('has no link, no button, no heading and no live region: a picture of progress, not a control', () => {
    expect(links(html)).toEqual([])
    expect(tags(html, 'button')).toEqual([])
    for (const h of ['h1', 'h2', 'h3']) expect(tags(html, h)).toEqual([])
    expect(html).not.toContain('role="status"')
  })
  it('each item carries its state in text: "<Prompt>, marked" or "<Prompt>, not marked"', () => {
    const ol = tags(html, 'ol')[0]!
    expect(tags(ol.inner, 'li').map((li) => flat(li.inner))).toEqual([
      'Something red, marked', 'Window light, marked', ...TEXTS.slice(2).map((t) => `${t}, not marked`),
    ])
  })
  it('a marked item shows the photo, decorative (alt=""); empty items show none', () => {
    expect(imgs(html)).toEqual([{ src: 'https://r2.test/t1', alt: '' }, { src: 'https://r2.test/t2', alt: '' }])
  })
  it('names a 5 x 5 card with 25 items too', () => {
    const h5 = small({ size: 5, cells: CELLS_5, memberId: BEN }, "Ben's card")
    expect(tags(tags(h5, 'ol')[0]!.inner, 'li')).toHaveLength(25)
  })
  it('does not show the viewer\'s help line or Try again, whoever the member is', () => {
    expect(plain(html)).not.toContain('Tap a prompt')
    expect(plain(html)).not.toContain('Try again')
  })
  it('an Anna card on the wall is named by the label it is given ("Your card on the wall")', () => {
    const mine = small({}, 'Your card on the wall')
    expect(attr(tags(mine, 'ol')[0]!.attrs, 'aria-label')).toBe('Your card on the wall')
  })
})

