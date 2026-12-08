import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N4): BoardHeader and BoardOptions have no `mute` slot yet.
//
// PINNED CONTRACT (design spec N4 sections 2.4, 7): BoardHeader takes `mute?: ReactNode` and hands it to BoardOptions as `mute`,
// which renders it inside the Options panel between the navigation rows and Close / Leave. The panel is closed on first render
// (it opens on a click), so the panel itself is captured through a stubbed BoardOptions here. A closed Board never passes the
// slot on, even when one is given.
const h = vi.hoisted(() => ({ props: null as null | Record<string, unknown> }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: vi.fn() }))
vi.mock('@/domains/challenges/ui/BoardOptions', () => ({
  BoardOptions: (p: Record<string, unknown>) => {
    h.props = p
    return null
  },
}))
const { BoardHeader } = await import('@/domains/challenges/ui/BoardHeader')

const BOARD = '33333333-3333-4333-8333-333333333333'
const OWNER = '00000000-0000-4000-8000-0000000000a1'
const noop = async () => ({ ok: true as const })
const MARK = createElement('div', { id: 'mute-slot' }, 'mute')
const render = (over: { closed?: boolean; mute?: unknown } = {}) =>
  renderToStaticMarkup(
    createElement(BoardHeader, {
      board: { id: BOARD, ownerId: OWNER, name: 'Sunday walk', sharedTargetText: null, extraCreditText: null, shotsRequired: 3, endsAt: null, members: 3, closed: over.closed ?? false },
      viewerId: OWNER,
      kind: 'same',
      swapStarted: false,
      timerEndsAt: null,
      initialNow: '2026-10-19T12:00:00.000Z',
      breadcrumbs: null,
      closeAction: noop,
      leaveAction: noop,
      ...(over.mute === undefined ? {} : { mute: over.mute }),
    } as never),
  )

beforeEach(() => {
  h.props = null
})

describe('BoardHeader: mute slot', () => {
  it('forwards the slot to BoardOptions as mute on an open Board', () => {
    render({ mute: MARK })
    expect(h.props?.mute).toBe(MARK)
  })

  it('passes nothing to BoardOptions when no slot is given', () => {
    render()
    expect(h.props).not.toBeNull()
    expect(h.props?.mute ?? null).toBeNull()
  })

  it('does not forward the slot on a closed Board, even when one is given', () => {
    render({ closed: true, mute: MARK })
    expect(h.props?.mute ?? null).toBeNull()
  })
})
