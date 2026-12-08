import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PastSpins, SpinView } from '@/domains/challenges'
import type { SpinDeck } from '@/domains/challenges'

// S5 rework 2: composition of /spin. Characterisation of existing behaviour: the spin ids go to spinThumbs, a thumbs
// failure becomes thumbs null (no strip, no count) while the rows still render, and a recent-spins failure leaves
// both null.
const mocks = vi.hoisted(() => ({ recentSpins: vi.fn(), spinThumbs: vi.fn(), ownDecks: vi.fn() }))

vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/domains/challenges', async (orig) => ({
  ...(await orig<typeof import('@/domains/challenges')>()),
  recentSpins: mocks.recentSpins,
  ownDecks: mocks.ownDecks,
  loadBuiltinDecks: async () => [
    { slug: 'colours', title: 'Colours', summary: 's', kind: 'prompt', prompts: [{ key: 'colours-0', text: 'Red' }] },
    { slug: 'modifiers', title: 'Modifiers', summary: 's', kind: 'modifier', prompts: [{ key: 'modifiers-0', text: 'Slow' }] },
  ],
}))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), spinThumbs: mocks.spinThumbs }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  currentGearProfile: async () => ({ status: 'loaded' as const, slug: null }),
  loadGearProfiles: async () => [],
  currentUserId: async () => '00000000-0000-4000-8000-0000000000aa',
  homeZone: async () => null,
}))
vi.mock('@/domains/learning', async (orig) => ({
  ...(await orig<typeof import('@/domains/learning')>()),
  loadCatalog: async () => ({ profiles: [], courses: [], lessons: [], assignments: [], tips: [] }),
}))

const { default: Page } = await import('@/app/(app)/spin/page')

const row = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, owner_id: 'o', prompt_ref: 'subjects/red', prompt_text: `Prompt ${n}`,
  modifier_ref: null, modifier_text: null, spun_at: `2026-10-1${n}T10:00:00Z`, timer_ends_at: null,
})
const ROWS = [row(3), row(2), row(1)]
const THUMBS = { [row(3).id]: { urls: ['https://r2.test/a'], count: 1 } }

type El = { type?: unknown; props?: { children?: unknown } }
const find = (node: unknown, type: unknown): El | null => {
  if (Array.isArray(node)) return node.map((n) => find(n, type)).find(Boolean) ?? null
  const el = node as El | null
  if (!el || typeof el !== 'object') return null
  return el.type === type ? el : find(el.props?.children, type)
}
const pastSpins = async () => {
  const el = find(await Page(), PastSpins)
  if (!el) throw new Error('PastSpins not rendered')
  return el.props as unknown as { spins: unknown; thumbs: unknown }
}

beforeEach(() => {
  mocks.recentSpins.mockReset().mockResolvedValue(ROWS)
  mocks.spinThumbs.mockReset().mockResolvedValue(THUMBS)
  mocks.ownDecks.mockReset().mockResolvedValue([])
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('/spin page past spins', () => {
  it('asks spinThumbs for exactly the listed spin ids and passes the result to PastSpins', async () => {
    const p = await pastSpins()
    expect(mocks.spinThumbs).toHaveBeenCalledWith(ROWS.map((r) => r.id))
    expect(p.spins).toEqual(ROWS)
    expect(p.thumbs).toEqual(THUMBS)
  })

  it('passes thumbs null, keeping the rows, when the thumbs read fails', async () => {
    mocks.spinThumbs.mockRejectedValue(new Error('spinThumbs failed (XX000)'))
    const p = await pastSpins()
    expect(p.spins).toEqual(ROWS)
    expect(p.thumbs).toBeNull()
  })

  it('passes spins null and thumbs null without reading thumbs when the recent-spins read fails', async () => {
    mocks.recentSpins.mockRejectedValue(new Error('recentSpins failed (XX000)'))
    const p = await pastSpins()
    expect(p.spins).toBeNull()
    expect(p.thumbs).toBeNull()
    expect(mocks.spinThumbs).not.toHaveBeenCalled()
  })
})

// S6 rework 1: the page merges built-in and own decks for SpinView. Characterisation: passes on the current page.
const OWN: SpinDeck[] = [
  { slug: '00000000-0000-4000-8000-0000000000d1', title: 'My streets', summary: '', kind: 'prompt', own: true, prompts: [{ key: 'p1', text: 'A red door' }] },
  { slug: '00000000-0000-4000-8000-0000000000d2', title: 'Angles', summary: '', kind: 'modifier', own: true, prompts: [] },
]
const spinView = async () => {
  const el = find(await Page(), SpinView)
  if (!el) throw new Error('SpinView not rendered')
  return el.props as unknown as { decks: SpinDeck[]; ownDecksFailed?: boolean }
}

describe('/spin page own decks', () => {
  it('gives SpinView the built-in decks followed by the own decks, own decks flagged, ownDecksFailed false', async () => {
    mocks.ownDecks.mockResolvedValue(OWN)
    const p = await spinView()
    expect(p.decks.map((d) => d.slug)).toEqual(['colours', 'modifiers', ...OWN.map((d) => d.slug)])
    expect(p.decks.filter((d) => d.own).map((d) => d.slug)).toEqual(OWN.map((d) => d.slug))
    expect(p.ownDecksFailed).toBe(false)
  })

  it('gives SpinView the built-in decks only, and ownDecksFailed true, when the own decks read fails', async () => {
    mocks.ownDecks.mockRejectedValue(new Error('ownDecks failed: secret row detail'))
    const p = await spinView()
    expect(p.decks.map((d) => d.slug)).toEqual(['colours', 'modifiers'])
    expect(p.ownDecksFailed).toBe(true)
  })

  it('still renders the recent spins when the own decks read fails', async () => {
    mocks.ownDecks.mockRejectedValue(new Error('ownDecks failed'))
    const el = find(await Page(), PastSpins)
    expect((el?.props as { spins: unknown }).spins).toEqual(ROWS)
  })

  it('logs the own decks failure without the error message text', async () => {
    mocks.ownDecks.mockRejectedValue(new Error('ownDecks failed: secret row detail'))
    await Page()
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(vi.mocked(console.error)).toHaveBeenCalled()
    expect(logged).not.toContain('secret row detail')
  })
})
