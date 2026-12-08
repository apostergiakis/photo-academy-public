import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ANNA, BOARD_ID, BOARD_NAME, CAPSTONE, EXIF_VALUES, GENRES_TITLES, NIGHT, PORTRAIT, SHOT_1, SPEC, STREET, VIEWER } from '../../fixtures/guess'

// B8 spec §3, §9 and Blueprint B8, at the page: /shots/[id] composes the Guess section for another member's tagged Shot opened
// from a Board wall, and nowhere else. Asserted on the rendered HTML (roles, text), so it holds whatever the slot props are called.
// Contract this file pins (flagged in the handoff): the page reads the viewer's own guess with `myGuess(shotId)` exported by
// `@/domains/challenges` (resolves the stored technique slug or null; a rejection means "could not read"); it uses the real
// catalog for lesson titles; it never reads a guess for the owner.
// Red first: the page renders no Guess section, always shows the EXIF, and never reads a guess.
const mocks = vi.hoisted(() => ({ shotDetail: vi.fn(), boardRoster: vi.fn(), boardNames: vi.fn(), currentUserId: vi.fn(), myGuess: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: vi.fn() }))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  shotDetail: mocks.shotDetail,
  myReactions: async () => [],
  ownerReactions: async () => [],
  pairFor: async () => [],
  reactionPrompts: async () => [],
}))
vi.mock('@/domains/challenges', async (orig) => ({
  ...(await orig<typeof import('@/domains/challenges')>()),
  boardRoster: mocks.boardRoster,
  boardNames: mocks.boardNames,
  myGuess: mocks.myGuess,
}))
vi.mock('@/domains/identity', () => ({ currentUserId: mocks.currentUserId }))
// The real curriculum (lesson titles and course order), read once: reading the content tree per render is slow under load.
vi.mock('@/domains/learning', async (orig) => {
  const catalog = await (await vi.importActual<typeof import('@/domains/learning/server/catalog')>('@/domains/learning/server/catalog')).loadCatalog()
  return { ...(await orig<typeof import('@/domains/learning')>()), loadCatalog: async () => catalog }
})

const { default: Page } = await import('@/app/(app)/shots/[id]/page')

const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const flat = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const detail = (over: Record<string, unknown> = {}) => ({
  id: SHOT_1, ownerId: ANNA, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', ...EXIF_VALUES, is_shared: false, is_hidden: false,
  fullUrl: 'https://r2.test/full', links: [{ assignmentSlug: CAPSTONE, techniques: [PORTRAIT] }], spinIds: [], boardIds: [BOARD_ID], isOwner: false, note: null, ...over,
})
const BOARD_FROM = `board:${BOARD_ID}`
// `null` omits `from` entirely (undefined would fall back to the default Board `from`).
const page = async (from: string | null = BOARD_FROM) =>
  renderToStaticMarkup((await Page({ params: Promise.resolve({ id: SHOT_1 }), searchParams: Promise.resolve(from === null ? {} : { from }) })) as never)
const hasRegion = (html: string) => /<section\b[^>]*aria-labelledby="([^"]+)"[^>]*>[\s\S]*?<h2\b[^>]*id="\1"[^>]*>Guess the technique<\/h2>/.test(html)
const GROUP = /<fieldset\b[\s\S]*?<legend\b[^>]*>Which technique is this shot about\?<\/legend>/
const EXIF_LEAKS = ['Aperture', 'f/2.8', '1/320', 'Zeiss Test Lens 50', 'Focal length', 'No camera settings were saved with this shot.']

beforeEach(() => {
  vi.clearAllMocks()
  mocks.currentUserId.mockResolvedValue(VIEWER)
  mocks.boardNames.mockResolvedValue([{ id: BOARD_ID, name: BOARD_NAME }])
  mocks.boardRoster.mockResolvedValue([])
  mocks.shotDetail.mockResolvedValue(detail())
  mocks.myGuess.mockResolvedValue(null)
})

describe('/shots/[id]: Guess the technique, open (a co-member\'s tagged Shot from a Board wall, no guess yet)', () => {
  it('renders the region with the intro, the group of the course\'s lessons and Submit guess', async () => {
    const html = await page()
    expect(hasRegion(html)).toBe(true)
    expect(flat(html)).toContain(SPEC.intro)
    expect(html).toMatch(GROUP)
    const radios = [...html.matchAll(/<label\b[^>]*>\s*<input\b[^>]*type="radio"[^>]*>([\s\S]*?)<\/label>/g)].map((m) => flat(m[1] ?? ''))
    expect(radios).toEqual([...GENRES_TITLES])
    expect(flat(html)).toContain(SPEC.submit)
    expect(mocks.myGuess).toHaveBeenCalledWith(SHOT_1)
  })
  it('hides the EXIF: no list, no label, no value, and no "No camera settings" line, in the HTML itself', async () => {
    const html = await page()
    for (const s of EXIF_LEAKS) expect(html, s).not.toContain(s)
  })
  it('hides the answer: no verdict, no "Answer:", no capstone slug, whichever technique tags the Shot', async () => {
    for (const technique of [PORTRAIT, NIGHT]) {
      mocks.shotDetail.mockResolvedValue(detail({ links: [{ assignmentSlug: CAPSTONE, techniques: [technique] }] }))
      const html = await page()
      expect(hasRegion(html)).toBe(true) // the section is there, and still carries no answer
      expect(flat(html)).not.toMatch(/Answer:|Your guess|Right\.|Not this time/)
      expect(html).not.toContain('capstone')
    }
  })
  it('renders the same section whichever lesson the Shot is tagged with (view-source does not spoil it)', async () => {
    const a = await page()
    expect(hasRegion(a)).toBe(true)
    mocks.shotDetail.mockResolvedValue(detail({ links: [{ assignmentSlug: CAPSTONE, techniques: [NIGHT] }] }))
    expect(await page()).toBe(a)
  })
  it('also works from the "mine" Board view and on a private or shared Shot', async () => {
    expect(hasRegion(await page(`${BOARD_FROM}:mine`))).toBe(true)
    mocks.shotDetail.mockResolvedValue(detail({ is_shared: true }))
    expect(hasRegion(await page())).toBe(true)
  })
  it('collects techniques across every link of the Shot, so a tag on a second assignment link counts', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ links: [{ assignmentSlug: 'composition/follow-me', techniques: [] }, { assignmentSlug: CAPSTONE, techniques: [PORTRAIT] }] }))
    expect(hasRegion(await page())).toBe(true)
  })
})

describe('/shots/[id]: Guess the technique, revealed (own guess stored)', () => {
  it('a wrong guess shows the EXIF, "Not this time.", the guess and the answer link, and no picker', async () => {
    mocks.myGuess.mockResolvedValue(STREET)
    const html = await page()
    const text2 = flat(html)
    expect(hasRegion(html)).toBe(true)
    expect(text2).toContain(SPEC.wrong)
    expect(text2).toContain('Your guess: Street')
    expect(text2).toContain('Answer: Portrait')
    expect(html).toMatch(/<a\b[^>]*href="\/learn\/genres\/portrait"[^>]*>Portrait<\/a>/)
    expect(html).toMatch(/<dt>Aperture<\/dt><dd>f\/2.8<\/dd>/)
    expect(html).not.toMatch(GROUP)
    expect(html).not.toMatch(/type="radio"|Submit guess/)
  })
  it('a right guess says "Right."', async () => {
    mocks.myGuess.mockResolvedValue(PORTRAIT)
    const t = flat(await page())
    expect(t).toContain(SPEC.right)
    expect(t).not.toContain(SPEC.wrong)
  })
  it('a Shot with no saved EXIF reveals the "No camera settings" line only after the guess', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ aperture: null, shutter: null, iso: null, focal_mm: null, lens: null }))
    expect(flat(await page())).not.toContain('No camera settings were saved with this shot.')
    mocks.myGuess.mockResolvedValue(STREET)
    expect(flat(await page())).toContain('No camera settings were saved with this shot.')
  })
})

describe('/shots/[id]: Guess the technique, own guess unreadable', () => {
  it('shows "Couldn\'t load your guess." with Try again, no picker, and keeps the EXIF hidden (a read failure must not spoil it)', async () => {
    mocks.myGuess.mockRejectedValue(new Error('myGuess failed (XX000)'))
    const html = await page()
    expect(hasRegion(html)).toBe(true)
    expect(flat(html)).toContain(SPEC.loadFailed)
    expect(html).toMatch(/<a\b[^>]*>Try again<\/a>/)
    expect(html).not.toMatch(/type="radio"|Submit guess/)
    for (const s of EXIF_LEAKS) expect(html, s).not.toContain(s)
    expect(html).not.toContain('myGuess failed')
  })
})

describe('/shots/[id]: no Guess section', () => {
  it('the owner sees nothing matching /guess/i, the EXIF as today, and no guess is read for them', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ ownerId: VIEWER, isOwner: true }))
    for (const from of [BOARD_FROM, `${BOARD_FROM}:mine`, '/shots']) {
      const html = await page(from)
      expect(flat(html)).not.toMatch(/guess/i)
      expect(html).toMatch(/<dt>Aperture<\/dt><dd>f\/2.8<\/dd>/)
    }
    expect(mocks.myGuess).not.toHaveBeenCalled()
  })
  it('an untagged Shot (no techniques, or only slugs the catalog does not know) shows no section and the EXIF', async () => {
    for (const techniques of [[], ['nope/missing']]) {
      mocks.shotDetail.mockResolvedValue(detail({ links: [{ assignmentSlug: CAPSTONE, techniques }] }))
      const html = await page()
      expect(hasRegion(html)).toBe(false)
      expect(flat(html)).not.toMatch(/guess/i)
      expect(html).toMatch(/<dt>Aperture<\/dt><dd>f\/2.8<\/dd>/)
    }
  })
  it('a Shot with no links at all shows no section', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ links: [] }))
    expect(hasRegion(await page())).toBe(false)
  })
  it('opened from an assignment wall (not a Board context) shows no section and the EXIF, even for a Board member', async () => {
    const html = await page('/learn/genres/assignments/portrait-capstone')
    expect(hasRegion(html)).toBe(false)
    expect(flat(html)).not.toMatch(/guess/i)
    expect(html).toMatch(/<dt>Aperture<\/dt><dd>f\/2.8<\/dd>/)
  })
  // Existing lightboxModel behaviour (not B8): for another member, a missing, foreign or malformed `from` falls back to the
  // Shot's first Board wall, so model.back is a Board wall and spec §3 ("back is a /boards/<id> wall") makes the section available.
  // Flagged in the handoff: if the owner wants `from` to be required, that is a src change.
  it('with no `from`, a foreign `from` or a malformed board `from`, a Board member still gets the section (Back defaults to the Board wall)', async () => {
    for (const from of [null, 'https://evil.example/', 'board:not-a-uuid']) {
      const html = await page(from)
      expect(hasRegion(html), String(from)).toBe(true)
      expect(html).not.toContain('evil.example')
      for (const s of EXIF_LEAKS) expect(html, s).not.toContain(s)
    }
  })
  it('a Shot on no Board the viewer is in shows no section, even with a Board `from`', async () => {
    mocks.shotDetail.mockResolvedValue(detail({ boardIds: [] }))
    mocks.boardNames.mockResolvedValue([])
    expect(hasRegion(await page())).toBe(false)
  })
  it('an unreadable Shot is the ShotGone page with no Guess copy', async () => {
    mocks.shotDetail.mockResolvedValue(null)
    const html = await page()
    expect(flat(html)).not.toMatch(/guess/i)
    expect(mocks.myGuess).not.toHaveBeenCalled()
  })
})
