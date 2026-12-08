import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import type { GuessView } from '@/domains/challenges/domain/guess-model'
import { GuessTechnique } from '@/domains/challenges/ui/GuessTechnique'
import { GENRES_ORDER, GENRES_TITLES, PORTRAIT, SHOT_1, SPEC, STREET } from '../../fixtures/guess'

// B8 spec §2.2, §3, §5, §6, §9: the Guess section as the server renders it (static markup, like report-ui.test.ts).
// Props proposal (flagged in the handoff): { shotId, view: non-null GuessView, action({ shotId, technique }) -> GuessResult,
// loadFailed? }. Clicking, Submit, "Checking…" + aria-disabled, the alert lines, router.refresh and the focus move to the
// h2 need a browser: the verifier checks them by hand (as for Report); their copy and mapping are pinned in guess-model and
// guess-action tests.
// Red first: GuessTechnique is a stub that throws.
const TITLES = GENRES_TITLES
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const flat = (html: string) => text(html.replace(/<[^>]*>/g, ''))
const options = GENRES_ORDER.map((slug, i) => ({ slug, title: TITLES[i] ?? '' }))
const open: GuessView = { state: 'open', options }
const revealed = (over: Partial<Extract<GuessView, { state: 'revealed' }>> = {}): GuessView => ({
  state: 'revealed', correct: true, guessTitle: 'Portrait', answer: [{ slug: PORTRAIT, title: 'Portrait' }], ...over,
})
const render = (view: GuessView, extra: { loadFailed?: boolean } = {}) =>
  renderToStaticMarkup(createElement(GuessTechnique, { shotId: SHOT_1, view, action: async () => ({ ok: true as const }), ...extra }))
const tags = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>([\\s\\S]*?)</${name}>`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => text(new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1] ?? '')

describe('GuessTechnique: open', () => {
  let html = ''
  beforeAll(() => {
    html = render(open)
  })
  it('is a region named "Guess the technique": a section labelled by its h2, which is focusable programmatically', () => {
    const section = tags(html, 'section')[0]
    expect(section).toBeDefined()
    const labelledBy = attr(section?.attrs ?? '', 'aria-labelledby')
    expect(labelledBy).not.toBe('')
    const h2 = tags(html, 'h2')[0]
    expect(flat(h2?.inner ?? '')).toBe(SPEC.heading)
    expect(attr(h2?.attrs ?? '', 'id')).toBe(labelledBy)
    expect(attr(h2?.attrs ?? '', 'tabindex')).toBe('-1')
  })
  it('shows the intro line', () => {
    expect(flat(html)).toContain(SPEC.intro)
  })
  it('is a fieldset with the legend, a native radio per lesson (one name, none checked), each named by its lesson title', () => {
    expect(tags(html, 'fieldset')).toHaveLength(1)
    expect(flat(tags(html, 'legend')[0]?.inner ?? '')).toBe(SPEC.legend)
    expect(html).not.toMatch(/role="radiogroup"/)
    const labels = tags(html, 'label').filter((l) => /type="radio"/.test(l.inner))
    expect(labels.map((l) => flat(l.inner).trim())).toEqual([...TITLES])
    const radios = [...html.matchAll(/<input\b[^>]*type="radio"[^>]*>/g)].map((m) => m[0])
    expect(radios).toHaveLength(10)
    expect(new Set(radios.map((r) => attr(r, 'name'))).size).toBe(1)
    expect(attr(radios[0] ?? '', 'name')).not.toBe('')
    expect(radios.every((r) => !/\bchecked\b/.test(r))).toBe(true)
    expect(radios.map((r) => attr(r, 'value'))).toEqual([...GENRES_ORDER])
  })
  it('has the one Submit guess button: a submit button, not disabled, not aria-disabled', () => {
    const b = tags(html, 'button')
    expect(b.map((x) => flat(x.inner).trim())).toEqual([SPEC.submit])
    expect(attr(b[0]?.attrs ?? '', 'type')).toBe('submit')
    expect(b[0]?.attrs).not.toMatch(/\bdisabled\b|aria-disabled/)
  })
  it('has a status region (empty while open) and no alert', () => {
    const status = tags(html, 'div').concat(tags(html, 'p'), tags(html, 'output')).filter((t) => /role="status"/.test(t.attrs))
    expect(status).toHaveLength(1)
    expect(flat(status[0]?.inner ?? '').trim()).toBe('')
    expect(html).not.toMatch(/role="alert"/)
  })
  it('shows no verdict, no answer and no result', () => {
    for (const s of [SPEC.right, SPEC.wrong, 'Answer:', 'Your guess']) expect(flat(html)).not.toContain(s)
  })
  it('sends the lesson slugs of the options and nothing else about the Shot: no tag, no answer, no EXIF', () => {
    // The option labels are legitimate lesson titles (e.g. "Hyperfocal distance"), so strip them and the radio values first.
    const rest = html.replace(/<label\b[\s\S]*?<\/label>/g, '').replace(/\bvalue="[^"]*"/g, '')
    expect(rest).not.toMatch(/\b(aperture|shutter|focal|lens|capstone|correct|answer|iso)\b/i)
    expect(rest).not.toMatch(/f\/\d|1\/\d{2,}|\d\s?mm/i)
  })
})

describe('GuessTechnique: revealed', () => {
  it('a right guess: "Right." in the status region with the guess and the answer, and no picker or Submit', () => {
    const html = render(revealed())
    const status = tags(html, 'div').filter((t) => /role="status"/.test(t.attrs))[0]
    const inside = flat(status?.inner ?? '')
    expect(inside).toContain(SPEC.right)
    expect(inside).toContain('Your guess: Portrait')
    expect(inside).toContain('Answer: Portrait')
    expect(html).not.toMatch(/<fieldset|<legend|type="radio"|<button/)
    expect(flat(html)).not.toContain(SPEC.wrong)
  })
  it('a wrong guess: "Not this time.", the guessed lesson and the answer', () => {
    const html = render(revealed({ correct: false, guessTitle: 'Street' }))
    const inside = flat(tags(html, 'div').filter((t) => /role="status"/.test(t.attrs))[0]?.inner ?? '')
    expect(inside).toContain(SPEC.wrong)
    expect(inside).toContain('Your guess: Street')
    expect(inside).toContain('Answer: Portrait')
    expect(inside).not.toContain(SPEC.right)
  })
  it('the answer titles are links to the lesson pages; two tags make two links in one "Answer:" line', () => {
    const html = render(revealed({ answer: [{ slug: PORTRAIT, title: 'Portrait' }, { slug: STREET, title: 'Street' }] }))
    const links = tags(html, 'a').map((a) => ({ href: attr(a.attrs, 'href'), name: flat(a.inner).trim() }))
    expect(links).toEqual([{ href: `/learn/${PORTRAIT}`, name: 'Portrait' }, { href: `/learn/${STREET}`, name: 'Street' }])
    expect(flat(html)).toContain('Answer: Portrait, Street')
  })
  it('a guess on a lesson that left the course reads the removed-lesson line, never "undefined" or "null"', () => {
    const html = render(revealed({ correct: false, guessTitle: null }))
    expect(flat(html)).toContain(SPEC.removedGuess)
    expect(flat(html)).not.toMatch(/undefined|null/)
  })
  it('renders a hostile lesson title as text', () => {
    const html = render(revealed({ answer: [{ slug: PORTRAIT, title: '<img src=x onerror=alert(1)>' }], guessTitle: '<b>x</b>' }))
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('<b>x</b>')
  })
  it('keeps the h2 focus target and the region name', () => {
    const html = render(revealed())
    expect(flat(tags(html, 'h2')[0]?.inner ?? '')).toBe(SPEC.heading)
    expect(attr(tags(html, 'h2')[0]?.attrs ?? '', 'tabindex')).toBe('-1')
    expect(tags(html, 'section')).toHaveLength(1)
  })
  it('the verdict is words, not an icon or colour alone: icons are aria-hidden, no alert', () => {
    const html = render(revealed())
    for (const svg of html.matchAll(/<svg\b([^>]*)>/g)) expect(svg[1]).toMatch(/aria-hidden="true"/)
    expect(html).not.toMatch(/role="alert"/)
  })
})

describe('GuessTechnique: own guess could not be read', () => {
  let html = ''
  beforeAll(() => {
    html = render(open, { loadFailed: true })
  })
  it('says "Couldn\'t load your guess." with a Try again link, in place of the intro', () => {
    expect(flat(html)).toContain(SPEC.loadFailed)
    expect(flat(html)).not.toContain(SPEC.intro)
    expect(tags(html, 'a').map((a) => flat(a.inner).trim())).toEqual(['Try again'])
  })
  it('offers no picker and no Submit, so a stored guess cannot be answered twice from a stale page', () => {
    expect(html).not.toMatch(/<fieldset|type="radio"|<button/)
  })
  it('is still the region with its h2', () => {
    expect(flat(tags(html, 'h2')[0]?.inner ?? '')).toBe(SPEC.heading)
  })
})
