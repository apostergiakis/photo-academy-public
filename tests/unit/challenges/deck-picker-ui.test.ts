import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { DECK_COPY } from '@/domains/challenges/domain/deck-editor-model'
import type { SpinDeck } from '@/domains/challenges/domain/spin-decks'
import { SPIN_COPY } from '@/domains/challenges/domain/spin-model'
import { DeckPicker } from '@/domains/challenges/ui/DeckPicker'

// S6 rework 1, red-first: the picker body is extracted from SpinView into DeckPicker so its render is testable.
// Initial server render only; toggling and Done are wired by SpinView (source guard below).
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const plain = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
const tags = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1]
const hasBool = (attrs: string, name: string) => new RegExp(`(?<![-\\w])${name}(=|\\s|$)`).test(attrs)
const fieldset = (html: string, legend: string) => tags(html, 'fieldset').find((f) => plain(tags(f.inner, 'legend')[0]?.inner ?? '') === legend)
const checkbox = (scope: string, title: string) => {
  const label = tags(scope, 'label').find((l) => plain(l.inner).startsWith(title))
  return label && { label, input: /<input\b([^>]*)>/.exec(label.inner)?.[1] ?? '' }
}

const builtin = (slug: string, title: string, summary: string, kind: SpinDeck['kind']): SpinDeck => ({ slug, title, summary, kind, prompts: [{ key: `${slug}-0`, text: 't' }] })
const own = (n: number, title: string, kind: SpinDeck['kind'], count: number): SpinDeck => ({
  slug: id(n), title, summary: '', kind, own: true, prompts: Array.from({ length: count }, (_, i) => ({ key: id(1000 + i), text: `p${i}` })),
})
const DECKS = [
  builtin('colours', 'Colours', 'Hunt a colour, not an object.', 'prompt'),
  own(1, 'My streets', 'prompt', 3),
  own(2, 'Blank', 'prompt', 0),
  builtin('modifiers', 'Modifiers', 'Ways to change how you shoot.', 'modifier'),
  own(3, 'Angles', 'modifier', 1),
]
const render = (p: Partial<Parameters<typeof DeckPicker>[0]> = {}) =>
  renderToStaticMarkup(createElement(DeckPicker, { decks: DECKS, chosen: ['colours', id(1)], disabled: false, onToggle: vi.fn(), onDone: vi.fn(), ...p }))

describe('DeckPicker: fieldsets', () => {
  let html = ''
  beforeAll(() => {
    html = render() // inside a hook so the red run fails per test, not at collection
  })
  it('has a Prompt decks and a Twist decks fieldset, each holding only decks of its kind', () => {
    const prompt = fieldset(html, SPIN_COPY.promptDecks)!
    const twist = fieldset(html, SPIN_COPY.twistDecks)!
    expect(prompt).toBeDefined()
    expect(twist).toBeDefined()
    expect([...prompt.inner.matchAll(/<input\b/g)]).toHaveLength(3)
    expect([...twist.inner.matchAll(/<input\b/g)]).toHaveLength(2)
    expect(plain(prompt.inner)).not.toContain('Angles')
    expect(plain(twist.inner)).not.toContain('My streets')
  })
  it('lists built-ins first, then own decks, in input order, with a decorative rule between the groups', () => {
    const prompt = fieldset(html, SPIN_COPY.promptDecks)!
    expect(tags(prompt.inner, 'label').map((l) => plain(l.inner).split(' ')[0])).toEqual(['Colours', 'My', 'Blank'])
    expect(prompt.inner).toMatch(/aria-hidden="true"/)
  })
  it('shows the built-in summary and, for own decks, the "Your deck" line from DECK_COPY', () => {
    const prompt = fieldset(html, SPIN_COPY.promptDecks)!
    expect(plain(prompt.inner)).toContain('Hunt a colour, not an object.')
    expect(plain(prompt.inner)).toContain(DECK_COPY.pickerOwnLine(3, 'prompt'))
    expect(plain(fieldset(html, SPIN_COPY.twistDecks)!.inner)).toContain(DECK_COPY.pickerOwnLine(1, 'modifier'))
  })
  it('describes each checkbox by its secondary line', () => {
    const c = checkbox(html, 'Colours')!
    const describedBy = attr(c.input, 'aria-describedby')!
    expect(describedBy).toBeTruthy()
    expect(html).toMatch(new RegExp(`id="${describedBy}"[^>]*>Hunt a colour`))
  })
})

describe('DeckPicker: checkboxes', () => {
  it('checks exactly the chosen decks', () => {
    const html = render()
    expect(hasBool(checkbox(html, 'Colours')!.input, 'checked')).toBe(true)
    expect(hasBool(checkbox(html, 'My streets')!.input, 'checked')).toBe(true)
    expect(hasBool(checkbox(html, 'Modifiers')!.input, 'checked')).toBe(false)
    expect(hasBool(checkbox(html, 'Angles')!.input, 'checked')).toBe(false)
  })
  it('natively disables the own deck with no prompts, and no other checkbox', () => {
    const html = render()
    expect(hasBool(checkbox(html, 'Blank')!.input, 'disabled')).toBe(true)
    expect(plain(checkbox(html, 'Blank')!.label.inner)).toContain(DECK_COPY.pickerOwnLine(0, 'prompt'))
    for (const t of ['Colours', 'My streets', 'Modifiers', 'Angles']) expect(hasBool(checkbox(html, t)!.input, 'disabled'), t).toBe(false)
  })
  it('an unchosen empty own deck stays unchecked and disabled', () => {
    const c = checkbox(render({ chosen: [] }), 'Blank')!
    expect(hasBool(c.input, 'checked')).toBe(false)
    expect(hasBool(c.input, 'disabled')).toBe(true)
  })
  it('disabled (saving) disables both fieldsets; otherwise neither', () => {
    const busy = render({ disabled: true })
    for (const l of [SPIN_COPY.promptDecks, SPIN_COPY.twistDecks]) {
      expect(hasBool(fieldset(busy, l)!.attrs, 'disabled'), l).toBe(true)
      expect(hasBool(fieldset(render(), l)!.attrs, 'disabled'), l).toBe(false)
    }
  })
})

describe('DeckPicker: footer and failure line', () => {
  it('has the Done button and the Manage decks link to /spin/decks', () => {
    const html = render()
    expect(tags(html, 'button').map((b) => plain(b.inner))).toContain(SPIN_COPY.done)
    const link = tags(html, 'a').find((a) => plain(a.inner) === DECK_COPY.manageDecks)!
    expect(link).toBeDefined()
    expect(attr(link.attrs, 'href')).toBe('/spin/decks')
  })
  it('shows the picker-load-failed line only when ownDecksFailed', () => {
    expect(plain(render({ ownDecksFailed: true }))).toContain(DECK_COPY.pickerLoadFailed)
    expect(plain(render({ ownDecksFailed: false }))).not.toContain(DECK_COPY.pickerLoadFailed)
    expect(plain(render())).not.toContain(DECK_COPY.pickerLoadFailed)
  })
  it('still lists the built-ins and the Manage decks link when own decks failed', () => {
    const html = render({ decks: DECKS.filter((d) => !d.own), ownDecksFailed: true })
    expect(checkbox(html, 'Colours')).toBeDefined()
    expect(plain(html)).toContain(DECK_COPY.manageDecks)
  })
  it('renders deck names as text, never markup', () => {
    const html = render({ decks: [own(9, '<img src=x onerror=alert(1)>', 'prompt', 1)] })
    expect(html).not.toContain('<img')
  })
})

describe('SpinView.tsx source (static)', () => {
  const raw = readFileSync(join(process.cwd(), 'src/domains/challenges/ui/SpinView.tsx'), 'utf8')
  const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  it('imports DeckPicker and renders it inside the open picker, passing the chosen decks and ownDecksFailed', () => {
    expect(code).toMatch(/import\s*\{[^}]*\bDeckPicker\b[^}]*\}\s*from\s*['"]\.\/DeckPicker['"]/)
    expect(code).toMatch(/<DeckPicker\b[\s\S]*?\bchosen=\{model\.chosen\}/)
    expect(code).toMatch(/<DeckPicker\b[\s\S]*?\bownDecksFailed=\{ownDecksFailed\}/)
  })
  it('no longer builds the picker rows itself', () => {
    expect(code).not.toMatch(/pickerEntries\(/)
  })
})
