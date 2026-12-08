import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Catalog } from '@/domains/learning'

// E5 design spec §2.1, §2.2, §3.1, §3.2 (route half): /shots/[id] hands the Lightbox what the reaction reads say, per viewer.
// Contract (the page imports these from '@/domains/shots', the context's index.ts, never from shots/server):
//   owner  -> `ownerReactions(id)` is read (once), `myReactions` never is; Lightbox gets `feedback` = its result, or 'error' when it rejects.
//   other  -> `myReactions(id)` and `reactionPrompts()` are read, `ownerReactions` never is; Lightbox gets `myReactions` = the keys and
//             `prompts` = the loaded list; a rejected read leaves `myReactions` null (no chips, the page still renders).
//   an unreadable Shot reads nothing. Neither viewer's component renders for the other.
// index.ts must therefore export ownerReactions, myReactions and reactionPrompts.
const SHOT = '11111111-1111-4111-8111-111111111111'
const WALL = '/learn/composition/assignments/follow-me'
const PROMPTS = [
  { key: 'great-light', label: 'Great light' },
  { key: 'level-the-horizon', label: 'Level the horizon' },
  { key: 'try-getting-closer', label: 'Try getting closer' },
]
const mocks = vi.hoisted(() => ({
  shotDetail: vi.fn(), shotImageUrls: vi.fn(), pairFor: vi.fn(), notFound: vi.fn(),
  myReactions: vi.fn(), ownerReactions: vi.fn(), reactionPrompts: vi.fn(),
}))

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  shotDetail: mocks.shotDetail,
  shotImageUrls: mocks.shotImageUrls,
  pairFor: mocks.pairFor,
  myReactions: mocks.myReactions,
  ownerReactions: mocks.ownerReactions,
  reactionPrompts: mocks.reactionPrompts,
}))
vi.mock('@/domains/learning', async (orig) => ({
  ...(await orig<typeof import('@/domains/learning')>()),
  loadCatalog: async () => catalog,
}))

const { default: Page } = await import('@/app/(app)/shots/[id]/page')

const catalog = {
  profiles: ['phone'],
  courses: [{ slug: 'composition', order: 1, title: 'Composition', summary: 's', file: 'composition/course.md' }],
  lessons: [],
  assignments: [
    { slug: 'composition/follow-me', course: 'composition', title: 'Follow me', kind: 'drill', covers: [], device: 'any', shots_required: 3, objective: 'o', constraint: 'c', brief: 'b', self_check: ['q1', 'q2', 'q3'], body: '', file: 'composition/assignments/follow-me.md' },
  ],
  tips: [],
} satisfies Catalog

const detail = (extra: object) => ({
  id: SHOT, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null,
  is_shared: true, is_hidden: false, fullUrl: 'https://r2.test/full', links: [{ assignmentSlug: 'composition/follow-me', techniques: [] }], note: null, spinIds: [], ...extra,
})
const run = async () => (await Page({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({ from: WALL }) })) as { props: { children: { props: Record<string, unknown> }[] } }
const lightboxProps = async () => (await run()).props.children[1]!.props
const html = async () => renderToStaticMarkup((await run()) as never)
const text = (h: string) => h.replace(/&#x27;/g, "'")

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset()
  mocks.pairFor.mockResolvedValue([])
  mocks.ownerReactions.mockResolvedValue([])
  mocks.myReactions.mockResolvedValue([])
  mocks.reactionPrompts.mockResolvedValue(PROMPTS)
  mocks.notFound.mockImplementation(() => {
    throw new Error('NEXT_NOT_FOUND')
  })
})

describe('/shots/[id] page: the owner’s feedback', () => {
  beforeEach(() => mocks.shotDetail.mockResolvedValue(detail({ isOwner: true })))

  it('reads ownerReactions once for the route id and never myReactions', async () => {
    await run()
    expect(mocks.ownerReactions).toHaveBeenCalledTimes(1)
    expect(mocks.ownerReactions).toHaveBeenCalledWith(SHOT)
    expect(mocks.myReactions).not.toHaveBeenCalled()
  })

  it('passes the labels as `feedback` and nothing for the viewer-side props', async () => {
    mocks.ownerReactions.mockResolvedValue([PROMPTS[0], PROMPTS[2]])
    const p = await lightboxProps()
    expect(p.feedback).toEqual([PROMPTS[0], PROMPTS[2]])
    expect(p.myReactions ?? null).toBeNull()
  })

  it('renders "Feedback on this shot" with the labels and the privacy line, and no chips', async () => {
    mocks.ownerReactions.mockResolvedValue([PROMPTS[0], PROMPTS[2]])
    const out = text(await html())
    expect(out).toContain('Feedback on this shot')
    expect(out).toContain('Great light')
    expect(out).toContain('Try getting closer')
    expect(out).toContain('Only you see feedback. Names are never shown.')
    expect(out).not.toContain('Leave feedback')
    expect(out).not.toContain('aria-pressed')
  })

  it('shows the owner their feedback even when the Shot is private or hidden', async () => {
    mocks.ownerReactions.mockResolvedValue([PROMPTS[1]])
    for (const extra of [{ is_shared: false }, { is_shared: false, is_hidden: true }]) {
      mocks.shotDetail.mockResolvedValue(detail({ isOwner: true, ...extra }))
      expect(await html()).toContain('Feedback on this shot')
    }
  })

  it('renders no section when there is no feedback', async () => {
    mocks.ownerReactions.mockResolvedValue([])
    expect(await html()).not.toContain('Feedback on this shot')
    expect(mocks.ownerReactions).toHaveBeenCalled() // the read happened; it just had nothing to show
  })

  it('a failed read becomes the load-failed line with Try again, and the page still renders', async () => {
    mocks.ownerReactions.mockRejectedValue(new Error('boom'))
    expect((await lightboxProps()).feedback).toBe('error')
    const out = text(await html())
    expect(out).toContain("Couldn't load feedback on this shot.")
    expect(out).toContain('Try again')
    expect(out).toContain('Delete shot')
    expect(out).not.toContain('boom')
  })
})

describe('/shots/[id] page: another viewer’s chips', () => {
  beforeEach(() => mocks.shotDetail.mockResolvedValue(detail({ isOwner: false })))

  it('reads myReactions for the route id and the prompt list, and never ownerReactions', async () => {
    await run()
    expect(mocks.myReactions).toHaveBeenCalledTimes(1)
    expect(mocks.myReactions).toHaveBeenCalledWith(SHOT)
    expect(mocks.reactionPrompts).toHaveBeenCalled()
    expect(mocks.ownerReactions).not.toHaveBeenCalled()
  })

  it('passes the prompts and the viewer’s own keys, and no owner feedback', async () => {
    mocks.myReactions.mockResolvedValue(['level-the-horizon'])
    const p = await lightboxProps()
    expect(p.prompts).toEqual(PROMPTS)
    expect(p.myReactions).toEqual(['level-the-horizon'])
    expect(p.feedback ?? null).toBeNull()
  })

  it('renders the chips with the own key pressed, the help line, and no owner section', async () => {
    mocks.myReactions.mockResolvedValue(['level-the-horizon'])
    const out = text(await html())
    expect(out).toContain('Leave feedback')
    expect(out).toContain('Only the photographer sees this, never with your name.')
    expect([...out.matchAll(/aria-pressed="true"/g)]).toHaveLength(1)
    expect([...out.matchAll(/aria-pressed="false"/g)]).toHaveLength(2)
    expect(out).not.toContain('Feedback on this shot')
    expect(out).not.toContain('Only you see feedback')
  })

  it('renders no chips for a Shot that is not on Everyone (hidden, an admin opening it)', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ isOwner: false, is_hidden: true }))
    const out = await html()
    expect(out).not.toContain('Leave feedback')
    expect(out).toContain('Shot by a member')
  })

  it('a failed myReactions read leaves no chips (never a state that may be wrong), and the page still renders', async () => {
    mocks.myReactions.mockRejectedValue(new Error('boom'))
    const p = await lightboxProps()
    expect(mocks.myReactions).toHaveBeenCalled() // the failing read is really on the path
    expect(p.myReactions ?? null).toBeNull()
    const out = await html()
    expect(out).not.toContain('Leave feedback')
    expect(out).toContain('Shot by a member')
    expect(out).toContain('Report')
  })

  it('a failed prompt load leaves no chips and the page still renders', async () => {
    mocks.reactionPrompts.mockRejectedValue(new Error('prompts.md is missing'))
    const out = await html()
    expect(mocks.reactionPrompts).toHaveBeenCalled() // the failing load is really on the path
    expect(out).not.toContain('Leave feedback')
    expect(out).toContain('Shot by a member')
    expect(out).not.toContain('prompts.md')
  })
})

describe('/shots/[id] page: a Shot the viewer cannot read', () => {
  it('reads no reactions at all', async () => {
    mocks.shotDetail.mockResolvedValue(null)
    await Page({ params: Promise.resolve({ id: SHOT }), searchParams: Promise.resolve({}) })
    expect(mocks.ownerReactions).not.toHaveBeenCalled()
    expect(mocks.myReactions).not.toHaveBeenCalled()
  })
})
