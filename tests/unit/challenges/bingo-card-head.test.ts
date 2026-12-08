import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bingoCard, type BingoCard } from '@/domains/challenges/domain/bingo-grid-model'
import { ANNA, BOARD, CELLS, sid, cid, flat } from './bingo-support'

// B7 rework round 1 (red-first): the BingoCardHead client island. The repo has no DOM library, so this swaps useState for a small
// slot store that survives between calls and re-runs the component when it sets state while rendering (what React does), then
// renders the last result to HTML. "Render twice" = call `head()` twice with the new props, as a refresh does.
const store = vi.hoisted(() => ({ slots: [] as unknown[], i: 0, dirty: false }))
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>()
  return {
    ...real,
    useState: (init: unknown) => {
      const i = store.i++
      if (!(i in store.slots)) store.slots[i] = init
      return [store.slots[i], (v: unknown) => { store.slots[i] = v; store.dirty = true }]
    },
  }
})
vi.mock('@/domains/challenges/ui/boards.module.css', () => ({ default: new Proxy({}, { get: (_, k) => String(k) }) }))
const { BingoCardHead } = await import('@/domains/challenges/ui/BingoCardHead')

const head = (card: BingoCard, marksFailed = false) => {
  let el: ReactElement
  let passes = 0
  do {
    store.i = 0
    store.dirty = false
    el = BingoCardHead({ card, marksFailed }) as ReactElement
  } while (store.dirty && ++passes < 5)
  return renderToStaticMarkup(el)
}
const card = (positions: number[]) =>
  bingoCard({
    boardId: BOARD, size: 3, cells: CELLS, memberId: ANNA, viewerId: ANNA, closed: false,
    shots: positions.map((p, i) => ({ id: sid(i + 1), ownerId: ANNA, cellId: cid(p) })),
    thumbs: new Map(),
  })
const status = (html: string) => flat(/<p[^>]*role="status"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '')

describe('BingoCardHead', () => {
  beforeEach(() => { store.slots = []; store.i = 0 })

  it('announces nothing on the first render or when no mark is new', () => {
    expect(status(head(card([0])))).toBe('')
    expect(status(head(card([0])))).toBe('')
  })

  it('announces a new mark once', () => {
    head(card([0]))
    expect(status(head(card([0, 4])))).toBe(`${CELLS[4]?.text}, marked.`)
    expect(status(head(card([0, 4])))).toBe('') // a later refresh with no new mark clears it: announced once
    expect(status(head(card([0, 4, 8])))).toContain(`${CELLS[8]?.text}, marked.`)
  })

  it('does not announce marks that arrive after a failed read', () => {
    head(card([0]))
    expect(status(head(card([0]), true))).toBe('')
    expect(status(head(card([0, 4])))).toBe('')
  })

  it('fades a changed headline in and not an unchanged one', () => {
    head(card([0, 1]))
    const lined = head(card([0, 1, 2]))
    expect(lined).toContain('Line!')
    expect(lined).toMatch(/class="[^"]*\bfresh\b/)
    expect(head(card([0, 1, 2]))).not.toMatch(/class="[^"]*\bfresh\b/)
  })

  it('shows no headline or summary while the read has failed', () => {
    const html = head(card([0]), true)
    expect(html).not.toContain('bingoSummary')
  })
})
