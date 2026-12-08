import { describe, expect, it } from 'vitest'
import { postedRows, rememberShotIds } from '@/domains/shots/domain/upload-sheet-model'

const dests = [{ slug: 'c1/drill-a', title: 'Drill A' }, { slug: 'c1/cap', title: 'Capstone' }]
const item = (id: string, over: { shotId?: string; slug?: string } = {}) => ({ id, shotId: over.shotId, links: [{ assignmentSlug: over.slug ?? 'c1/drill-a' }, { assignmentSlug: 'c1/cap' }] })
const urls = (m: Record<string, string>) => (id: string) => m[id]

describe('postedRows (the Posted row carries the Shot id the "Add a note" link needs)', () => {
  it('a gone item with a Shot id yields a row carrying that shotId, its url and the first link title', () => {
    expect(postedRows([item('a', { shotId: 'S1' })], urls({ a: 'blob:a' }), dests)).toEqual([{ id: 'a', url: 'blob:a', shotId: 'S1', title: 'Drill A' }])
  })
  it('titles from the first link only', () => {
    expect(postedRows([item('a', { shotId: 'S1', slug: 'c1/cap' })], urls({ a: 'blob:a' }), dests)[0]?.title).toBe('Capstone')
  })
  it('an unknown assignment gives an empty title, not a throw', () => {
    expect(postedRows([item('a', { shotId: 'S1', slug: 'c1/ghost' })], urls({ a: 'blob:a' }), dests)[0]?.title).toBe('')
  })
  it('an item without a url yields no row', () => {
    expect(postedRows([item('a', { shotId: 'S1' }), item('b', { shotId: 'S2' })], urls({ b: 'blob:b' }), dests).map((r) => r.id)).toEqual(['b'])
  })
  it('an item without a shotId still yields a row, with shotId undefined', () => {
    const [row] = postedRows([item('a')], urls({ a: 'blob:a' }), dests)
    expect(row).toBeDefined()
    expect(row?.shotId).toBeUndefined()
  })
  it('keeps the order of the gone items', () => {
    expect(postedRows([item('a', { shotId: 'S1' }), item('b', { shotId: 'S2' })], urls({ a: 'x', b: 'y' }), dests).map((r) => r.shotId)).toEqual(['S1', 'S2'])
  })
  it('falls back to a remembered Shot id when the snapshot lacks it (processed to deleted between two refreshes)', () => {
    const known = new Map([['a', 'S1']])
    expect(postedRows([item('a')], urls({ a: 'blob:a' }), dests, known)[0]?.shotId).toBe('S1')
  })
  it('prefers the snapshot Shot id over a remembered one', () => {
    expect(postedRows([item('a', { shotId: 'S2' })], urls({ a: 'blob:a' }), dests, new Map([['a', 'S1']]))[0]?.shotId).toBe('S2')
  })
  it('does not apply another item remembered Shot id', () => {
    expect(postedRows([item('a')], urls({ a: 'blob:a' }), dests, new Map([['b', 'S9']]))[0]?.shotId).toBeUndefined()
  })
})

describe('rememberShotIds (a Shot id is kept as soon as any refresh sees it)', () => {
  it('adds the Shot id of items that have one and skips those without', () => {
    const m = rememberShotIds(new Map(), [{ id: 'a', shotId: 'S1' }, { id: 'b' }])
    expect([...m]).toEqual([['a', 'S1']])
  })
  it('keeps an earlier id when a later snapshot lacks it', () => {
    const first = rememberShotIds(new Map(), [{ id: 'a', shotId: 'S1' }])
    expect(rememberShotIds(first, [{ id: 'a' }]).get('a')).toBe('S1')
  })
  it('the latest seen id wins when the item was signed again under a new Shot id', () => {
    const first = rememberShotIds(new Map(), [{ id: 'a', shotId: 'S1' }])
    expect(rememberShotIds(first, [{ id: 'a', shotId: 'S2' }]).get('a')).toBe('S2')
  })
  it('does not mutate its input', () => {
    const before = new Map([['a', 'S1']])
    rememberShotIds(before, [{ id: 'b', shotId: 'S2' }])
    expect([...before]).toEqual([['a', 'S1']])
  })
  it('the full path: seen as signed, gone from a snapshot that never saw it, still links', () => {
    const known = rememberShotIds(new Map(), [{ id: 'a', shotId: 'S1' }])
    expect(postedRows([item('a')], urls({ a: 'blob:a' }), dests, known)[0]?.shotId).toBe('S1')
  })
})
