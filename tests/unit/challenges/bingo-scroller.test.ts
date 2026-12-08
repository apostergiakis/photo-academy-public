import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { bingoCard } from '@/domains/challenges/domain/bingo-grid-model'
import { ANNA, BOARD, CELLS, attr, tags } from './bingo-support'

// B7 rework round 1 (red-first), design spec B7-bingo.md §2.4 and §5.2: the card's scroll wrapper is a named keyboard stop with a focus
// ring, and it leaves room inside itself for the cells' 2 px ring + 2 px offset (overflow-x: auto also clips y).
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: vi.fn() }))
const { BingoGrid } = await import('@/domains/challenges/ui/BingoGrid')

const css = readFileSync(join(process.cwd(), 'src/domains/challenges/ui/boards.module.css'), 'utf8')
const blocks = (name: string, pseudo = '') =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => (m[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').split(',').some((s) => s.trim() === `.${name}${pseudo}`))
    .map((m) => m[2] ?? '')
    .join('\n')

describe('Bingo card scroller', () => {
  const html = renderToStaticMarkup(
    createElement(BingoGrid, {
      variant: 'own',
      boardId: BOARD,
      card: bingoCard({ boardId: BOARD, size: 3, cells: CELLS, shots: [], memberId: ANNA, viewerId: ANNA, closed: false, thumbs: new Map() }),
    }),
  )

  it('wraps the cells in a focusable region named "Your card"', () => {
    const wrapper = tags(html, 'div').find((d) => attr(d.attrs, 'tabindex') === '0')
    expect(wrapper).toBeDefined()
    expect(attr(wrapper?.attrs ?? '', 'role')).toBe('region')
    expect(attr(wrapper?.attrs ?? '', 'aria-label')).toBe('Your card')
    expect(wrapper?.inner).toContain('<ol')
  })

  it('shows a 2 px accent focus ring on the wrapper', () => {
    const ring = blocks('cardScroll', ':focus-visible')
    expect(ring).toMatch(/outline:\s*2px solid var\(--accent\)/)
  })

  it('leaves at least 4 px inside the wrapper so the cell ring is not clipped, undone by a negative margin', () => {
    const b = blocks('cardScroll')
    expect(b).toMatch(/padding:\s*4px/)
    expect(b).toMatch(/margin:[^;]*-4px/)
  })
})
