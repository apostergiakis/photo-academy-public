import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog } from '@/domains/learning'

// P2: the /shots/[id] page hands the lightbox what shotDetail says about ownership and the note, nothing else.
const SHOT = '11111111-1111-4111-8111-111111111111'
const mocks = vi.hoisted(() => ({ shotDetail: vi.fn(), notFound: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: mocks.notFound }))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), shotDetail: mocks.shotDetail, pairFor: async () => [] }))
vi.mock('@/domains/learning', async (orig) => ({ ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: async () => ({ profiles: [], courses: [], lessons: [], assignments: [], tips: [] }) satisfies Catalog }))

const { default: Page } = await import('@/app/(app)/shots/[id]/page')
const detail = (extra: object) => ({ id: SHOT, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, fullUrl: null, links: [], spinIds: [], ...extra })
const lightboxProps = async () => {
  const el = (await Page({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({}) })) as { props: { children: { props: Record<string, unknown> }[] } }
  return el.props.children[1]!.props
}

beforeEach(() => mocks.shotDetail.mockReset())

describe('/shots/[id] page: Self-critique props', () => {
  it('passes isOwner and the note through for the owner', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ isOwner: true, note: 'Crop tighter' }))
    expect(await lightboxProps()).toMatchObject({ isOwner: true, note: 'Crop tighter' })
  })
  it('passes isOwner false and no note for a non-owner', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ isOwner: false, note: null }))
    const p = await lightboxProps()
    expect(p).toMatchObject({ isOwner: false })
    expect(p.note ?? null).toBeNull()
  })
})
