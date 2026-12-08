import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mapDeckDbError, toSpinDeck } from '@/domains/challenges/domain/own-decks'
import { db } from '../shots/support'

// Red first (S6): domain/own-decks.ts and server/decks.ts are throwing stubs. toSpinDeck and mapDeckDbError are pure;
// ownDecks()/ownDeck() read under RLS through the user's client (stubbed here) and throw when the read fails.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))
const { ownDecks, ownDeck } = await import('@/domains/challenges/server/decks')

const D1 = '33333333-3333-4333-8333-333333333333'
const D2 = '66666666-6666-4666-8666-666666666666'
const P = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const prompt = (n: number, position: number, created_at: string, text = `Text ${n}`) => ({ id: P(n), text, position, created_at })

describe('toSpinDeck', () => {
  const row = { id: D1, name: 'Things in my neighbourhood', kind: 'prompt' as const, prompts: [prompt(1, 0, '2026-10-17T10:00:00Z'), prompt(2, 1, '2026-10-17T10:01:00Z')] }

  it('maps the deck to a SpinDeck: slug is the deck id, own, empty summary, prompt keys are prompt ids', () => {
    expect(toSpinDeck(row)).toEqual({
      slug: D1,
      title: 'Things in my neighbourhood',
      summary: '',
      kind: 'prompt',
      own: true,
      prompts: [
        { key: P(1), text: 'Text 1' },
        { key: P(2), text: 'Text 2' },
      ],
    })
  })

  it('keeps kind modifier', () => {
    expect(toSpinDeck({ ...row, kind: 'modifier' })).toMatchObject({ kind: 'modifier', own: true })
  })

  it('orders prompts by position, whatever order the database returned them in', () => {
    const out = toSpinDeck({ ...row, prompts: [prompt(3, 2, '2026-10-17T10:00:00Z'), prompt(1, 0, '2026-10-17T10:02:00Z'), prompt(2, 1, '2026-10-17T10:01:00Z')] })
    expect(out.prompts.map((p) => p.key)).toEqual([P(1), P(2), P(3)])
  })

  it('breaks a position tie by created_at, oldest first', () => {
    const out = toSpinDeck({ ...row, prompts: [prompt(2, 5, '2026-10-17T10:05:00Z'), prompt(1, 5, '2026-10-17T10:01:00Z'), prompt(3, 5, '2026-10-17T10:03:00Z')] })
    expect(out.prompts.map((p) => p.key)).toEqual([P(1), P(3), P(2)])
  })

  it('does not reorder the input rows', () => {
    const prompts = [prompt(2, 1, '2026-10-17T10:01:00Z'), prompt(1, 0, '2026-10-17T10:00:00Z')]
    toSpinDeck({ ...row, prompts })
    expect(prompts.map((p) => p.id)).toEqual([P(2), P(1)])
  })

  it('gives a deck with no prompts an empty list', () => {
    expect(toSpinDeck({ ...row, prompts: [] }).prompts).toEqual([])
  })

  it('exposes only key and text per prompt (no position, created_at or lessonSlug) and leaves the text as typed', () => {
    const out = toSpinDeck({ ...row, prompts: [prompt(1, 0, '2026-10-17T10:00:00Z', '<b>a</b> & "b"')] })
    expect(Object.keys(out.prompts[0]!).sort()).toEqual(['key', 'text'])
    expect(out.prompts[0]?.text).toBe('<b>a</b> & "b"')
  })
})

describe('mapDeckDbError', () => {
  it.each([
    ['53400', 'limit_reached'],
    ['42501', 'not_found'],
    ['23514', 'invalid'],
    ['22001', 'invalid'],
    ['23502', 'invalid'],
    ['XX000', 'server_error'],
    ['P0001', 'server_error'],
    ['23505', 'server_error'],
    ['', 'server_error'],
    [undefined, 'server_error'],
  ])('maps errcode %j to %s', (code, expected) => {
    expect(mapDeckDbError(code)).toBe(expected)
  })
})

beforeEach(() => db.reset())

describe('ownDecks', () => {
  it('reads the caller’s decks oldest first with their prompts, mapped through toSpinDeck', async () => {
    const rows = [
      { id: D1, name: 'First', kind: 'prompt', created_at: '2026-10-16T10:00:00Z', prompts: [prompt(2, 1, '2026-10-16T10:02:00Z'), prompt(1, 0, '2026-10-16T10:01:00Z')] },
      { id: D2, name: 'Twists', kind: 'modifier', created_at: '2026-10-17T10:00:00Z', prompts: [] },
    ]
    db.results['decks.select'] = { rows }
    const out = await ownDecks()
    expect(out).toEqual(rows.map((r) => toSpinDeck({ id: r.id, name: r.name, kind: r.kind as 'prompt', prompts: r.prompts })))
    expect(out.map((d) => d.slug)).toEqual([D1, D2])
    expect(out[0]?.prompts.map((p) => p.key)).toEqual([P(1), P(2)])
    const [read, ...more] = db.calls
    expect(more).toEqual([])
    expect(read?.table).toBe('decks')
    const order = read?.chain.find(([m, col]) => m === 'order' && col === 'created_at')
    expect(order, 'ordered by created_at in the query').toBeDefined()
    expect((order?.[2] as { ascending?: boolean } | undefined)?.ascending).not.toBe(false)
  })

  it('returns an empty list when the caller has no decks', async () => {
    db.results['decks.select'] = { rows: [] }
    expect(await ownDecks()).toEqual([])
  })

  it('throws when the read fails, without the database message', async () => {
    db.results['decks.select'] = { error: { code: 'XX000', message: 'secret row detail' } }
    const err = await ownDecks().then(
      () => null,
      (e: unknown) => e,
    )
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret row detail')
    expect((err as Error).message).not.toBe('not implemented')
  })
})

describe('ownDeck', () => {
  const row = {
    id: D1,
    name: 'Mine',
    kind: 'prompt',
    copied_from: 'colours',
    prompts: [prompt(2, 1, '2026-10-16T10:02:00Z'), prompt(1, 0, '2026-10-16T10:01:00Z')],
  }

  it('returns the deck for the editor: copiedFrom camel-cased, prompts ordered with id and text only', async () => {
    db.results['decks.select'] = { rows: [row] }
    expect(await ownDeck(D1)).toEqual({
      id: D1,
      name: 'Mine',
      kind: 'prompt',
      copiedFrom: 'colours',
      prompts: [
        { id: P(1), text: 'Text 1' },
        { id: P(2), text: 'Text 2' },
      ],
    })
    expect(db.calls[0]?.chain).toContainEqual(['eq', 'id', D1])
  })

  it('returns copiedFrom null for a deck that was not copied', async () => {
    db.results['decks.select'] = { rows: [{ ...row, copied_from: null }] }
    expect((await ownDeck(D1))?.copiedFrom).toBeNull()
  })

  it('returns null when no row comes back (absent, or another user’s deck hidden by RLS)', async () => {
    db.results['decks.select'] = { rows: [] }
    expect(await ownDeck(D2)).toBeNull()
    expect(db.calls).toHaveLength(1)
  })

  it.each(['x', '', '../etc/passwd', '33333333-3333-4333-8333-33333333333', 'ABC'])('returns null for the non-uuid id %j without querying', async (id) => {
    db.results['decks.select'] = { rows: [row] }
    expect(await ownDeck(id)).toBeNull()
    expect(db.calls).toEqual([])
  })

  it('throws when the read fails', async () => {
    db.results['decks.select'] = { error: { code: 'XX000', message: 'secret row detail' } }
    const err = await ownDeck(D1).then(
      () => null,
      (e: unknown) => e,
    )
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).not.toContain('secret row detail')
    expect((err as Error).message).not.toBe('not implemented')
  })
})
