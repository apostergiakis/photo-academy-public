import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { SpinDeck } from '@/domains/challenges/domain/spin-decks'

// S6 red-first (design spec S6-own-decks.md §2, §3, §6, §9). Initial server render only (no DOM, no state changes):
// interactions are pinned by the model tests and the final E2E. The client components call server actions, so the
// action module is mocked; nothing here reaches Supabase.
vi.mock('@/domains/challenges/server/deck-actions', () => {
  const action = async () => ({ ok: false, error: 'server_error' })
  return { createDeck: action, renameDeck: action, deleteDeck: action, addPrompt: action, editPrompt: action, removePrompt: action, copyBuiltinDeck: action }
})
// useRouter throws outside a mounted app router; the first render never navigates.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
const { DeckList } = await import('@/domains/challenges/ui/DeckList')
const { DeckEditor } = await import('@/domains/challenges/ui/DeckEditor')

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const plain = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const tags = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1]
const section = (html: string, heading: string) => {
  const s = tags(html, 'section').find((t) => plain(tags(t.inner, 'h2')[0]?.inner ?? '') === heading)
  return s ? { ...s, labelledBy: attr(s.attrs, 'aria-labelledby'), h2Id: attr(/<h2\b([^>]*)>/.exec(s.inner)?.[1] ?? '', 'id') } : undefined
}
const buttonByName = (html: string, name: string) =>
  tags(html, 'button').find((b) => (attr(b.attrs, 'aria-label') ?? plain(b.inner)) === name)

const builtin = (slug: string, title: string, summary: string, kind: SpinDeck['kind'], n: number): SpinDeck => ({
  slug, title, summary, kind, prompts: Array.from({ length: n }, (_, i) => ({ key: `${slug}-${i}`, text: `t${i}` })),
})
const own = (n: number, title: string, kind: SpinDeck['kind'], count: number): SpinDeck => ({
  slug: id(n), title, summary: '', kind, own: true, prompts: Array.from({ length: count }, (_, i) => ({ key: id(1000 + i), text: `p${i}` })),
})
const BUILTINS = [
  builtin('colours', 'Colours', 'Hunt a colour, not an object.', 'prompt', 12),
  builtin('modifiers', 'Modifiers', 'Ways to change how you shoot.', 'modifier', 1),
]
const renderList = (props: { own: readonly SpinDeck[] | null; builtins?: readonly SpinDeck[]; deleted?: boolean }) =>
  renderToStaticMarkup(createElement(DeckList, { builtins: BUILTINS, ...props }))

describe('DeckList: Your decks section', () => {
  const html = renderList({ own: [own(1, 'My streets', 'prompt', 3), own(2, 'Angles', 'modifier', 1)] })
  const mine = section(html, 'Your decks')!

  it('is a region labelled by its h2 "Your decks"', () => {
    expect(mine).toBeDefined()
    expect(mine.labelledBy).toBe(mine.h2Id)
    expect(mine.labelledBy).toBeTruthy()
  })
  it('links each own deck to its editor, in the given (oldest first) order, named by the deck name', () => {
    expect(tags(mine.inner, 'a').map((a) => attr(a.attrs, 'href'))).toEqual([`/spin/decks/${id(1)}`, `/spin/decks/${id(2)}`])
    expect(plain(tags(mine.inner, 'a')[0]!.inner)).toContain('My streets')
    expect(plain(tags(mine.inner, 'a')[1]!.inner)).toContain('Angles')
  })
  it('shows the meta line per row: kind and count, singular at 1', () => {
    expect(plain(mine.inner)).toContain('Prompt deck · 3 prompts')
    expect(plain(mine.inner)).toContain('Twist deck · 1 twist')
  })
  it('renders own decks as a ul and does not show the empty line', () => {
    expect(mine.inner).toMatch(/<ul\b/)
    expect(plain(mine.inner)).not.toContain('No decks of your own yet')
  })
  it('has a New deck disclosure button, collapsed, controlling the (unrendered) form', () => {
    const b = buttonByName(mine.inner, 'New deck')!
    expect(b).toBeDefined()
    expect(attr(b.attrs, 'aria-expanded')).toBe('false')
    expect(attr(b.attrs, 'aria-controls')).toBeTruthy()
    expect(mine.inner).not.toContain('Create deck')
  })
  it('renders deck names as text, never markup', () => {
    const evil = renderList({ own: [own(3, '<script>alert(1)</script>', 'prompt', 1)] })
    expect(evil).not.toContain('<script')
    expect(text(evil)).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })
})

describe('DeckList: empty and failed own decks', () => {
  it('no own decks: the empty line, New deck still there', () => {
    const mine = section(renderList({ own: [] }), 'Your decks')!
    expect(plain(mine.inner)).toContain('No decks of your own yet. Make one with New deck, or copy a built-in deck below.')
    expect(buttonByName(mine.inner, 'New deck')).toBeDefined()
    expect(tags(mine.inner, 'a')).toHaveLength(0)
  })
  it('own decks failed: the failed line, New deck hidden, no empty line; built-ins and Copy still work', () => {
    const html = renderList({ own: null })
    const mine = section(html, 'Your decks')!
    expect(plain(mine.inner)).toContain("Couldn't load your decks. Reload to try again.")
    expect(plain(mine.inner)).not.toContain('No decks of your own yet')
    expect(buttonByName(html, 'New deck')).toBeUndefined()
    const copy = buttonByName(html, 'Copy Colours')!
    expect(copy).toBeDefined()
    expect(attr(copy.attrs, 'aria-disabled')).toBeUndefined()
  })
  it('the failed line is announced as text in the section, not as an alert that steals focus', () => {
    expect(renderList({ own: null })).not.toContain('role="alert"')
  })
})

describe('DeckList: Built-in decks section', () => {
  const html = renderList({ own: [] })
  const built = section(html, 'Built-in decks')!

  it('is a region labelled by its h2, with the lead line', () => {
    expect(built).toBeDefined()
    expect(built.labelledBy).toBe(built.h2Id)
    expect(plain(built.inner)).toContain('Copying makes your own version. The built-in deck stays as it is.')
  })
  it('lists each built-in as a row with title, summary and meta, and no link (there is no detail page)', () => {
    expect(tags(built.inner, 'a')).toHaveLength(0)
    const rows = tags(built.inner, 'li')
    expect(rows).toHaveLength(2)
    expect(plain(rows[0]!.inner)).toContain('Colours')
    expect(plain(rows[0]!.inner)).toContain('Hunt a colour, not an object.')
    expect(plain(rows[0]!.inner)).toContain('Prompt deck · 12 prompts')
    expect(plain(rows[1]!.inner)).toContain('Twist deck · 1 twist')
  })
  it('has one Copy button per built-in, visible text "Copy", accessible name "Copy <title>", and the only buttons in the section', () => {
    const buttons = tags(built.inner, 'button')
    expect(buttons.map((b) => attr(b.attrs, 'aria-label'))).toEqual(['Copy Colours', 'Copy Modifiers'])
    for (const b of buttons) expect(plain(b.inner)).toBe('Copy')
  })
  it('submits the built-in slug in a hidden field of a one-button form (works without JavaScript)', () => {
    const forms = tags(built.inner, 'form')
    expect(forms).toHaveLength(2)
    const hidden = (f: { inner: string }) => (f.inner.match(/<input\b[^>]*>/g) ?? []).find((i) => i.includes('type="hidden"') && i.includes('name="slug"'))
    expect(hidden(forms[0]!)).toContain('value="colours"')
    expect(hidden(forms[1]!)).toContain('value="modifiers"')
  })
  it('does not show the built-ins inside the Your decks region', () => {
    expect(plain(section(html, 'Your decks')!.inner)).not.toContain('Hunt a colour')
  })
})

describe('DeckList: deck cap (50)', () => {
  const full = Array.from({ length: 50 }, (_, i) => own(i + 1, `Deck ${i + 1}`, 'prompt', 1))
  const CAP = 'You have 50 decks, the most you can keep. Delete one to make another.'

  it('at 50 own decks: the cap line shows under the h2', () => {
    expect(plain(section(renderList({ own: full }), 'Your decks')!.inner)).toContain(CAP)
  })
  it('at 50: New deck and every Copy are aria-disabled and described by the cap line (still focusable, not native disabled)', () => {
    const html = renderList({ own: full })
    const capId = [...html.matchAll(/<(p|div)\b[^>]*\bid="([^"]*)"[^>]*>([^<]*)</g)].find((m) => (m[3] ?? '').includes('You have 50 decks'))?.[2]
    expect(capId).toBeTruthy()
    for (const name of ['New deck', 'Copy Colours', 'Copy Modifiers']) {
      const b = buttonByName(html, name)!
      expect(attr(b.attrs, 'aria-disabled'), name).toBe('true')
      expect(attr(b.attrs, 'aria-describedby'), name).toBe(capId)
      expect(b.attrs, name).not.toMatch(/(?<![-\w])disabled(=|\s|$)/)
    }
  })
  it('at 49: no cap line and nothing aria-disabled', () => {
    const html = renderList({ own: full.slice(0, 49) })
    expect(plain(html)).not.toContain('the most you can keep')
    expect(html).not.toContain('aria-disabled')
  })
  it('the cap line is not shown when the own decks failed to load', () => {
    expect(plain(renderList({ own: null }))).not.toContain('the most you can keep')
  })
})

describe('DeckList: status line after a delete', () => {
  it('?deleted=1: a role=status line with the deleted text, focusable by script (tabindex -1)', () => {
    const html = renderList({ own: [], deleted: true })
    const status = tags(html, 'p').concat(tags(html, 'div')).find((t) => attr(t.attrs, 'role') === 'status')!
    expect(status).toBeDefined()
    expect(plain(status.inner)).toBe('Deck deleted. Past spins from it stay in Recent spins.')
    expect(attr(status.attrs, 'tabindex')).toBe('-1')
  })
  it('without the flag there is no status line text', () => {
    expect(plain(renderList({ own: [] }))).not.toContain('Deck deleted')
    expect(plain(renderList({ own: [], deleted: false }))).not.toContain('Deck deleted')
  })
})

describe('DeckEditor: prompt deck', () => {
  const deck = { id: id(1), name: 'My streets', kind: 'prompt' as const, prompts: [{ id: id(11), text: 'A red door' }, { id: id(12), text: 'Wet pavement' }] }
  const html = renderToStaticMarkup(createElement(DeckEditor, { deck }))

  it('has one h1 with the deck name and the meta line', () => {
    expect(tags(html, 'h1')).toHaveLength(1)
    expect(plain(tags(html, 'h1')[0]!.inner)).toBe('My streets')
    expect(plain(html)).toContain('Prompt deck · 2 prompts')
  })
  it('has a rename form: label "Deck name", input prefilled, Save name', () => {
    const input = (html.match(/<input\b[^>]*>/g) ?? []).find((i) => i.includes('value="My streets"'))!
    expect(input).toBeDefined()
    const inputId = attr(input, 'id')!
    expect(html).toMatch(new RegExp(`<label\\b[^>]*for="${inputId}"[^>]*>Deck name</label>`))
    expect(buttonByName(html, 'Save name')).toBeDefined()
  })
  it('has a Prompts section with the add form: label "New prompt", hint, Add', () => {
    const s = section(html, 'Prompts')!
    expect(s).toBeDefined()
    expect(s.labelledBy).toBe(s.h2Id)
    expect(s.inner).toMatch(/<label\b[^>]*>New prompt<\/label>/)
    expect(plain(s.inner)).toContain('One thing to photograph, up to 120 characters.')
    expect(buttonByName(s.inner, 'Add')).toBeDefined()
  })
  it('lists prompts in an ol in the given (position) order', () => {
    const ol = tags(html, 'ol')
    expect(ol).toHaveLength(1)
    const rows = tags(ol[0]!.inner, 'li')
    expect(rows.map((r) => plain(r.inner))).toEqual([expect.stringContaining('A red door'), expect.stringContaining('Wet pavement')])
  })
  it('names each row button by its text, and hides the icons from assistive tech', () => {
    expect(buttonByName(html, 'Edit A red door')).toBeDefined()
    expect(buttonByName(html, 'Remove A red door')).toBeDefined()
    expect(buttonByName(html, 'Edit Wet pavement')).toBeDefined()
    expect(buttonByName(html, 'Remove Wet pavement')).toBeDefined()
    for (const svg of html.match(/<svg\b[^>]*>/g) ?? []) expect(svg).toContain('aria-hidden="true"')
  })
  it('has a Delete deck section: help line and a collapsed Delete deck button; the confirm is not open', () => {
    const s = section(html, 'Delete deck')!
    expect(s).toBeDefined()
    expect(plain(s.inner)).toContain('Deleting a deck removes its prompts. Spins you already saved stay.')
    expect(buttonByName(s.inner, 'Delete deck')).toBeDefined()
    expect(html).not.toContain('Keep deck')
    expect(html).not.toContain('role="group"')
  })
  it('has no empty line and no cap line', () => {
    expect(plain(html)).not.toContain('No prompts yet')
    expect(plain(html)).not.toContain('the most it can hold')
  })
  it('has a single hidden status region for announcements and no alert until something fails', () => {
    expect(html).toMatch(/role="status"/)
    expect(html).not.toContain('role="alert"')
  })
})

describe('DeckEditor: twist deck', () => {
  const deck = { id: id(2), name: 'Angles', kind: 'modifier' as const, prompts: [{ id: id(21), text: 'From ground level' }] }
  const html = renderToStaticMarkup(createElement(DeckEditor, { deck }))
  it('says twist everywhere the learner reads', () => {
    expect(plain(html)).toContain('Twist deck · 1 twist')
    expect(section(html, 'Twists')).toBeDefined()
    expect(section(html, 'Prompts')).toBeUndefined()
    expect(html).toMatch(/<label\b[^>]*>New twist<\/label>/)
    expect(plain(html)).toContain('One way to shoot, up to 120 characters.')
    expect(plain(html)).toContain('Deleting a deck removes its prompts.') // spec §5 gives one delete help line for both kinds
  })
  it('names row buttons by the twist text', () => {
    expect(buttonByName(html, 'Edit From ground level')).toBeDefined()
    expect(buttonByName(html, 'Remove From ground level')).toBeDefined()
  })
})

describe('DeckEditor: empty and capped', () => {
  it('prompt deck with no prompts: the empty line under the list heading, Add still available, no list rows', () => {
    const html = renderToStaticMarkup(createElement(DeckEditor, { deck: { id: id(3), name: 'Blank', kind: 'prompt', prompts: [] } }))
    expect(plain(html)).toContain("No prompts yet. Add a few things you'd like to photograph, then spin this deck.")
    expect(plain(html)).toContain('Prompt deck · 0 prompts')
    expect(buttonByName(html, 'Add')).toBeDefined()
    expect(tags(html, 'li')).toHaveLength(0)
  })
  it('twist deck with no twists: the twist empty line', () => {
    const html = renderToStaticMarkup(createElement(DeckEditor, { deck: { id: id(4), name: 'Blank', kind: 'modifier', prompts: [] } }))
    expect(plain(html)).toContain('No twists yet. Add a few ways to shoot, then use this deck as a twist.')
  })
  const prompts = (n: number) => Array.from({ length: n }, (_, i) => ({ id: id(5000 + i), text: `Prompt ${i}` }))
  it('at 200 prompts: the Add form is replaced by the cap line', () => {
    const html = renderToStaticMarkup(createElement(DeckEditor, { deck: { id: id(5), name: 'Full', kind: 'prompt', prompts: prompts(200) } }))
    expect(plain(html)).toContain('This deck has 200 prompts, the most it can hold. Remove one to add another.')
    expect(buttonByName(html, 'Add')).toBeUndefined()
    expect(html).not.toMatch(/<label\b[^>]*>New prompt<\/label>/)
  })
  it('at 199 prompts: Add form present, no cap line', () => {
    const html = renderToStaticMarkup(createElement(DeckEditor, { deck: { id: id(6), name: 'Almost', kind: 'prompt', prompts: prompts(199) } }))
    expect(buttonByName(html, 'Add')).toBeDefined()
    expect(plain(html)).not.toContain('the most it can hold')
  })
  it('renders prompt text and the deck name as text, never markup', () => {
    const html = renderToStaticMarkup(createElement(DeckEditor, { deck: { id: id(7), name: '<b>Name</b>', kind: 'prompt', prompts: [{ id: id(71), text: '<img src=x onerror=alert(1)>' }] } }))
    expect(html).not.toContain('<b>Name')
    expect(html).not.toContain('<img')
    expect(text(html)).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })
})
