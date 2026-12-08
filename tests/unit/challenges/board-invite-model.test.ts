import { describe, expect, it, vi } from 'vitest'
import {
  BOARD_INVITE_COPY,
  boardInviteCountName,
  inviteResultMessage,
  inviteResultOf,
  inviteRowName,
  inviteRowText,
  inviterName,
  nextFocusAfterLeave,
  settleInviteCall,
  settleInviteResult,
  sortBoardInvites,
  sortInvitableFriends,
  type InviteAction,
  type InviteResult,
} from '@/domains/challenges/domain/board-invite-model'

// Red first (F4): board-invite-model.ts is a throwing stub (signatures only). Pure: no DOM, React, next or Supabase imports.
// Strings are design spec F4 §5, asserted verbatim (straight apostrophes, U+2026 ellipsis, U+00B7 middle dot, U+2014 em dash).
//
// PINNED SIGNATURES (rows are structural: F3's BoardInvite and InvitableFriend are camelCase; the spec's snake_case
// `display_name` in §9 is the RPC row, not the wrapper's):
//   sortInvitableFriends(rows)  A-Z by username whatever the state; a new array
//   sortBoardInvites(rows)      newest createdAt first; a new array
//   inviteRowName({ username, displayName })        "ben · Ben" | "ben"  (blank display name = none)
//   inviterName({ inviterUsername, inviterDisplayName })  display name, else username
//   inviteRowText(invite)                           "Saturday walk — from Anna"
//   inviteResultMessage(action, result, subject): { kind: 'status' | 'alert'; text }
//     action invite | cancel | join | decline; result ok | invalid | forbidden | server_error | unauthenticated | offline;
//     subject = username (invite, cancel) or board name (join, decline)
//   inviteResultOf(error: string): InviteResult     wrapper / action error code -> result
//   settleInviteCall(call, online): Promise<{ result, boardId }>   the client's press handler core; never throws
//   nextFocusAfterLeave(ids, leaving): string | null   next id, else previous, else null (null = the h1 / Share)
//   boardInviteCountName(count)                     nav link name
//   BOARD_INVITE_COPY                               static strings, checked by value (key names are the implementer's call)

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-/i
const friend = (username: string, state: 'invitable' | 'invited' = 'invitable', displayName: string | null = null) => ({ username, displayName, state })
const invite = (boardName: string, over: Partial<{ inviterUsername: string; inviterDisplayName: string | null; createdAt: string; boardId: string }> = {}) => ({
  boardId: '33333333-3333-4333-8333-333333333333',
  boardName,
  inviterUsername: 'anna',
  inviterDisplayName: 'Anna' as string | null,
  createdAt: '2026-10-17T10:00:00.000Z',
  ...over,
})

describe('sortInvitableFriends', () => {
  it('sorts A to Z by username, whatever the state and the arrival order', () => {
    const rows = [friend('zed', 'invited'), friend('amy'), friend('mia', 'invited'), friend('ben')]
    expect(sortInvitableFriends(rows).map((r) => r.username)).toEqual(['amy', 'ben', 'mia', 'zed'])
  })

  it('keeps the state and display name of every row', () => {
    const out = sortInvitableFriends([friend('zed', 'invited', 'Zed'), friend('amy')])
    expect(out).toEqual([friend('amy'), friend('zed', 'invited', 'Zed')])
  })

  it('does not mutate its input, and an empty list stays empty', () => {
    const rows = [friend('zed'), friend('amy')]
    const before = JSON.stringify(rows)
    sortInvitableFriends(rows)
    expect(JSON.stringify(rows)).toBe(before)
    expect(sortInvitableFriends([])).toEqual([])
  })
})

describe('sortBoardInvites', () => {
  it('sorts newest createdAt first, not by board name or arrival order', () => {
    const rows = [
      invite('Old', { createdAt: '2026-10-01T00:00:00.000Z' }),
      invite('New', { createdAt: '2026-10-17T00:00:00.000Z' }),
      invite('Mid', { createdAt: '2026-10-09T00:00:00.000Z' }),
    ]
    expect(sortBoardInvites(rows).map((r) => r.boardName)).toEqual(['New', 'Mid', 'Old'])
  })

  it('does not mutate its input', () => {
    const rows = [invite('A', { createdAt: '2026-10-01T00:00:00.000Z' }), invite('B', { createdAt: '2026-10-02T00:00:00.000Z' })]
    const before = JSON.stringify(rows)
    sortBoardInvites(rows)
    expect(JSON.stringify(rows)).toBe(before)
  })
})

describe('inviteRowName', () => {
  it('shows the username, a middle dot and the display name', () => {
    expect(inviteRowName(friend('ben', 'invitable', 'Ben'))).toBe('ben · Ben')
  })

  it('shows the username alone without a display name', () => {
    expect(inviteRowName(friend('ben'))).toBe('ben')
  })

  it.each(['', '   ', '\n'])('treats a blank display name (%j) as none', (displayName) => {
    expect(inviteRowName(friend('ben', 'invitable', displayName))).toBe('ben')
  })

  it('trims the display name and renders markup as plain text', () => {
    expect(inviteRowName(friend('ben', 'invited', '  Ben B  '))).toBe('ben · Ben B')
    expect(inviteRowName(friend('ben', 'invited', '<b>x</b>'))).toBe('ben · <b>x</b>')
  })
})

describe('inviterName and inviteRowText', () => {
  it('names the inviter by display name when there is one', () => {
    expect(inviterName(invite('x'))).toBe('Anna')
    expect(inviteRowText(invite('Saturday walk'))).toBe('Saturday walk — from Anna')
  })

  it('falls back to the username without a display name', () => {
    const i = invite('Saturday walk', { inviterUsername: 'ben', inviterDisplayName: null })
    expect(inviterName(i)).toBe('ben')
    expect(inviteRowText(i)).toBe('Saturday walk — from ben')
  })

  it.each(['', '  '])('a blank display name (%j) falls back to the username', (inviterDisplayName) => {
    expect(inviterName(invite('x', { inviterUsername: 'ben', inviterDisplayName }))).toBe('ben')
  })

  it('uses an em dash with a space each side, and leaves a board name as text', () => {
    const text = inviteRowText(invite('<i>Walk</i>'))
    expect(text).toBe('<i>Walk</i> — from Anna')
    expect(text).toContain(' — ')
  })
})

describe('inviteResultMessage', () => {
  const SIGNED_OUT = "You're signed out. Sign in, then try again."
  const m = (a: InviteAction, r: InviteResult, subject: string) => inviteResultMessage(a, r, subject)

  it.each([
    ['invite', 'ok', 'ben', 'status', 'ben invited.'],
    ['invite', 'invalid', 'ben', 'status', "Couldn't invite ben. The list is now up to date."],
    ['invite', 'forbidden', 'ben', 'alert', "Only the board's creator can invite friends."],
    ['invite', 'server_error', 'ben', 'alert', "Couldn't save that. Try again in a moment."],
    ['invite', 'unauthenticated', 'ben', 'alert', SIGNED_OUT],
    ['invite', 'offline', 'ben', 'alert', "You're offline. Try again when you're back online."],
    ['cancel', 'ok', 'ben', 'status', 'Invite to ben cancelled.'],
    ['cancel', 'forbidden', 'ben', 'alert', "Only the board's creator can invite friends."],
    ['cancel', 'server_error', 'ben', 'alert', "Couldn't save that. Try again in a moment."],
    ['cancel', 'unauthenticated', 'ben', 'alert', SIGNED_OUT],
    ['cancel', 'offline', 'ben', 'alert', "You're offline. Try again when you're back online."],
    ['join', 'invalid', 'Saturday walk', 'status', 'This invite is no longer valid.'],
    ['join', 'forbidden', 'Saturday walk', 'alert', "Couldn't join the board. Try again in a moment."],
    ['join', 'server_error', 'Saturday walk', 'alert', "Couldn't join the board. Try again in a moment."],
    ['join', 'unauthenticated', 'Saturday walk', 'alert', SIGNED_OUT],
    ['join', 'offline', 'Saturday walk', 'alert', "You're offline. Join the board when you're back online."],
    ['decline', 'ok', 'Saturday walk', 'status', 'Invite to Saturday walk declined.'],
    ['decline', 'forbidden', 'Saturday walk', 'alert', "Couldn't decline the invite. Try again in a moment."],
    ['decline', 'server_error', 'Saturday walk', 'alert', "Couldn't decline the invite. Try again in a moment."],
    ['decline', 'unauthenticated', 'Saturday walk', 'alert', SIGNED_OUT],
    ['decline', 'offline', 'Saturday walk', 'alert', "You're offline. Try again when you're back online."],
  ] as const)('%s + %s gives a %s: "%s"', (action, result, subject, kind, text) => {
    expect(m(action, result, subject)).toEqual({ kind, text })
  })

  it('cancel + invalid reads as an up-to-date status (the spec words only the invite case; assumption)', () => {
    const r = m('cancel', 'invalid', 'ben')
    expect(r.kind).toBe('status')
    expect(r.text).toContain('The list is now up to date.')
  })

  it('decline + invalid reads like a stale invite (the spec is silent; assumption)', () => {
    expect(m('decline', 'invalid', 'Saturday walk')).toEqual({ kind: 'status', text: 'This invite is no longer valid.' })
  })

  it('join + ok carries no text: the client navigates to the board instead of announcing', () => {
    expect(m('join', 'ok', 'Saturday walk').text).toBe('')
  })

  it('names the user or board it is asked about, never a fixed one', () => {
    expect(m('invite', 'ok', 'zed_q7').text).toBe('zed_q7 invited.')
    expect(m('decline', 'ok', 'Sunday market').text).toBe('Invite to Sunday market declined.')
    expect(m('invite', 'ok', 'zed_q7').text).not.toContain('ben')
  })

  it('a stale join is a status with the stale text, not an alert (it lives in the page status line)', () => {
    expect(m('join', 'invalid', 'x').kind).toBe('status')
  })

  it('no message holds a uuid, an auth address, an error code, an apology word or an emoji', () => {
    const actions: InviteAction[] = ['invite', 'cancel', 'join', 'decline']
    const results: InviteResult[] = ['ok', 'invalid', 'forbidden', 'server_error', 'unauthenticated', 'offline']
    for (const a of actions) {
      for (const r of results) {
        const { text } = m(a, r, 'ben')
        expect(text).not.toMatch(UUID)
        expect(text).not.toContain('@users.invalid')
        expect(text).not.toMatch(/53400|P0001|42501|22023|board_invite_invalid/)
        expect(text).not.toMatch(/\b(sorry|oops|whoops|unfortunately)\b/i)
        expect(text).not.toMatch(/\p{Extended_Pictographic}/u)
      }
    }
  })
})

describe('inviteResultOf', () => {
  it.each([
    ['board_invite_invalid', 'invalid'],
    ['invalid', 'invalid'],
    ['forbidden', 'forbidden'],
    ['unauthenticated', 'unauthenticated'],
    ['offline', 'offline'],
    ['server_error', 'server_error'],
    ['limit_reached', 'server_error'],
    ['board_code_invalid', 'server_error'],
    ['something the model has never heard of', 'server_error'],
    ['', 'server_error'],
  ] as const)('%j becomes %s', (error, result) => {
    expect(inviteResultOf(error)).toBe(result)
  })
})

describe('settleInviteCall', () => {
  it('offline at press: the call is never made and nothing is queued', async () => {
    const call = vi.fn(async () => ({ ok: true as const }))
    expect(await settleInviteCall(call, false)).toEqual({ result: 'offline', boardId: null })
    expect(call).not.toHaveBeenCalled()
  })

  it('a call that rejects (network gone mid-flight) is offline, and settle itself never throws', async () => {
    await expect(settleInviteCall(async () => Promise.reject(new Error('Failed to fetch')), true)).resolves.toEqual({ result: 'offline', boardId: null })
  })

  it('ok, with the board id when the action returns one (Join)', async () => {
    const ID = '33333333-3333-4333-8333-333333333333'
    expect(await settleInviteCall(async () => ({ ok: true, boardId: ID }), true)).toEqual({ result: 'ok', boardId: ID })
    expect(await settleInviteCall(async () => ({ ok: true }), true)).toEqual({ result: 'ok', boardId: null })
  })

  it.each([
    ['board_invite_invalid', 'invalid'],
    ['forbidden', 'forbidden'],
    ['unauthenticated', 'unauthenticated'],
    ['server_error', 'server_error'],
  ] as const)('a failed call with %s settles as %s and never carries a board id', async (error, result) => {
    expect(await settleInviteCall(async () => ({ ok: false, error }), true)).toEqual({ result, boardId: null })
  })

  it('a non-string board id from the action is dropped, not passed on to a navigation', async () => {
    const out = await settleInviteCall(async () => ({ ok: true, boardId: 42 as unknown as string }), true)
    expect(out.boardId).toBeNull()
  })
})

describe('nextFocusAfterLeave', () => {
  const ids = ['a', 'b', 'c']
  it('moves to the next row', () => {
    expect(nextFocusAfterLeave(ids, 'a')).toBe('b')
    expect(nextFocusAfterLeave(ids, 'b')).toBe('c')
  })
  it('the last row hands focus to the previous one', () => {
    expect(nextFocusAfterLeave(ids, 'c')).toBe('b')
  })
  it('the only row leaves nowhere: null (the h1 on /boards, Share in the sheet)', () => {
    expect(nextFocusAfterLeave(['a'], 'a')).toBeNull()
  })
  it('an id that is not in the list gives null and does not throw', () => {
    expect(nextFocusAfterLeave(ids, 'zzz')).toBeNull()
    expect(nextFocusAfterLeave([], 'a')).toBeNull()
  })
})

describe('boardInviteCountName', () => {
  it.each([
    [0, 'Boards'],
    [1, 'Boards, 1 invite'],
    [2, 'Boards, 2 invites'],
    [11, 'Boards, 11 invites'],
    [null, 'Boards'],
    [-1, 'Boards'],
    [1.5, 'Boards'],
    [Number.NaN, 'Boards'],
  ] as const)('%s gives "%s"', (count, name) => {
    expect(boardInviteCountName(count)).toBe(name)
  })
})

describe('BOARD_INVITE_COPY', () => {
  const strings = (v: unknown): string[] => {
    if (typeof v === 'string') return [v]
    if (Array.isArray(v)) return v.flatMap(strings)
    if (typeof v === 'object' && v !== null) return Object.values(v).flatMap(strings)
    return []
  }
  // Static strings of spec §5; strings with a name in them live in the message functions above.
  const SPEC_STRINGS = [
    'Invite',
    'Inviting…',
    'Invited',
    'Cancel',
    'Cancelling…',
    "Couldn't load your friends. Close this and open Invite again.",
    'Friends you invite see the board name until they accept. Only members see the board.',
    'Or share the invite link',
    'Invites',
    'Your boards',
    'Join',
    'Joining…',
    'Decline',
    'Declining…',
    'Boards',
  ]

  it('holds every static string of the spec, spelled exactly', () => {
    const have = new Set(strings(BOARD_INVITE_COPY))
    expect(SPEC_STRINGS.filter((s) => !have.has(s))).toEqual([])
  })

  it('holds the empty line, whole or as the link label plus the rest', () => {
    const all = strings(BOARD_INVITE_COPY)
    expect(all.some((s) => s.includes('Add friends'))).toBe(true)
    expect(all.some((s) => s.includes('to invite them here.'))).toBe(true)
  })

  it('shows no emoji, no error code, no uuid and no auth address', () => {
    expect(strings(BOARD_INVITE_COPY).length).toBeGreaterThan(0)
    for (const s of strings(BOARD_INVITE_COPY)) {
      expect(s).not.toMatch(/\p{Extended_Pictographic}/u)
      expect(s).not.toMatch(/53400|P0001|42501|22023|board_invite_invalid/)
      expect(s).not.toMatch(UUID)
      expect(s).not.toContain('@users.invalid')
    }
  })
})

// Rework (round 1): the components' decisions after an action answers, as one pure function.
describe('settleInviteResult', () => {
  const ctx = { subject: 'Walk', id: 'b2', ids: ['b1', 'b2', 'b3'], boardId: null as string | null }

  it('a join that answered ok with an id navigates to the Board and does nothing else', () => {
    expect(settleInviteResult('join', 'ok', { ...ctx, boardId: 'b2' })).toEqual({ navigateTo: '/boards/b2', status: null, alert: null, refresh: false, focus: null })
  })

  it('a join that answered ok without an id does not navigate: it refreshes and hands focus on', () => {
    const s = settleInviteResult('join', 'ok', ctx)
    expect(s).toMatchObject({ navigateTo: null, status: null, alert: null, refresh: true, focus: { id: 'b2', want: 'join', leaveTo: 'b3' } })
  })

  it('a declined invite says so, refreshes, and focuses the next row', () => {
    expect(settleInviteResult('decline', 'ok', ctx)).toEqual({
      navigateTo: null, status: 'Invite to Walk declined.', alert: null, refresh: true, focus: { id: 'b2', want: 'decline', leaveTo: 'b3' },
    })
  })

  it('a stale invite is a status, refreshes, and wants no follow-up button', () => {
    expect(settleInviteResult('join', 'invalid', ctx)).toMatchObject({ status: 'This invite is no longer valid.', alert: null, refresh: true, focus: { want: null } })
  })

  it('the last row leaving has nowhere to hand focus', () => {
    expect(settleInviteResult('decline', 'ok', { ...ctx, ids: ['b2'] }).focus?.leaveTo).toBeNull()
  })

  it.each([['invite'], ['cancel']] as const)('%s: ok keeps focus on the row, wanting the opposite button', (action) => {
    expect(settleInviteResult(action, 'ok', { ...ctx, subject: 'ben', id: 'ben', ids: ['ann', 'ben'] })).toMatchObject({
      refresh: true, alert: null, focus: { id: 'ben', want: action, leaveTo: 'ann' },
    })
  })

  it.each([['invite'], ['cancel']] as const)('%s: forbidden is a row alert and still refreshes (the page decides again who may invite)', (action) => {
    expect(settleInviteResult(action, 'forbidden', ctx)).toEqual({
      navigateTo: null, status: null, alert: { text: "Only the board's creator can invite friends.", signIn: false }, refresh: true, focus: null,
    })
  })

  it.each([['join'], ['decline']] as const)('%s: forbidden is an alert and does not refresh', (action) => {
    expect(settleInviteResult(action, 'forbidden', ctx)).toMatchObject({ refresh: false, focus: null, alert: { signIn: false } })
  })

  it.each([['server_error'], ['offline'], ['unauthenticated']] as const)('%s: an alert, no refresh, no focus plan', (result) => {
    const s = settleInviteResult('invite', result, ctx)
    expect(s).toMatchObject({ navigateTo: null, status: null, refresh: false, focus: null })
    expect(s.alert?.signIn).toBe(result === 'unauthenticated')
  })
})
