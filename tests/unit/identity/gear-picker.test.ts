import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { GearPickerState } from '@/domains/identity/domain/gear'

// N1 GearPicker, rendered to static HTML (no DOM library in the repo, as tests/unit/shots/wall-ui.test.ts). The
// server-side render has no hydration, so action results cannot arrive; useActionState is overridden to hand the
// component a chosen result. Names, pressed states and copy follow design spec 4.4 §5 and §9.
const forced = vi.hoisted(() => ({ state: undefined as unknown }))
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  return { ...actual, useActionState: (_action: unknown, init: unknown) => [forced.state ?? init, vi.fn(), false] }
})

const { GearPicker } = await import('@/domains/identity/ui/GearPicker')

const profiles = [
  { slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' as const },
  { slug: 'phone', name: 'Phone', device: 'phone' as const },
]
const action = async (): Promise<GearPickerState> => ({ status: 'idle' })

const render = (saved: string | null, opts: { loadError?: boolean; state?: GearPickerState } = {}) => {
  forced.state = opts.state
  return renderToStaticMarkup(createElement(GearPicker, { profiles, saved, loadError: opts.loadError ?? false, action }))
}
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => decode(html.replace(/<[^>]*>/g, ''))

/** The group's buttons as { name, pressed, attrs } in DOM order. */
const buttons = (html: string) => {
  const group = /<div role="group"[\s\S]*?<\/form>/.exec(html)?.[0] ?? ''
  return [...group.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({
    name: strip(m[2] ?? '').trim(),
    pressed: /aria-pressed="true"/.test(m[1] ?? ''),
    unpressed: /aria-pressed="false"/.test(m[1] ?? ''),
    attrs: m[1] ?? '',
  }))
}
const pressedNames = (html: string) => buttons(html).filter((b) => b.pressed).map((b) => b.name)
const hint = (html: string) => strip(/<p id="gear-hint"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '')
const region = (html: string, role: 'status' | 'alert') => strip(new RegExp(`<p role="${role}"[^>]*>([\\s\\S]*?)</p>`).exec(html)?.[1] ?? '')

describe('GearPicker options', () => {
  it('has a Gear group of exactly three buttons: Nikon Z30, Phone, then Show all lessons', () => {
    const html = render(null)
    expect(html).toContain('aria-labelledby="gear-heading"')
    expect(buttons(html).map((b) => b.name)).toEqual(['Nikon Z30', 'Phone', 'Show all lessons'])
  })

  it('submits the Show all lessons button as gear_profile=none', () => {
    const show = buttons(render(null)).find((b) => b.name === 'Show all lessons')
    expect(show?.attrs).toContain('type="submit"')
    expect(show?.attrs).toContain('name="gear_profile"')
    expect(show?.attrs).toContain('value="none"')
  })

  it('does not let a gear option submit none, and keeps each gear option on its own slug', () => {
    const [z30, phone] = buttons(render(null))
    expect(z30?.attrs).toContain('value="nikon-z30"')
    expect(phone?.attrs).toContain('value="phone"')
  })
})

describe('GearPicker selected state', () => {
  it('shows only Show all lessons pressed when no gear is saved (null)', () => {
    const html = render(null)
    expect(pressedNames(html)).toEqual(['Show all lessons'])
    expect(buttons(html).every((b) => b.pressed || b.unpressed)).toBe(true)
  })

  it('shows only the saved Gear profile pressed, and Show all lessons not pressed', () => {
    expect(pressedNames(render('nikon-z30'))).toEqual(['Nikon Z30'])
    expect(pressedNames(render('phone'))).toEqual(['Phone'])
  })

  it('treats a stored slug no longer in content as Show all (pressed), not as a broken state', () => {
    expect(pressedNames(render('canon-r50'))).toEqual(['Show all lessons'])
  })

  it('shows none pressed on a load error, because the saved value is unknown', () => {
    const html = render(null, { loadError: true })
    expect(pressedNames(html)).toEqual([])
    expect(buttons(html).every((b) => b.unpressed)).toBe(true)
  })
})

describe('GearPicker copy', () => {
  it('uses the show-all hint, which says gear tips are off, when nothing is saved', () => {
    expect(hint(render(null))).toBe('All lessons show, with no gear tips. Pick your gear to get tips for it.')
  })

  it('uses the show-all hint for an unknown stored slug', () => {
    expect(hint(render('canon-r50'))).toBe('All lessons show, with no gear tips. Pick your gear to get tips for it.')
  })

  it('uses the chosen hint, which says Show all lessons turns gear tips off, when a gear is saved', () => {
    expect(hint(render('nikon-z30'))).toBe('We use this to tailor lessons and tips. Show all lessons turns gear tips off.')
  })

  it('uses the chosen hint on a load error', () => {
    expect(hint(render(null, { loadError: true }))).toBe('We use this to tailor lessons and tips. Show all lessons turns gear tips off.')
  })

  it("shows the load-error message in the alert slot, with no status text", () => {
    const html = render(null, { loadError: true })
    expect(region(html, 'alert')).toBe("Couldn't load your saved gear. Reload the page to try again.")
    expect(region(html, 'status')).toBe('')
  })

  it('shows no load-error message when the saved value loaded', () => {
    expect(region(render(null), 'alert')).toBe('')
    expect(region(render('phone'), 'alert')).toBe('')
  })

  it('says "Saved. Showing all lessons, with no gear tips." after Show all lessons is saved (slug null)', () => {
    // cast until N1 widens GearPickerState.saved.slug to string | null
    const html = render(null, { state: { status: 'saved', slug: null } as unknown as GearPickerState })
    expect(region(html, 'status')).toBe('Saved. Showing all lessons, with no gear tips.')
    expect(region(html, 'alert')).toBe('')
  })

  it('says "Saved. Your gear is Nikon Z30." after a Gear profile is saved', () => {
    const html = render('nikon-z30', { state: { status: 'saved', slug: 'nikon-z30' } })
    expect(region(html, 'status')).toBe('Saved. Your gear is Nikon Z30.')
  })

  it('shows the save error, and no saved message, on an error result', () => {
    const html = render('phone', { state: { status: 'error' } })
    expect(region(html, 'alert')).toBe("Couldn't save your gear. Try again.")
    expect(region(html, 'status')).toBe('')
  })
})
