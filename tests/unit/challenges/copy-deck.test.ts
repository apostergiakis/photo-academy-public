import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadBuiltinDecks } from '@/domains/challenges/server/builtin-decks'
// Direct import, like builtin-decks.test.ts: the learning barrel pulls in UI.
import { loadCatalog } from '@/domains/learning/server/catalog'
import { db, USER_ID } from '../shots/support'

// Red first (S6): copyBuiltinDeck in challenges/server/deck-actions.ts is a throwing stub. Contract test: the REAL
// loader over the real content/ feeds the action (nothing from learning or builtin-decks is mocked), so a change to
// the loader's Deck shape or to content breaks this file. Only Supabase and next/cache are stubbed.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

// Speed only: the real catalog and loader run once and the action reads their cached result (disk reads time out under load).
vi.mock('@/domains/learning', async () => {
  const catalog = await (await import('@/domains/learning/server/catalog')).loadCatalog()
  return { loadCatalog: async () => catalog }
})
vi.mock('@/domains/challenges/server/builtin-decks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/domains/challenges/server/builtin-decks')>()
  let cached: ReturnType<typeof actual.loadBuiltinDecks> | undefined
  return { ...actual, loadBuiltinDecks: (...a: Parameters<typeof actual.loadBuiltinDecks>) => (cached ??= actual.loadBuiltinDecks(...a)) }
})

const { copyBuiltinDeck } = await import('@/domains/challenges/server/deck-actions')
const { revalidatePath } = await import('next/cache')

const catalog = await loadCatalog()
const load = async () => loadBuiltinDecks(catalog.lessons)
const decks = await load()
const NEW_DECK = '55555555-5555-4555-8555-555555555555'
const deckOf = (slug: string) => decks.find((d) => d.slug === slug)!

const writes = () => db.calls.filter((c) => c.op === 'insert' || c.op === 'update' || c.op === 'delete')
const arrangeOk = () => {
  db.results['decks.insert'] = { rows: [{ id: NEW_DECK }] }
  db.results['prompts.insert'] = { rows: [] }
  db.results['decks.delete'] = { rows: [{ id: NEW_DECK }] }
}

let logged: unknown[][]
beforeEach(() => {
  db.reset()
  vi.mocked(revalidatePath).mockClear()
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => vi.restoreAllMocks())

describe('copyBuiltinDeck: Colours', () => {
  it('inserts one own deck copied_from colours, then one bulk insert of every Prompt text at position 0..n-1 in file order', async () => {
    arrangeOk()
    const colours = deckOf('colours')
    expect(await copyBuiltinDeck({ slug: 'colours' })).toEqual({ ok: true, id: NEW_DECK })

    expect(writes().map((c) => `${c.table}.${c.op}`)).toEqual(['decks.insert', 'prompts.insert'])
    expect(db.of('decks', 'insert')[0]?.payload).toEqual({ owner_id: USER_ID, name: colours.title, kind: 'prompt', copied_from: 'colours' })
    expect(db.of('prompts', 'insert')[0]?.payload).toEqual(colours.prompts.map((p, i) => ({ deck_id: NEW_DECK, text: p.text, position: i })))
    expect(colours.prompts.length).toBeGreaterThan(1)
  })

  it('takes owner_id from the verified user, not the forged cookie session', async () => {
    arrangeOk()
    await copyBuiltinDeck({ slug: 'colours' })
    expect((db.of('decks', 'insert')[0]?.payload as { owner_id: string }).owner_id).toBe(USER_ID)
  })

  it('revalidates /spin on success', async () => {
    arrangeOk()
    await copyBuiltinDeck({ slug: 'colours' })
    expect(revalidatePath).toHaveBeenCalledWith('/spin', 'layout')
  })

  it('leaves the built-in deck unchanged (the loader returns the same Deck afterwards)', async () => {
    arrangeOk()
    const before = structuredClone(await load())
    await copyBuiltinDeck({ slug: 'colours' })
    expect(await load()).toEqual(before)
    expect(await load()).toEqual(decks)
  })

  it('refuses a signed-out caller with no database call', async () => {
    db.user = null
    expect(await copyBuiltinDeck({ slug: 'colours' })).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.calls).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('copyBuiltinDeck: every built-in deck, whatever its shape', () => {
  it.each(decks.map((d) => [d.slug] as const))('copies %s with its kind and the camera text of each Prompt', async (slug) => {
    arrangeOk()
    const deck = deckOf(slug)
    expect(await copyBuiltinDeck({ slug })).toEqual({ ok: true, id: NEW_DECK })
    expect(db.of('decks', 'insert')[0]?.payload).toEqual({ owner_id: USER_ID, name: deck.title, kind: deck.kind, copied_from: slug })
    expect(db.of('prompts', 'insert')).toHaveLength(1)
    expect(db.of('prompts', 'insert')[0]?.payload).toEqual(deck.prompts.map((p, i) => ({ deck_id: NEW_DECK, text: p.text, position: i })))
  })

  it('keeps kind modifier when copying a modifier deck', async () => {
    arrangeOk()
    expect(deckOf('modifiers').kind).toBe('modifier')
    await copyBuiltinDeck({ slug: 'modifiers' })
    expect(db.of('decks', 'insert')[0]?.payload).toMatchObject({ kind: 'modifier', copied_from: 'modifiers' })
  })

  it('never copies phoneText: a deck whose Prompts carry a different phoneText still gets the camera text', async () => {
    const withPhone = decks.find((d) => d.prompts.some((p) => p.phoneText !== undefined && p.phoneText !== p.text))
    expect(withPhone, 'content has a deck with a distinct phoneText, else this test proves nothing').toBeDefined()
    arrangeOk()
    await copyBuiltinDeck({ slug: withPhone!.slug })
    const sent = (db.of('prompts', 'insert')[0]?.payload as { text: string }[]).map((r) => r.text)
    expect(sent).toEqual(withPhone!.prompts.map((p) => p.text))
    for (const p of withPhone!.prompts) if (p.phoneText && p.phoneText !== p.text) expect(sent).not.toContain(p.phoneText)
  })

  it('sends only deck_id, text and position per Prompt (no key, phoneText or lessonSlug columns)', async () => {
    arrangeOk()
    await copyBuiltinDeck({ slug: 'find-the-lesson-in-the-wild' })
    for (const row of db.of('prompts', 'insert')[0]?.payload as object[]) expect(Object.keys(row).sort()).toEqual(['deck_id', 'position', 'text'])
  })
})

describe('copyBuiltinDeck: input that names no built-in deck', () => {
  it('answers not_found for an unknown but well-formed slug and writes nothing', async () => {
    arrangeOk()
    expect(await copyBuiltinDeck({ slug: 'no-such-deck' })).toEqual({ ok: false, error: 'not_found' })
    expect(writes()).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each(['../x', 'Colours', 'colours/', 'colours.yml', '', 'a'.repeat(101), 'two--hyphens'])(
    'rejects the malformed slug %j as invalid with no database call',
    async (slug) => {
      expect(await copyBuiltinDeck({ slug })).toEqual({ ok: false, error: 'invalid' })
      expect(db.calls).toEqual([])
    },
  )

  it.each([undefined, null, 42, 'colours', [], { slug: 42 }, { slug: null }, {}])('rejects the input %j as invalid with no database call', async (input) => {
    expect(await copyBuiltinDeck(input)).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toEqual([])
  })

  it('rejects an extra input key (strict schema), such as a forged owner_id, with no database call', async () => {
    expect(await copyBuiltinDeck({ slug: 'colours', owner_id: '00000000-0000-4000-8000-000000000002' })).toEqual({ ok: false, error: 'invalid' })
    expect(await copyBuiltinDeck({ slug: 'colours', name: 'Mine' })).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toEqual([])
  })
})

describe('copyBuiltinDeck: database failures', () => {
  it('deletes the new deck by its id and answers limit_reached when the prompts insert hits the cap (53400)', async () => {
    arrangeOk()
    db.results['prompts.insert'] = { error: { code: '53400', message: 'prompt limit exceeded' } }
    expect(await copyBuiltinDeck({ slug: 'colours' })).toEqual({ ok: false, error: 'limit_reached' })
    const del = db.of('decks', 'delete')
    expect(del).toHaveLength(1)
    expect(del[0]?.chain).toContainEqual(['eq', 'id', NEW_DECK])
    expect(db.calls.indexOf(del[0]!)).toBeGreaterThan(db.calls.indexOf(db.of('prompts', 'insert')[0]!))
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    ['42501', 'not_found'],
    ['23514', 'invalid'],
    ['XX000', 'server_error'],
  ])('also compensates for errcode %s and answers %s', async (code, expected) => {
    arrangeOk()
    db.results['prompts.insert'] = { error: { code, message: 'db message' } }
    expect(await copyBuiltinDeck({ slug: 'colours' })).toEqual({ ok: false, error: expected })
    expect(db.of('decks', 'delete')).toHaveLength(1)
  })

  it.each([
    ['53400', 'limit_reached'],
    ['42501', 'not_found'],
    ['23514', 'invalid'],
    ['XX000', 'server_error'],
  ])('answers %s as %s when the deck insert fails, and writes no prompts and deletes nothing', async (code, expected) => {
    db.results['decks.insert'] = { error: { code, message: 'db message' } }
    expect(await copyBuiltinDeck({ slug: 'colours' })).toEqual({ ok: false, error: expected })
    expect(db.of('prompts', 'insert')).toEqual([])
    expect(db.of('decks', 'delete')).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('does not delete anything when both inserts succeed', async () => {
    arrangeOk()
    await copyBuiltinDeck({ slug: 'colours' })
    expect(db.of('decks', 'delete')).toEqual([])
  })

  it('logs a failed compensating delete as { code } only, and still answers the prompts insert error', async () => {
    arrangeOk()
    db.results['prompts.insert'] = { error: { code: '53400', message: 'prompt limit exceeded' } }
    db.results['decks.delete'] = { error: { code: 'XX000', message: 'secret delete detail from postgres' } }
    expect(await copyBuiltinDeck({ slug: 'colours' })).toEqual({ ok: false, error: 'limit_reached' })
    expect(db.of('decks', 'delete')).toHaveLength(1)
    expect(logged.flat().filter((x) => typeof x === 'object')).toEqual([{ code: 'XX000' }])
    expect(JSON.stringify(logged)).not.toContain('secret delete detail')
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('logs nothing extra when the compensating delete succeeds after a mapped (non-server) insert error', async () => {
    arrangeOk()
    db.results['prompts.insert'] = { error: { code: '53400', message: 'prompt limit exceeded' } }
    await copyBuiltinDeck({ slug: 'colours' })
    expect(logged.flat().filter((x) => typeof x === 'object')).toEqual([])
  })

  it('logs only the errcode, never the database message or a Prompt text', async () => {
    arrangeOk()
    db.results['prompts.insert'] = { error: { code: 'XX000', message: 'secret row detail from postgres' } }
    await copyBuiltinDeck({ slug: 'colours' })
    expect(logged.flat().filter((x) => typeof x === 'object')).toEqual([{ code: 'XX000' }])
    const text = JSON.stringify(logged)
    expect(text).not.toContain('secret row detail')
    expect(text).not.toContain(deckOf('colours').prompts[0]!.text)
  })
})
