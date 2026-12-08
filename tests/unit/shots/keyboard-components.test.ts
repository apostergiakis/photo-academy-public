import { beforeEach, describe, expect, it, vi } from 'vitest'

// L6 rework: EscapeTo and FocusFromHash must delegate to the pure keyboard rules. No DOM library, so React's
// useEffect runs the effect inline and document/window are small fakes.
const rules = vi.hoisted(() => ({ escapeTarget: vi.fn(), hashTargetId: vi.fn() }))
vi.mock('@/domains/shots/domain/keyboard', () => rules)
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useEffect: (fn: () => void) => void fn() }))

const dom = vi.hoisted(() => ({
  listeners: {} as Record<string, (e: unknown) => void>,
  assign: vi.fn(),
  getElementById: vi.fn(),
  querySelector: vi.fn(),
  hash: '',
}))

const { EscapeTo } = await import('@/domains/shots/ui/EscapeTo')
const { FocusFromHash } = await import('@/domains/shots/ui/FocusFromHash')

beforeEach(() => {
  rules.escapeTarget.mockReset()
  rules.hashTargetId.mockReset()
  dom.assign.mockReset()
  dom.getElementById.mockReset()
  dom.querySelector.mockReset().mockReturnValue(null)
  dom.listeners = {}
  vi.stubGlobal('document', {
    addEventListener: (t: string, fn: (e: unknown) => void) => void (dom.listeners[t] = fn),
    removeEventListener: vi.fn(),
    getElementById: dom.getElementById,
    querySelector: dom.querySelector,
  })
  vi.stubGlobal('window', { location: { assign: dom.assign, get hash() { return dom.hash } } })
})

describe('EscapeTo', () => {
  const event = { key: 'Escape', defaultPrevented: false, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }
  it('navigates to whatever escapeTarget returns for the keydown event and the Back href', () => {
    rules.escapeTarget.mockReturnValue('/back#shot-x')
    EscapeTo({ href: '/back#shot-x' })
    dom.listeners.keydown!(event)
    expect(rules.escapeTarget).toHaveBeenCalledWith(event, '/back#shot-x')
    expect(dom.assign).toHaveBeenCalledWith('/back#shot-x')
  })
  it('does not navigate when escapeTarget returns null', () => {
    rules.escapeTarget.mockReturnValue(null)
    EscapeTo({ href: '/back' })
    dom.listeners.keydown!({ ...event, ctrlKey: true })
    expect(dom.assign).not.toHaveBeenCalled()
  })
})

describe('EscapeTo and an open dialog (L8: Escape closes the delete confirm, it must not also navigate Back)', () => {
  const event = { key: 'Escape', defaultPrevented: false, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }
  it('does not navigate while a dialog[open] exists', () => {
    rules.escapeTarget.mockReturnValue('/back#shot-x')
    dom.querySelector.mockImplementation((sel: string) => (sel === 'dialog[open]' ? { tagName: 'DIALOG' } : null))
    EscapeTo({ href: '/back#shot-x' })
    dom.listeners.keydown!(event)
    expect(dom.querySelector).toHaveBeenCalledWith('dialog[open]')
    expect(dom.assign).not.toHaveBeenCalled()
  })
  it('navigates when no dialog is open', () => {
    rules.escapeTarget.mockReturnValue('/back#shot-x')
    dom.querySelector.mockReturnValue(null)
    EscapeTo({ href: '/back#shot-x' })
    dom.listeners.keydown!(event)
    expect(dom.assign).toHaveBeenCalledWith('/back#shot-x')
  })
})

describe('FocusFromHash', () => {
  it('focuses and scrolls to the element whose id hashTargetId returns for location.hash', () => {
    const el = { focus: vi.fn(), scrollIntoView: vi.fn() }
    dom.hash = '#shot-abc'
    rules.hashTargetId.mockReturnValue('shot-abc')
    dom.getElementById.mockReturnValue(el)
    FocusFromHash()
    expect(rules.hashTargetId).toHaveBeenCalledWith('#shot-abc')
    expect(dom.getElementById).toHaveBeenCalledWith('shot-abc')
    expect(el.focus).toHaveBeenCalled()
    expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
  })
  it('looks nothing up when hashTargetId returns null', () => {
    dom.hash = '#main'
    rules.hashTargetId.mockReturnValue(null)
    FocusFromHash()
    expect(dom.getElementById).not.toHaveBeenCalled()
  })
})
