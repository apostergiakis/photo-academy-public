import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { MarkReadState } from '@/domains/learning'

// Rework C: MarkReadButton static markup per design spec §3, §6, §9. useActionState is overridden per test so the
// error and pending states (client-only in practice) can be rendered. Characterisation: green on the current code.
const ov = vi.hoisted(() => ({ value: null as null | [MarkReadState, () => void, boolean] }))
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>()
  return { ...real, useActionState: ((...a: Parameters<typeof real.useActionState>) => ov.value ?? real.useActionState(...a)) as typeof real.useActionState }
})
const { MarkReadButton } = await import('@/domains/learning/ui/MarkReadButton')

const text = (html: string) => html.replace(/&#x27;/g, "'")
const render = (initiallyRead: boolean, state: [MarkReadState, () => void, boolean] | null = null) => {
  ov.value = state
  return text(renderToStaticMarkup(createElement(MarkReadButton, { lesson: 'composition/leading-lines', initiallyRead, action: async (): Promise<MarkReadState> => ({ status: 'read' }) })))
}
const button = (html: string) => /<button[^>]*>/.exec(html)?.[0] ?? ''

describe('MarkReadButton', () => {
  it('idle: a real form with the hidden lesson input, an enabled "Mark as read" button and an empty status line', () => {
    const html = render(false)
    expect(html).toMatch(/^<form/)
    expect(html).toContain('<input type="hidden" name="lesson" value="composition/leading-lines"/>')
    expect(html).toMatch(/<button[^>]*type="submit"/)
    expect(html).toContain('Mark as read')
    expect(button(html)).toContain('aria-disabled="false"')
    expect(html).toMatch(/<p[^>]*role="status"[^>]*><\/p>/)
  })

  it('read on load: "Read" with a decorative check icon, aria-disabled true, no "Mark as read", nothing announced', () => {
    const html = render(true)
    expect(button(html)).toContain('aria-disabled="true"')
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
    expect(html).toMatch(/Read<\/button>/)
    expect(html).not.toContain('Mark as read')
    expect(html).not.toContain('Lesson marked as read.')
    expect(html).toContain('name="lesson"') // a native post in the read state is harmless
  })

  it('read just now: announces "Lesson marked as read." in the status line', () => {
    ov.value = [{ status: 'read' }, () => undefined, false]
    const html = text(renderToStaticMarkup(createElement(MarkReadButton, { lesson: 'c/l', initiallyRead: false, action: async (): Promise<MarkReadState> => ({ status: 'read' }) })))
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>.*Lesson marked as read\./)
    expect(button(html)).toContain('aria-disabled="true"')
  })

  it('error: back to "Mark as read" with the visible error line inside the status region', () => {
    const html = render(false, [{ status: 'error' }, () => undefined, false])
    expect(html).toContain('Mark as read')
    expect(button(html)).toContain('aria-disabled="false"')
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>.*Couldn't save that\. Try again\./)
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
  })

  it('pending: "Saving…", aria-disabled true, no error line', () => {
    const html = render(false, [{ status: 'idle' }, () => undefined, true])
    expect(html).toContain('Saving…')
    expect(button(html)).toContain('aria-disabled="true"')
    expect(html).not.toContain("Couldn't save")
  })
})
