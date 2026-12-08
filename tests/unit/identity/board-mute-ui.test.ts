import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { BOARD_MUTE_COPY as C } from '@/domains/identity/domain/board-mute'

// Red first (N4): src/domains/identity/ui/BoardMuteSwitch.tsx does not exist yet. Static markup (no DOM environment).
//
// PINNED PROPS (design spec N4 sections 2.4, 3.5, 6, 9; E2 ShareDefaultSwitch is the model)
//   BoardMuteSwitch({ boardId, muted, action }) named export, 'use client'
//     boardId  string
//     muted    boolean | null    null means the mute read failed: switch natively disabled, shown off, neutral subtitle, alert
//     action   (prev, formData) => Promise<{ status: 'idle' | 'saved' | 'error'; ... }>   setBoardMuted
//   The row: BellOff icon, label "Mute notifications", a subtitle by state, the switch, and its own status and alert pair.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), unstable_rethrow: vi.fn() }))
const { BoardMuteSwitch } = await import('@/domains/identity/ui/BoardMuteSwitch')

const BOARD = '33333333-3333-4333-8333-333333333333'
const action = async () => ({ status: 'idle' as const })
const render = (muted: boolean | null) => renderToStaticMarkup(createElement(BoardMuteSwitch, { boardId: BOARD, muted, action } as never))
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)")?(?=\\s|/|$)`, 'i').exec(attrs)
  return m ? decode(m[1] ?? '') : null
}
const swtch = (html: string) => {
  const m = /<button\b([^>]*role="switch"[^>]*)>/.exec(html)
  return m?.[1] ?? ''
}
const byId = (html: string, id: string | null) => decode(new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(html)?.[1] ?? '')
const regions = (html: string, role: string) => [...html.matchAll(new RegExp(`<p\\b([^>]*role="${role}"[^>]*)>([\\s\\S]*?)</p>`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))

describe('BoardMuteSwitch', () => {
  it.each([
    [false, 'false', C.muteOffSub],
    [true, 'true', C.muteOnSub],
  ] as const)('muted %s: aria-checked %s, subtitle by state', (muted, checked, sub) => {
    const html = render(muted)
    const s = swtch(html)
    expect(attr(s, 'aria-checked')).toBe(checked)
    expect(byId(html, attr(s, 'aria-labelledby'))).toBe(C.muteLabel)
    expect(byId(html, attr(s, 'aria-describedby'))).toBe(sub)
    expect(attr(s, 'disabled')).toBeNull()
  })

  it('posts the Board id and the NEXT value in a form (muted flips)', () => {
    for (const [muted, next] of [[false, 'true'], [true, 'false']] as const) {
      const html = render(muted)
      expect(html).toMatch(/<form\b/)
      expect(html).toMatch(new RegExp(`<input[^>]*name="board_id"[^>]*value="${BOARD}"|<input[^>]*value="${BOARD}"[^>]*name="board_id"`))
      expect(html).toMatch(new RegExp(`<input[^>]*name="muted"[^>]*value="${next}"|<input[^>]*value="${next}"[^>]*name="muted"`))
    }
  })

  it('posts no user id', () => {
    expect(render(false)).not.toMatch(/name="(user_id|userId)"/)
  })

  it('has a status and alert pair in the row, empty at rest', () => {
    const html = render(false)
    expect(regions(html, 'status')).toHaveLength(1)
    expect(regions(html, 'alert')).toHaveLength(1)
    expect(plain(regions(html, 'status')[0]?.inner ?? '')).toBe('')
    expect(plain(regions(html, 'alert')[0]?.inner ?? '')).toBe('')
  })

  it('a failed mute read (null): the switch is natively disabled and off, the subtitle is neutral and the alert says to reload', () => {
    const html = render(null)
    const s = swtch(html)
    expect(attr(s, 'disabled')).not.toBeNull()
    expect(attr(s, 'aria-checked')).toBe('false')
    expect(byId(html, attr(s, 'aria-describedby'))).toBe(C.muteUnknownSub)
    expect(plain(regions(html, 'alert')[0]?.inner ?? '')).toBe(C.muteLoadError)
  })

  it('draws only decorative icons', () => {
    for (const s of render(false).matchAll(/<svg\b([^>]*)>/g)) expect(attr(s[1] ?? '', 'aria-hidden')).toBe('true')
  })
})
