import { beforeEach, describe, expect, it, vi } from 'vitest'

// S5 rework 2: composition of /spin/[id]. Characterisation of existing behaviour. The route maps the spin's
// spun_at/timer_ends_at into challenges' outsideTime for each Shot, and a failed spinWall leaves the wall layout null
// (the wall prints its failed line) while the rest of the page renders.
const ID = '00000000-0000-4000-8000-0000000000a1'
const SPUN = '2026-10-17T10:00:00Z'
const ENDS = '2026-10-17T10:15:00Z'
const mocks = vi.hoisted(() => ({ spinDetail: vi.fn(), spinWall: vi.fn(), notFound: vi.fn() }))

vi.mock('next/navigation', () => ({ notFound: mocks.notFound, unstable_rethrow: vi.fn() }))
vi.mock('@/domains/challenges', async (orig) => ({ ...(await orig<typeof import('@/domains/challenges')>()), spinDetail: mocks.spinDetail }))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), spinWall: mocks.spinWall }))
vi.mock('@/domains/learning', async (orig) => ({
  ...(await orig<typeof import('@/domains/learning')>()),
  loadCatalog: async () => ({ profiles: [], courses: [], lessons: [], assignments: [], tips: [] }),
}))

const { default: Page } = await import('@/app/(app)/spin/[id]/page')

const spin = (over: Partial<{ timer_ends_at: string | null }> = {}) => ({
  id: ID, owner_id: 'o', prompt_ref: 'subjects/red', prompt_text: 'Something red', modifier_ref: null, modifier_text: null,
  spun_at: SPUN, timer_ends_at: ENDS, ...over,
})
const shot = (n: number, o: { takenAt?: string | null; createdAt?: string } = {}) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, createdAt: o.createdAt ?? '2026-10-17T10:05:00Z', takenAt: o.takenAt ?? null,
  assignmentSlugs: [], thumbUrl: null,
})

type Layout = { frames: { kind: string; outside?: boolean }[]; anyOutside: boolean } | null
type Tree = { props: { children: { props: { wall: { props: { spinId: string; layout: Layout } } } }[] } }
const render = async () => {
  const el = (await Page({ params: Promise.resolve({ id: ID }) })) as unknown as Tree
  return el.props.children[1]!.props.wall.props
}
const outsideOf = (l: Layout) => (l?.frames ?? []).flatMap((f) => (f.kind === 'shot' ? [f.outside] : []))

beforeEach(() => {
  mocks.spinDetail.mockReset().mockResolvedValue(spin())
  mocks.spinWall.mockReset().mockResolvedValue([])
  mocks.notFound.mockReset().mockImplementation(() => {
    throw new Error('NEXT_NOT_FOUND')
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('/spin/[id] page', () => {
  it('404s a non-uuid id without reading anything, and an absent or foreign spin', async () => {
    await expect(Page({ params: Promise.resolve({ id: 'nope' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(mocks.spinDetail).not.toHaveBeenCalled()
    mocks.spinDetail.mockResolvedValue(null)
    await expect(Page({ params: Promise.resolve({ id: ID }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('reads the wall of this spin and hands its id to the wall', async () => {
    const p = await render()
    expect(mocks.spinWall).toHaveBeenCalledWith(ID)
    expect(p.spinId).toBe(ID)
  })

  it('flags a Shot posted before the spin or after the timer ended, not one inside the window', async () => {
    mocks.spinWall.mockResolvedValue([
      shot(1, { createdAt: '2026-10-17T09:59:00Z' }), // before spun_at
      shot(2, { createdAt: '2026-10-17T10:10:00Z' }), // inside
      shot(3, { createdAt: '2026-10-17T10:16:00Z' }), // after timer_ends_at
    ])
    const { layout } = await render()
    expect(outsideOf(layout)).toEqual([true, false, true])
    expect(layout?.anyOutside).toBe(true)
  })

  it('judges a Shot by when it was taken, not when it was uploaded', async () => {
    mocks.spinWall.mockResolvedValue([
      shot(1, { takenAt: '2026-10-17T10:05:00Z', createdAt: '2026-10-17T18:00:00Z' }), // taken inside, uploaded later
      shot(2, { takenAt: '2026-10-17T08:00:00Z', createdAt: '2026-10-17T10:05:00Z' }), // taken before, uploaded inside
    ])
    expect(outsideOf((await render()).layout)).toEqual([false, true])
  })

  it('flags nothing when the spin had no timer', async () => {
    mocks.spinDetail.mockResolvedValue(spin({ timer_ends_at: null }))
    mocks.spinWall.mockResolvedValue([shot(1, { createdAt: '2026-10-17T09:00:00Z' }), shot(2, { createdAt: '2026-10-18T09:00:00Z' })])
    const { layout } = await render()
    expect(outsideOf(layout)).toEqual([false, false])
    expect(layout?.anyOutside).toBe(false)
  })

  it('renders the page with a null wall layout when the wall read fails', async () => {
    mocks.spinWall.mockRejectedValue(new Error('spinWall failed (XX000)'))
    const p = await render()
    expect(p.layout).toBeNull()
    expect(p.spinId).toBe(ID)
  })
})
