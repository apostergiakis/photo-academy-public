import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { drawCells, type DrawDeck } from '@/domains/challenges/domain/draw'
import { loadBuiltinDecks } from '@/domains/challenges/server/builtin-decks'
import { FIXTURE_NOW } from '../../fixtures/board-settings'

// Red first (B7, design spec B7-bingo.md §4 Create, §7, §9): `drawCells` is a stub that throws, and createBoardAction still
// rejects every Bingo template. Pinned here:
//   drawCells(decks, size, random) -> Drawn[] of length size*size, no repeated ref, random order; null when the pool is short.
//   createBoardAction({ template: 'bingo', targetMode: 'grid', assignMode: null, sharedTarget: null, gridSize: 3 | 5, ... })
//     counts the pool on the server, draws size*size Prompts with drawCells(chosen decks, size, Math.random) and passes them to
//     create_board as p_cells, in the drawn order, as { ref, text } with the server's text. The client never sends cell text or
//     order. No set_board_pool, no target draw (grid has no per-member target). Too few Prompts -> invalid / pool_too_small.
// Setup follows create-board.test.ts: the Supabase client is a recorder with canned RPC results, the decks are stubbed.
const rpc = vi.hoisted(() => ({
  user: null as { id: string } | null,
  calls: [] as { fn: string; args: unknown }[],
  result: { data: null, error: null } as { data: unknown; error: { code: string; message: string } | null },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: rpc.user }, error: null }) },
    rpc: async (fn: string, args: unknown) => {
      rpc.calls.push({ fn, args })
      return rpc.result
    },
  }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

// Prompt counts: colours 3, subjects 2, textures 2, single 1, deck-1..3 2 each, p24 24, p25 25, modifiers 5 (never in the pool).
// Every text differs from anything the form holds, so a stored text proves it came from here.
const catalog = vi.hoisted(() => {
  const textOf = (slug: string, key: string) => `Server text ${slug} ${key}`
  const deck = (slug: string, keys: string[], kind: 'prompt' | 'modifier' = 'prompt') => ({
    slug, title: slug, kind, summary: 's', prompts: keys.map((key) => ({ key, text: textOf(slug, key), phoneText: `Phone ${textOf(slug, key)}` })),
  })
  const many = (n: number) => Array.from({ length: n }, (_, i) => `k${i + 1}`)
  const decks = [
    deck('colours', ['red', 'blue', 'green']),
    deck('subjects', ['red', 'blue']),
    deck('textures', ['red', 'blue']),
    deck('single', ['only']),
    deck('modifiers', ['from-low', 'from-high', 'close', 'far', 'tilted'], 'modifier'),
    deck('deck-1', ['red', 'blue']),
    deck('deck-2', ['red', 'blue']),
    deck('deck-3', ['red', 'blue']),
    deck('p24', many(24)),
    deck('p25', many(25)),
  ]
  const size: Record<string, number> = Object.fromEntries(decks.map((d) => [d.slug, d.kind === 'prompt' ? d.prompts.length : 0]))
  return { decks, textOf, size }
})
vi.mock('@/domains/challenges/server/builtin-decks', () => ({ loadBuiltinDecks: vi.fn(async () => catalog.decks) }))
vi.mock('@/domains/learning/server/catalog', () => ({ loadCatalog: vi.fn(async () => ({ lessons: [] })) }))

const { createBoardAction } = await import('@/domains/challenges/server/create-board')

const USER = '00000000-0000-4000-8000-000000000001'
const BOARD = '33333333-3333-4333-8333-333333333333'
const NINE = ['colours', 'subjects', 'textures', 'deck-1'] // 3 + 2 + 2 + 2 = 9
const EIGHT = ['colours', 'subjects', 'textures', 'single'] // 3 + 2 + 2 + 1 = 8

const bingo = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  name: 'Sunday walk',
  template: 'bingo',
  targetMode: 'grid',
  assignMode: null,
  sharedTarget: null,
  extraCredit: null,
  deckRefs: NINE,
  gridSize: 3,
  shotsRequired: 3,
  timerMinutes: null,
  endsAt: null,
  ...over,
})
const created = () => rpc.calls.filter((c) => c.fn === 'create_board')
const argsOf = () => created()[0]?.args as { p_settings: Record<string, unknown>; p_cells: { ref: string; text: string }[] }
const poolOf = (slugs: string[]) => slugs.reduce((n, s) => n + (catalog.size[s] ?? 0), 0)
const decksOf = (slugs: string[]) => slugs.map((s) => catalog.decks.find((d) => d.slug === s)!)
const refsOf = (slugs: string[]) => decksOf(slugs).flatMap((d) => d.prompts.map((p) => `${d.slug}/${p.key}`))
const rejects = (rules: string[]) => ({ ok: false, error: 'invalid', rules })

/** mulberry32: a seeded random() in [0, 1). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FIXTURE_NOW)
  rpc.user = { id: USER }
  rpc.calls = []
  rpc.result = { data: BOARD, error: null }
  vi.mocked(loadBuiltinDecks).mockReset().mockImplementation(async () => catalog.decks as never)
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// --- drawCells -------------------------------------------------------------------------------------------------------------------

describe('drawCells', () => {
  const deck = (slug: string, n: number, kind: DrawDeck['kind'] = 'prompt'): DrawDeck => ({
    slug, title: slug, kind, prompts: Array.from({ length: n }, (_, i) => ({ key: `k${i + 1}`, text: `${slug} text ${i + 1}` })),
  })
  const refsIn = (decks: DrawDeck[]) => new Set(decks.flatMap((d) => d.prompts.map((p) => `${d.slug}/${p.key}`)))

  it('3 x 3 draws 9 distinct Prompts, each from the decks, with the deck\'s own text', () => {
    const decks = [deck('a', 6), deck('b', 6)]
    const cells = drawCells(decks, 3, seeded(1))!
    expect(cells).toHaveLength(9)
    expect(new Set(cells.map((c) => c.ref)).size).toBe(9)
    for (const c of cells) {
      expect(refsIn(decks).has(c.ref)).toBe(true)
      const [slug, key] = c.ref.split('/')
      expect(c.text).toBe(`${slug} text ${key!.slice(1)}`)
    }
  })

  it('5 x 5 draws 25 distinct Prompts', () => {
    const cells = drawCells([deck('a', 20), deck('b', 20)], 5, seeded(2))!
    expect(cells).toHaveLength(25)
    expect(new Set(cells.map((c) => c.ref)).size).toBe(25)
  })

  it('a pool of exactly size x size is drawn in full, once each', () => {
    const decks = [deck('a', 9)]
    expect(new Set(drawCells(decks, 3, seeded(3))!.map((c) => c.ref))).toEqual(refsIn(decks))
    const decks5 = [deck('a', 13), deck('b', 12)]
    expect(new Set(drawCells(decks5, 5, seeded(3))!.map((c) => c.ref))).toEqual(refsIn(decks5))
  })

  it('never repeats a Prompt, whatever the random source gives, including 0 and 1', () => {
    for (const random of [() => 0, () => 1, () => 0.999999, seeded(4)]) {
      const cells = drawCells([deck('a', 9)], 3, random)!
      expect(new Set(cells.map((c) => c.ref)).size).toBe(9)
    }
  })

  it('returns null when the pool is one short: 8 for 3 x 3, 24 for 5 x 5', () => {
    expect(drawCells([deck('a', 8)], 3, seeded(5))).toBeNull()
    expect(drawCells([deck('a', 12), deck('b', 12)], 5, seeded(5))).toBeNull()
  })

  it('returns null for no decks and for a deck with no Prompts', () => {
    expect(drawCells([], 3, seeded(5))).toBeNull()
    expect(drawCells([deck('a', 0)], 3, seeded(5))).toBeNull()
  })

  it('ignores twist (modifier) decks: 8 Prompts plus a big twist deck is still short', () => {
    expect(drawCells([deck('a', 8), deck('twists', 30, 'modifier')], 3, seeded(5))).toBeNull()
  })

  it('counts a deck given twice once: 8 Prompts twice is still short, and 9 twice never repeats', () => {
    expect(drawCells([deck('a', 8), deck('a', 8)], 3, seeded(6))).toBeNull()
    const cells = drawCells([deck('a', 9), deck('a', 9)], 3, seeded(6))!
    expect(new Set(cells.map((c) => c.ref)).size).toBe(9)
  })

  it('counts the same key in two decks as two Prompts (the ref includes the deck)', () => {
    const cells = drawCells([deck('a', 5), deck('b', 4)], 3, seeded(7))
    expect(cells).toHaveLength(9)
  })

  it('uses the random source: different seeds give different draws and orders, the same seed repeats', () => {
    const decks = [deck('a', 20), deck('b', 20)]
    const run = (seed: number) => drawCells(decks, 3, seeded(seed))!.map((c) => c.ref).join()
    expect(run(11)).toBe(run(11))
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(run)).size).toBeGreaterThan(1)
  })

  it('does not mutate the decks it is given', () => {
    const decks = [deck('a', 9)]
    const before = structuredClone(decks)
    drawCells(decks, 3, seeded(8))
    expect(decks).toEqual(before)
  })
})

// --- createBoardAction: Photo Bingo ----------------------------------------------------------------------------------------------

describe('createBoardAction: a 3 x 3 Photo Bingo board', () => {
  it('creates it with create_board and returns the new id', async () => {
    expect(await createBoardAction(bingo())).toEqual({ ok: true, boardId: BOARD })
    expect(created()).toHaveLength(1)
  })

  it('makes no other RPC: no pool snapshot and no target draw (a grid has no per-member target)', async () => {
    await createBoardAction(bingo())
    expect(rpc.calls.map((c) => c.fn)).toEqual(['create_board'])
  })

  it('sends the grid settings: Bingo, grid, no assign mode, no shared target, grid_size 3, 3 shots each, the server pool size', async () => {
    await createBoardAction(bingo({ poolSize: 999 })) // the form's count is deliberately wrong: it must not reach the RPC
    expect(argsOf().p_settings).toMatchObject({
      name: 'Sunday walk', template: 'bingo', target_mode: 'grid', assign_mode: null, shared_target_ref: null, shared_target_text: null,
      extra_credit_ref: null, extra_credit_text: null, grid_size: 3, shots_required: 3, pool_size: poolOf(NINE), deck_refs: NINE,
    })
  })

  it('passes 9 cells as { ref, text } only, with the server\'s text for each ref', async () => {
    await createBoardAction(bingo())
    const cells = argsOf().p_cells
    expect(cells).toHaveLength(9)
    for (const c of cells) {
      expect(Object.keys(c).sort()).toEqual(['ref', 'text'])
      const [slug, key] = c.ref.split('/')
      expect(c.text).toBe(catalog.textOf(slug!, key!))
    }
  })

  it('draws no repeats and only from the chosen prompt decks', async () => {
    await createBoardAction(bingo())
    const refs = argsOf().p_cells.map((c) => c.ref)
    expect(new Set(refs).size).toBe(9)
    expect(refs.every((r) => refsOf(NINE).includes(r))).toBe(true)
  })

  it('passes the cells in the order drawCells drew them (grid order), without reordering', async () => {
    const draws = seeded(42)
    vi.spyOn(Math, 'random').mockImplementation(draws)
    await createBoardAction(bingo())
    const expected = drawCells(decksOf(NINE) as DrawDeck[], 3, seeded(42))!.map((c) => ({ ref: c.ref, text: c.text }))
    expect(argsOf().p_cells).toEqual(expected)
  })

  it('draws a different card each time it is created (the random source is Math.random)', async () => {
    const orders = new Set<string>()
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      rpc.calls = []
      vi.spyOn(Math, 'random').mockImplementation(seeded(seed))
      await createBoardAction(bingo({ deckRefs: ['p25'] }))
      orders.add(argsOf().p_cells.map((c) => c.ref).join())
    }
    expect(orders.size).toBeGreaterThan(1)
  })

  it('ignores cell text and order sent by the client, under any name', async () => {
    const forged = [{ ref: 'colours/red', text: 'FORGED TEXT' }]
    await createBoardAction({ ...bingo(), cells: forged, p_cells: forged, prompts: forged })
    const cells = argsOf().p_cells
    expect(cells).toHaveLength(9)
    expect(JSON.stringify(cells)).not.toContain('FORGED')
    expect(cells.every((c) => c.text.startsWith('Server text'))).toBe(true)
  })

  it('sends only the settings keys the RPC reads: extra input fields never reach it', async () => {
    await createBoardAction({ ...bingo(), is_admin: true, owner_id: '00000000-0000-4000-8000-000000000099', id: BOARD })
    expect(created()).toHaveLength(1)
    expect(JSON.stringify(created()[0]!.args)).not.toContain('00000000-0000-4000-8000-000000000099')
    expect(Object.keys(argsOf())).toEqual(['p_settings', 'p_cells'])
  })

  it('keeps an optional timer and Ends date, validated as for any Board', async () => {
    const ends = new Date(FIXTURE_NOW.getTime() + 2 * 86_400_000).toISOString()
    expect(await createBoardAction(bingo({ timerMinutes: 60, endsAt: ends }))).toEqual({ ok: true, boardId: BOARD })
    expect(argsOf().p_settings).toMatchObject({ timer_minutes: 60, ends_at: ends })
  })
})

describe('createBoardAction: a 5 x 5 Photo Bingo board', () => {
  it('draws 25 distinct cells and sends grid_size 5 with the server pool size', async () => {
    expect(await createBoardAction(bingo({ gridSize: 5, deckRefs: ['p25'] }))).toEqual({ ok: true, boardId: BOARD })
    expect(argsOf().p_cells).toHaveLength(25)
    expect(new Set(argsOf().p_cells.map((c) => c.ref)).size).toBe(25)
    expect(argsOf().p_settings).toMatchObject({ grid_size: 5, target_mode: 'grid', pool_size: 25 })
  })

  it('works across decks: 24 + 1 Prompts is exactly enough', async () => {
    expect(await createBoardAction(bingo({ gridSize: 5, deckRefs: ['p24', 'single'] }))).toEqual({ ok: true, boardId: BOARD })
    expect(argsOf().p_cells).toHaveLength(25)
  })
})

describe('createBoardAction: too few distinct Prompts', () => {
  it('3 x 3 with 8 Prompts: invalid with pool_too_small, and no RPC', async () => {
    expect(poolOf(EIGHT)).toBe(8)
    expect(await createBoardAction(bingo({ deckRefs: EIGHT }))).toEqual(rejects(['pool_too_small']))
    expect(rpc.calls).toEqual([])
  })

  it('5 x 5 with 24 Prompts: invalid with pool_too_small, and no RPC', async () => {
    expect(await createBoardAction(bingo({ gridSize: 5, deckRefs: ['p24'] }))).toEqual(rejects(['pool_too_small']))
    expect(rpc.calls).toEqual([])
  })

  it('a 5 x 5 card does not fit a pool that is enough for 3 x 3', async () => {
    expect(await createBoardAction(bingo({ gridSize: 5, deckRefs: NINE }))).toEqual(rejects(['pool_too_small']))
    expect(rpc.calls).toEqual([])
  })

  it('counts the pool on the server: a big count from the form does not make a small pool enough', async () => {
    expect(await createBoardAction(bingo({ deckRefs: EIGHT, poolSize: 999 }))).toEqual(rejects(['pool_too_small']))
    expect(rpc.calls).toEqual([])
  })

  it('does not count twist decks toward the pool', async () => {
    expect(await createBoardAction(bingo({ deckRefs: [...EIGHT, 'modifiers'] }))).toMatchObject({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })
})

describe('createBoardAction: Bingo input it must reject (and never send)', () => {
  // Exactly the one rule: an accepted-then-rejected Bingo would also report spurious rules (today's template_mode / grid_size on every
  // Bingo input), and the form shows one error per rule.
  const rejected = async (over: Record<string, unknown>, rule: string, exact = true) => {
    const r = await createBoardAction(bingo(over))
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    if (exact) expect(r).toEqual(rejects([rule]))
    else expect((r as { rules?: string[] }).rules).toContain(rule)
    expect(rpc.calls).toEqual([])
  }

  it('Bingo with targetMode "same" is a template_mode error', () => rejected({ targetMode: 'same', sharedTarget: { ref: 'colours/red' }, gridSize: null }, 'template_mode'))
  it('Bingo with targetMode "separate" is a template_mode error', () => rejected({ targetMode: 'separate', assignMode: 'spin', gridSize: null }, 'template_mode'))
  it.each([['4', 4], ['7', 7], ['0', 0], ['3.5', 3.5], ['the string "3"', '3'], ['null', null], ['undefined', undefined], ['an array', [3]]])(
    'a grid size of %s is a grid_size error',
    (_n, gridSize) => rejected({ gridSize }, 'grid_size'),
  )
  it('an assign mode on a grid is an assign_mode error', () => rejected({ assignMode: 'spin' }, 'assign_mode'))
  it('a shared target on a grid is a shared_target error', () => rejected({ sharedTarget: { ref: 'colours/red' } }, 'shared_target'))
  it('extra credit on Bingo is an extra_credit error (B9 owns it)', () => rejected({ extraCredit: { ref: 'modifiers/close' } }, 'extra_credit'))
  it('a deck given twice is a decks error', () => rejected({ deckRefs: ['p24', 'p24', 'single'], gridSize: 5 }, 'decks'))
  it('a twist deck among the decks is a decks error', () => rejected({ deckRefs: [...NINE, 'modifiers'] }, 'decks'))
  it('an unknown deck is a decks error', () => rejected({ deckRefs: [...NINE, 'no-such-deck'] }, 'decks'))
  it('no decks is a decks error', () => rejected({ deckRefs: [] }, 'decks', false))
  it('a too-short timer is a timer error', () => rejected({ timerMinutes: 4 }, 'timer'))
  it('an Ends date in the past is an ends_at error', () => rejected({ endsAt: new Date(FIXTURE_NOW.getTime() - 1000).toISOString() }, 'ends_at'))
  it('a missing name is a name error', () => rejected({ name: '' }, 'name'))
  it('a forged template next to a grid is a template_mode error', () => rejected({ template: 'hacker' }, 'template_mode'))

  it('a grid on Plain or Weekly stays rejected: only the Bingo template makes a card here', async () => {
    for (const template of ['plain', 'weekly']) {
      expect(await createBoardAction(bingo({ template }))).toMatchObject({ ok: false, error: 'invalid' })
    }
    expect(rpc.calls).toEqual([])
  })

  it('a same-target Weekly board still sends no cells (client-sent cells are ignored there too)', async () => {
    await createBoardAction({ ...bingo(), template: 'weekly', targetMode: 'same', gridSize: null, sharedTarget: { ref: 'colours/red' }, cells: [{ ref: 'x', text: 'y' }], endsAt: new Date(FIXTURE_NOW.getTime() + 7 * 86_400_000).toISOString() })
    expect(created()[0]?.args).toMatchObject({ p_cells: [] })
  })
})

describe('createBoardAction: Bingo, callers and failures', () => {
  it('a signed-out caller gets unauthenticated and no RPC', async () => {
    rpc.user = null
    expect(await createBoardAction(bingo())).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })

  it('bad Bingo input from a signed-out caller is still invalid (validate before authenticate), with no RPC', async () => {
    rpc.user = null
    expect(await createBoardAction(bingo({ deckRefs: EIGHT }))).toEqual(rejects(['pool_too_small']))
    expect(rpc.calls).toEqual([])
  })

  it('maps the open-board limit (53400) to limit_reached and the check violation (23514) to invalid, without the database text', async () => {
    rpc.result = { data: null, error: { code: '53400', message: 'secret sql detail: relation boards' } }
    expect(await createBoardAction(bingo())).toEqual({ ok: false, error: 'limit_reached' })
    rpc.result = { data: null, error: { code: '23514', message: 'secret sql detail: cells must fill the grid exactly' } }
    const r = await createBoardAction(bingo())
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    expect(JSON.stringify(r)).not.toContain('secret')
  })

  it('a deck catalog that cannot load is a server_error, with no RPC and no path in the log', async () => {
    vi.mocked(loadBuiltinDecks).mockRejectedValue(new Error('ENOENT /srv/content/decks/colours.yaml'))
    expect(await createBoardAction(bingo())).toEqual({ ok: false, error: 'server_error' })
    expect(rpc.calls).toEqual([])
  })
})
