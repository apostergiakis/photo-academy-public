import { describe, expect, it } from 'vitest'
import { bingoProgress, type BingoCell, type BingoLink } from '@/domains/challenges/domain/bingo'

// Red first: challenges/domain/bingo.ts does not exist yet.
const grid = (size: 3 | 5): BingoCell[] => Array.from({ length: size * size }, (_, p) => ({ id: `cell-${p}`, position: p }))
const mark = (positions: number[], ownerId = 'me'): BingoLink[] => positions.map((p) => ({ ownerId, boardCellId: `cell-${p}` }))
const progress = (size: 3 | 5, positions: number[]) => bingoProgress(grid(size), mark(positions), 'me', size)

describe.each([3, 5] as const)('bingoProgress on a %i x %i card', (size) => {
  const at = (r: number, c: number) => r * size + c
  const range = Array.from({ length: size }, (_, i) => i)

  it('has no marks, lines or full card for no links', () => {
    expect(progress(size, [])).toEqual({ marked: [], lines: [], fullCard: false })
  })

  it.each(range)('detects row %i', (r) => {
    const marks = range.map((c) => at(r, c))
    expect(progress(size, marks)).toEqual({ marked: marks, lines: [{ kind: 'row', index: r }], fullCard: false })
  })

  it.each(range)('detects column %i', (c) => {
    const marks = range.map((r) => at(r, c))
    expect(progress(size, marks)).toEqual({ marked: marks, lines: [{ kind: 'column', index: c }], fullCard: false })
  })

  it('detects the top-left to bottom-right diagonal as diagonal 0', () => {
    const marks = range.map((i) => at(i, i))
    expect(progress(size, marks).lines).toEqual([{ kind: 'diagonal', index: 0 }])
  })

  it('detects the top-right to bottom-left diagonal as diagonal 1', () => {
    const marks = range.map((i) => at(i, size - 1 - i))
    expect(progress(size, marks).lines).toEqual([{ kind: 'diagonal', index: 1 }])
  })

  it('does not report a line for a partial row, column or diagonal', () => {
    const partial = range.slice(1).map((c) => at(0, c)) // row 0 minus first cell
    expect(progress(size, partial).lines).toEqual([])
    expect(progress(size, partial).fullCard).toBe(false)
  })

  it('reports every line and the full card when all cells are marked, rows then columns then diagonals', () => {
    const all = Array.from({ length: size * size }, (_, p) => p)
    const result = progress(size, all)
    expect(result.fullCard).toBe(true)
    expect(result.marked).toEqual(all)
    expect(result.lines).toEqual([
      ...range.map((index) => ({ kind: 'row', index })),
      ...range.map((index) => ({ kind: 'column', index })),
      { kind: 'diagonal', index: 0 },
      { kind: 'diagonal', index: 1 },
    ])
  })

  it("never marks cells from another member's links", () => {
    const theirs = mark(Array.from({ length: size * size }, (_, p) => p), 'them')
    expect(bingoProgress(grid(size), theirs, 'me', size)).toEqual({ marked: [], lines: [], fullCard: false })
  })

  it('counts only my links when both members have links', () => {
    const links = [...mark([0], 'me'), ...mark(range.map((c) => at(0, c)), 'them')]
    expect(bingoProgress(grid(size), links, 'me', size)).toEqual({ marked: [0], lines: [], fullCard: false })
  })

  it('ignores null boardCellId and unknown cell ids', () => {
    const links: BingoLink[] = [
      { ownerId: 'me', boardCellId: null },
      { ownerId: 'me', boardCellId: 'cell-from-another-board' },
      ...mark([1]),
    ]
    expect(bingoProgress(grid(size), links, 'me', size)).toEqual({ marked: [1], lines: [], fullCard: false })
  })

  it('counts several links to one cell once', () => {
    const result = progress(size, [2, 2, 2])
    expect(result.marked).toEqual([2])
  })

  it('returns marked positions sorted whatever the link order', () => {
    expect(progress(size, [4, 1, 3]).marked).toEqual([1, 3, 4])
  })
})
