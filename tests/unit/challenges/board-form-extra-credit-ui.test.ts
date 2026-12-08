import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { SpinDeck } from '@/domains/challenges/domain/spin-decks'

// B9 BoardForm extra credit switch (design spec B9 §2.1, §3.1, §5, §6, §9). Red first: BoardForm renders no switch yet.
// The repo has no DOM library (see board-targets-ui.test.ts), so this is the first server render only; clicks, the pending
// state and the create call cannot be exercised here. What stands in for them:
//   - template change and "back to Weekly" are proved on the pure model (board-form-model.test.ts: setTemplate, setExtraCredit);
//   - the payload is proved through extraCreditIntent there, plus the static source checks at the bottom (no hard-coded null,
//     the switch is disabled by `pending`), which are brittle on purpose and name what they guard.
// The Template radios and the initial state are forced the way board-targets-ui.test.ts does it.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: vi.fn() }))
const form = vi.hoisted(() => ({ force: {} as Record<string, unknown> }))
vi.mock('@/domains/challenges/domain/board-form-model', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/domains/challenges/domain/board-form-model')>()
  return { ...actual, initialBoardForm: (...a: Parameters<typeof actual.initialBoardForm>) => ({ ...actual.initialBoardForm(...a), ...form.force }) }
})
const { BoardForm } = await import('@/domains/challenges/ui/BoardForm')

const LABEL = 'Add extra credit (optional)'
const HELPER = 'A hard twist is picked at random when you create the board. Members can try it; it never counts toward shots each.'
const decks: SpinDeck[] = [{ slug: 'colours', title: 'Colours', summary: 's', kind: 'prompt', prompts: [{ key: 'red', text: 'Find red' }] }]

const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const plain = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const tags = (html: string, tag: string) =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i').exec(attrs)?.[1]
const has = (attrs: string, name: string) => new RegExp(`(?:^|\\s)${name}(?:=|\\s|$)`, 'i').test(attrs)

const renderForm = (force: Record<string, unknown> = {}) => {
  form.force = force
  try {
    return renderToStaticMarkup(createElement(BoardForm, { decks, nowIso: '2026-10-17T09:00:00.000Z', create: async () => ({ ok: false as const, error: 'server_error' as const }) }))
  } finally {
    form.force = {}
  }
}
/** The switch: an input with role="switch". */
const switchOf = (html: string) => tags(html, 'input').find((i) => attr(i.attrs, 'role') === 'switch')
const labelFor = (html: string, id: string) => tags(html, 'label').find((l) => attr(l.attrs, 'for') === id)

describe('BoardForm: extra credit switch on a Weekly board', () => {
  it('shows a native checkbox with role="switch", named "Add extra credit (optional)" by its label, unchecked by default', () => {
    const html = renderForm()
    const sw = switchOf(html)
    expect(sw).toBeDefined()
    expect(attr(sw!.attrs, 'type')).toBe('checkbox')
    expect(has(sw!.attrs, 'checked')).toBe(false)
    const id = attr(sw!.attrs, 'id')
    expect(id).toBe('board-extra-credit')
    expect(plain(labelFor(html, id!)?.inner ?? '')).toBe(LABEL)
  })

  it('describes the switch with the helper line (aria-describedby points at a paragraph with the spec text)', () => {
    const html = renderForm()
    const describedBy = attr(switchOf(html)!.attrs, 'aria-describedby')
    expect(describedBy).toBe('board-extra-credit-helper')
    const helper = tags(html, 'p').find((p) => attr(p.attrs, 'id') === describedBy)
    expect(plain(helper?.inner ?? '')).toBe(HELPER)
  })

  it('is not disabled before a submit (pending only disables it)', () => {
    expect(has(switchOf(renderForm())!.attrs, 'disabled')).toBe(false)
  })

  it('shows checked when the form state has extra credit on', () => {
    expect(has(switchOf(renderForm({ extraCredit: true }))!.attrs, 'checked')).toBe(true)
  })

  it('sits after Ends and before the Create and invite button', () => {
    const html = renderForm()
    const at = html.indexOf('id="board-extra-credit"')
    expect(at).toBeGreaterThan(html.indexOf('id="board-ends"'))
    expect(at).toBeLessThan(html.indexOf('Create and invite'))
  })

  it('has the label and the helper once each, in the form only', () => {
    const html = plain(renderForm())
    expect(html.split(LABEL)).toHaveLength(2)
    expect(html.split(HELPER)).toHaveLength(2)
  })

  it('the Weekly card reads "7 days, optional extra credit." and the old line is gone', () => {
    const html = renderForm()
    const weekly = tags(html, 'label').find((l) => plain(l.inner).startsWith('Weekly board'))
    expect(plain(weekly?.inner ?? '')).toContain('7 days, optional extra credit.')
    expect(plain(html)).not.toContain('Runs 7 days, then closes.')
  })
})

describe('BoardForm: no extra credit switch on other templates', () => {
  it.each([
    ['Plain', 'plain'],
    ['Blind Swap', 'blind_swap'],
  ])('%s has no switch and no helper', (_name, template) => {
    const html = renderForm({ template, endsDate: '' })
    expect(switchOf(html)).toBeUndefined()
    expect(plain(html)).not.toContain(LABEL)
    expect(plain(html)).not.toContain(HELPER)
  })

  it('a stale "on" in the state does not show a switch on Plain or Blind Swap', () => {
    for (const template of ['plain', 'blind_swap']) expect(switchOf(renderForm({ template, extraCredit: true }))).toBeUndefined()
  })

  it('Plain and Blind Swap keep their own card lines', () => {
    const html = plain(renderForm({ template: 'plain' }))
    expect(html).toContain('No preset rules. Add an end date if you want one.')
    expect(html).toContain('Each member spins a target for someone else. Nobody knows who spun theirs.')
  })
})

// Static source checks for what a first render cannot show. They name the seam, so a rewrite that keeps the behaviour
// should update them, not delete them.
describe('BoardForm source: the switch and the create payload', () => {
  const src = readFileSync(join(__dirname, '../../../src/domains/challenges/ui/BoardForm.tsx'), 'utf8')

  it('the create call sends the model intent, never a hard-coded null and never a text or ref', () => {
    expect(src).toMatch(/extraCredit:\s*extraCreditIntent\(form\)/)
    expect(src).not.toMatch(/extraCredit:\s*null/)
    expect(src).not.toMatch(/extraCredit(Text|Ref)\s*:/)
  })

  it('the switch is disabled while pending, like the select and fieldsets of the same form', () => {
    const at = src.indexOf('id="board-extra-credit"')
    expect(at).toBeGreaterThan(-1)
    // From the opening <input to its self-closing "/>" (an onChange arrow inside would end a naive [^>]* match).
    const input = src.slice(src.lastIndexOf('<input', at), src.indexOf('/>', at))
    expect(input).toMatch(/disabled=\{pending\}/)
    expect(input).toMatch(/role="switch"/)
  })
})
