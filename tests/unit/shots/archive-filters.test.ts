import { describe, expect, it } from 'vitest'
import { BOARD_ID, FOREIGN_BOARD_ID } from '../../fixtures/board-page'
import { archiveCountLabel, archiveFilterHref, deleteView, parseArchiveFilters, type DeleteViewState } from '@/domains/shots/domain/archive'

// L8 design spec §4 and §9. The allowlists come from the catalog (the route passes them); the URL is untrusted.

const options = { courses: ['composition', 'light'], assignments: ['composition/follow-me', 'light/golden-hour'] }
// E1 adds `shared: boolean` (false when the URL has no shared=1) to the filters.
const none = { course: null, assignment: null, device: null, shared: false }

describe('parseArchiveFilters', () => {
  it('returns all null for no search params', () => {
    expect(parseArchiveFilters({}, options)).toEqual(none)
  })

  it('keeps a known course, a known assignment and a known device', () => {
    expect(parseArchiveFilters({ course: 'composition', assignment: 'light/golden-hour', device: 'phone' }, options)).toEqual({
      course: 'composition',
      assignment: 'light/golden-hour',
      device: 'phone',
      shared: false,
    })
  })

  it('keeps a course and an assignment that do not belong together (no narrowing; the archive shows No matches)', () => {
    expect(parseArchiveFilters({ course: 'composition', assignment: 'light/golden-hour' }, options)).toMatchObject({
      course: 'composition',
      assignment: 'light/golden-hour',
    })
  })

  it.each(['', ' '])('treats the empty value %j ("All ...") as absent', (v) => {
    expect(parseArchiveFilters({ course: v, assignment: v, device: v }, options)).toEqual(none)
  })

  it.each(['hacker', 'CAMERA', 'Phone', ' camera', 'camera ', 'tablet', 'camera,phone', '1'])('drops the device %j (only camera or phone)', (v) => {
    expect(parseArchiveFilters({ device: v }, options).device).toBeNull()
  })
  it.each(['camera', 'phone'] as const)('keeps the device %s', (v) => {
    expect(parseArchiveFilters({ device: v }, options).device).toBe(v)
  })

  it.each(['unknown', 'Composition', 'composition/', '../etc', "composition' or 1=1", 'composition/follow-me'])(
    'drops the course %j that is not in the allowlist',
    (v) => {
      expect(parseArchiveFilters({ course: v }, options).course).toBeNull()
    },
  )
  it.each(['composition', 'composition/missing', 'COMPOSITION/FOLLOW-ME', '%', 'light/golden-hour,composition/follow-me'])(
    'drops the assignment %j that is not in the allowlist',
    (v) => {
      expect(parseArchiveFilters({ assignment: v }, options).assignment).toBeNull()
    },
  )

  it('ignores array values (a repeated parameter), even when every element is valid', () => {
    expect(parseArchiveFilters({ course: ['composition', 'light'], assignment: ['light/golden-hour'], device: ['camera', 'phone'] }, options)).toEqual(none)
  })

  it('treats undefined as absent and ignores unrelated and prototype-ish keys', () => {
    const filters = parseArchiveFilters({ course: undefined, page: '2', __proto__: 'x', constructor: 'composition' } as Record<string, string | undefined>, options)
    expect(filters).toEqual(none)
  })

  it('drops everything when the allowlists are empty (no catalog), but still honours device', () => {
    expect(parseArchiveFilters({ course: 'composition', assignment: 'composition/follow-me', device: 'camera' }, { courses: [], assignments: [] })).toEqual({
      course: null,
      assignment: null,
      device: 'camera',
      shared: false,
    })
  })
})

// E1 (J5): the My shots "Shared" filter is `?shared=1`. Only the exact value 1 turns it on.
describe('parseArchiveFilters: shared', () => {
  it('shared=1 turns the Shared filter on and leaves the other filters alone', () => {
    expect(parseArchiveFilters({ shared: '1' }, options)).toEqual({ ...none, shared: true })
    expect(parseArchiveFilters({ course: 'light', device: 'phone', shared: '1' }, options)).toEqual({ ...none, course: 'light', device: 'phone', shared: true })
  })

  it('is off when the parameter is absent', () => {
    expect(parseArchiveFilters({}, options)).toMatchObject({ shared: false })
  })

  it.each(['0', 'true', 'yes', 'on', '2', '01', ' 1', '1 ', '1,1', 'hacker', '', ' ', '__proto__'])('ignores the junk value %j', (v) => {
    expect(parseArchiveFilters({ shared: v }, options)).toMatchObject({ shared: false })
  })

  it('ignores a repeated shared parameter, even when every element is 1', () => {
    expect(parseArchiveFilters({ shared: ['1', '1'] }, options)).toMatchObject({ shared: false })
  })

  it('ignores a snake_case or camelCase lookalike', () => {
    expect(parseArchiveFilters({ is_shared: '1', isShared: '1', Shared: '1' }, options)).toMatchObject({ shared: false })
  })

  it('archiveFilterHref carries shared=1 only when on, and the href round-trips', () => {
    const on = { ...none, shared: true }
    const params = Object.fromEntries(new URL(archiveFilterHref(on), 'https://app.test').searchParams)
    expect(params).toEqual({ shared: '1' })
    expect(parseArchiveFilters(params, options)).toEqual(on)
    expect(archiveFilterHref(none)).toBe('/shots')
    const both = { ...none, device: 'camera' as const, shared: true }
    expect(Object.fromEntries(new URL(archiveFilterHref(both), 'https://app.test').searchParams)).toEqual({ device: 'camera', shared: '1' })
  })
})

describe('archiveFilterHref', () => {
  const parts = (href: string) => {
    const u = new URL(href, 'https://app.test')
    return { path: u.pathname, params: Object.fromEntries(u.searchParams) }
  }

  it('is /shots with no query when nothing is chosen (the Clear filters target)', () => {
    expect(archiveFilterHref({})).toBe('/shots')
    expect(archiveFilterHref(none)).toBe('/shots')
  })

  it('carries only the chosen filters, URL-encoded', () => {
    expect(parts(archiveFilterHref({ course: 'composition' }))).toEqual({ path: '/shots', params: { course: 'composition' } })
    expect(parts(archiveFilterHref({ assignment: 'composition/follow-me', device: 'phone' }))).toEqual({
      path: '/shots',
      params: { assignment: 'composition/follow-me', device: 'phone' },
    })
    expect(archiveFilterHref({ assignment: 'composition/follow-me' })).not.toContain('composition/follow-me')
  })

  it('round-trips through parseArchiveFilters', () => {
    const f = { course: 'light', assignment: 'light/golden-hour', device: 'camera', shared: false } as const
    const query = Object.fromEntries(new URL(archiveFilterHref(f), 'https://app.test').searchParams)
    expect(parseArchiveFilters(query, options)).toEqual(f)
  })
})

describe('archiveCountLabel (spec §5: "n shots", "m of n shots", singular for 1)', () => {
  it.each([
    [1, 1, false, '1 shot'],
    [3, 3, false, '3 shots'],
    [1234, 1234, false, '1,234 shots'],
    [1, 3, true, '1 of 3 shots'],
    [0, 3, true, '0 of 3 shots'],
    [3, 3, true, '3 of 3 shots'],
    [1, 1, true, '1 of 1 shot'],
  ])('shown %i of total %i, filtered %s -> "%s"', (shown, total, filtered, label) => {
    expect(archiveCountLabel(shown, total, filtered)).toBe(label)
  })
})

// Spec §3 "Delete" states. The dialog switches on the action's `code`, never on message text, and the browser's
// offline state wins over anything the server said.
describe('deleteView', () => {
  const KEPT = "Couldn't delete this shot. It's still in My shots. Try again in a moment."
  const NOT_FOUND = "This shot couldn't be found. It may already be deleted."
  const SIGNED_OUT = "You're signed out. Sign in and try again."
  const OFFLINE = "You're offline. Try again when you're back online."
  const err = (code: 'invalid' | 'not_found' | 'unauthenticated' | 'failed', message: string): DeleteViewState => ({ status: 'error', code, message })

  it('shows nothing when idle and online', () => {
    expect(deleteView({ status: 'idle' }, false)).toEqual({ message: null, link: null })
  })
  it('shows the offline line when offline, even while idle, and no link', () => {
    expect(deleteView({ status: 'idle' }, true)).toEqual({ message: OFFLINE, link: null })
  })
  it.each([
    ['not_found', NOT_FOUND],
    ['unauthenticated', SIGNED_OUT],
    ['failed', KEPT],
    ['invalid', NOT_FOUND],
  ] as const)('offline overrides a %s server message, and drops its link', (code, message) => {
    expect(deleteView(err(code, message), true)).toEqual({ message: OFFLINE, link: null })
  })
  it('not_found shows the Not found message with a "Back to My shots" link to /shots', () => {
    expect(deleteView(err('not_found', NOT_FOUND), false)).toEqual({ message: NOT_FOUND, link: { label: 'Back to My shots', href: '/shots' } })
  })
  it('invalid is treated as not found (same message and link)', () => {
    expect(deleteView(err('invalid', NOT_FOUND), false)).toEqual({ message: NOT_FOUND, link: { label: 'Back to My shots', href: '/shots' } })
  })
  it('unauthenticated shows the signed-out message with a "Sign in" link to /login', () => {
    expect(deleteView(err('unauthenticated', SIGNED_OUT), false)).toEqual({ message: SIGNED_OUT, link: { label: 'Sign in', href: '/login' } })
  })
  it('a failed delete (R2 or server) shows the kept message and no link', () => {
    expect(deleteView(err('failed', KEPT), false)).toEqual({ message: KEPT, link: null })
  })
  it('chooses the link by code, not by message text (a changed message cannot hide or forge a link)', () => {
    expect(deleteView(err('unauthenticated', 'anything'), false).link).toEqual({ label: 'Sign in', href: '/login' })
    expect(deleteView(err('failed', NOT_FOUND), false).link).toBeNull()
    expect(deleteView(err('not_found', KEPT), false).link).toEqual({ label: 'Back to My shots', href: '/shots' })
  })
})

// B6 (spec §3.8, §9): the My shots Board filter is `?board=<uuid>`, kept only when the id is one of the viewer's Boards
// (`options.boards`, the route passes it). Like pairWith, the `board` key is left out of the result when it is not kept, so
// every filter result above still equals `none`. Red first: parseArchiveFilters ignores `board` and archiveFilterHref drops it.
describe('parseArchiveFilters: board', () => {
  // A second allowlisted id with hex letters, so the upper-cased case really differs from the allowlist entry.
  const LETTERED = 'abcdefab-cdef-4abc-8def-abcdefabcdef'
  const withBoards = { ...options, boards: [BOARD_ID, LETTERED] }

  it('keeps a Board id from the allowlist and leaves the other filters alone', () => {
    expect(parseArchiveFilters({ board: BOARD_ID }, withBoards)).toEqual({ ...none, board: BOARD_ID })
    expect(parseArchiveFilters({ course: 'light', device: 'phone', shared: '1', board: BOARD_ID }, withBoards)).toEqual({ ...none, course: 'light', device: 'phone', shared: true, board: BOARD_ID })
  })

  it.each([
    ['a Board that is not the viewer’s (left, removed or foreign)', FOREIGN_BOARD_ID],
    ['a malformed id', 'not-a-uuid'],
    ['an upper-cased allowlisted id', LETTERED.toUpperCase()],
    ['an id with a suffix', `${BOARD_ID}:mine`],
    ['an id with markup', `${BOARD_ID}<script>`],
    ['an empty value ("All boards")', ''],
    ['a blank value', ' '],
  ])('drops %s', (_n, v) => {
    expect(parseArchiveFilters({ board: v }, withBoards)).toEqual(none)
  })

  it('drops a repeated board parameter, even when every element is allowed', () => {
    expect(parseArchiveFilters({ board: [BOARD_ID, BOARD_ID] }, withBoards)).toEqual(none)
    expect(parseArchiveFilters({ board: [BOARD_ID] }, withBoards)).toEqual(none)
  })

  it('drops every value when the viewer is on no Board (allowlist absent or empty)', () => {
    expect(parseArchiveFilters({ board: BOARD_ID }, options)).toEqual(none)
    expect(parseArchiveFilters({ board: BOARD_ID }, { ...options, boards: [] })).toEqual(none)
  })

  it('ignores lookalike keys', () => {
    expect(parseArchiveFilters({ boards: BOARD_ID, board_id: BOARD_ID, boardId: BOARD_ID, Board: BOARD_ID }, withBoards)).toEqual(none)
  })

  it('archiveFilterHref carries board beside the other filters, and the href round-trips', () => {
    const f = { course: 'light', assignment: 'light/golden-hour', board: BOARD_ID, device: 'camera', shared: true } as const
    const params = Object.fromEntries(new URL(archiveFilterHref(f), 'https://app.test').searchParams)
    expect(params).toEqual({ course: 'light', assignment: 'light/golden-hour', board: BOARD_ID, device: 'camera', shared: '1' })
    expect(parseArchiveFilters(params, withBoards)).toEqual(f)
  })

  it('archiveFilterHref carries only board when it is the only filter, and nothing when it is absent or null', () => {
    expect(Object.fromEntries(new URL(archiveFilterHref({ ...none, board: BOARD_ID }), 'https://app.test').searchParams)).toEqual({ board: BOARD_ID })
    expect(archiveFilterHref({ ...none, board: null })).toBe('/shots')
    expect(archiveFilterHref(none)).toBe('/shots')
  })
})
