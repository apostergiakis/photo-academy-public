import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog } from '@/domains/learning'

// S5 red-first (spec §3 Lightbox). The /shots/[id] route turns `detail.spinIds` into spin wall refs by asking
// challenges' `spinPrompts` (shots must not read `spins`; cross-context only through index.ts, ADR 0014) and passes
// them to lightboxModel next to the shot's drill walls. A viewer who is not the owner never has a spin named.
const SHOT = '11111111-1111-4111-8111-111111111111'
const SPIN = '00000000-0000-4000-8000-0000000000a1'
const OTHER_SPIN = '00000000-0000-4000-8000-0000000000a2'
const WALL = '/learn/composition/assignments/follow-me'
const mocks = vi.hoisted(() => ({ shotDetail: vi.fn(), pairFor: vi.fn(), spinPrompts: vi.fn(), notFound: vi.fn(), catalog: {} as unknown }))

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), shotDetail: mocks.shotDetail, pairFor: mocks.pairFor }))
vi.mock('@/domains/challenges', async (orig) => ({ ...(await orig<typeof import('@/domains/challenges')>()), spinPrompts: mocks.spinPrompts }))
vi.mock('@/domains/learning', async (orig) => ({ ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: async () => mocks.catalog }))

const { default: Page } = await import('@/app/(app)/shots/[id]/page')

mocks.catalog = {
  profiles: ['phone'],
  courses: [{ slug: 'composition', order: 1, title: 'Composition', summary: 's', file: 'composition/course.md' }],
  lessons: [],
  assignments: [
    { slug: 'composition/follow-me', course: 'composition', title: 'Follow me', kind: 'drill', covers: [], device: 'any', shots_required: 3, objective: 'o', constraint: 'c', brief: 'b', self_check: ['q1', 'q2', 'q3'], body: '', file: 'composition/assignments/follow-me.md' },
  ],
  tips: [],
} satisfies Catalog

const base = { id: SHOT, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, fullUrl: 'https://r2.test/full', note: null }
const drillLinks = [{ assignmentSlug: 'composition/follow-me', techniques: [] }]
const spinRef = { href: `/spin/${SPIN}`, title: 'Spin: Something red', selfCheck: null }

type Props = { model: { back: string; alsoOn: unknown[]; selfCheck: unknown }; wallTitle: string }
const render = async (from: string | undefined) => {
  const el = (await Page({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({ from }) })) as { props: { children: { props: Props }[] } }
  return el.props.children[1]!.props
}

beforeEach(() => {
  mocks.shotDetail.mockReset()
  mocks.pairFor.mockReset().mockResolvedValue([])
  mocks.spinPrompts.mockReset().mockResolvedValue([{ id: SPIN, prompt: 'Something red' }])
  mocks.notFound.mockReset().mockImplementation(() => {
    throw new Error('NEXT_NOT_FOUND')
  })
})

describe('/shots/[id] page with a spin link (owner)', () => {
  const owned = { ...base, isOwner: true, links: [], spinIds: [SPIN] }

  it('asks challenges for the prompts of exactly the shot’s spin ids', async () => {
    mocks.shotDetail.mockResolvedValue(owned)
    await render(undefined)
    expect(mocks.spinPrompts).toHaveBeenCalledWith([SPIN])
  })
  it('accepts ?from=/spin/<id>: Back is the spin wall, titled "Spin: <prompt>"', async () => {
    mocks.shotDetail.mockResolvedValue(owned)
    const p = await render(`/spin/${SPIN}`)
    expect(p.model.back).toBe(`/spin/${SPIN}`)
    expect(p.wallTitle).toBe('Spin: Something red')
    expect(p.model.alsoOn).toEqual([])
  })
  it('lists the spin under "Also on" when opened from another wall or none, and gives it no self-check', async () => {
    mocks.shotDetail.mockResolvedValue({ ...owned, links: drillLinks })
    const fromDrill = await render(WALL)
    expect(fromDrill.model.back).toBe(WALL)
    expect(fromDrill.model.alsoOn).toEqual([spinRef])
    const none = await render(undefined)
    expect(none.model.back).toBe('/shots')
    expect(none.model.alsoOn).toContainEqual(spinRef)
    expect(none.model.selfCheck).toEqual(['q1', 'q2', 'q3']) // the drill's, not the spin's
  })
  it('lets the spin wall back-link coexist with the drill wall, which moves to "Also on"', async () => {
    mocks.shotDetail.mockResolvedValue({ ...owned, links: drillLinks })
    const p = await render(`/spin/${SPIN}`)
    expect(p.model.back).toBe(`/spin/${SPIN}`)
    expect(p.model.alsoOn).toHaveLength(1)
  })
  it('ignores a from naming a spin this shot is not linked to', async () => {
    mocks.shotDetail.mockResolvedValue(owned)
    const p = await render(`/spin/${OTHER_SPIN}`)
    expect(p.model.back).toBe('/shots')
    expect(p.wallTitle).toBe('My shots')
  })
  it('names no spin the prompt lookup did not return (a deleted or unreadable spin), without failing the page', async () => {
    mocks.shotDetail.mockResolvedValue(owned)
    mocks.spinPrompts.mockResolvedValue([])
    const p = await render(`/spin/${SPIN}`)
    expect(p.model.back).toBe('/shots')
    expect(p.model.alsoOn).toEqual([])
  })
  it('does not ask challenges anything for a shot with no spin links', async () => {
    mocks.shotDetail.mockResolvedValue({ ...owned, links: drillLinks, spinIds: [] })
    const p = await render(`/spin/${SPIN}`)
    expect(mocks.spinPrompts).not.toHaveBeenCalled()
    expect(p.model.back).toBe('/shots')
    expect(p.model.alsoOn).not.toContainEqual(spinRef)
  })
})

describe('/shots/[id] page for a viewer who is not the owner (a shared shot)', () => {
  const shared = { ...base, isOwner: false, links: [], spinIds: [] as string[] }

  it('never asks for or names a spin: ?from=/spin/<id> is ignored', async () => {
    mocks.shotDetail.mockResolvedValue(shared)
    const p = await render(`/spin/${SPIN}`)
    expect(mocks.spinPrompts).not.toHaveBeenCalled()
    expect(p.model.back).not.toMatch(/^\/spin\//)
    expect(p.model.back).toBe('/learn') // E3: a non-owner's Back is an assignment's Everyone tab, or /learn when no assignment wall is linked (this fixture has none)
    expect(p.model.alsoOn).toEqual([])
    expect(JSON.stringify(p)).not.toContain('Something red')
  })
  it('still names no spin if shotDetail ever handed over spinIds for a non-owner (belt and braces)', async () => {
    mocks.shotDetail.mockResolvedValue({ ...shared, spinIds: [SPIN] })
    const p = await render(`/spin/${SPIN}`)
    expect(mocks.spinPrompts).not.toHaveBeenCalled()
    expect(p.model.back).not.toMatch(/^\/spin\//)
    expect(p.model.back).toBe('/learn') // E3: a non-owner's Back is an assignment's Everyone tab, or /learn when no assignment wall is linked (this fixture has none)
    expect(p.model.alsoOn).toEqual([])
    expect(JSON.stringify(p)).not.toContain('Something red')
  })
})
