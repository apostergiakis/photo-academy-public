import { describe, expect, it } from 'vitest'
import {
  chosenFor, destinationFromPath, destinationPlaceholder, linksFor, postedRows, spinOptions, techniqueChips,
  type Destination, type PostDestination, type SpinDestination,
} from '@/domains/shots/domain/upload-sheet-model'

// S5 red-first (design spec S5-spin-shots.md §2, §3, §9). A spin destination is keyed `spin:<uuid>` in `slug`, so the
// select value, `chosenFor` and the manual-choice state work unchanged and cannot collide with `course/stem` slugs.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const NOW = new Date('2026-10-17T12:00:00Z')
const DAY = 86_400_000
const spinAt = (n: number, o: { ageDays?: number; endsInMin?: number | null; prompt?: string; twist?: string | null } = {}): SpinDestination => ({
  kind: 'spin',
  slug: `spin:${id(n)}`,
  spinId: id(n),
  title: o.prompt ?? `Prompt ${n}`,
  twist: o.twist ?? null,
  spunAt: new Date(NOW.getTime() - (o.ageDays ?? n) * DAY).toISOString(),
  timerEndsAt: o.endsInMin == null ? null : new Date(NOW.getTime() + o.endsInMin * 60_000).toISOString(),
})
const drill: Destination = { slug: 'c1/drill-a', title: 'Assignment drill-a', courseTitle: 'Course c1', kind: 'drill', covers: [] }
const mixed = (...d: PostDestination[]) => d
const whenLabel = () => 'Yesterday'
const ctx = (pathname = '/shots') => ({ pathname, now: NOW, whenLabel })
const slugs = (r: { slug: string }[]) => r.map((o) => o.slug)

describe('spinOptions (the Spins group of the sheet)', () => {
  const many = [1, 2, 3, 4, 5, 6, 7].map((n) => spinAt(n)) // none running, spun 1..7 days ago

  it('lists the 5 newest spins when none is active, newest first, whatever order they arrive in', () => {
    const shuffled = [many[4]!, many[0]!, many[6]!, many[2]!, many[1]!, many[5]!, many[3]!]
    expect(slugs(spinOptions(shuffled, ctx()))).toEqual([1, 2, 3, 4, 5].map((n) => `spin:${id(n)}`))
  })
  it('puts the active spin first, then the 5 newest others: 6 options, never 7', () => {
    const active = spinAt(20, { ageDays: 0.01, endsInMin: 30 })
    const r = spinOptions([...many, active], ctx())
    expect(slugs(r)).toEqual([active.slug, ...[1, 2, 3, 4, 5].map((n) => `spin:${id(n)}`)])
    expect(r).toHaveLength(6)
  })
  it('keeps the active spin first even when a newer untimed spin exists', () => {
    const activeOlder = spinAt(30, { ageDays: 2, endsInMin: 10 })
    const untimedNewer = spinAt(31, { ageDays: 0.5 })
    expect(slugs(spinOptions([untimedNewer, activeOlder], ctx()))).toEqual([activeOlder.slug, untimedNewer.slug])
  })
  it('does not treat a spin whose timer already ended as active', () => {
    const ended = spinAt(40, { ageDays: 0.5, endsInMin: -1 })
    const r = spinOptions([ended], ctx())
    expect(r[0]?.text).not.toContain('Timer running')
  })
  it('appends the current page spin last, once, when it is outside the six', () => {
    const r = spinOptions(many, ctx(`/spin/${id(7)}`))
    expect(slugs(r)).toEqual([1, 2, 3, 4, 5, 7].map((n) => `spin:${id(n)}`))
  })
  it('does not repeat the current page spin when it is already among the six', () => {
    expect(slugs(spinOptions(many, ctx(`/spin/${id(2)}`)))).toEqual([1, 2, 3, 4, 5].map((n) => `spin:${id(n)}`))
  })
  it('ignores a /spin path whose id is not in the list, and any other path', () => {
    expect(spinOptions(many, ctx(`/spin/${id(99)}`))).toHaveLength(5)
    expect(spinOptions(many, ctx('/learn'))).toHaveLength(5)
  })
  it('returns no options for no spins', () => {
    expect(spinOptions([], ctx())).toEqual([])
  })
  it('words the active spin "prompt · Timer running"', () => {
    const r = spinOptions([spinAt(1, { ageDays: 0.01, endsInMin: 30, prompt: 'Something red' })], ctx())
    expect(r[0]?.text).toBe('Something red · Timer running')
  })
  it('words another spin "prompt · Twist: twist · when" with the injected date label, twist part only when present', () => {
    const r = spinOptions(
      [spinAt(1, { prompt: 'Doors', twist: 'Shoot from ground level' }), spinAt(2, { prompt: 'Find Aperture in the wild' })],
      ctx(),
    )
    expect(r[0]?.text).toBe('Doors · Twist: Shoot from ground level · Yesterday')
    expect(r[1]?.text).toBe('Find Aperture in the wild · Yesterday')
  })
  it('words an active spin with a twist as "prompt · Twist: twist · Timer running"', () => {
    const r = spinOptions([spinAt(1, { ageDays: 0.01, endsInMin: 5, prompt: 'Doors', twist: 'Low angle' })], ctx())
    expect(r[0]?.text).toBe('Doors · Twist: Low angle · Timer running')
  })
})

describe('destinationFromPath (spins)', () => {
  const s = spinAt(1)
  const dests = mixed(s, drill)
  it('selects the spin on /spin/<uuid> by its `spin:<uuid>` key', () => {
    expect(destinationFromPath(`/spin/${s.spinId}`, dests)).toBe(`spin:${s.spinId}`)
  })
  it('selects nothing for an unknown uuid, a non-uuid id, /spin, a trailing segment or a trailing slash', () => {
    expect(destinationFromPath(`/spin/${id(99)}`, dests)).toBeNull()
    expect(destinationFromPath('/spin/not-a-uuid', dests)).toBeNull()
    expect(destinationFromPath('/spin', dests)).toBeNull()
    expect(destinationFromPath(`/spin/${s.spinId}/extra`, dests)).toBeNull()
    expect(destinationFromPath(`/spin/${s.spinId}/`, dests)).toBeNull()
  })
  it('does not trust a listed destination whose id is not a uuid', () => {
    const forged = { ...spinAt(2), spinId: 'abc', slug: 'spin:abc' } as SpinDestination
    expect(destinationFromPath('/spin/abc', mixed(forged))).toBeNull()
  })
  it('still preselects an assignment path, with spins in the list', () => {
    expect(destinationFromPath('/learn/c1/assignments/drill-a', dests)).toBe('c1/drill-a')
  })
  it('never preselects the active spin away from its page', () => {
    const active = spinAt(3, { ageDays: 0.01, endsInMin: 30 })
    for (const path of ['/', '/shots', '/learn', '/spin', '/me']) expect(destinationFromPath(path, mixed(active, drill))).toBeNull()
  })
})

describe('chosenFor (spins)', () => {
  const s = spinAt(1)
  const other = spinAt(2)
  const dests = mixed(s, other, drill)
  it('holds a manual spin choice on the path it was made on', () => {
    expect(chosenFor('/shots', { slug: other.slug, pathname: '/shots' }, dests)).toBe(other.slug)
    expect(chosenFor(`/spin/${s.spinId}`, { slug: other.slug, pathname: `/spin/${s.spinId}` }, dests)).toBe(other.slug)
  })
  it('lets the path spin win over a choice made on another page', () => {
    expect(chosenFor(`/spin/${s.spinId}`, { slug: other.slug, pathname: '/shots' }, dests)).toBe(s.slug)
  })
  it('drops a manual choice of a spin that is no longer listed', () => {
    expect(chosenFor('/shots', { slug: `spin:${id(99)}`, pathname: '/shots' }, dests)).toBeNull()
  })
})

describe('techniqueChips and linksFor (spin)', () => {
  const s = spinAt(1)
  it('shows no Technique chips for a spin', () => {
    expect(techniqueChips(s)).toEqual([])
  })
  it('links a spin destination as { spinId } only, ignoring any picked techniques', () => {
    expect(linksFor(s, ['x', 'c1/a'])).toEqual([{ spinId: s.spinId }])
  })
  it('still links an assignment as { assignmentSlug, techniques }', () => {
    expect(linksFor(drill, [])).toEqual([{ assignmentSlug: 'c1/drill-a', techniques: [] }])
  })
})

describe('destinationPlaceholder', () => {
  it('reads "Choose a spin or assignment" when any spin is listed', () => {
    expect(destinationPlaceholder([spinAt(1), drill])).toBe('Choose a spin or assignment')
    expect(destinationPlaceholder([spinAt(1)])).toBe('Choose a spin or assignment')
  })
  it('reads "Choose an assignment" with no spins', () => {
    expect(destinationPlaceholder([drill])).toBe('Choose an assignment')
    expect(destinationPlaceholder([])).toBe('Choose an assignment')
  })
})

describe('postedRows (spin rows)', () => {
  const s = spinAt(1, { prompt: 'Something red' })
  // The queue item's link is { spinId } for a spin.
  const spinItem = (spinId: string) => ({ id: 'q1', shotId: 'S1', links: [{ spinId }] })
  const urls = (i: string) => (i === 'q1' ? 'blob:q1' : undefined)
  it('titles a spin row by the spin prompt', () => {
    expect(postedRows([spinItem(s.spinId)], urls, [s, drill])[0]).toEqual({ id: 'q1', url: 'blob:q1', shotId: 'S1', title: 'Something red' })
  })
  it('titles a spin row "Spin" when the spin is not in the list', () => {
    expect(postedRows([spinItem(id(99))], urls, [drill])[0]?.title).toBe('Spin')
  })
})
