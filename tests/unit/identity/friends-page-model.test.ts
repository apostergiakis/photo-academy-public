import { describe, expect, it } from 'vitest'
import type { Friend } from '@/domains/identity/domain/friends'
import {
  FRIENDS_PAGE_COPY,
  groupFriends,
  requestCountName,
  removeConfirmText,
  rowButtonName,
  rowName,
  rowResultMessage,
  sendOutcomeMessage,
} from '@/domains/identity/domain/friends-page-model'

// Red first (F2): src/domains/identity/domain/friends-page-model.ts does not exist yet. Pure: no DOM, React, next or
// Supabase imports. Strings are design spec F2 §5, asserted verbatim (straight apostrophes, U+2026 ellipsis, U+00B7).
//
// PINNED SIGNATURES (the implementer follows these; F1 owns the Friend / FriendRequestOutcome / FriendError types in
// domain/friends.ts):
//   type FriendsSectionKey = 'requests' | 'declined' | 'friends' | 'requested'
//   type FriendsSection = { key: FriendsSectionKey; rows: Friend[] }
//   groupFriends(rows: readonly Friend[]): { sections: FriendsSection[]; empty: boolean }
//     sections in the order requests (state incoming), declined, friends (friend), requested; a section with no rows is
//     omitted; empty = rows.length === 0. friends and requested sort by username A-Z, the others newest `since` first. Rows of
//     `requested` and `declined` come back with displayName null. Requested sorts A-Z too (a second layer behind F1's stable since). The input array is not mutated.
//   rowName(row: Pick<Friend, 'username' | 'displayName' | 'state'>): string
//   type RowAction = 'accept' | 'decline' | 'undo' | 'remove' | 'withdraw'
//   type SendResult = FriendRequestOutcome | FriendError | 'empty' | 'offline'
//   type RowResult = 'ok' | 'invalid' | 'server_error' | 'unauthenticated' | 'offline'
//   type PageMessage = { kind: 'status' | 'alert'; text: string }
//   sendOutcomeMessage(result: SendResult, username: string): PageMessage
//   rowResultMessage(action: RowAction, result: RowResult, username: string): PageMessage
//   requestCountName(count: number | null): string
//   type RowButton = RowAction | 'removeConfirm'      ('removeConfirm' is the Remove friend button of the inline confirm)
//   rowButtonName(button: RowButton, username: string): string      accessible names, spec §5 second table
//   removeConfirmText(username: string): string                      the inline confirm text, spec §5 `removeConfirm`
//   FRIENDS_PAGE_COPY: object of the static strings in spec §5 (key names are the implementer's call; checked by value).

const row = (username: string, state: Friend['state'], over: Partial<Friend> = {}): Friend => ({
  username,
  displayName: null,
  state,
  since: '2026-10-10T10:00:00.000Z',
  ...over,
})
const keysOf = (rows: Friend[]) => rows.map((r) => r.username)

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-/i

describe('groupFriends', () => {
  it('orders the sections Requests, Declined, Friends, Requested whatever order the rows arrive in', () => {
    const { sections, empty } = groupFriends([
      row('rita', 'requested'),
      row('fay', 'friend'),
      row('dan', 'declined'),
      row('ivy', 'incoming'),
    ])
    expect(empty).toBe(false)
    expect(sections.map((s) => s.key)).toEqual(['requests', 'declined', 'friends', 'requested'])
    expect(sections.map((s) => keysOf(s.rows))).toEqual([['ivy'], ['dan'], ['fay'], ['rita']])
  })

  it('omits a section that has no rows', () => {
    expect(groupFriends([row('ivy', 'incoming')]).sections.map((s) => s.key)).toEqual(['requests'])
    expect(groupFriends([row('fay', 'friend'), row('rita', 'requested')]).sections.map((s) => s.key)).toEqual([
      'friends',
      'requested',
    ])
    expect(groupFriends([row('dan', 'declined')]).sections.map((s) => s.key)).toEqual(['declined'])
  })

  it('no rows: empty is true and there are no sections', () => {
    expect(groupFriends([])).toEqual({ sections: [], empty: true })
  })

  it('any row at all: empty is false', () => {
    expect(groupFriends([row('dan', 'declined')]).empty).toBe(false)
  })

  it('sorts Friends A to Z by username, ignoring the order of since', () => {
    const { sections } = groupFriends([
      row('zed', 'friend', { since: '2026-10-17T00:00:00.000Z' }),
      row('amy', 'friend', { since: '2026-01-01T00:00:00.000Z' }),
      row('mia', 'friend', { since: '2026-05-05T00:00:00.000Z' }),
    ])
    expect(keysOf(sections[0]!.rows)).toEqual(['amy', 'mia', 'zed'])
  })

  it.each([
    ['incoming', 'requests'],
    ['declined', 'declined'],
  ] as const)('sorts the %s rows newest since first, not A to Z', (state, key) => {
    const { sections } = groupFriends([
      row('amy', state, { since: '2026-10-01T00:00:00.000Z' }),
      row('zed', state, { since: '2026-10-17T00:00:00.000Z' }),
      row('mia', state, { since: '2026-10-09T00:00:00.000Z' }),
    ])
    const section = sections.find((s) => s.key === key)
    expect(keysOf(section!.rows)).toEqual(['zed', 'mia', 'amy'])
  })

  it('sorts Requested A to Z by username, whatever their since: a decline must never re-order the list (G4)', () => {
    const { sections } = groupFriends([
      row('zed', 'requested', { since: '2026-10-17T00:00:00.000Z' }), // declined just now: since jumped
      row('amy', 'requested', { since: '2026-10-01T00:00:00.000Z' }),
      row('mia', 'requested', { since: '2026-10-09T00:00:00.000Z' }),
    ])
    expect(keysOf(sections[0]!.rows)).toEqual(['amy', 'mia', 'zed'])
  })

  it('does not mutate the input array', () => {
    const input = [row('zed', 'friend'), row('amy', 'friend')]
    const before = JSON.stringify(input)
    groupFriends(input)
    expect(JSON.stringify(input)).toBe(before)
  })

  it('drops a display name that arrives on a requested or declined row, keeps it on friend and incoming rows', () => {
    const { sections } = groupFriends([
      row('ben', 'requested', { displayName: 'Ben' }),
      row('dan', 'declined', { displayName: 'Dan' }),
      row('ivy', 'incoming', { displayName: 'Ivy' }),
      row('fay', 'friend', { displayName: 'Fay' }),
    ])
    const by = Object.fromEntries(sections.map((s) => [s.key, s.rows[0]!.displayName]))
    expect(by).toEqual({ requests: 'Ivy', declined: null, friends: 'Fay', requested: null })
  })

  it('puts every row in exactly one section (no row lost, none duplicated)', () => {
    const rows = [row('a1_', 'friend'), row('b2_', 'incoming'), row('c3_', 'incoming'), row('d4_', 'requested'), row('e5_', 'declined')]
    const placed = groupFriends(rows).sections.flatMap((s) => keysOf(s.rows))
    expect(placed.sort()).toEqual(keysOf(rows).sort())
  })
})

describe('rowName', () => {
  it.each(['incoming', 'friend'] as const)('shows "username · Display name" for a %s row (U+00B7, a space each side)', (state) => {
    expect(rowName({ username: 'anna', displayName: 'Anna', state })).toBe('anna · Anna')
  })

  it.each(['incoming', 'friend'] as const)('shows the username alone for a %s row without a display name', (state) => {
    expect(rowName({ username: 'anna', displayName: null, state })).toBe('anna')
  })

  it.each(['requested', 'declined'] as const)('shows the username alone for a %s row even when a display name arrives', (state) => {
    expect(rowName({ username: 'anna', displayName: 'Anna', state })).toBe('anna')
  })

  it('treats an empty or blank display name as none', () => {
    expect(rowName({ username: 'anna', displayName: '', state: 'friend' })).toBe('anna')
  })

  it('returns the display name as plain text, unescaped (React escapes it at render)', () => {
    expect(rowName({ username: 'anna', displayName: '<b>x</b>', state: 'friend' })).toBe('anna · <b>x</b>')
  })
})

describe('sendOutcomeMessage', () => {
  it.each([
    ['sent', 'status', 'Request sent to ben.'],
    ['accepted', 'status', 'You and ben are friends.'],
    ['already_friends', 'status', 'You and ben are already friends.'],
    ['already_requested', 'status', 'You already sent ben a request.'],
    ['not_found', 'alert', 'No member with that username. Check the spelling.'],
    ['self', 'alert', "That's your own username. Enter a friend's username."],
    ['limit_reached', 'alert', "You've sent too many requests for now. Try again in an hour, or withdraw one you no longer need."],
    ['server_error', 'alert', "Couldn't send the request. Try again in a moment."],
    ['unauthenticated', 'alert', "You're signed out. Sign in, then try again."],
    ['invalid_username', 'alert', 'Use 3 to 20 letters, numbers or underscores.'],
    ['empty', 'alert', 'Enter a username.'],
    ['offline', 'alert', "You're offline, so the request wasn't sent. Try again when you're back online."],
  ] as const)('%s is a %s: %s', (result, kind, text) => {
    expect(sendOutcomeMessage(result, 'ben')).toEqual({ kind, text })
  })

  it('echoes the normalised username it is given, in the four status lines', () => {
    expect(sendOutcomeMessage('sent', 'zed_q7').text).toBe('Request sent to zed_q7.')
    expect(sendOutcomeMessage('accepted', 'zed_q7').text).toBe('You and zed_q7 are friends.')
  })

  it.each(['not_found', 'self', 'limit_reached', 'server_error', 'unauthenticated', 'invalid_username', 'empty', 'offline'] as const)(
    'the %s alert never echoes the username',
    (result) => {
      expect(sendOutcomeMessage(result, 'zed_q7').text).not.toContain('zed_q7')
    },
  )

  it('shows no error code, uuid, auth address or apology word in any message', () => {
    const results = ['sent', 'accepted', 'already_friends', 'already_requested', 'not_found', 'self', 'limit_reached', 'server_error', 'unauthenticated', 'invalid_username', 'empty', 'offline'] as const
    for (const r of results) {
      const { text } = sendOutcomeMessage(r, 'ben')
      expect(text).not.toMatch(UUID)
      expect(text).not.toContain('@users.invalid')
      expect(text).not.toMatch(/53400|P0001|22023|42501|sorry/i)
      expect(text).not.toMatch(/\p{Extended_Pictographic}/u)
    }
  })
})

describe('rowResultMessage', () => {
  it.each([
    ['accept', 'You and anna are friends.'],
    ['decline', "You declined anna's request. Undo it under Declined."],
    ['undo', "anna's request is back under Requests."],
    ['remove', 'You and anna are no longer friends.'],
    ['withdraw', 'Request to anna withdrawn.'],
  ] as const)('%s ok is the status "%s"', (action, text) => {
    expect(rowResultMessage(action, 'ok', 'anna')).toEqual({ kind: 'status', text })
  })

  it.each(['accept', 'decline', 'undo', 'remove', 'withdraw'] as const)(
    '%s on a stale or forged row is the same "already changed" status',
    (action) => {
      expect(rowResultMessage(action, 'invalid', 'anna')).toEqual({
        kind: 'status',
        text: 'This has already changed. The list is now up to date.',
      })
    },
  )

  it.each(['accept', 'decline', 'undo', 'remove', 'withdraw'] as const)('%s server_error is the row alert, without the username', (action) => {
    expect(rowResultMessage(action, 'server_error', 'zed_q7')).toEqual({
      kind: 'alert',
      text: "Couldn't save that. Try again in a moment.",
    })
  })

  it.each(['accept', 'decline', 'undo', 'remove', 'withdraw'] as const)('%s unauthenticated is the signed-out alert', (action) => {
    expect(rowResultMessage(action, 'unauthenticated', 'zed_q7')).toEqual({
      kind: 'alert',
      text: "You're signed out. Sign in, then try again.",
    })
  })

  it.each(['accept', 'decline', 'undo', 'remove', 'withdraw'] as const)('%s offline is the row offline alert', (action) => {
    expect(rowResultMessage(action, 'offline', 'zed_q7')).toEqual({
      kind: 'alert',
      text: "You're offline. Try again when you're back online.",
    })
  })

  it('Withdraw gives one result and one copy whether the other person left it pending or declined it (G4 silence)', () => {
    // The page cannot tell the two apart, so there is a single withdraw message per result.
    expect(rowResultMessage('withdraw', 'ok', 'ben').text).toBe('Request to ben withdrawn.')
    expect(rowResultMessage('withdraw', 'ok', 'ben').text).not.toMatch(/declin/i)
  })

  it('shows no uuid, auth address or error code in any message', () => {
    for (const action of ['accept', 'decline', 'undo', 'remove', 'withdraw'] as const)
      for (const result of ['ok', 'invalid', 'server_error', 'unauthenticated', 'offline'] as const) {
        const { text } = rowResultMessage(action, result, 'anna')
        expect(text).not.toMatch(UUID)
        expect(text).not.toContain('@users.invalid')
        expect(text).not.toMatch(/53400|P0001|42501|sorry/i)
      }
  })
})

describe('requestCountName', () => {
  it.each([
    [0, 'Friends'],
    [null, 'Friends'],
    [1, 'Friends, 1 request'],
    [2, 'Friends, 2 requests'],
    [12, 'Friends, 12 requests'],
  ] as const)('%s gives "%s"', (count, name) => {
    expect(requestCountName(count)).toBe(name)
  })

  it('never reports a negative or fractional count as requests', () => {
    expect(requestCountName(-1)).toBe('Friends')
    expect(requestCountName(Number.NaN)).toBe('Friends')
  })
})

describe('rowButtonName', () => {
  it.each([
    ['accept', 'Accept anna'],
    ['decline', 'Decline anna'],
    ['undo', 'Undo decline for anna'],
    ['remove', 'Remove anna'],
    ['removeConfirm', 'Remove friend anna'],
    ['withdraw', 'Withdraw request to anna'],
  ] as const)('%s is named "%s"', (button, name) => {
    expect(rowButtonName(button, 'anna')).toBe(name)
  })

  it('always starts with the visible label (WCAG 2.5.3)', () => {
    const visible = { accept: 'Accept', decline: 'Decline', undo: 'Undo', remove: 'Remove', removeConfirm: 'Remove friend', withdraw: 'Withdraw' } as const
    for (const [button, label] of Object.entries(visible))
      expect(rowButtonName(button as keyof typeof visible, 'anna').startsWith(label)).toBe(true)
  })

  it('the Remove button and the Remove friend confirm button have different names, so one never stands in for the other', () => {
    expect(rowButtonName('remove', 'anna')).not.toBe(rowButtonName('removeConfirm', 'anna'))
  })
})

describe('removeConfirmText', () => {
  it('says what removing does and what it does not touch', () => {
    expect(removeConfirmText('anna')).toBe(
      "Remove anna as a friend? You can send a new request later. Boards you share don't change.",
    )
  })

  it('names the friend it is asked about, not a fixed one', () => {
    expect(removeConfirmText('zed_q7')).toContain('Remove zed_q7 as a friend?')
    expect(removeConfirmText('zed_q7')).not.toContain('anna')
  })
})

describe('FRIENDS_PAGE_COPY', () => {
  const strings = (v: unknown): string[] => {
    if (typeof v === 'string') return [v]
    if (Array.isArray(v)) return v.flatMap(strings)
    if (typeof v === 'object' && v !== null) return Object.values(v).flatMap(strings)
    return []
  }
  // Static strings of spec §5 (templates with a username live in the message functions above).
  const SPEC_STRINGS = [
    'Friends · Photo Academy',
    'Friends',
    'No friends yet. Add a friend by their username. They need a Photo Academy account first; ask the owner for the invite code.',
    'Add a friend',
    'Username',
    'Send request',
    'Sending…',
    'Friends see your username and name on boards, nothing else. You can remove a friend at any time.',
    'Sign in',
    'Requests',
    'Declined',
    "They aren't told you declined. Undo puts a request back under Requests.",
    'Requested',
    'Accept', 'Accepting…',
    'Decline', 'Declining…',
    'Undo', 'Undoing…',
    'Remove', 'Removing…',
    'Withdraw', 'Withdrawing…',
    'Remove friend',
    'Cancel',
    "Couldn't load your friends",
    'Something went wrong loading Friends. Try again.',
    'Try again',
  ]

  it('holds every static string of the spec, spelled exactly', () => {
    const have = new Set(strings(FRIENDS_PAGE_COPY))
    expect(SPEC_STRINGS.filter((s) => !have.has(s))).toEqual([])
  })

  it('shows no emoji, no error code, no uuid and no auth address', () => {
    expect(strings(FRIENDS_PAGE_COPY).length).toBeGreaterThan(0)
    for (const s of strings(FRIENDS_PAGE_COPY)) {
      expect(s).not.toMatch(/\p{Extended_Pictographic}/u)
      expect(s).not.toMatch(/53400|P0001|42501|22023/)
      expect(s).not.toMatch(UUID)
      expect(s).not.toContain('@users.invalid')
    }
  })
})
