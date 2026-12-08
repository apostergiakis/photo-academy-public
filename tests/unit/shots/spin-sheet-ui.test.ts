import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Destination, PostDestination, SpinDestination } from '@/domains/shots/domain/upload-sheet-model'

// S5 red-first (spec §2 Upload sheet, §3, §5, §9): the UploadSheet's "Spins" optgroup, rendered to static HTML.
// Spin destinations arrive in the same `destinations` prop as assignments (the implementer widens its type; the cast
// below goes away). Dates: the clock is faked so "Timer running" is deterministic.
const nav = vi.hoisted(() => ({ path: '/shots' }))
vi.mock('next/navigation', () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('post'),
}))
const { UploadSheet } = await import('@/domains/shots/ui/UploadSheet')

const NOW = new Date('2026-10-17T12:00:00Z')
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const spin = (n: number, o: { prompt?: string; twist?: string | null; ageDays?: number; endsInMin?: number | null } = {}): SpinDestination => ({
  kind: 'spin', slug: `spin:${id(n)}`, spinId: id(n), title: o.prompt ?? `Prompt ${n}`, twist: o.twist ?? null,
  spunAt: new Date(NOW.getTime() - (o.ageDays ?? n) * 86_400_000).toISOString(),
  timerEndsAt: o.endsInMin == null ? null : new Date(NOW.getTime() + o.endsInMin * 60_000).toISOString(),
})
const drill: Destination = { slug: 'composition/follow-me', title: 'Follow me', courseTitle: 'Composition', kind: 'capstone', covers: [{ slug: 'composition/leading-lines', title: 'Leading lines' }] }
const text = (s: string) => s.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const render = (dests: PostDestination[], path = '/shots') => {
  nav.path = path
  const html = renderToStaticMarkup(createElement(UploadSheet, { destinations: dests, owner: id(0) }))
  return /<dialog\b[\s\S]*<\/dialog>/.exec(html)?.[0] ?? ''
}
const selectOf = (html: string) => /<select\b[^>]*id="upload-destination"[\s\S]*?<\/select>/.exec(html)?.[0] ?? ''
const options = (html: string) => [...selectOf(html).matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map((m) => ({ value: /value="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? '', selected: /\bselected\b/.test(m[1] ?? ''), text: strip(m[2] ?? '') }))
const groups = (html: string) => [...selectOf(html).matchAll(/<optgroup\b[^>]*label="([^"]*)"/g)].map((m) => text(m[1] ?? ''))
const selected = (html: string) => options(html).filter((o) => o.selected).map((o) => o.value)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

describe('UploadSheet Spins group', () => {
  it('lists an optgroup labelled "Spins" before the course groups', () => {
    const html = render([drill, spin(1, { prompt: 'Something red' })])
    expect(groups(html)).toEqual(['Spins', 'Composition'])
    const sel = selectOf(html)
    expect(sel.indexOf('value="spin:')).toBeGreaterThan(-1)
    expect(sel.indexOf('value="spin:')).toBeLessThan(sel.indexOf('value="composition/follow-me"'))
  })
  it('words the active spin "prompt · Timer running" and another spin "prompt · Twist: twist · when"', () => {
    const html = render([
      spin(1, { prompt: 'Something red', ageDays: 0.01, endsInMin: 30 }),
      spin(2, { prompt: 'Doors', twist: 'Shoot from ground level', ageDays: 1 }),
      spin(3, { prompt: 'Find Aperture in the wild', ageDays: 5 }),
    ])
    const t = options(html).map((o) => o.text)
    expect(t[1]).toBe('Something red · Timer running') // [0] is the empty option
    expect(t[2]).toMatch(/^Doors · Twist: Shoot from ground level · \S+/)
    expect(t[3]).toMatch(/^Find Aperture in the wild · \S+/)
    expect(t[3]).not.toContain('Twist')
  })
  it('puts the active spin first, then at most five newest others: six spin options, never seven', () => {
    const many = [1, 2, 3, 4, 5, 6, 7].map((n) => spin(n))
    const html = render([drill, spin(20, { ageDays: 0.01, endsInMin: 30 }), ...many])
    const values = options(html).map((o) => o.value)
    expect(values.filter((v) => v.startsWith('spin:'))).toEqual([spin(20).slug, ...[1, 2, 3, 4, 5].map((n) => spin(n).slug)])
  })
  it('keys spin options `spin:<uuid>`, apart from the assignment slugs', () => {
    expect(options(render([drill, spin(1)])).map((o) => o.value)).toEqual(['', spin(1).slug, 'composition/follow-me'])
  })
  it('renders no optgroup with an empty or undefined label when there are spins and no assignments', () => {
    const html = render([spin(1)])
    expect(groups(html)).toEqual(['Spins'])
    expect(html).not.toContain('label="undefined"')
  })
  it('reads "Choose a spin or assignment" as the empty option when spins are listed', () => {
    expect(options(render([drill, spin(1)]))[0]).toMatchObject({ value: '', text: 'Choose a spin or assignment' })
  })
  // Guard (passes today, must stay green): a spin-only list is not "nothing to post to".
  it('keeps the select enabled and shows no "Nothing to post to yet" helper when only spins exist', () => {
    const html = render([spin(1)])
    expect(selectOf(html)).not.toMatch(/\bdisabled\b/)
    expect(strip(html)).not.toContain('Nothing to post to yet')
  })
  // Guards (pass today, must stay green): the L5 behaviour with no spins.
  it('has no Spins group, and the L5 placeholder, when the user has no spins', () => {
    const html = render([drill])
    expect(groups(html)).toEqual(['Composition'])
    expect(options(html)[0]).toMatchObject({ value: '', text: 'Choose an assignment' })
  })
  it('still shows the "Nothing to post to yet" helper with no spins and no assignments', () => {
    expect(strip(render([]))).toContain('Nothing to post to yet. Assignments appear once a course is published.')
  })
})

describe('UploadSheet preselection', () => {
  it('selects the spin on /spin/<id> and shows no Technique fieldset', () => {
    const html = render([drill, spin(1, { prompt: 'Something red' })], `/spin/${id(1)}`)
    expect(selected(html)).toEqual([spin(1).slug])
    expect(html).not.toContain('Technique (optional)')
  })
  it('selects only the empty option away from a spin page, even for an active spin', () => {
    const html = render([drill, spin(1, { ageDays: 0.01, endsInMin: 30 })], '/learn')
    expect(selected(html)).toEqual([''])
    expect(options(html).map((o) => o.value)).toContain(spin(1).slug) // listed, not preselected
  })
  it('selects only the empty option for /spin/<uuid> of a spin that is not in the list', () => {
    expect(selected(render([drill, spin(1)], `/spin/${id(99)}`))).toEqual([''])
  })
  // Guard: assignment behaviour is unchanged by spins in the list.
  it('still preselects an assignment path and shows its Technique chips', () => {
    const html = render([drill, spin(1)], '/learn/composition/assignments/follow-me')
    expect(selected(html)).toEqual(['composition/follow-me'])
    expect(html).toContain('Technique (optional)')
  })
})
