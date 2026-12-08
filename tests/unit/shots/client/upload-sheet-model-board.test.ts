import { describe, expect, it } from 'vitest'
import * as model from '@/domains/shots/domain/upload-sheet-model'
import type { BoardDestination, Destination, SpinDestination } from '@/domains/shots/domain/upload-sheet-model'
import { BINGO_BOARD, BINGO_CELL, POST_CELL_SEARCH } from '../../../fixtures/bingo'

// B3 red-first (design spec B3-board-destination.md §2, §5, §7, §9; Blueprint 261016g_boards.md B3). A Board
// destination is keyed `board:<uuid>` in `slug`, so the select value, `chosenFor` and the manual-choice state work
// unchanged and never collide with `spin:<uuid>` or `course/stem`.
//
// The Board model is not exported yet, so the new API is reached through `model` and typed here (the S5 precedent:
// the cast goes away once the implementer exports the types). Pinned shapes:
//   BoardDestination = { kind: 'board'; slug: `board:${uuid}`; boardId; title /* Board name */; createdAt }
//   destinationFromPath(pathname, dests, search?: string)  search is the raw query string, e.g. '?post&board=<uuid>'
//   cellFromSearch(search: string): string | null          one valid uuid, lowercased; else null
//   boardOptions(boards): { slug; text }[]                 newest createdAt first; text is the Board name
//   linksFor(boardDest, [], cellId?): [{ boardId }] | [{ boardId, cellId }]
//   linkTitle({ boardId }, dests): Board name, or 'Board' when not listed
//
// Fixture ids (constant uuids; tests/db/board-shots-fixtures.ts creates its Boards at run time, so the two suites
// share the shapes `{ board_id }` / `{ board_id, board_cell_id }` <-> `{ boardId }` / `{ boardId, cellId }`, not ids):
//   BOARD_A 00000000-0000-4000-8000-0000000000b1   BOARD_B 00000000-0000-4000-8000-0000000000b2
//   BOARD_C 00000000-0000-4000-8000-0000000000b3   CELL    00000000-0000-4000-8000-0000000000c1
//   SPIN    00000000-0000-4000-8000-0000000000a1
const BOARD_A = '00000000-0000-4000-8000-0000000000b1'
const BOARD_B = '00000000-0000-4000-8000-0000000000b2'
const BOARD_C = '00000000-0000-4000-8000-0000000000b3'
const CELL = '00000000-0000-4000-8000-0000000000c1'
const SPIN = '00000000-0000-4000-8000-0000000000a1'

const m = model

const board = (id: string, title: string, createdAt: string): BoardDestination => ({ kind: 'board', slug: `board:${id}`, boardId: id, title, createdAt })
const boardA = board(BOARD_A, 'Saturday walk', '2026-10-10T09:00:00Z')
const boardB = board(BOARD_B, 'Doors club', '2026-10-15T09:00:00Z')
const spin: SpinDestination = { kind: 'spin', slug: `spin:${SPIN}`, spinId: SPIN, title: 'Something red', twist: null, spunAt: '2026-10-16T09:00:00Z', timerEndsAt: null }
const capstone: Destination = { slug: 'c1/cap', title: 'Capstone', courseTitle: 'Course c1', kind: 'capstone', covers: [{ slug: 'c1/a', title: 'Lesson a' }] }
const drill: Destination = { slug: 'c1/drill-a', title: 'Drill A', courseTitle: 'Course c1', kind: 'drill', covers: [] }
const dests = [boardA, boardB, spin, capstone, drill]

describe('destinationFromPath: /boards/<uuid>', () => {
  it('selects board:<uuid> on the path of an open Board in the list', () => {
    expect(m.destinationFromPath(`/boards/${BOARD_A}`, dests)).toBe(`board:${BOARD_A}`)
  })
  it.each([
    ['a Board that is not in the list (closed, left, removed or unknown)', `/boards/${BOARD_C}`],
    ['a path id that is not a uuid', '/boards/not-a-uuid'],
    ['/boards with no id', '/boards'],
    ['a trailing segment', `/boards/${BOARD_A}/members`],
    ['a uuid with trailing text', `/boards/${BOARD_A}x`],
  ])('selects nothing for %s', (_n, path) => {
    expect(m.destinationFromPath(path, dests)).toBeNull()
  })
  it('selects nothing for a listed Board when the list has no Boards (the layout read failed)', () => {
    expect(m.destinationFromPath(`/boards/${BOARD_A}`, [spin, capstone])).toBeNull()
  })
  it('still resolves spin and assignment paths with Boards in the list (guard)', () => {
    expect(m.destinationFromPath(`/spin/${SPIN}`, dests)).toBe(`spin:${SPIN}`)
    expect(m.destinationFromPath('/learn/c1/assignments/cap', dests)).toBe('c1/cap')
  })
})

describe('destinationFromPath: ?post&board=<uuid>&cell=<uuid>', () => {
  it('selects the query Board anywhere, e.g. on a Learn page', () => {
    expect(m.destinationFromPath('/learn', dests, `?post&board=${BOARD_B}`)).toBe(`board:${BOARD_B}`)
  })
  it('the query Board wins over a different path Board', () => {
    expect(m.destinationFromPath(`/boards/${BOARD_A}`, dests, `?post&board=${BOARD_B}`)).toBe(`board:${BOARD_B}`)
  })
  it('selects the query Board with a valid cell too', () => {
    expect(m.destinationFromPath('/shots', dests, `?post&board=${BOARD_A}&cell=${CELL}`)).toBe(`board:${BOARD_A}`)
  })
  it.each([
    ['a Board not in the open list', `?post&board=${BOARD_C}`],
    ['a non-uuid board', '?post&board=not-a-uuid'],
    ['an empty board', '?post&board='],
    ['a cell with no board', `?post&cell=${CELL}`],
    ['two board values', `?post&board=${BOARD_A}&board=${BOARD_B}`],
  ])('selects nothing for %s', (_n, search) => {
    expect(m.destinationFromPath('/shots', dests, search)).toBeNull()
  })
  it('falls back to the path when the query Board is not offered (a closed Board is not hinted at)', () => {
    expect(m.destinationFromPath(`/boards/${BOARD_A}`, dests, `?post&board=${BOARD_C}`)).toBe(`board:${BOARD_A}`)
  })
  it('accepts an upper-case query uuid for a listed Board', () => {
    expect(m.destinationFromPath('/shots', dests, `?post&board=${BOARD_A.toUpperCase()}`)).toBe(`board:${BOARD_A}`)
  })
  it('chosenFor keeps a manual choice on its own path and otherwise defers to the path Board', () => {
    expect(m.chosenFor(`/boards/${BOARD_A}`, null, dests)).toBe(`board:${BOARD_A}`)
    expect(m.chosenFor(`/boards/${BOARD_A}`, { slug: 'c1/cap', pathname: `/boards/${BOARD_A}` }, dests)).toBe('c1/cap')
    expect(m.chosenFor(`/boards/${BOARD_A}`, { slug: `board:${BOARD_C}`, pathname: `/boards/${BOARD_A}` }, dests)).toBe(`board:${BOARD_A}`)
  })
})

describe('cellFromSearch', () => {
  it('returns the one valid uuid', () => {
    expect(m.cellFromSearch(`?post&board=${BOARD_A}&cell=${CELL}`)).toBe(CELL)
  })
  it('lowercases it', () => {
    expect(m.cellFromSearch(`?cell=${CELL.toUpperCase()}`)).toBe(CELL)
  })
  it.each([
    ['no cell', `?post&board=${BOARD_A}`],
    ['an empty cell', '?cell='],
    ['two cells', `?cell=${CELL}&cell=${BOARD_B}`],
    ['not-a-uuid', '?cell=not-a-uuid'],
    ['a uuid with trailing text', `?cell=${CELL}x`],
    ['an empty search', ''],
  ])('returns null for %s', (_n, search) => {
    expect(m.cellFromSearch(search)).toBeNull()
  })
})

describe('boardOptions (the Boards group of the sheet)', () => {
  it('lists the Board name as option text, newest first, whatever order they arrive in', () => {
    const c = board(BOARD_C, 'Night shoot', '2026-10-16T09:00:00Z')
    expect(m.boardOptions([boardA, c, boardB])).toEqual([
      { slug: `board:${BOARD_C}`, text: 'Night shoot' },
      { slug: `board:${BOARD_B}`, text: 'Doors club' },
      { slug: `board:${BOARD_A}`, text: 'Saturday walk' },
    ])
  })
  it('adds no end date, member count or template to the option text', () => {
    expect(m.boardOptions([boardA])[0]?.text).toBe('Saturday walk')
  })
  it('returns no options for no Boards, and does not mutate its input', () => {
    expect(m.boardOptions([])).toEqual([])
    const input = [boardA, boardB]
    m.boardOptions(input)
    expect(input.map((b) => b.boardId)).toEqual([BOARD_A, BOARD_B])
  })
})

describe('linksFor a Board', () => {
  it('is [{ boardId }] with no techniques key', () => {
    const links = m.linksFor(boardA, [])
    expect(links).toEqual([{ boardId: BOARD_A }])
    expect(Object.keys(links[0] ?? {})).toEqual(['boardId'])
  })
  it('is [{ boardId, cellId }] when a cell applies', () => {
    expect(m.linksFor(boardA, [], CELL)).toEqual([{ boardId: BOARD_A, cellId: CELL }])
  })
  it('ignores a null cell and picked Techniques (a Board has none)', () => {
    expect(m.linksFor(boardA, ['c1/a'], null)).toEqual([{ boardId: BOARD_A }])
  })
  it('leaves assignment and spin links as they were (guard)', () => {
    expect(m.linksFor(spin, [])).toEqual([{ spinId: SPIN }])
    expect(m.linksFor(capstone, ['c1/a', 'c1/zzz'])).toEqual([{ assignmentSlug: 'c1/cap', techniques: ['c1/a'] }])
  })
})

describe('Board destination: Technique chips and share (G10)', () => {
  it('has no Technique chips', () => {
    expect(m.techniqueChips(boardA)).toEqual([])
  })
  it('the share switch starts off for a Board even with the Me setting on', () => {
    expect(m.sheetShareDefault(true, boardA)).toBe(false)
    expect(m.sheetShareValue(null, true, boardA)).toBe(false)
  })
  it('an explicit choice still wins on a Board', () => {
    expect(m.sheetShareValue(true, true, boardA)).toBe(true)
    expect(m.sheetShareValue(false, true, boardA)).toBe(false)
  })
  it('an assignment still follows the Me setting (guard)', () => {
    expect(m.sheetShareDefault(true, drill)).toBe(true)
  })
})

describe('destinationPlaceholder with Boards', () => {
  it('Boards only (with assignments): "Choose a board or assignment"', () => {
    expect(m.destinationPlaceholder([boardA, drill])).toBe('Choose a board or assignment')
  })
  it('Boards and spins: "Choose a board, spin or assignment"', () => {
    expect(m.destinationPlaceholder([boardA, spin, drill])).toBe('Choose a board, spin or assignment')
  })
  it('spins only and neither are unchanged (guard)', () => {
    expect(m.destinationPlaceholder([spin, drill])).toBe('Choose a spin or assignment')
    expect(m.destinationPlaceholder([drill])).toBe('Choose an assignment')
  })
})

describe('linkTitle and postedRows for a Board link', () => {
  it('is the Board name when listed', () => {
    expect(m.linkTitle({ boardId: BOARD_A }, dests)).toBe('Saturday walk')
    expect(m.linkTitle({ boardId: BOARD_A, cellId: CELL }, dests)).toBe('Saturday walk')
  })
  it('is "Board" when the Board is no longer listed (closed, left or removed while queued)', () => {
    expect(m.linkTitle({ boardId: BOARD_C }, dests)).toBe('Board')
  })
  it('does not confuse a Board id with a spin of the same id', () => {
    expect(m.linkTitle({ boardId: SPIN }, [spin])).toBe('Board')
  })
  it('titles a Posted row from the Board link', () => {
    const rows = m.postedRows([{ id: 'a', shotId: 'S1', links: [{ boardId: BOARD_A }] }, { id: 'b', links: [{ boardId: BOARD_C }] }], () => 'blob:x', dests)
    expect(rows.map((r) => r.title)).toEqual(['Saturday walk', 'Board'])
  })
})

describe('UPLOAD_COPY Board strings (spec §5, verbatim)', () => {
  it.each([
    ['boards', 'Boards'],
    ['destinationPlaceholderBoards', 'Choose a board or assignment'],
    ['destinationPlaceholderBoardsSpins', 'Choose a board, spin or assignment'],
    ['boardMembers', 'Board members see this shot.'],
    ['boardFallbackTitle', 'Board'],
    ['boardClosedSaved', 'Board closed — saved to My shots'],
  ])('%s is %j', (key, text) => {
    const copy: Record<string, unknown> = m.UPLOAD_COPY
    expect(copy[key]).toBe(text)
  })
  it('the G9 string uses an em dash and no full stop', () => {
    expect(m.UPLOAD_COPY.boardClosedSaved).toMatch(/closed — saved/)
    expect(m.UPLOAD_COPY.boardClosedSaved.endsWith('.')).toBe(false)
  })
})

// B7 contract (design spec B7-bingo.md §7, §9; Blueprint 261016g B7 "Testing requirements"): the cell id carried by `?post&board&cell`
// is produced by challenges' postCellHref and parsed here. The literal POST_CELL_SEARCH (tests/fixtures/bingo.ts) is the same one
// bingo-grid-model.test.ts pins postCellHref against, so both sides agree on one string. The shots side below is characterisation
// (cellFromSearch and destinationFromPath exist since B3); the round trip through postCellHref is red until challenges builds it.
describe('contract with challenges: the search a Bingo cell links to', () => {
  const bingoBoard = board(BINGO_BOARD, 'Sunday walk', '2026-10-15T09:00:00Z')
  const list = [bingoBoard, boardA, spin]
  it('cellFromSearch returns the cell', () => {
    expect(m.cellFromSearch(POST_CELL_SEARCH)).toBe(BINGO_CELL)
  })
  it('destinationFromPath selects the Board from that search, on the Board page and on any other page', () => {
    expect(m.destinationFromPath(`/boards/${BINGO_BOARD}`, list, POST_CELL_SEARCH)).toBe(`board:${BINGO_BOARD}`)
    expect(m.destinationFromPath('/learn', list, POST_CELL_SEARCH)).toBe(`board:${BINGO_BOARD}`)
  })
  it('selects no Board when the search names one that is not in the list (closed, left or removed)', () => {
    expect(m.destinationFromPath('/learn', [boardA, spin], POST_CELL_SEARCH)).toBeNull()
  })
  it('links the Shot to that Board and that cell', () => {
    expect(m.linksFor(bingoBoard, [], m.cellFromSearch(POST_CELL_SEARCH))).toEqual([{ boardId: BINGO_BOARD, cellId: BINGO_CELL }])
  })
  it('postCellHref (challenges) builds exactly that search, and the sheet reads the same board and cell back from it', async () => {
    const { postCellHref } = await import('@/domains/challenges/domain/bingo-grid-model')
    const href = postCellHref(BINGO_BOARD, BINGO_CELL)
    expect(href).toBe(POST_CELL_SEARCH)
    expect(m.cellFromSearch(href)).toBe(BINGO_CELL)
    expect(m.destinationFromPath('/learn', list, href)).toBe(`board:${BINGO_BOARD}`)
  })
})
