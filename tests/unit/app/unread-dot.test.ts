import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

// Red first (N4): src/app/(app)/_components/UnreadDot.tsx does not exist yet.
// PINNED PROPS: UnreadDot({ unread }: { unread: boolean | null }), server-safe, next to CountBadge. Renders nothing unless
// unread === true (false and null, a failed read, both hide it). Content: an aria-hidden dot plus a visually hidden ", unread".
const { UnreadDot } = await import('@/app/(app)/_components/UnreadDot')
const render = (unread: boolean | null) => renderToStaticMarkup(createElement(UnreadDot, { unread }))
const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
const withoutHidden = (html: string) => html.replace(/<(svg|span)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')

describe('UnreadDot', () => {
  it('true renders a decorative dot and the hidden text ", unread"', () => {
    const html = render(true)
    expect(html).toMatch(/<span\b[^>]*aria-hidden="true"/)
    expect(plain(withoutHidden(html))).toBe(', unread')
  })

  it.each([false, null])('%s renders nothing at all', (unread) => {
    expect(render(unread)).toBe('')
  })

  it('the dot itself carries no text (the words are the hidden suffix)', () => {
    const dot = /<span\b[^>]*aria-hidden="true"[^>]*>([\s\S]*?)<\/span>/.exec(render(true))
    expect(dot?.[1] ?? '').toBe('')
  })
})
