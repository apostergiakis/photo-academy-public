import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { BookmarkState } from '@/domains/learning'

// N3 BookmarkButton static markup per design spec §3, §6, §9. useActionState is overridden per test so the saved,
// removed, error and pending states (client-only in practice) can be rendered.
const ov = vi.hoisted(() => ({ value: null as null | [BookmarkState, () => void, boolean], offline: null as null | [boolean, (v: boolean) => void] }))
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>()
  return {
    ...real,
    useActionState: ((...a: Parameters<typeof real.useActionState>) => ov.value ?? real.useActionState(...a)) as typeof real.useActionState,
    // Lets a test call the Toggle function directly (no DOM) and observe setOffline.
    useState: ((init: unknown) => ov.offline ?? real.useState(init)) as typeof real.useState,
  }
})
const { BookmarkButton } = await import('@/domains/learning/ui/BookmarkButton')

const text = (html: string) => html.replace(/&#x27;/g, "'")
const render = (initiallyBookmarked: boolean, state: [BookmarkState, () => void, boolean] | null = null, offline: [boolean, (v: boolean) => void] | null = null) => {
  ov.value = state
  ov.offline = offline
  return text(renderToStaticMarkup(createElement(BookmarkButton, { lesson: 'composition/leading-lines', initiallyBookmarked, action: async (): Promise<BookmarkState> => ({ status: 'saved' }) })))
}
const button = (html: string) => /<button[^>]*>/.exec(html)?.[0] ?? ''
const name = (html: string) => (/<button[^>]*>([\s\S]*?)<\/button>/.exec(html)?.[1] ?? '').replace(/<[^>]*>/g, '').trim()
const hidden = (html: string, field: string) => {
  const tag = (html.match(/<input[^>]*>/g) ?? []).find((t) => t.includes('type="hidden"') && t.includes(`name="${field}"`))
  return tag ? /value="([^"]*)"/.exec(tag)?.[1] : undefined
}
const st = (status: BookmarkState['status'], pending = false): [BookmarkState, () => void, boolean] => [{ status }, () => undefined, pending]

describe('BookmarkButton', () => {
  it('off: a real form, a submit button named "Bookmark" (no aria-label) with aria-pressed false, hidden lesson and bookmarked=true, empty status line', () => {
    const html = render(false)
    expect(html).toMatch(/^<form/)
    expect(button(html)).toContain('type="submit"')
    expect(button(html)).toContain('aria-pressed="false"')
    expect(button(html)).not.toContain('aria-label')
    expect(name(html)).toBe('Bookmark')
    expect(hidden(html, 'lesson')).toBe('composition/leading-lines')
    expect(hidden(html, 'bookmarked')).toBe('true')
    expect(button(html)).toContain('aria-disabled="false"')
    expect(html).toMatch(/<p[^>]*role="status"[^>]*><\/p>/)
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
    expect(html).toContain('lucide-bookmark')
    expect(html).not.toContain('lucide-bookmark-check')
  })

  it('on: the name stays "Bookmark", aria-pressed true, the check icon shows, hidden bookmarked=false, nothing announced on load', () => {
    const html = render(true)
    expect(name(html)).toBe('Bookmark')
    expect(button(html)).toContain('aria-pressed="true"')
    expect(hidden(html, 'bookmarked')).toBe('false')
    expect(hidden(html, 'lesson')).toBe('composition/leading-lines')
    expect(html).toContain('lucide-bookmark-check')
    expect(html).not.toContain('Lesson bookmarked.')
    expect(html).not.toContain('Bookmark removed.')
  })

  it('saved just now: flips to on and announces "Lesson bookmarked." in the status line', () => {
    const html = render(false, st('saved'))
    expect(button(html)).toContain('aria-pressed="true"')
    expect(hidden(html, 'bookmarked')).toBe('false')
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>.*Lesson bookmarked\./)
  })

  it('removed just now: flips to off and announces "Bookmark removed." in the status line', () => {
    const html = render(true, st('removed'))
    expect(button(html)).toContain('aria-pressed="false"')
    expect(hidden(html, 'bookmarked')).toBe('true')
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>.*Bookmark removed\./)
  })

  it.each([false, true])('error (initially bookmarked %s): state unchanged, visible error line with a decorative icon inside the status region', (initial) => {
    const html = render(initial, st('error'))
    expect(button(html)).toContain(`aria-pressed="${initial}"`)
    expect(hidden(html, 'bookmarked')).toBe(String(!initial))
    expect(button(html)).toContain('aria-disabled="false"')
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>.*Couldn't save the bookmark\. Try again\./)
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>[^]*<svg[^>]*aria-hidden="true"/)
  })

  it.each([false, true])('pending (initially bookmarked %s): aria-disabled true, aria-pressed not flipped (no optimistic update), no error line', (initial) => {
    const html = render(initial, st('idle', true))
    expect(button(html)).toContain('aria-disabled="true"')
    expect(button(html)).not.toMatch(/\sdisabled(=|\s|>)/) // aria-disabled keeps focus on the button
    expect(button(html)).toContain(`aria-pressed="${initial}"`)
    expect(name(html)).toBe('Bookmark')
    expect(html).not.toContain("Couldn't save")
  })

  it('offline state: shows the offline line (not the save-error line) and leaves aria-pressed at the initial value', () => {
    const html = render(true, st('idle'), [true, () => undefined])
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>[^]*You're offline\. Try again when you're back online\./)
    expect(html).not.toContain("Couldn't save")
    expect(button(html)).toContain('aria-pressed="true"')
  })
})

// Vitest has no DOM, so the click handler is reached by calling the Toggle function (the Boundary's child) with
// hooks stubbed, then invoking onClick from the unrendered element tree, as mark-read-boundary.test.ts does.
type El = { type?: unknown; props?: { onClick?: (e: unknown) => void; children?: unknown } }
const findButton = (node: unknown): El | undefined => {
  if (Array.isArray(node)) return node.map(findButton).find(Boolean)
  const el = node as El | null
  if (!el || typeof el !== 'object') return undefined
  return el.type === 'button' ? el : findButton(el.props?.children)
}
const toggleOnClick = (pending: boolean, setOffline: (v: boolean) => void) => {
  ov.value = [{ status: 'idle' }, () => undefined, pending]
  ov.offline = [false, setOffline]
  const root = BookmarkButton({ lesson: 'composition/leading-lines', initiallyBookmarked: false, action: async () => ({ status: 'saved' }) }) as unknown as { props: { children: { type: (p: unknown) => unknown; props: unknown } } }
  const toggle = root.props.children
  const onClick = findButton(toggle.type(toggle.props))?.props?.onClick
  expect(onClick, 'Toggle must render a button with onClick').toBeTypeOf('function')
  return onClick as (e: unknown) => void
}

describe('BookmarkButton click while offline', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('offline: cancels the form submit and records the offline state', () => {
    vi.stubGlobal('navigator', { onLine: false })
    const setOffline = vi.fn()
    const preventDefault = vi.fn()
    toggleOnClick(false, setOffline)({ preventDefault })
    expect(preventDefault).toHaveBeenCalledTimes(1)
    expect(setOffline).toHaveBeenCalledWith(true)
  })

  it('online: lets the form submit and clears any earlier offline state', () => {
    vi.stubGlobal('navigator', { onLine: true })
    const setOffline = vi.fn()
    const preventDefault = vi.fn()
    toggleOnClick(false, setOffline)({ preventDefault })
    expect(preventDefault).not.toHaveBeenCalled()
    expect(setOffline).toHaveBeenCalledWith(false)
  })

  it('pending: cancels the submit even when online (aria-disabled, not disabled)', () => {
    vi.stubGlobal('navigator', { onLine: true })
    const preventDefault = vi.fn()
    toggleOnClick(true, vi.fn())({ preventDefault })
    expect(preventDefault).toHaveBeenCalledTimes(1)
  })
})

// A rejected action (network drops after the onLine check) is thrown during render; the private Boundary must
// turn it into the offline line with aria-pressed at the initial value, never reaching learn/error.tsx.
type BoundaryCtor = {
  new (props: { initiallyBookmarked: boolean; children: unknown }): { state: unknown; render(): unknown }
  getDerivedStateFromError(e: unknown): unknown
}
describe('BookmarkButton error boundary', () => {
  const boundary = () => (BookmarkButton({ lesson: 'x/y', initiallyBookmarked: false, action: async () => ({ status: 'saved' }) }) as unknown as { type: BoundaryCtor }).type
  const failed = (initial: boolean) => {
    const B = boundary()
    const b = new B({ initiallyBookmarked: initial, children: createElement('form', null, 'the form') })
    b.state = { ...(b.state as object), ...(B.getDerivedStateFromError(new TypeError('Failed to fetch secret-detail')) as object) }
    return text(renderToStaticMarkup(b.render() as never))
  }

  it.each([false, true])('a rejected action (initially bookmarked %s): offline line, aria-pressed unchanged, no raw error, form replaced', (initial) => {
    const html = failed(initial)
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>[^]*You're offline\. Try again when you're back online\./)
    expect(button(html)).toContain(`aria-pressed="${initial}"`)
    expect(name(html)).toBe('Bookmark')
    expect(html).not.toContain('secret-detail')
    expect(html).not.toContain('the form')
  })

  it('renders its children untouched while nothing has failed', () => {
    const B = boundary()
    const b = new B({ initiallyBookmarked: false, children: createElement('form', null, 'the form') })
    expect(renderToStaticMarkup(b.render() as never)).toBe('<form>the form</form>')
  })
})
