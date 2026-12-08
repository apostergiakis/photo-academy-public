import type { BingoSize } from './boards'

export type BingoCell = { id: string; position: number }
export type BingoLink = { ownerId: string; boardCellId: string | null }
export type BingoLine = { kind: 'row' | 'column' | 'diagonal'; index: number }
export type BingoProgress = { marked: number[]; lines: BingoLine[]; fullCard: boolean }

/** Which cells a member has marked, the complete lines, and whether the card is full; other members' links never count. */
export function bingoProgress(cells: readonly BingoCell[], links: readonly BingoLink[], memberId: string, size: BingoSize): BingoProgress {
  const positionOf = new Map(cells.map((c) => [c.id, c.position]))
  const marks = new Set<number>()
  for (const l of links) {
    const p = l.ownerId === memberId && l.boardCellId !== null ? positionOf.get(l.boardCellId) : undefined
    if (p !== undefined) marks.add(p)
  }
  const range = Array.from({ length: size }, (_, i) => i)
  const all = (positions: number[]) => positions.every((p) => marks.has(p))
  const lines: BingoLine[] = [
    ...range.filter((r) => all(range.map((c) => r * size + c))).map((index): BingoLine => ({ kind: 'row', index })),
    ...range.filter((c) => all(range.map((r) => r * size + c))).map((index): BingoLine => ({ kind: 'column', index })),
    ...(all(range.map((i) => i * size + i)) ? [{ kind: 'diagonal', index: 0 } as const] : []),
    ...(all(range.map((i) => i * size + size - 1 - i)) ? [{ kind: 'diagonal', index: 1 } as const] : []),
  ]
  const fullCard = all(Array.from({ length: size * size }, (_, p) => p))
  return { marked: [...marks].sort((a, b) => a - b), lines, fullCard }
}
