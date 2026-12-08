import { beforeEach, describe, expect, it } from 'vitest'
import type { BingoLine } from '@/domains/challenges/domain/bingo'
import {
  announcement, BINGO_COPY, bingoCard, bingoGroupLine, cardShotHref, lineNames, postCellHref, type BingoCardInput,
} from '@/domains/challenges/domain/bingo-grid-model'
import { BINGO_BOARD, BINGO_CELL, BINGO_SHOT, CARD_SHOT_HREF, POST_CELL_SEARCH } from '../../fixtures/bingo'
import { ANNA, BEN, BOARD, CELLS, CELLS_5, cid, postHref, shotHref, sid, TEXTS } from './bingo-support'

// Red first (B7): challenges/domain/bingo-grid-model.ts is a stub that throws and BINGO_COPY is empty. Pinned: design spec
// B7-bingo.md §5 (copy), §7 (model API), §9 (test hooks). `thumbs` is a Map (Shot id to signed URL or null). Assumptions the
// spec leaves open, pinned here so the implementer can see them: a closed Board wins over a full card for the help line; a
// small card (another member's) has no `href` on any cell, marked or not (spec §9 "every href null").

const input = (over: Partial<BingoCardInput> = {}): BingoCardInput => ({
  boardId: BOARD, size: 3, cells: CELLS, shots: [], memberId: ANNA, viewerId: ANNA, closed: false, thumbs: new Map(), ...over,
})
const card = (over: Partial<BingoCardInput> = {}) => bingoCard(input(over))
/** Anna's Shots 1..n each linked to the given cell position, in posting order. */
const marks = (positions: number[], owner = ANNA, first = 1) => positions.map((p, i) => ({ id: sid(first + i), ownerId: owner, cellId: cid(p) }))
const names = (c: ReturnType<typeof card>) => c.cells.map((x) => x.name)

describe('postCellHref and cardShotHref: the literal contract with shots', () => {
  it('postCellHref is ?post&board=<id>&cell=<id> (parsed by the upload sheet: see upload-sheet-model-board.test.ts)', () => {
    expect(postCellHref(BINGO_BOARD, BINGO_CELL)).toBe(POST_CELL_SEARCH)
  })
  it('cardShotHref is /shots/<id>?from=board:<board>:card (parsed by the lightbox: see lightbox-model.test.ts)', () => {
    expect(cardShotHref(BINGO_BOARD, BINGO_SHOT)).toBe(CARD_SHOT_HREF)
  })
  it('the two differ for different ids: the board and the cell are not swapped', () => {
    expect(postCellHref(BINGO_CELL, BINGO_BOARD)).not.toBe(POST_CELL_SEARCH)
  })
})

describe('lineNames', () => {
  it('is empty for no lines', () => {
    expect(lineNames([])).toBe('')
  })
  it('numbers rows and columns from 1', () => {
    expect(lineNames([{ kind: 'row', index: 0 }])).toBe('Row 1')
    expect(lineNames([{ kind: 'column', index: 2 }])).toBe('Column 3')
    expect(lineNames([{ kind: 'row', index: 4 }])).toBe('Row 5')
  })
  it('names the two diagonals by where they start', () => {
    expect(lineNames([{ kind: 'diagonal', index: 0 }])).toBe('Diagonal from top left')
    expect(lineNames([{ kind: 'diagonal', index: 1 }])).toBe('Diagonal from top right')
  })
  it('joins with " · " in the order rows, columns, diagonals, whatever order it was given', () => {
    const scrambled: BingoLine[] = [
      { kind: 'diagonal', index: 1 }, { kind: 'column', index: 2 }, { kind: 'row', index: 1 }, { kind: 'diagonal', index: 0 }, { kind: 'row', index: 0 },
    ]
    expect(lineNames(scrambled)).toBe('Row 1 · Row 2 · Column 3 · Diagonal from top left · Diagonal from top right')
  })
})

describe('bingoCard: the empty card of the viewer', () => {
  let c: ReturnType<typeof card>
  beforeEach(() => {
    c = card()
  })
  it('has one cell per position, in position order, with its row and column', () => {
    expect(c.cells).toHaveLength(9)
    expect(c.cells.map((x) => x.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(c.cells.map((x) => [x.row, x.column])).toEqual([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]])
    expect(c.cells.map((x) => x.text)).toEqual(TEXTS)
    expect(c.cells.map((x) => x.id)).toEqual(CELLS.map((x) => x.id))
  })
  it('puts the cells in position order even when they arrive scrambled', () => {
    expect(card({ cells: [...CELLS].reverse() }).cells.map((x) => x.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
  })
  it('marks nothing: every cell is empty with no Shot and no thumb', () => {
    expect(c.cells.every((x) => x.state === 'empty' && x.shotId === null && x.thumbUrl === null)).toBe(true)
    expect([c.marked, c.total, c.lines, c.fullCard, c.headline]).toEqual([0, 9, [], false, null])
  })
  it('links every empty cell to the upload sheet for that cell, and names it "<Prompt>, post a shot"', () => {
    expect(c.cells.map((x) => x.href)).toEqual(CELLS.map((x) => postHref(x.position)))
    expect(names(c)).toEqual(TEXTS.map((t) => `${t}, post a shot`))
  })
  it('reads "0 of 9 marked" and is named "Your card, 3 by 3"', () => {
    expect(c.summary).toBe('0 of 9 marked')
    expect(c.label).toBe('Your card, 3 by 3')
  })
})

describe('bingoCard: marks come from the member\'s own links only', () => {
  it('a Shot of mine in a cell marks it: its Shot id, thumb, lightbox link and name', () => {
    const c = card({ shots: marks([0]), thumbs: new Map([[sid(1), 'https://r2.test/t1']]) })
    expect(c.cells[0]).toMatchObject({ state: 'marked', shotId: sid(1), thumbUrl: 'https://r2.test/t1', href: shotHref(1), name: 'Something red, marked' })
    expect(c.cells[1]).toMatchObject({ state: 'empty', shotId: null, thumbUrl: null, href: postHref(1) })
    expect([c.marked, c.summary]).toEqual([1, '1 of 9 marked'])
  })
  it("PRD: another member's Shot in the same cell leaves it empty on my card, still linking to post", () => {
    const c = card({ shots: marks([0], BEN) })
    expect(c.cells[0]).toMatchObject({ state: 'empty', shotId: null, thumbUrl: null, href: postHref(0), name: 'Something red, post a shot' })
    expect([c.marked, c.summary]).toEqual([0, '0 of 9 marked'])
  })
  it('the same Shots mark Ben\'s card and not Anna\'s (one member\'s marks are not another\'s)', () => {
    const shots = marks([0, 1], BEN)
    expect(card({ shots, memberId: ANNA, viewerId: ANNA }).marked).toBe(0)
    expect(card({ shots, memberId: BEN, viewerId: BEN }).marked).toBe(2)
  })
  it('a Shot with no cell marks nothing', () => {
    const c = card({ shots: [{ id: sid(1), ownerId: ANNA, cellId: null }] })
    expect([c.marked, c.summary]).toEqual([0, '0 of 9 marked'])
  })
  it('a Shot linked to a cell that is not on the card marks nothing', () => {
    const c = card({ shots: [{ id: sid(1), ownerId: ANNA, cellId: cid(99) }] })
    expect(c.marked).toBe(0)
  })
  it('two Shots in one cell: the first posted is the cell\'s Shot, even when the later one has the smaller id', () => {
    const c = card({
      shots: [{ id: sid(9), ownerId: ANNA, cellId: cid(2) }, { id: sid(1), ownerId: ANNA, cellId: cid(2) }],
      thumbs: new Map([[sid(9), 'https://r2.test/first'], [sid(1), 'https://r2.test/second']]),
    })
    expect(c.cells[2]).toMatchObject({ shotId: sid(9), thumbUrl: 'https://r2.test/first', href: shotHref(9) })
    expect(c.marked).toBe(1)
  })
  it('a Shot whose thumb did not sign, or is not in the map, is still a mark with a null thumb', () => {
    const unsigned = card({ shots: marks([0]), thumbs: new Map([[sid(1), null]]) })
    expect(unsigned.cells[0]).toMatchObject({ state: 'marked', thumbUrl: null, href: shotHref(1) })
    expect(card({ shots: marks([0]) }).cells[0]).toMatchObject({ state: 'marked', thumbUrl: null })
  })
  it('does not mutate the cells or Shots it is given', () => {
    const shots = Object.freeze(marks([0, 4, 8]).map((s) => Object.freeze(s)))
    const cells = Object.freeze([...CELLS].reverse().map((x) => Object.freeze(x)))
    expect(() => card({ shots, cells })).not.toThrow()
  })
})

describe('bingoCard: lines and the full card (3 x 3)', () => {
  it.each([
    ['row 2', [3, 4, 5], 'Row 2'],
    ['row 1', [0, 1, 2], 'Row 1'],
    ['column 3', [2, 5, 8], 'Column 3'],
    ['column 1', [0, 3, 6], 'Column 1'],
    ['the diagonal from the top left', [0, 4, 8], 'Diagonal from top left'],
    ['the diagonal from the top right', [2, 4, 6], 'Diagonal from top right'],
  ])('%s: headline "Line!" and the summary names it', (_n, positions, name) => {
    const c = card({ shots: marks(positions) })
    expect(c.headline).toBe('Line!')
    expect(c.fullCard).toBe(false)
    expect(c.summary).toBe(`3 of 9 marked · ${name}`)
  })
  it('two in a row is not a line: no headline and the summary has no line name', () => {
    const c = card({ shots: marks([3, 4]) })
    expect([c.headline, c.lines, c.summary]).toEqual([null, [], '2 of 9 marked'])
  })
  it('marks that are not on one row, column or diagonal are not a line', () => {
    expect(card({ shots: marks([0, 1, 5]) }).headline).toBeNull()
    expect(card({ shots: marks([1, 4, 8]) }).headline).toBeNull()
  })
  it("a row made of another member's Shots is not a line on mine (but is on theirs)", () => {
    const shots = marks([3, 4, 5], BEN)
    expect(card({ shots, memberId: ANNA, viewerId: ANNA }).headline).toBeNull()
    expect(card({ shots, memberId: BEN, viewerId: ANNA }).headline).toBe('Line!')
  })
  it('names every line, rows then columns: "5 of 9 marked · Row 1 · Column 3"', () => {
    const c = card({ shots: marks([0, 1, 2, 5, 8]) })
    expect(c.summary).toBe('5 of 9 marked · Row 1 · Column 3')
    expect(c.lines).toEqual([{ kind: 'row', index: 0 }, { kind: 'column', index: 2 }])
  })
  it('all nine: headline "Full card", fullCard, "9 of 9 marked" with no line names', () => {
    const c = card({ shots: marks([0, 1, 2, 3, 4, 5, 6, 7, 8]) })
    expect([c.headline, c.fullCard, c.marked, c.summary]).toEqual(['Full card', true, 9, '9 of 9 marked'])
    expect(c.cells.every((x) => x.state === 'marked')).toBe(true)
  })
  it('eight of nine is "Line!", not "Full card", and lists the lines in order', () => {
    const c = card({ shots: marks([0, 1, 2, 3, 4, 5, 6, 7]) })
    expect([c.headline, c.fullCard]).toEqual(['Line!', false])
    expect(c.summary).toBe('8 of 9 marked · Row 1 · Row 2 · Column 1 · Column 2 · Diagonal from top right')
  })
})

describe('bingoCard: a 5 x 5 card', () => {
  const c5 = (over: Partial<BingoCardInput> = {}) => card({ size: 5, cells: CELLS_5, ...over })
  it('has 25 cells with rows and columns of 5, and is named "Your card, 5 by 5"', () => {
    const c = c5()
    expect(c.cells).toHaveLength(25)
    expect([c.total, c.label, c.summary]).toEqual([25, 'Your card, 5 by 5', '0 of 25 marked'])
    expect([c.cells[7]!.row, c.cells[7]!.column]).toEqual([1, 2])
    expect([c.cells[24]!.row, c.cells[24]!.column]).toEqual([4, 4])
  })
  it('a full diagonal is "Line!" named "Diagonal from top left"', () => {
    const c = c5({ shots: marks([0, 6, 12, 18, 24]) })
    expect([c.headline, c.summary]).toEqual(['Line!', '5 of 25 marked · Diagonal from top left'])
  })
  it('four in a row of five is not a line', () => {
    expect(c5({ shots: marks([0, 1, 2, 3]) }).headline).toBeNull()
  })
  it('three in a row is not a line on a 5 x 5 card', () => {
    expect(c5({ shots: marks([5, 6, 7]) }).headline).toBeNull()
  })
  it('all 25: "Full card", "25 of 25 marked"', () => {
    const c = c5({ shots: marks(Array.from({ length: 25 }, (_, i) => i)) })
    expect([c.headline, c.summary]).toEqual(['Full card', '25 of 25 marked'])
  })
})

describe('bingoCard: a closed Board', () => {
  it('empty cells are not links and are named "<Prompt>, not marked"; marked cells still open their Shot', () => {
    const c = card({ closed: true, shots: marks([0]) })
    expect(c.cells[0]).toMatchObject({ state: 'marked', href: shotHref(1), name: 'Something red, marked' })
    expect(c.cells[1]).toMatchObject({ state: 'empty', href: null, name: 'Window light, not marked' })
    expect(c.cells.slice(1).every((x) => x.href === null)).toBe(true)
  })
  it('keeps the headline and summary the member earned', () => {
    const c = card({ closed: true, shots: marks([3, 4, 5]) })
    expect([c.headline, c.summary]).toEqual(['Line!', '3 of 9 marked · Row 2'])
  })
})

describe('bingoCard: the help line (the viewer\'s own card only)', () => {
  it('open, 3 x 3: tells how to post and what a line is', () => {
    expect(card().help).toBe('Tap a prompt to post a shot for it. Mark 3 in a row, column or diagonal for a line. Only your shots mark your card.')
  })
  it('open, 5 x 5: the line length follows the card size', () => {
    expect(card({ size: 5, cells: CELLS_5 }).help).toBe('Tap a prompt to post a shot for it. Mark 5 in a row, column or diagonal for a line. Only your shots mark your card.')
  })
  it('open and full: says every prompt is marked', () => {
    expect(card({ shots: marks([0, 1, 2, 3, 4, 5, 6, 7, 8]) }).help).toBe('Every prompt is marked. Your shots are on the board wall.')
  })
  it('closed: says the card stays as it is, full or not', () => {
    expect(card({ closed: true }).help).toBe('The board is closed, so your card stays as it is.')
    expect(card({ closed: true, shots: marks([0, 1, 2, 3, 4, 5, 6, 7, 8]) }).help).toBe('The board is closed, so your card stays as it is.')
  })
  it('another member\'s card has no help line', () => {
    expect(card({ memberId: BEN, viewerId: ANNA }).help).toBeFalsy()
    expect(card({ memberId: BEN, viewerId: ANNA, closed: true }).help).toBeFalsy()
  })
})

describe("bingoCard: another member's card (the small card on the wall)", () => {
  const ben = (over: Partial<BingoCardInput> = {}) => card({ memberId: BEN, viewerId: ANNA, ...over })
  it('has no link on any cell, marked or empty, open or closed', () => {
    for (const closed of [false, true]) {
      const c = ben({ closed, shots: marks([0, 1], BEN) })
      expect(c.cells.map((x) => x.href)).toEqual(Array(9).fill(null))
    }
  })
  it('names cells "<Prompt>, marked" and "<Prompt>, not marked", never "post a shot"', () => {
    const c = ben({ shots: marks([0, 1], BEN) })
    expect(c.cells.slice(0, 2).map((x) => x.name)).toEqual(['Something red, marked', 'Window light, marked'])
    expect(names(c).slice(2)).toEqual(TEXTS.slice(2).map((t) => `${t}, not marked`))
    expect(names(c).join(' ')).not.toContain('post a shot')
  })
  it('is built from that member\'s Shots: the viewer\'s own Shots do not mark it', () => {
    const c = ben({ shots: marks([0, 1, 2], ANNA) })
    expect(c.marked).toBe(0)
  })
  it('earns its own headline and summary', () => {
    const c = ben({ shots: marks([3, 4, 5], BEN) })
    expect([c.headline, c.summary]).toEqual(['Line!', '3 of 9 marked · Row 2'])
  })
})

describe('bingoGroupLine (under each member on the wall)', () => {
  const ben = (positions: number[], size: 3 | 5 = 3) =>
    card({ memberId: BEN, viewerId: ANNA, size, cells: size === 3 ? CELLS : CELLS_5, shots: marks(positions, BEN) })
  it('is "k of n marked" with no line', () => {
    expect(bingoGroupLine(ben([0, 1, 5, 7]))).toBe('4 of 9 marked')
    expect(bingoGroupLine(ben([]))).toBe('0 of 9 marked')
  })
  it('adds "Line!" with a line, without naming it', () => {
    expect(bingoGroupLine(ben([3, 4, 5, 0]))).toBe('4 of 9 marked · Line!')
    expect(bingoGroupLine(ben([0, 1, 2, 3, 4, 5, 6, 7]))).toBe('8 of 9 marked · Line!')
  })
  it('says "Full card" at n of n', () => {
    expect(bingoGroupLine(ben([0, 1, 2, 3, 4, 5, 6, 7, 8]))).toBe('9 of 9 marked · Full card')
  })
  it('counts against 25 on a 5 x 5 card', () => {
    expect(bingoGroupLine(ben([0, 6, 12], 5))).toBe('3 of 25 marked')
    expect(bingoGroupLine(ben([0, 6, 12, 18, 24], 5))).toBe('5 of 25 marked · Line!')
  })
})

describe('announcement (the live region after a refresh)', () => {
  const at = (positions: number[]) => card({ shots: marks(positions) })
  it('says nothing on the first render (no previous card)', () => {
    expect(announcement(null, at([0, 1]))).toBeNull()
  })
  it('says nothing when no mark was added', () => {
    expect(announcement(at([0, 1]), at([0, 1]))).toBeNull()
    expect(announcement(at([]), at([]))).toBeNull()
  })
  it('says nothing when a mark went away (a deleted Shot)', () => {
    expect(announcement(at([0, 1]), at([0]))).toBeNull()
  })
  it('a new mark: "<Prompt>, marked."', () => {
    expect(announcement(at([]), at([0]))).toBe('Something red, marked.')
    expect(announcement(at([0]), at([0, 7]))).toBe('Two circles, marked.')
  })
  it('a new mark that completes a line: "<Prompt>, marked. Line! <lines>."', () => {
    expect(announcement(at([1, 2]), at([0, 1, 2]))).toBe('Something red, marked. Line! Row 1.')
    expect(announcement(at([3, 4]), at([3, 4, 5]))).toBe('A reflection, marked. Line! Row 2.')
  })
  it('a new mark that fills the card: "<Prompt>, marked. Full card."', () => {
    expect(announcement(at([0, 1, 2, 3, 4, 5, 6, 7]), at([0, 1, 2, 3, 4, 5, 6, 7, 8]))).toBe('Something old, marked. Full card.')
  })
  it('a new mark next to an old line that completes no new line is only "marked"', () => {
    expect(announcement(at([0, 1, 2]), at([0, 1, 2, 4]))).toBe('Something small, marked.')
  })
})

describe('BINGO_COPY and the form copy hold the static strings of spec §5', () => {
  const leaves = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(leaves) : typeof v === 'object' && v !== null ? Object.values(v).flatMap(leaves) : []
  it('BINGO_COPY has the card strings', () => {
    const have = new Set(leaves(BINGO_COPY))
    expect(
      [
        'Your card', 'Line!', 'Full card', 'Every prompt is marked. Your shots are on the board wall.',
        'The board is closed, so your card stays as it is.', "Couldn't load your marks.",
      ].filter((s) => !have.has(s)),
    ).toEqual([])
  })
  it('uses no emoji', () => {
    expect(leaves(BINGO_COPY).length).toBeGreaterThan(0)
    for (const s of leaves(BINGO_COPY)) expect(s).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})
