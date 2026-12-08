// Pure model of design spec B7-bingo.md (§5 copy, §7 model, §9 test hooks): one member's Photo Bingo card as the page and the wall draw it.
// No DOM, React, next or Supabase imports (pure, DL-0034 client-safe).
import { bingoProgress, type BingoLine } from './bingo'
import type { BingoSize } from './boards'

export type CardCell = {
  id: string
  position: number
  row: number
  column: number
  text: string
  state: 'marked' | 'empty'
  /** The first Shot (in posting order) the member linked to this cell, or null. */
  shotId: string | null
  thumbUrl: string | null
  href: string | null
  /** The accessible name (spec §5.4); the visible Prompt starts it. */
  name: string
}

export type BingoCardInput = {
  boardId: string
  size: BingoSize
  cells: readonly { id: string; position: number; text: string }[]
  /** Every board Shot with its link's cell, in posting order. */
  shots: readonly { id: string; ownerId: string; cellId: string | null }[]
  /** Whose card this is. */
  memberId: string
  viewerId: string
  closed: boolean
  /** Shot id to signed thumb URL (null = did not sign); an absent Shot reads as null. */
  thumbs: ReadonlyMap<string, string | null>
}

export type BingoCard = {
  size: BingoSize
  label: string
  cells: CardCell[]
  marked: number
  total: number
  lines: BingoLine[]
  fullCard: boolean
  headline: 'Line!' | 'Full card' | null
  summary: string
  /** The help line; only on the viewer's own card. */
  help?: string
}

/** The static strings of design spec B7 §5.2 and §5.5. Form strings are in `BOARD_COPY`, the wall's in `BOARD_PAGE_COPY`. */
export const BINGO_COPY = {
  heading: 'Your card',
  scrollerLabel: 'Your card',
  line: 'Line!',
  full: 'Full card',
  helpFull: 'Every prompt is marked. Your shots are on the board wall.',
  helpClosed: 'The board is closed, so your card stays as it is.',
  marksFailed: "Couldn't load your marks.",
  postSuffix: ', post a shot',
  markedSuffix: ', marked',
  notMarkedSuffix: ', not marked',
} as const

const helpOpen = (size: BingoSize) =>
  `Tap a prompt to post a shot for it. Mark ${size} in a row, column or diagonal for a line. Only your shots mark your card.`

/** What an empty cell links to: the upload sheet with this Board selected and the cell carried silently (shots' `cellFromSearch`). */
export const postCellHref = (boardId: string, cellId: string): string => `?post&board=${boardId}&cell=${cellId}`

/** What a marked cell links to: the lightbox, told to come Back to the card (shots' `BOARD_FROM`, `:card`). */
export const cardShotHref = (boardId: string, shotId: string): string => `/shots/${shotId}?from=board:${boardId}:card`

const LINE_RANK = { row: 0, column: 1, diagonal: 2 } as const
const lineName = (l: BingoLine) =>
  l.kind === 'diagonal' ? (l.index === 0 ? 'Diagonal from top left' : 'Diagonal from top right') : `${l.kind === 'row' ? 'Row' : 'Column'} ${l.index + 1}`

/** "Row 1 · Column 3": rows top to bottom, columns left to right, then the diagonals, numbered from 1. */
export const lineNames = (lines: readonly BingoLine[]): string =>
  [...lines]
    .sort((a, b) => LINE_RANK[a.kind] - LINE_RANK[b.kind] || a.index - b.index)
    .map(lineName)
    .join(' · ')

/** One member's card: only their own Shots mark it, and only the viewer's own card links anywhere to post. */
export function bingoCard(input: BingoCardInput): BingoCard {
  const { boardId, size, memberId, viewerId, closed, thumbs } = input
  const cells = [...input.cells].sort((a, b) => a.position - b.position)
  const mine = memberId === viewerId
  // Posting order decides which Shot fills a cell, so the first link per cell wins.
  const shotOf = new Map<string, string>()
  for (const s of input.shots) if (s.ownerId === memberId && s.cellId !== null && !shotOf.has(s.cellId)) shotOf.set(s.cellId, s.id)
  const progress = bingoProgress(
    cells,
    input.shots.map((s) => ({ ownerId: s.ownerId, boardCellId: s.cellId })),
    memberId,
    size,
  )
  const total = size * size
  const marked = progress.marked.length
  const headline = progress.fullCard ? BINGO_COPY.full : progress.lines.length > 0 ? BINGO_COPY.line : null
  const card: BingoCard = {
    size,
    label: `Your card, ${size} by ${size}`,
    cells: cells.map((c) => {
      const shotId = shotOf.get(c.id) ?? null
      const state = shotId === null ? 'empty' : 'marked'
      const postable = mine && !closed
      return {
        id: c.id,
        position: c.position,
        row: Math.floor(c.position / size),
        column: c.position % size,
        text: c.text,
        state,
        shotId,
        thumbUrl: shotId === null ? null : (thumbs.get(shotId) ?? null),
        href: shotId !== null ? (mine ? cardShotHref(boardId, shotId) : null) : postable ? postCellHref(boardId, c.id) : null,
        name: c.text + (shotId !== null ? BINGO_COPY.markedSuffix : postable ? BINGO_COPY.postSuffix : BINGO_COPY.notMarkedSuffix),
      }
    }),
    marked,
    total,
    lines: progress.lines,
    fullCard: progress.fullCard,
    headline,
    summary: `${marked} of ${total} marked${headline === BINGO_COPY.line ? ` · ${lineNames(progress.lines)}` : ''}`,
  }
  if (mine) card.help = closed ? BINGO_COPY.helpClosed : progress.fullCard ? BINGO_COPY.helpFull : helpOpen(size)
  return card
}

/** Under each member on the wall: "4 of 9 marked", plus "Line!" or "Full card" (lines are named only on the viewer's own card). */
export const bingoGroupLine = (card: BingoCard): string =>
  `${card.marked} of ${card.total} marked${card.fullCard ? ` · ${BINGO_COPY.full}` : card.lines.length > 0 ? ` · ${BINGO_COPY.line}` : ''}`

/** What the live region says after a refresh: the newly marked Prompt, and a new line or the full card; null on the first render or with no new mark. */
export function announcement(prev: BingoCard | null, next: BingoCard): string | null {
  if (prev === null) return null
  const before = new Set(prev.cells.filter((c) => c.state === 'marked').map((c) => c.id))
  const added = next.cells.find((c) => c.state === 'marked' && !before.has(c.id))
  if (!added) return null
  const lineKey = (l: BingoLine) => `${l.kind}${l.index}`
  const had = new Set(prev.lines.map(lineKey))
  const fresh = next.lines.filter((l) => !had.has(lineKey(l)))
  const tail = next.fullCard && !prev.fullCard ? ` ${BINGO_COPY.full}.` : fresh.length > 0 ? ` ${BINGO_COPY.line} ${lineNames(fresh)}.` : ''
  return `${added.text}, marked.${tail}`
}
