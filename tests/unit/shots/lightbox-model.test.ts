import { describe, expect, it } from 'vitest'
import { boardShotHref } from '@/domains/challenges/domain/board-page-model'
import { boardFromHref, boardWallRef, exifRows, lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import { BINGO_BOARD, BINGO_SHOT, CARD_SHOT_HREF } from '../../fixtures/bingo'
import { BOARD_ID, BOARD_NAME, FOREIGN_BOARD_ID } from '../../fixtures/board-page'

const base: LightboxShot = {
  id: '11111111-1111-4111-8111-111111111111',
  taken_at: null,
  created_at: '2026-10-12T10:00:00Z',
  device_type: 'camera',
  aperture: null,
  shutter: null,
  iso: null,
  focal_mm: null,
  lens: null,
}
const full: LightboxShot = { ...base, aperture: 8, shutter: '1/320', iso: 100, focal_mm: 24, lens: 'Nikkor Z 24-70' }

describe('exifRows', () => {
  it('lists Aperture, Shutter, ISO, Focal length, Lens in that order with the spec formats', () => {
    expect(exifRows(full)).toEqual([
      { label: 'Aperture', value: 'f/8' },
      { label: 'Shutter', value: '1/320 s' },
      { label: 'ISO', value: '100' },
      { label: 'Focal length', value: '24 mm' },
      { label: 'Lens', value: 'Nikkor Z 24-70' },
    ])
  })
  it('drops trailing zeros on aperture and focal length (f/2.8, f/1.4, 50 mm, 24.5 mm)', () => {
    expect(exifRows({ ...base, aperture: 2.8 })[0]?.value).toBe('f/2.8')
    expect(exifRows({ ...base, aperture: 1.4 })[0]?.value).toBe('f/1.4')
    expect(exifRows({ ...base, focal_mm: 50 })[0]?.value).toBe('50 mm')
    expect(exifRows({ ...base, focal_mm: 24.5 })[0]?.value).toBe('24.5 mm')
  })
  it('omits null fields without placeholders, keeping the order of the rest', () => {
    const rows = exifRows({ ...base, iso: 400, lens: 'Phone main' })
    expect(rows.map((r) => r.label)).toEqual(['ISO', 'Lens'])
    expect(rows.map((r) => r.value)).not.toContain('—')
  })
  it('returns no rows when all five fields are null', () => {
    expect(exifRows(base)).toEqual([])
  })
  it('keeps a lens string as plain text, without altering markup characters', () => {
    expect(exifRows({ ...base, lens: '<script>x</script>' })[0]?.value).toBe('<script>x</script>')
  })
})

const wall = (href: string, selfCheck: string[] | null = null): ShotWallRef => ({ href, title: `T ${href}`, selfCheck })
const drillA = wall('/learn/c/assignments/a', ['a1', 'a2', 'a3'])
const drillB = wall('/learn/c/assignments/b', ['b1', 'b2', 'b3'])
const lessonW = wall('/learn/c/l')

describe('lightboxModel', () => {
  it('uses `from` as the back link when it equals one of the shot’s wall hrefs', () => {
    expect(lightboxModel(base, [drillA, lessonW], '/learn/c/l').back).toBe('/learn/c/l')
  })
  it.each([
    ['an unlisted path', '/learn/other'],
    ['an absolute URL', 'https://evil.example/learn/c/l'],
    ['a protocol-relative URL', '//evil.example'],
    ['an empty string', ''],
    ['a near-miss of a wall href', '/learn/c/l/'],
    ['null', null],
    ['undefined', undefined],
  ])('falls back to /shots for %s', (_n, from) => {
    expect(lightboxModel(base, [drillA, lessonW], from).back).toBe('/shots')
  })
  it('lists the other walls under alsoOn, all walls when the back is the /shots fallback', () => {
    expect(lightboxModel(base, [drillA, lessonW], '/learn/c/l').alsoOn).toEqual([drillA])
    expect(lightboxModel(base, [drillA, lessonW], null).alsoOn).toEqual([drillA, lessonW])
    expect(lightboxModel(base, [lessonW], '/learn/c/l').alsoOn).toEqual([])
  })
  it('takes the self-check of the from-wall when it is an assignment wall', () => {
    expect(lightboxModel(base, [drillA, drillB], drillB.href).selfCheck).toEqual(['b1', 'b2', 'b3'])
  })
  it('falls back to the first wall with a self-check when from is a lesson wall, missing or forged', () => {
    expect(lightboxModel(base, [lessonW, drillA, drillB], lessonW.href).selfCheck).toEqual(['a1', 'a2', 'a3'])
    expect(lightboxModel(base, [drillA, drillB], null).selfCheck).toEqual(['a1', 'a2', 'a3'])
    expect(lightboxModel(base, [drillA, drillB], '/learn/forged').selfCheck).toEqual(['a1', 'a2', 'a3'])
  })
  it('has no self-check when no wall is an assignment wall, or there are no walls', () => {
    expect(lightboxModel(base, [lessonW], lessonW.href).selfCheck).toBeNull()
    expect(lightboxModel(base, [], null).selfCheck).toBeNull()
  })
  it('formats the date as day month-name year in UTC, preferring taken_at over created_at', () => {
    expect(lightboxModel(base, [], null).dateLabel).toBe('12 October 2026')
    expect(lightboxModel({ ...base, taken_at: '2026-09-03T08:00:00Z' }, [], null).dateLabel).toBe('3 September 2026')
  })
  it('formats near-midnight timestamps in UTC, not the host zone', () => {
    expect(lightboxModel({ ...base, taken_at: '2026-10-12T23:30:00Z' }, [], null).dateLabel).toBe('12 October 2026')
    expect(lightboxModel({ ...base, taken_at: '2026-10-13T00:30:00Z' }, [], null).dateLabel).toBe('13 October 2026')
  })
  it('labels the device Camera or Phone', () => {
    expect(lightboxModel(base, [], null).deviceLabel).toBe('Camera')
    expect(lightboxModel({ ...base, device_type: 'phone' }, [], null).deviceLabel).toBe('Phone')
  })

  describe('drill shot opened from its owning lesson wall', () => {
    const walls = [drillA, lessonW]
    it('accepts the owning lesson href as back and keeps the assignment wall in alsoOn only', () => {
      const m = lightboxModel(base, walls, lessonW.href)
      expect(m.back).toBe(lessonW.href)
      expect(m.alsoOn).toEqual([drillA])
    })
    it('still takes the self-check from the assignment wall', () => {
      expect(lightboxModel(base, walls, lessonW.href).selfCheck).toEqual(['a1', 'a2', 'a3'])
    })
  })
})

// E3: `viewer: 'owner' | 'other'`. Contract the implementer follows (design spec E3 §2.2, §4, §7):
//   lightboxModel(shot, walls, from, viewer: 'owner' | 'other' = 'owner')   (4th positional; the owner calls above stay valid)
//   LightboxModel gains `viewer`, `tryHref: string | null` and `tryLabel: 'Try this drill' | 'Try this assignment' | null`
//   ShotWallRef gains optional `kind?: 'drill' | 'checkpoint' | 'capstone'` (absent reads as a drill)
// For `other`: `alsoOn` is [] and `selfCheck` null; `back` is the assignment wall's Everyone tab: `from` is compared WITHOUT its
// query with the shot's own assignment wall hrefs, and the query is rebuilt from allowed values only (view=everyone, and
// device=camera|phone). A missing or foreign `from` goes to the first assignment wall's Everyone tab, else /learn.
describe('lightboxModel: viewer other', () => {
  const EV = (w: ShotWallRef) => `${w.href}?view=everyone`
  const other = (walls: ShotWallRef[], from: string | null | undefined, shot: LightboxShot = base) => lightboxModel(shot, walls, from, 'other')

  it('reports the viewer, and the owner model reports owner', () => {
    expect(other([drillA], null).viewer).toBe('other')
    expect(lightboxModel(base, [drillA], null, 'owner').viewer).toBe('owner')
    expect(lightboxModel(base, [drillA], null).viewer).toBe('owner')
  })

  it('has no alsoOn and no selfCheck, however many walls carry them', () => {
    const m = other([drillA, drillB, lessonW], drillA.href)
    expect(m.alsoOn).toEqual([])
    expect(m.selfCheck).toBeNull()
    expect(other([drillA, drillB], null).selfCheck).toBeNull()
  })

  it('goes back to the Everyone tab of the wall named by `from`', () => {
    expect(other([drillA, drillB], drillB.href).back).toBe(EV(drillB))
  })

  it.each([
    ['everyone', 'view=everyone', '?view=everyone'],
    ['everyone and camera', 'view=everyone&device=camera', '?view=everyone&device=camera'],
    ['everyone and phone', 'view=everyone&device=phone', '?view=everyone&device=phone'],
    ['mine (the other viewer has no My shots)', 'view=mine', '?view=everyone'],
    ['a forged device', 'view=everyone&device=drone', '?view=everyone'],
    ['an extra parameter', 'view=everyone&device=camera&next=//evil.example', '?view=everyone&device=camera'],
    ['a repeated parameter', 'view=everyone&view=mine&device=phone&device=camera', '?view=everyone'],
    ['markup in a value', 'view=everyone&device=%3Cscript%3E', '?view=everyone'],
    ['no query', '', '?view=everyone'],
  ])('rebuilds the query from allowed values only: %s', (_n, query, expected) => {
    const m = other([drillA], `${drillA.href}${query ? `?${query}` : ''}`)
    expect(m.back).toBe(`${drillA.href}${expected}`)
  })

  it.each([
    ['an unlisted path', '/learn/other/assignments/x?view=everyone'],
    ['an absolute URL', `https://evil.example${drillA.href}?view=everyone`],
    ['a protocol-relative URL', '//evil.example'],
    ['a near-miss of a wall href', `${drillA.href}/?view=everyone`],
    ['a prefix of a wall href', `${drillA.href}x?view=everyone`],
    ['an empty string', ''],
    ['null', null],
    ['undefined', undefined],
  ])('falls back to the first assignment wall’s Everyone tab for %s', (_n, from) => {
    expect(other([lessonW, drillA, drillB], from).back).toBe(EV(drillA))
  })

  it('falls back to /learn when the shot is on no assignment wall', () => {
    expect(other([], null).back).toBe('/learn')
    expect(other([], '/learn/c/assignments/a?view=everyone').back).toBe('/learn')
    expect(other([lessonW], null).back).toBe('/learn')
  })

  it('offers "Try this drill" to the assignment page itself, with no query, preferring the wall named by `from`', () => {
    const m = other([drillA, drillB], drillB.href)
    expect(m.tryHref).toBe(drillB.href)
    expect(m.tryLabel).toBe('Try this drill')
    expect(other([drillA, drillB], null).tryHref).toBe(drillA.href)
    expect(other([drillA], `${drillA.href}?view=everyone&device=phone`).tryHref).toBe(drillA.href)
  })

  it.each([['checkpoint'], ['capstone']] as const)('words the link "Try this assignment" for a %s', (kind) => {
    const m = other([{ ...drillA, kind }], null)
    expect(m.tryLabel).toBe('Try this assignment')
    expect(m.tryHref).toBe(drillA.href)
  })

  it('has no try link when the shot is on no assignment wall', () => {
    expect(other([], null)).toMatchObject({ tryHref: null, tryLabel: null })
    expect(other([lessonW], null)).toMatchObject({ tryHref: null, tryLabel: null })
  })

  it('keeps the date and device labels as for the owner', () => {
    const m = other([drillA], null, { ...base, device_type: 'phone', taken_at: '2026-09-03T08:00:00Z' })
    expect(m.dateLabel).toBe('3 September 2026')
    expect(m.deviceLabel).toBe('Phone')
  })
})

describe('lightboxModel: viewer owner stays as before', () => {
  it('still honours from verbatim (query included only when it is itself a wall href), keeps alsoOn and selfCheck, has no try link', () => {
    const m = lightboxModel(base, [drillA, lessonW], lessonW.href, 'owner')
    expect(m).toMatchObject({ back: lessonW.href, alsoOn: [drillA], selfCheck: ['a1', 'a2', 'a3'] })
    expect(lightboxModel(base, [drillA], `${drillA.href}?view=everyone`, 'owner').back).toBe('/shots')
    expect(m.tryHref ?? null).toBeNull()
  })
})

// B6 (spec §3.6, §9): `from=board:<uuid>` and `from=board:<uuid>:mine` are produced by challenges (boardShotHref, pinned in
// board-page-model.test.ts with the same BOARD_ID) and parsed here, matched only against this Shot's own board wall refs.
// Red first: boardWallRef is a stub that throws, and the model does not know the `board:` syntax yet.
describe('boardWallRef', () => {
  it('is the Board wall: /boards/<id>, titled with the Board name, no self-check, no kind', () => {
    expect(boardWallRef({ id: BOARD_ID, name: BOARD_NAME })).toEqual({ href: `/boards/${BOARD_ID}`, title: BOARD_NAME, selfCheck: null })
  })
})

describe('lightboxModel: from a board wall', () => {
  // Literals, not boardWallRef(): the stub throws, and a throw while collecting would hide this file's older tests.
  const board: ShotWallRef = { href: `/boards/${BOARD_ID}`, title: BOARD_NAME, selfCheck: null }
  const elsewhere: ShotWallRef = { href: `/boards/${FOREIGN_BOARD_ID}`, title: 'Other board', selfCheck: null }
  const fromOf = (href: string) => new URL(href, 'http://x').searchParams.get('from')

  describe('owner', () => {
    it('honours from=board:<id> when the Shot is on that Board: back is the Board, which leaves "Also on"', () => {
      const m = lightboxModel(base, [board, drillA], `board:${BOARD_ID}`)
      expect(m.back).toBe(`/boards/${BOARD_ID}`)
      expect(m.alsoOn).toEqual([drillA])
      expect(m.viewer).toBe('owner')
    })
    it('honours the :mine suffix: back is the Board\'s My shots tab', () => {
      const m = lightboxModel(base, [board], `board:${BOARD_ID}:mine`)
      expect(m.back).toBe(`/boards/${BOARD_ID}?view=mine`)
      expect(m.alsoOn).toEqual([])
    })
    it('keeps the assignment self-check when the Shot is on a drill too (a Board has none of its own)', () => {
      expect(lightboxModel(base, [board, drillA], `board:${BOARD_ID}`).selfCheck).toEqual(['a1', 'a2', 'a3'])
      expect(lightboxModel(base, [board], `board:${BOARD_ID}`).selfCheck).toBeNull()
    })
    it.each([
      ['a Board this Shot is not on', `board:${FOREIGN_BOARD_ID}`],
      ['the :mine form of a Board this Shot is not on', `board:${FOREIGN_BOARD_ID}:mine`],
      ['board: alone', 'board:'],
      ['a malformed id', 'board:not-a-uuid'],
      ['an unknown suffix', `board:${BOARD_ID}:everyone`],
      ['an extra suffix', `board:${BOARD_ID}:mine:x`],
      ['a query smuggled after the id', `board:${BOARD_ID}?next=//evil.example`],
      ['no prefix', BOARD_ID],
      ['an upper-case prefix', `BOARD:${BOARD_ID}`],
      ['markup', `board:${BOARD_ID}<script>`],
    ])('falls back to /shots for %s, with the Board listed in "Also on"', (_n, from) => {
      const m = lightboxModel(base, [board, drillA], from)
      expect(m.back).toBe('/shots')
      expect(m.alsoOn).toEqual([board, drillA])
    })
    it('a Shot on no Board ignores a board: from, even for a real Board id', () => {
      expect(lightboxModel(base, [drillA], `board:${BOARD_ID}`).back).toBe('/shots')
    })
    it('lists the Board under "Also on" when opened from elsewhere, and keeps another Board out of "Back"', () => {
      expect(lightboxModel(base, [drillA, board], drillA.href).alsoOn).toEqual([board])
      expect(lightboxModel(base, [board, elsewhere], `board:${BOARD_ID}`)).toMatchObject({ back: `/boards/${BOARD_ID}`, alsoOn: [elsewhere] })
    })
  })

  describe('other viewer', () => {
    const other = (walls: ShotWallRef[], from: string | null | undefined) => lightboxModel(base, walls, from, 'other')
    it('from=board:<id> with the Shot on that Board: back is the Board wall, no try link, no "Also on", no self-check', () => {
      const m = other([board, drillA], `board:${BOARD_ID}`)
      expect(m).toMatchObject({ viewer: 'other', back: `/boards/${BOARD_ID}`, tryHref: null, tryLabel: null, alsoOn: [], selfCheck: null })
    })
    it('the :mine suffix is not a view another viewer has: back is the Members tab', () => {
      // Assumption (flagged): E3 rebuilds the other viewer's query from allowed values only, so `mine` is dropped here too.
      expect(other([board], `board:${BOARD_ID}:mine`).back).toBe(`/boards/${BOARD_ID}`)
    })
    it('without a from, goes back to the first Board wall of the Shot', () => {
      expect(other([elsewhere, board], null).back).toBe(`/boards/${FOREIGN_BOARD_ID}`)
      expect(other([board], undefined).back).toBe(`/boards/${BOARD_ID}`)
    })
    it.each([
      ['a Board the Shot is not on', `board:${FOREIGN_BOARD_ID}`],
      ['a malformed id', 'board:nope'],
      ['board: alone', 'board:'],
    ])('with %s, the first Board wall of the Shot (never the id from the URL)', (_n, from) => {
      expect(other([board], from).back).toBe(`/boards/${BOARD_ID}`)
    })
    it('a Shot on no Board wall keeps the E3 fallback: the first assignment Everyone tab, else /learn', () => {
      expect(other([drillA], `board:${BOARD_ID}`).back).toBe(`${drillA.href}?view=everyone`)
      expect(other([lessonW], `board:${BOARD_ID}`).back).toBe('/learn')
      expect(other([], `board:${BOARD_ID}`).back).toBe('/learn')
    })
    it('a valid assignment from still wins when the Shot is also on a Board', () => {
      expect(other([board, drillA, drillB], drillB.href).back).toBe(`${drillB.href}?view=everyone`)
    })
  })

  describe('contract with challenges: the href board walls produce is what this parses', () => {
    it.each([['members', `/boards/${BOARD_ID}`], ['mine', `/boards/${BOARD_ID}?view=mine`]] as const)('thumb on the %s tab goes back to %s', (view, back) => {
      const from = fromOf(boardShotHref({ shotId: base.id, boardId: BOARD_ID, view }))
      expect(from).not.toBeNull()
      expect(lightboxModel(base, [board], from).back).toBe(back)
    })
    it('and a thumb from a Board the Shot is not on does not go back to that Board', () => {
      const from = fromOf(boardShotHref({ shotId: base.id, boardId: FOREIGN_BOARD_ID, view: 'members' }))
      expect(lightboxModel(base, [board], from).back).toBe('/shots')
    })
  })
})

// B7 (design spec B7-bingo.md §4, §7, §9): a marked Bingo cell links to the lightbox with `from=board:<id>:card`; Back is the
// Board page (the Lightbox adds the `#card-<shotId>` hash, pinned in lightbox-board-ui.test.ts). Red first: `:card` is not parsed.
describe('lightboxModel: from a Bingo card (board:<id>:card)', () => {
  const board: ShotWallRef = { href: `/boards/${BOARD_ID}`, title: BOARD_NAME, selfCheck: null }
  const elsewhere: ShotWallRef = { href: `/boards/${FOREIGN_BOARD_ID}`, title: 'Other board', selfCheck: null }
  const drill: ShotWallRef = { href: '/learn/composition/assignments/follow-me', title: 'Follow me', selfCheck: ['a1', 'a2', 'a3'], kind: 'drill' }

  it('owner: back is the Board page (not its My shots tab), and the Board leaves "Also on"', () => {
    const m = lightboxModel(base, [board, drill], `board:${BOARD_ID}:card`)
    expect(m.back).toBe(`/boards/${BOARD_ID}`)
    expect(m.alsoOn).toEqual([drill])
    expect(m.viewer).toBe('owner')
  })
  it('owner: keeps the self-check of another wall, and has none of its own for a Board', () => {
    expect(lightboxModel(base, [board, drill], `board:${BOARD_ID}:card`).selfCheck).toEqual(['a1', 'a2', 'a3'])
    expect(lightboxModel(base, [board], `board:${BOARD_ID}:card`).selfCheck).toBeNull()
  })
  it('owner: a Board this Shot is not on falls back to /shots, with the Board it is on in "Also on"', () => {
    const m = lightboxModel(base, [board, drill], `board:${FOREIGN_BOARD_ID}:card`)
    expect(m.back).toBe('/shots')
    expect(m.alsoOn).toEqual([board, drill])
  })
  it('owner: a Shot on no Board ignores a :card from', () => {
    expect(lightboxModel(base, [drill], `board:${BOARD_ID}:card`).back).toBe('/shots')
  })
  it('owner: another Board stays out of Back and is listed under "Also on"', () => {
    expect(lightboxModel(base, [board, elsewhere], `board:${BOARD_ID}:card`)).toMatchObject({ back: `/boards/${BOARD_ID}`, alsoOn: [elsewhere] })
  })
  it.each([
    ['an unknown suffix (:cards)', `board:${BOARD_ID}:cards`],
    ['an upper-case suffix', `board:${BOARD_ID}:CARD`],
    ['an extra suffix', `board:${BOARD_ID}:card:mine`],
    ['the two suffixes swapped', `board:${BOARD_ID}:mine:card`],
    ['a query after it', `board:${BOARD_ID}:card?next=//evil.example`],
    ['a hash after it', `board:${BOARD_ID}:card#shot-x`],
    ['a trailing space', `board:${BOARD_ID}:card `],
    ['markup', `board:${BOARD_ID}:card<script>`],
  ])('owner: rejects %s (back is /shots)', (_n, from) => {
    expect(lightboxModel(base, [board], from).back).toBe('/shots')
  })
  it('other viewer: back is the Board wall, no try link, no "Also on", no self-check', () => {
    expect(lightboxModel(base, [board, drill], `board:${BOARD_ID}:card`, 'other')).toMatchObject({
      viewer: 'other', back: `/boards/${BOARD_ID}`, tryHref: null, tryLabel: null, alsoOn: [], selfCheck: null,
    })
  })
  it('boardFromHref accepts :card like :mine, and still rejects the near misses', () => {
    expect(boardFromHref(`board:${BOARD_ID}:card`)).toBe(true)
    expect(boardFromHref(`board:${BOARD_ID}:mine`)).toBe(true)
    expect(boardFromHref(`board:${BOARD_ID}`)).toBe(true)
    for (const bad of [`board:${BOARD_ID}:cards`, `board:${BOARD_ID}:card:`, `board:${BOARD_ID}:Card`, 'board:card', ':card', undefined, null, 7]) {
      expect(boardFromHref(bad)).toBe(false)
    }
  })
  it('contract with challenges: the href a marked cell links to is what this parses', () => {
    const from = new URL(CARD_SHOT_HREF, 'http://x').searchParams.get('from')
    expect(from).toBe(`board:${BINGO_BOARD}:card`)
    const wall: ShotWallRef = { href: `/boards/${BINGO_BOARD}`, title: BOARD_NAME, selfCheck: null }
    expect(lightboxModel({ ...base, id: BINGO_SHOT }, [wall], from).back).toBe(`/boards/${BINGO_BOARD}`)
  })
  it('contract: cardShotHref (challenges) builds that same href', async () => {
    const { cardShotHref } = await import('@/domains/challenges/domain/bingo-grid-model')
    expect(cardShotHref(BINGO_BOARD, BINGO_SHOT)).toBe(CARD_SHOT_HREF)
  })
})
