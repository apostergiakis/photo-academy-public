import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// Rework B. A rejected markLessonRead call (network drops after the navigator.onLine check) is thrown by
// useActionState during render, so it reaches learn/error.tsx unless something catches it. The server action must
// stay the form's `action` (so the no-JS post works), so the fix is a client error boundary around the form that
// renders the spec's offline line (design spec §3 "offline", §4) with a way to try again.
//
// The contract this test pins, with names the implementer creates:
//   src/domains/learning/ui/MarkReadBoundary.tsx   'use client'; exports class `MarkReadBoundary`
//     - props: { children: ReactNode }
//     - static getDerivedStateFromError(error): state that makes render() show the fallback
//     - fallback: <p role="status"> with "You're offline. Try again when you're back online." and a
//       <button type="button"> named "Mark as read" that clears the error (setState) so the form is shown again
// Vitest has no DOM, so the thrown-child path is exercised by driving the class directly: derive the state from an
// error, then render the instance. The module is imported by path so a missing file fails with this message.
const MODULE = '../../../src/domains/learning/ui/MarkReadBoundary'
const OFFLINE = "You're offline. Try again when you're back online."
const text = (html: string) => html.replace(/&#x27;/g, "'")

type BoundaryCtor = {
  new (props: { children: unknown }): { state: unknown; props: unknown; render(): unknown }
  getDerivedStateFromError(e: unknown): unknown
}
const load = async (): Promise<BoundaryCtor> => {
  const mod = (await import(/* @vite-ignore */ MODULE).catch(() => null)) as { MarkReadBoundary?: BoundaryCtor } | null
  expect(mod?.MarkReadBoundary, 'MarkReadBoundary must be exported from learning/ui/MarkReadBoundary.tsx').toBeTypeOf('function')
  return mod?.MarkReadBoundary as BoundaryCtor
}
const rendered = (B: BoundaryCtor, error: unknown) => {
  const b = new B({ children: createElement('form', null, 'the form') })
  b.state = { ...(b.state as object), ...(B.getDerivedStateFromError(error) as object) }
  return text(renderToStaticMarkup(b.render() as never))
}

type El = { type?: unknown; props?: { onClick?: () => void; children?: unknown } }
// Depth-first search of the unrendered element tree for the first <button>.
const findButton = (node: unknown): (El & { props: { onClick: () => void } }) | undefined => {
  if (Array.isArray(node)) return node.map(findButton).find(Boolean)
  const el = node as El | null
  if (!el || typeof el !== 'object') return undefined
  if (el.type === 'button') return el as El & { props: { onClick: () => void } }
  return findButton(el.props?.children)
}

describe('MarkReadBoundary', () => {
  it('turns a rejected action call into the inline offline line instead of rethrowing it', async () => {
    const B = await load()
    const html = rendered(B, new TypeError('Failed to fetch'))
    expect(html).toMatch(/<p[^>]*role="status"[^>]*>/)
    expect(html).toContain(OFFLINE)
    expect(html).not.toContain('the form')
  })

  it('offers the Mark as read button again as the retry, and does not show a raw error message', async () => {
    const B = await load()
    const html = rendered(B, new TypeError('Failed to fetch secret-internal-detail'))
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>\s*Mark as read\s*<\/button>/)
    expect(html).not.toContain('secret-internal-detail')
    expect(html).not.toContain('Failed to fetch')
  })

  it('clears the failed state when the Mark as read retry button is clicked, so the form comes back', async () => {
    const B = await load()
    const b = new B({ children: createElement('form', null, 'the form') })
    b.state = { ...(b.state as object), ...(B.getDerivedStateFromError(new TypeError('Failed to fetch')) as object) }
    const setState = vi.fn()
    ;(b as unknown as { setState: unknown }).setState = setState

    const button = findButton(b.render())
    expect(button, 'fallback must contain a <button>').toBeDefined()
    button?.props.onClick()
    expect(setState).toHaveBeenCalledTimes(1)
    expect(setState).toHaveBeenCalledWith({ failed: false })

    // setState is stubbed, so apply what it was asked to do and render again.
    b.state = { ...(b.state as object), ...(setState.mock.calls[0]?.[0] as object) }
    expect(renderToStaticMarkup(b.render() as never)).toBe('<form>the form</form>')
  })

  it('renders its children untouched while nothing has failed', async () => {
    const B = await load()
    const b = new B({ children: createElement('form', null, 'the form') })
    expect(renderToStaticMarkup(b.render() as never)).toBe('<form>the form</form>')
  })
})
