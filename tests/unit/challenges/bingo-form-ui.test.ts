import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { SpinDeck } from '@/domains/challenges/domain/spin-decks'
import { attr, plain, tags } from './bingo-support'

// Red first (B7, design spec B7-bingo.md §2.1, §3.1, §5.1, §9 "Accessible handles"): the New board form with Photo Bingo. Initial
// server render only, like board-targets-ui.test.ts: the first state is forced (Bingo is a state the user reaches by clicking).
// What a static render cannot show is listed at the bottom for the verifier.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: vi.fn() }))
const form = vi.hoisted(() => ({ force: {} as Record<string, unknown> }))
vi.mock('@/domains/challenges/domain/board-form-model', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/domains/challenges/domain/board-form-model')>()
  return { ...actual, initialBoardForm: (...a: Parameters<typeof actual.initialBoardForm>) => ({ ...actual.initialBoardForm(...a), ...form.force }) }
})
const { BoardForm } = await import('@/domains/challenges/ui/BoardForm')

const deck = (slug: string, n: number): SpinDeck => ({
  slug, title: slug === 'colours' ? 'Colours' : 'Subjects', summary: 's', kind: 'prompt',
  prompts: Array.from({ length: n }, (_, i) => ({ key: `k${i + 1}`, text: `${slug} ${i + 1}` })),
})
const render = (force: Record<string, unknown>, decks: SpinDeck[] = [deck('colours', 6), deck('subjects', 6)]) => {
  form.force = { template: 'bingo', gridSize: 3, endsDate: '', chosen: decks.map((d) => d.slug), ...force }
  try {
    return renderToStaticMarkup(createElement(BoardForm, { decks, nowIso: '2026-10-17T09:00:00.000Z', create: async () => ({ ok: false as const, error: 'server_error' as const }) }))
  } finally {
    form.force = {}
  }
}
// Fieldsets nest, so each is read from its own opening tag to the next closing tag.
const group = (html: string, legend: string) =>
  html.split('<fieldset').slice(1).map((part) => ({ inner: part.slice(0, part.indexOf('</fieldset>')) })).find((f) => plain(tags(f.inner, 'legend')[0]?.inner ?? '') === legend)
const radios = (html: string, name?: string) => tags(html, 'input').filter((i) => attr(i.attrs, 'type') === 'radio' && (name === undefined || attr(i.attrs, 'name') === name))
const checked = (r: { attrs: string }) => attr(r.attrs, 'checked') !== undefined
const labelOf = (inner: string, n: number) => plain(tags(inner, 'label')[n]?.inner ?? '')

describe('BoardForm: the Photo Bingo template card', () => {
  it('is the fourth radio in the Template group, after Weekly, Plain and Blind Swap, titled "Photo Bingo" with its line', () => {
    const t = group(render({}), 'Template')!
    expect(t).toBeDefined()
    expect(radios(t.inner, 'template')).toHaveLength(4)
    const labels = tags(t.inner, 'label').map((l) => plain(l.inner))
    expect(labels.map((l) => l.split(' ').slice(0, 2).join(' '))).toEqual(['Weekly board', 'Plain board', 'Blind Swap', 'Photo Bingo'])
    expect(labels[3]).toBe('Photo Bingo A card of prompts. Post a shot to mark one, then go for a line or the full card.')
  })
  it('is checked only when Bingo is the template (Weekly checked on the form\'s first render: the negative twin)', () => {
    expect(radios(group(render({}), 'Template')!.inner, 'template').map(checked)).toEqual([false, false, false, true])
    expect(radios(group(render({ template: 'weekly' }), 'Template')!.inner, 'template').map(checked)).toEqual([true, false, false, false])
  })
})

describe('BoardForm: Card size', () => {
  it('is a group named "Card size" with two radios, 3 × 3 checked by default', () => {
    const g = group(render({}), 'Card size')!
    expect(g).toBeDefined()
    const r = radios(g.inner)
    expect(r).toHaveLength(2)
    expect(r.map(checked)).toEqual([true, false])
    expect(labelOf(g.inner, 0)).toBe('3 × 3 9 prompts. Good for one walk.')
    expect(labelOf(g.inner, 1)).toBe('5 × 5 25 prompts. Good for a week.')
  })
  it('checks 5 × 5 when the form holds 5', () => {
    expect(radios(group(render({ gridSize: 5 }), 'Card size')!.inner).map(checked)).toEqual([false, true])
  })
  it('is not shown for the other templates', () => {
    for (const template of ['weekly', 'plain', 'blind_swap']) expect(group(render({ template }), 'Card size')).toBeUndefined()
  })
})

describe('BoardForm: what Photo Bingo hides', () => {
  it('no Challenge group or line, no assign group, no Target reel or Spin, no Shots each', () => {
    const html = render({ challenge: 'separate' })
    expect(group(html, 'Challenge')).toBeUndefined()
    expect(group(html, 'How targets are set')).toBeUndefined()
    expect(radios(html, 'challenge')).toEqual([])
    expect(radios(html, 'assign')).toEqual([])
    expect(html).not.toContain('aria-label="Target reel"')
    expect(tags(html, 'button').map((b) => plain(b.inner))).not.toContain('Spin')
    expect(tags(html, 'select')).toEqual([])
    expect(plain(html)).not.toContain('Shots each')
    expect(plain(html)).not.toContain('Challenge')
  })
  it('Weekly shows all of those again (the positive twin)', () => {
    const html = render({ template: 'weekly', endsDate: '2026-10-24' })
    expect(group(html, 'Challenge')).toBeDefined()
    expect(html).toContain('aria-label="Target reel"')
    expect(plain(html)).toContain('Shots each')
    expect(group(html, 'Card size')).toBeUndefined()
  })
  it('Blind Swap still shows its read-only Challenge line and Shots each, and no Card size', () => {
    const html = render({ template: 'blind_swap' })
    expect(plain(html)).toContain('Shots each')
    expect(group(html, 'Card size')).toBeUndefined()
  })
})

describe('BoardForm: the prompt count helper', () => {
  const helper = (html: string) => tags(html, 'p').map((p) => plain(p.inner)).find((t) => t.startsWith('Your decks have') || t.startsWith('Choose decks to fill'))
  it('names how many different prompts the chosen decks hold and what the card needs: 3 × 3 needs 9', () => {
    expect(helper(render({}))).toBe('Your decks have 12 different prompts. A 3 × 3 card needs 9.')
  })
  it('5 × 5 recounts against 25', () => {
    expect(helper(render({ gridSize: 5 }))).toBe('Your decks have 12 different prompts. A 5 × 5 card needs 25.')
  })
  it('counts distinct prompts of the chosen decks only: one deck of 4', () => {
    expect(helper(render({ chosen: ['colours'] }, [deck('colours', 4), deck('subjects', 6)]))).toBe('Your decks have 4 different prompts. A 3 × 3 card needs 9.')
  })
  it('says "1 different prompt" for one', () => {
    expect(helper(render({}, [deck('colours', 1)]))).toBe('Your decks have 1 different prompt. A 3 × 3 card needs 9.')
  })
  it('shows live numbers below the need without error styling: no alert, no aria-invalid, no error line', () => {
    const html = render({ gridSize: 5 }, [deck('colours', 6), deck('subjects', 7)])
    expect(helper(html)).toBe('Your decks have 13 different prompts. A 5 × 5 card needs 25.')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('aria-invalid')
  })
  it('with no deck chosen: "Choose decks to fill the card."', () => {
    expect(helper(render({ chosen: [] }))).toBe('Choose decks to fill the card.')
  })
  it('is not on the other templates', () => {
    expect(helper(render({ template: 'weekly', endsDate: '2026-10-24' }))).toBeUndefined()
  })
})

describe('BoardForm: Ends and the DOM order for Photo Bingo', () => {
  it('Ends is optional and empty, with the Plain helper "Optional. Leave it empty to keep the board open."', () => {
    const html = render({})
    expect(attr(tags(html, 'input').find((i) => attr(i.attrs, 'id') === 'board-ends')!.attrs, 'value') ?? '').toBe('')
    expect(plain(html)).toContain('Optional. Leave it empty to keep the board open.')
    expect(plain(html)).not.toContain('The board closes at the end of this day.')
  })
  it('puts Template, Name, Card size, Decks, the helper, Timer, Ends and the submit in focus order', () => {
    const html = render({})
    const at = (needle: string) => html.indexOf(needle)
    const order = ['>Template<', '>Name<', '>Card size<', '>Decks<', 'Your decks have', '>Timer<', '>Ends<', '>Create and invite<'].map(at)
    expect(order.every((i) => i >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
  it('keeps the submit label "Create and invite"', () => {
    expect(tags(render({}), 'button').map((b) => plain(b.inner))).toContain('Create and invite')
  })
})

// Not coverable statically; the verifier checks these by hand (spec §4, §9 "Manual verifier checks"):
//   - choosing Photo Bingo then 5 × 5, and the helper recounting on every deck toggle (the state model is covered in bingo-form-model);
//   - submit with too few prompts: nothing is sent, the checked Card size radio gets aria-invalid="true" and focus, and the error
//     text starts "Your decks have" and contains "card needs";
//   - the create call sends { template: 'bingo', targetMode: 'grid', assignMode: null, sharedTarget: null, gridSize: 3 | 5,
//     shotsRequired: 3 } (BoardForm hard-codes gridSize: null today; toSettings and createBoardAction are covered separately);
//   - leaving Bingo brings Challenge, the reel and Shots each back with their earlier values;
//   - a server pool_too_small / grid_size result shows the server wording on the Card size field.
