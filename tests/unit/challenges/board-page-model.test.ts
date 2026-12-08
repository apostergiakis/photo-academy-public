import { describe, expect, it } from 'vitest'
import {
  boardActions, BOARD_PAGE_COPY, boardRowMeta, boardShotHref, closeErrorCopy, leaveErrorCopy, parseBoardView, progressLabel,
  removeErrorCopy, wallGroups, type WallMember,
} from '@/domains/challenges/domain/board-page-model'
import { boardMeta } from '@/domains/challenges/domain/board-form-model'
import { boardStatus, boardTimerEndsAt } from '@/domains/challenges/domain/boards'
import { endAnnouncement, timerState } from '@/domains/challenges/domain/timer'
import { countdownLabel } from '@/domains/challenges/domain/spin-model'
import { ANNA, BEN, BOARD_ID, SHOT_1, SHOT_2, SHOT_3, SHOT_4, VIEWER } from '../../fixtures/board-page'

// B6 design spec §3, §5, §9. Red first: board-page-model.ts is a stub that throws (BOARD_PAGE_COPY is empty). Signatures
// where the spec is silent are the test-writer's contract and are listed in the stub file.

const LEAVE_BLOCKED =
  "You can't leave while the swap is running, because a member is spinning your target. You can leave once the board closes."
const REMOVE_BLOCKED =
  "You can't remove members while the swap is running, because each member is spinning someone's target. Close the board first to remove someone."

describe('parseBoardView', () => {
  it.each([[undefined], ['members'], [null], ['everyone'], [''], ['MINE'], [' mine'], ['mine,members'], [['mine']], [['mine', 'members']], [42], [{}]])(
    'reads %j as the Members tab',
    (v) => expect(parseBoardView(v)).toBe('members'),
  )
  it('reads the string "mine" as My shots', () => expect(parseBoardView('mine')).toBe('mine'))
})

describe('progressLabel', () => {
  it.each([[2, 3, '2 of 3'], [0, 1, '0 of 1'], [3, 3, '3 of 3'], [0, 3, '0 of 3']])('(%i, %i) reads "%s"', (k, n, label) => expect(progressLabel(k, n)).toBe(label))
  it('caps extras at the required count: (5, 3) is "3 of 3"', () => expect(progressLabel(5, 3)).toBe('3 of 3'))
  it('never goes below zero', () => expect(progressLabel(-1, 3)).toBe('0 of 3'))
})

describe('boardActions (spec §3.3)', () => {
  const OWNER = VIEWER
  const creator = (closed: boolean, swapStarted: boolean) => boardActions({ viewerId: OWNER, ownerId: OWNER, closed, swapStarted })
  const member = (closed: boolean, swapStarted: boolean) => boardActions({ viewerId: ANNA, ownerId: OWNER, closed, swapStarted })
  const hidden = { show: false, blocked: null }
  const shown = { show: true, blocked: null }

  it('creator, open: every header control and the Close row; Remove shown; Leave hidden (G12)', () => {
    expect(creator(false, false)).toEqual({ postShot: true, invite: true, regenerate: true, members: true, close: true, leave: hidden, remove: shown })
  })
  it('creator, open, swap running: no Invite or Regenerate, Post shot and Close stay, Remove blocked with the reason', () => {
    expect(creator(false, true)).toEqual({
      postShot: true, invite: false, regenerate: false, members: true, close: true, leave: hidden, remove: { show: true, blocked: REMOVE_BLOCKED },
    })
  })
  it.each([[false], [true]])('creator, closed (swap started: %s): no Post shot, Invite or Close; Members stays; Remove is enabled again', (swap) => {
    expect(creator(true, swap)).toEqual({ postShot: false, invite: false, regenerate: false, members: true, close: false, leave: hidden, remove: shown })
  })
  it('member, open: Post shot, Members and Leave; no Invite, Regenerate, Close or Remove', () => {
    expect(member(false, false)).toEqual({ postShot: true, invite: false, regenerate: false, members: true, close: false, leave: shown, remove: hidden })
  })
  it('member, open, swap running: Leave is shown but blocked with the reason', () => {
    expect(member(false, true)).toEqual({ postShot: true, invite: false, regenerate: false, members: true, close: false, leave: { show: true, blocked: LEAVE_BLOCKED }, remove: hidden })
  })
  it.each([[false], [true]])('member, closed (swap started: %s): no Post shot, Leave shown and not blocked', (swap) => {
    expect(member(true, swap)).toEqual({ postShot: false, invite: false, regenerate: false, members: true, close: false, leave: shown, remove: hidden })
  })
  it('the creator can never Leave, and a member can never Remove or Close, in any state', () => {
    for (const closed of [false, true]) for (const swap of [false, true]) {
      expect(creator(closed, swap).leave.show).toBe(false)
      expect(member(closed, swap).remove.show).toBe(false)
      expect(member(closed, swap).close).toBe(false)
    }
  })

  describe('with the real Board status: time is up but the Board is open', () => {
    const created = new Date('2026-10-17T10:00:00Z')
    const now = new Date('2026-10-17T12:00:00Z')
    const timerEndsAt = boardTimerEndsAt(created, 60) // ended an hour ago
    const status = (over: { closedAt?: Date | null; endsAt?: Date | null }) => boardStatus({ closedAt: null, endsAt: null, timerEndsAt, ...over }, now)

    it('time up and open: the countdown reads "Time\'s up", the line says posting stays open, and Post shot is still shown (G8)', () => {
      const s = status({})
      expect(s).toEqual({ status: 'open', timeUp: true })
      expect(countdownLabel(timerEndsAt, now)).toBe("Time's up")
      expect(BOARD_PAGE_COPY.timeUpLine).toBe('Posting stays open.')
      expect(boardActions({ viewerId: ANNA, ownerId: VIEWER, closed: s.status === 'closed', swapStarted: false }).postShot).toBe(true)
    })
    it.each([
      ['closed_at set', { closedAt: new Date('2026-10-17T11:00:00Z') }],
      ['ends_at passed', { endsAt: new Date('2026-10-17T11:30:00Z') }],
    ])('%s: the Board is closed and Post shot is hidden, though Members stays readable', (_n, over) => {
      const s = status(over)
      expect(s.status).toBe('closed')
      const a = boardActions({ viewerId: ANNA, ownerId: VIEWER, closed: s.status === 'closed', swapStarted: false })
      expect(a.postShot).toBe(false)
      expect(a.members).toBe(true)
    })
  })
})

// B7 (design spec B7-bingo.md §3.4, §7): a grid (Photo Bingo) Board has no header Post shot, because posting starts from a Prompt.
// `grid` is a new input; it is reached through a cast so this file typechecks before the implementer adds it.
describe('boardActions with grid: true (B7)', () => {
  type Input = { viewerId: string; ownerId: string; closed: boolean; swapStarted: boolean; grid?: boolean }
  const actions = boardActions as (input: Input) => ReturnType<typeof boardActions>
  const base = { ownerId: VIEWER, swapStarted: false }
  it.each([['creator', VIEWER], ['member', ANNA]])('%s, open: no Post shot', (_who, viewerId) => {
    expect(actions({ ...base, viewerId, closed: false, grid: true }).postShot).toBe(false)
  })
  it('changes only Post shot: Invite, Regenerate, Members, Close, Leave and Remove are as on any Board', () => {
    for (const viewerId of [VIEWER, ANNA]) for (const swapStarted of [false, true]) {
      const plain = actions({ ownerId: VIEWER, viewerId, closed: false, swapStarted })
      expect(actions({ ownerId: VIEWER, viewerId, closed: false, swapStarted, grid: true })).toEqual({ ...plain, postShot: false })
    }
  })
  it('a closed grid Board has no Post shot either (as any closed Board)', () => {
    expect(actions({ ...base, viewerId: ANNA, closed: true, grid: true }).postShot).toBe(false)
  })
  it('grid: false and no grid at all keep Post shot on an open Board', () => {
    expect(actions({ ...base, viewerId: ANNA, closed: false, grid: false }).postShot).toBe(true)
    expect(actions({ ...base, viewerId: ANNA, closed: false }).postShot).toBe(true)
  })
})

describe('wallGroups (spec §3.2)', () => {
  const members: WallMember[] = [
    { userId: BEN, username: null, displayName: null, joinedAt: '2026-10-10T10:10:00Z', targetText: null },
    { userId: ANNA, username: null, displayName: 'Anna', joinedAt: '2026-10-10T10:05:00Z', targetText: 'Something blue' },
    { userId: VIEWER, username: null, displayName: null, joinedAt: '2026-10-10T10:00:00Z', targetText: 'Something red' },
  ]
  // Posting order (oldest first), as boardWall returns them.
  const shots = [
    { id: SHOT_1, ownerId: ANNA },
    { id: SHOT_2, ownerId: VIEWER },
    { id: SHOT_3, ownerId: ANNA },
  ]

  describe('same target', () => {
    it('is one flat list in posting order, captioned "You" for the viewer, the name for others, "Member N" without a name', () => {
      const all = [...shots, { id: SHOT_4, ownerId: BEN }]
      expect(wallGroups({ mode: 'same', members, shots: all, viewerId: VIEWER, required: 3 })).toEqual({
        kind: 'flat',
        items: [
          { shotId: SHOT_1, ownerId: ANNA, caption: 'Anna' },
          { shotId: SHOT_2, ownerId: VIEWER, caption: 'You' },
          { shotId: SHOT_3, ownerId: ANNA, caption: 'Anna' },
          { shotId: SHOT_4, ownerId: BEN, caption: 'Member 3' },
        ],
      })
    })
    it('is an empty flat list for no Shots, and never groups', () => {
      expect(wallGroups({ mode: 'same', members, shots: [], viewerId: VIEWER, required: 3 })).toEqual({ kind: 'flat', items: [] })
    })
  })

  describe('separate targets', () => {
    const run = (viewerId = VIEWER, required = 3, s = shots) => wallGroups({ mode: 'separate', members, shots: s, viewerId, required })
    it('groups by member, viewer first then joined_at, each with its target as the heading and "name · k of n"', () => {
      expect(run()).toEqual({
        kind: 'groups',
        groups: [
          { memberId: VIEWER, heading: 'Something red', line: 'You · 1 of 3', shotIds: [SHOT_2] },
          { memberId: ANNA, heading: 'Something blue', line: 'Anna · 2 of 3', shotIds: [SHOT_1, SHOT_3] },
          { memberId: BEN, heading: 'No target yet', line: 'Member 3 · 0 of 3', shotIds: [] },
        ],
      })
    })
    it('puts whoever is viewing first: another viewer sees their own group "You" and the creator as a name', () => {
      const out = run(ANNA)
      expect(out.kind === 'groups' && out.groups.map((g) => [g.memberId, g.line])).toEqual([
        [ANNA, 'You · 2 of 3'],
        [VIEWER, 'Member 1 · 1 of 3'],
        [BEN, 'Member 3 · 0 of 3'],
      ])
    })
    it('a member with no Shots still has a group with an empty list (the UI says "No shots yet.")', () => {
      const out = run(VIEWER, 3, [])
      expect(out.kind === 'groups' && out.groups.map((g) => g.shotIds)).toEqual([[], [], []])
    })
    it('caps k at the required count while keeping every Shot in the group (extras stay on the wall)', () => {
      const extra = [1, 2, 3, 4].map((n) => ({ id: `0000000${n}-0000-4000-8000-000000000000`, ownerId: ANNA }))
      const out = run(VIEWER, 3, extra)
      const anna = out.kind === 'groups' ? out.groups.find((g) => g.memberId === ANNA) : undefined
      expect(anna?.line).toBe('Anna · 3 of 3')
      expect(anna?.shotIds).toHaveLength(4)
    })
    it('lists no group for someone who is not a member, so a removed member\'s Shots are never grouped', () => {
      const ghost = '00000000-0000-4000-8000-0000000000ff'
      const out = run(VIEWER, 3, [...shots, { id: SHOT_4, ownerId: ghost }])
      expect(out.kind === 'groups' && out.groups.map((g) => g.memberId)).toEqual([VIEWER, ANNA, BEN])
      expect(out.kind === 'groups' && out.groups.flatMap((g) => g.shotIds)).not.toContain(SHOT_4)
    })
    it('keeps names and targets as plain text (no markup is added or removed)', () => {
      const out = wallGroups({
        mode: 'separate', viewerId: VIEWER, required: 1, shots: [],
        members: [{ userId: VIEWER, username: null, displayName: null, joinedAt: '2026-10-10T10:00:00Z', targetText: '<b>Red</b> & blue' }, { userId: ANNA, username: null, displayName: '<i>Anna</i>', joinedAt: '2026-10-10T10:05:00Z', targetText: null }],
      })
      expect(out.kind === 'groups' && out.groups.map((g) => [g.heading, g.line])).toEqual([['<b>Red</b> & blue', 'You · 0 of 1'], ['No target yet', '<i>Anna</i> · 0 of 1']])
    })
  })
})

describe('boardRowMeta (spec §2.7, §3.8, §5.7)', () => {
  const base = { members: 3, endsAt: '2026-10-24T09:00:00Z', closed: false, targetText: 'Something red', mine: 1, required: 3, mode: 'separate' as const }
  it('target set: "3 members", the end instant, "your target: Something red", "1 of 3"', () => {
    expect(boardRowMeta(base)).toEqual({ members: '3 members', ends: { kind: 'ends', endsAt: '2026-10-24T09:00:00Z' }, target: 'your target: Something red', progress: '1 of 3' })
  })
  it('target null (waiting, or the swap has not run): "waiting for your target"', () => {
    expect(boardRowMeta({ ...base, targetText: null })).toMatchObject({ target: 'waiting for your target', progress: '1 of 3' })
  })
  it('a closed Board puts Closed in the Ends slot', () => {
    expect(boardRowMeta({ ...base, closed: true }).ends).toEqual({ kind: 'closed', text: 'Closed' })
  })
  it('no end date and not closed: no Ends part', () => {
    expect(boardRowMeta({ ...base, endsAt: null }).ends).toBeNull()
  })
  it('singular "1 member"', () => {
    expect(boardRowMeta({ ...base, members: 1 }).members).toBe('1 member')
  })
  it('caps progress at the required count', () => {
    expect(boardRowMeta({ ...base, mine: 5 }).progress).toBe('3 of 3')
  })
  it('progress read failed (mine null): the B4 line only, no target and no progress', () => {
    expect(boardRowMeta({ ...base, mine: null })).toEqual({ members: '3 members', ends: { kind: 'ends', endsAt: base.endsAt }, target: null, progress: null })
  })
  it('a grid (Bingo) Board keeps the B4 line: no target and no progress', () => {
    expect(boardRowMeta({ ...base, mode: 'grid', targetText: null })).toMatchObject({ members: '3 members', target: null, progress: null })
  })
})

describe('boardShotHref (the challenges side of the from=board contract)', () => {
  it('Members tab thumbs open the lightbox with from=board:<boardId>', () => {
    expect(boardShotHref({ shotId: SHOT_1, boardId: BOARD_ID, view: 'members' })).toBe(`/shots/${SHOT_1}?from=board:${BOARD_ID}`)
  })
  it('My shots thumbs add :mine', () => {
    expect(boardShotHref({ shotId: SHOT_1, boardId: BOARD_ID, view: 'mine' })).toBe(`/shots/${SHOT_1}?from=board:${BOARD_ID}:mine`)
  })
})

describe('error copy (spec §5.5, §5.6)', () => {
  const signIn = { label: 'Sign in', href: '/login' }
  const SIGNED_OUT = "You're signed out. Sign in, then try again."

  describe('closeErrorCopy', () => {
    it.each([
      ['forbidden', "Only the board's creator can close it.", null],
      ['invalid', "Couldn't close the board. Try again in a moment.", null],
      ['server_error', "Couldn't close the board. Try again in a moment.", null],
      ['unauthenticated', SIGNED_OUT, signIn],
      ['offline', "You're offline, so the board wasn't closed.", null],
    ])('%s', (error, message, link) => expect(closeErrorCopy(error)).toEqual({ message, link }))
    it('an unknown code reads as a server error, never echoing the code', () => {
      expect(closeErrorCopy('XX000 secret')).toEqual({ message: "Couldn't close the board. Try again in a moment.", link: null })
    })
  })

  describe('leaveErrorCopy', () => {
    it.each([
      ['forbidden', "You're no longer on this board.", { label: 'Go to Boards', href: '/boards' }],
      ['owner_cannot_leave', "The board's creator can't leave. Close the board instead.", null],
      ['invalid', "Couldn't leave the board. Try again in a moment.", null],
      ['server_error', "Couldn't leave the board. Try again in a moment.", null],
      ['unauthenticated', SIGNED_OUT, signIn],
      ['offline', "You're offline, so you're still on this board.", null],
    ])('%s', (error, message, link) => expect(leaveErrorCopy(error)).toEqual({ message, link }))
    // Assumption (flagged in the hand-off): the RPC may one day refuse with P0001 swap_started; the wrapper maps it to this code.
    it('swap_started shows the blocked reason', () => {
      expect(leaveErrorCopy('swap_started')).toEqual({ message: LEAVE_BLOCKED, link: null })
    })
  })

  describe('removeErrorCopy', () => {
    it.each([
      ['forbidden', "Only the board's creator can remove members.", null],
      ['invalid', "Couldn't remove Ben. Try again in a moment.", null],
      ['server_error', "Couldn't remove Ben. Try again in a moment.", null],
      ['unauthenticated', SIGNED_OUT, signIn],
      ['offline', "You're offline, so Ben wasn't removed.", null],
    ])('%s', (error, message, link) => expect(removeErrorCopy(error, 'Ben')).toEqual({ message, link }))
    it('swap_started shows the blocked reason (assumption, as for leave)', () => {
      expect(removeErrorCopy('swap_started', 'Ben')).toEqual({ message: REMOVE_BLOCKED, link: null })
    })
    it('puts the member name in as plain text', () => {
      expect(removeErrorCopy('server_error', '<b>Ben</b>').message).toBe("Couldn't remove <b>Ben</b>. Try again in a moment.")
    })
  })
})

describe('BOARD_PAGE_COPY (spec §5)', () => {
  const c = BOARD_PAGE_COPY
  it('header', () => {
    expect([c.timeUpLine, c.timeUpStatus, c.closedNote, c.invite, c.options, c.optionsLabel]).toEqual([
      'Posting stays open.', "Time's up.", 'This board is closed. Members can still see every shot.', 'Invite', 'Options', 'Board options',
    ])
  })
  it('Options panel', () => {
    expect([c.inviteLink, c.regenerateLink, c.members, c.closeBoard, c.closedStatus, c.closing, c.leaveBoard, c.leaving, c.leaveBlocked, c.cancel]).toEqual([
      'Invite link', 'Regenerate link', 'Members', 'Close board', 'Board closed. Members can still see every shot.', 'Closing…', 'Leave board', 'Leaving…', LEAVE_BLOCKED, 'Cancel',
    ])
  })
  it('confirms and status name the Board or member as plain text', () => {
    expect(c.closeConfirm('Sunday walk')).toBe('Close Sunday walk? Nobody can post to it after this. Members can still see every shot.')
    expect(c.leaveConfirm('Sunday walk')).toBe('Leave Sunday walk? Your shots leave this board and stay in My shots. To come back, you need an invite link.')
    expect(c.removeConfirm('Ben')).toBe("Remove Ben? Their shots leave this board and stay in their My shots. The invite link changes too, so send the new one to anyone who hasn't joined yet.")
    expect(c.removedStatus('Ben')).toBe('Ben removed. The invite link has changed.')
    expect(c.closeConfirm('<b>x</b>')).toContain('Close <b>x</b>?')
  })
  it('targets and wall', () => {
    expect([c.membersHeading, c.wallHeading, c.wallHelp, c.tabsLabel, c.noTarget, c.groupEmpty]).toEqual([
      'Members', 'Board shots', 'Board shots are visible to members only, unless a member shares them to Everyone.', 'Shots', 'No target yet', 'No shots yet.',
    ])
    expect([c.membersEmpty, c.postFirst, c.membersEmptyClosed, c.mineEmpty, c.postYourFirst, c.mineEmptyClosed, c.wallFailed, c.tryAgain, c.listMembers, c.listMine]).toEqual([
      'No shots yet. When members post, their shots show here.', 'Post the first shot', 'Nobody posted to this board.',
      'No shots yet. Post your first shot for this board.', 'Post your first shot', "You didn't post to this board.",
      "Couldn't load the board's shots.", 'Try again', "Members' shots", 'Your shots on this board',
    ])
  })
  it('Members page', () => {
    expect([c.membersH1, c.you, c.remove, c.removing, c.removeBlocked]).toEqual(['Members', 'You', 'Remove', 'Removing…', REMOVE_BLOCKED])
  })
})

// --- B9: extra credit and the countdown (design spec B9 §5, §6.1, §9) ---------------------------------------------------------
// Key name chosen by the test-writer: BOARD_PAGE_COPY.extraCreditLabel. The other tests here are characterisation (they pass now).
describe('B9 header copy', () => {
  it('the extra credit label is "Extra credit (optional):", colon included, no twist text in it', () => {
    expect(BOARD_PAGE_COPY.extraCreditLabel).toBe('Extra credit (optional):')
  })

  it('the time-up status BOARD_PAGE_COPY.timeUpStatus equals what SpinTimer announces, so the two cannot drift (§6.1 gap 1)', () => {
    expect(BOARD_PAGE_COPY.timeUpStatus).toBe(endAnnouncement(true, { kind: 'ended' }, true))
    expect(BOARD_PAGE_COPY.timeUpStatus).toBe("Time's up.")
  })

  it('SpinTimer announces only when the client saw the timer running at mount (the matching negatives)', () => {
    expect(endAnnouncement(false, { kind: 'ended' }, true)).toBeNull()
    expect(endAnnouncement(true, { kind: 'running', msLeft: 1000 }, true)).toBeNull()
    expect(endAnnouncement(true, { kind: 'ended' }, false)).toBeNull()
  })

  it('countdown states: running reads "m:ss left", ended reads "Time\'s up", and no timer reads nothing', () => {
    const end = new Date('2026-10-17T12:00:00.000Z')
    expect(countdownLabel(end, new Date('2026-10-17T11:17:43.000Z'))).toBe('42:17 left')
    expect(countdownLabel(end, new Date('2026-10-17T12:00:01.000Z'))).toBe("Time's up")
    expect(timerState(null, end)).toEqual({ kind: 'none' })
  })
})

describe('B9: extra credit never counts toward "shots each"', () => {
  it('boardMeta and progressLabel take no extra credit input: their arity is the counts only', () => {
    expect(boardMeta.length).toBe(4) // members, shotsRequired, kind, gridSize (B7, Bingo only): no twist input
    expect(progressLabel.length).toBe(2) // shots, required
  })

  it('the meta line reads the same for a Board with and without extra credit (3 shots each, same target)', () => {
    expect(boardMeta(3, 3, 'same')).toBe('3 members · same target · 3 shots each')
    // A stray extra argument (a twist) is ignored, so a caller cannot make it count.
    expect((boardMeta as (...a: unknown[]) => string)(3, 3, 'same', 'Shoot from ground level')).toBe(boardMeta(3, 3, 'same'))
  })

  it('progress is k of shotsRequired from the linked shots alone: a twist adds nothing and takes nothing', () => {
    expect(progressLabel(2, 3)).toBe('2 of 3')
    expect((progressLabel as (...a: unknown[]) => string)(2, 3, 'Take only one shot')).toBe('2 of 3')
    expect(progressLabel(0, 3)).toBe('0 of 3')
  })

  it('wallGroups cards count each member\'s own linked Shots against shotsRequired, whatever else the input carries', () => {
    const members = [
      { userId: VIEWER, displayName: null, joinedAt: '2026-10-17T09:00:00.000Z', targetText: 'Window light' },
      { userId: ANNA, displayName: 'Anna', joinedAt: '2026-10-17T09:10:00.000Z', targetText: 'Something red' },
    ]
    const shots = [{ id: SHOT_1, ownerId: VIEWER }, { id: SHOT_2, ownerId: VIEWER }, { id: SHOT_3, ownerId: ANNA }]
    const base = { mode: 'separate' as const, members, shots, viewerId: VIEWER, required: 3 }
    const plain = wallGroups(base as never)
    const withTwist = wallGroups({ ...base, extraCreditText: 'Shoot from ground level' } as never)
    expect(withTwist).toEqual(plain)
    const lines = plain.kind === 'groups' ? plain.groups.map((g) => g.line) : []
    expect(lines).toEqual(['You · 2 of 3', 'Anna · 1 of 3'])
  })
})
