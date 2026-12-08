import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toSpinDestination } from '@/domains/shots'
import type { Catalog } from '@/domains/learning'

// S5 rework 2: the (app) layout hands the upload sheet its destinations: the newest spins (as /spin lists them) as
// spin destinations above the assignments. A failed spins read only drops the spin destinations; the sheet still
// renders with the assignments. Characterisation of existing behaviour.
const USER = '00000000-0000-4000-8000-0000000000aa'
const mocks = vi.hoisted(() => ({ recentSpins: vi.fn() }))

vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/domains/challenges', async (orig) => ({ ...(await orig<typeof import('@/domains/challenges')>()), recentSpins: mocks.recentSpins }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  currentUsername: async () => 'sam',
  currentUserId: async () => USER,
  currentShareByDefault: async () => ({ status: 'loaded', on: false }),
}))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), shotCount: async () => 7 }))
vi.mock('@/domains/learning', async (orig) => ({ ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: async () => CATALOG }))
vi.mock('@/app/(app)/_components/nav', () => ({ Sidebar: () => null, TabBar: () => null, TopBar: () => null }))

const CATALOG = {
  profiles: ['phone'],
  courses: [{ slug: 'composition', order: 1, title: 'Composition', summary: 's', file: 'composition/course.md' }],
  lessons: [],
  assignments: [
    { slug: 'composition/follow-me', course: 'composition', title: 'Follow me', kind: 'drill', covers: [], device: 'any', shots_required: 3, objective: 'o', constraint: 'c', brief: 'b', self_check: ['q1', 'q2', 'q3'], body: '', file: 'composition/assignments/follow-me.md' },
  ],
  tips: [],
} satisfies Catalog

const { default: Layout } = await import('@/app/(app)/layout')

const row = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, owner_id: USER, prompt_ref: 'subjects/red', prompt_text: `Prompt ${n}`,
  modifier_ref: null, modifier_text: n % 2 ? `Twist ${n}` : null, spun_at: `2026-10-${String(30 - n).padStart(2, '0')}T10:00:00Z`, timer_ends_at: null,
})

type El = { type?: unknown; props?: { children?: unknown; destinations?: { kind?: string; slug: string }[]; owner?: string; used?: number } }
const find = (node: unknown, pick: (e: El) => boolean): El | null => {
  if (Array.isArray(node)) return node.map((n) => find(n, pick)).find(Boolean) ?? null
  const el = node as El | null
  if (!el || typeof el !== 'object') return null
  return pick(el) ? el : find(el.props?.children, pick)
}
const sheet = async () => {
  const el = find(await Layout({ children: null }), (e) => Array.isArray(e.props?.destinations))
  if (!el) throw new Error('UploadSheet not rendered')
  return el.props!
}

beforeEach(() => {
  mocks.recentSpins.mockReset().mockResolvedValue([])
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('(app) layout upload sheet destinations', () => {
  it('lists the newest spins, mapped as spin destinations, above the assignments', async () => {
    const rows = Array.from({ length: 20 }, (_, i) => row(i + 1))
    mocks.recentSpins.mockResolvedValue(rows)
    const p = await sheet()
    const dests = p.destinations!
    expect(dests.slice(0, 20)).toEqual(rows.map(toSpinDestination))
    expect(dests.slice(20).map((d) => d.slug)).toEqual(['composition/follow-me'])
    expect(p.owner).toBe(USER)
    expect(p.used).toBe(7)
  })

  it('keeps the sheet with only the assignments when the spins read fails', async () => {
    mocks.recentSpins.mockRejectedValue(new Error('recentSpins failed (XX000)'))
    const dests = (await sheet()).destinations!
    expect(dests.some((d) => d.kind === 'spin')).toBe(false)
    expect(dests.map((d) => d.slug)).toEqual(['composition/follow-me'])
  })
})
