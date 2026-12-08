// Pure model of design spec B6 §3, §5, §9 (tabs, grouping, progress, which actions show, copy). No DOM, React, next or
// Supabase imports. Pinned by tests/unit/challenges/board-page-model.test.ts.
import { memberLabel } from './board-form-model'
import { memberName, orderCards, type TargetMember } from './member-targets-model'

export type BoardView = 'members' | 'mine'
/** A control that is shown, hidden, or shown but blocked with a visible reason (`blocked` non-null means aria-disabled). */
export type Gate = { show: boolean; blocked: string | null }
export type BoardActions = {
  /** Header Post shot, the own card's Post frame. */
  postShot: boolean
  /** Header Invite and Options > Invite link. */
  invite: boolean
  regenerate: boolean
  members: boolean
  close: boolean
  leave: Gate
  remove: Gate
}
export type WallMember = Pick<TargetMember, 'userId' | 'username' | 'displayName' | 'joinedAt' | 'targetText'>
export type WallShot = { id: string; ownerId: string }
export type WallLayout =
  | { kind: 'flat'; items: { shotId: string; ownerId: string; caption: string }[] }
  | { kind: 'groups'; groups: { memberId: string; heading: string; line: string; shotIds: string[] }[] }
export type RowMeta = {
  /** "3 members" */
  members: string
  /** `ends` is rendered by EndsLabel in the device zone, so the model returns the instant. */
  ends: { kind: 'closed'; text: 'Closed' } | { kind: 'ends'; endsAt: string } | null
  /** "your target: Something red" / "waiting for your target"; null for a grid Board, or when progress could not be read. */
  target: string | null
  /** "1 of 3"; null for a grid Board, or when the progress read failed. */
  progress: string | null
}
export type ActionCopy = { message: string; link: { label: string; href: string } | null }

export type BoardPageCopy = {
  timeUpLine: string
  timeUpStatus: string
  extraCreditLabel: string
  closedNote: string
  invite: string
  options: string
  optionsLabel: string
  inviteLink: string
  regenerateLink: string
  members: string
  closeBoard: string
  closedStatus: string
  closing: string
  leaveBoard: string
  leaving: string
  leaveBlocked: string
  cancel: string
  membersHeading: string
  wallHeading: string
  wallHelp: string
  tabsLabel: string
  noTarget: string
  groupEmpty: string
  membersEmpty: string
  postFirst: string
  membersEmptyClosed: string
  mineEmpty: string
  postYourFirst: string
  mineEmptyClosed: string
  mineEmptyBingo: string
  goToCard: string
  yourCardOnWall: string
  memberCard: (name: string) => string
  yourShots: string
  shotsBy: (name: string) => string
  wallFailed: string
  tryAgain: string
  listMembers: string
  listMine: string
  membersH1: string
  you: string
  remove: string
  removing: string
  removeBlocked: string
  closeConfirm: (boardName: string) => string
  leaveConfirm: (boardName: string) => string
  removeConfirm: (memberName: string) => string
  removedStatus: (memberName: string) => string
}
const LEAVE_BLOCKED =
  "You can't leave while the swap is running, because a member is spinning your target. You can leave once the board closes."
const REMOVE_BLOCKED =
  "You can't remove members while the swap is running, because each member is spinning someone's target. Close the board first to remove someone."

export const BOARD_PAGE_COPY: BoardPageCopy = {
  timeUpLine: 'Posting stays open.',
  timeUpStatus: "Time's up.",
  extraCreditLabel: 'Extra credit (optional):',
  closedNote: 'This board is closed. Members can still see every shot.',
  invite: 'Invite',
  options: 'Options',
  optionsLabel: 'Board options',
  inviteLink: 'Invite link',
  regenerateLink: 'Regenerate link',
  members: 'Members',
  closeBoard: 'Close board',
  closedStatus: 'Board closed. Members can still see every shot.',
  closing: 'Closing…',
  leaveBoard: 'Leave board',
  leaving: 'Leaving…',
  leaveBlocked: LEAVE_BLOCKED,
  cancel: 'Cancel',
  membersHeading: 'Members',
  wallHeading: 'Board shots',
  wallHelp: 'Board shots are visible to members only, unless a member shares them to Everyone.',
  tabsLabel: 'Shots',
  noTarget: 'No target yet',
  groupEmpty: 'No shots yet.',
  membersEmpty: 'No shots yet. When members post, their shots show here.',
  postFirst: 'Post the first shot',
  membersEmptyClosed: 'Nobody posted to this board.',
  mineEmpty: 'No shots yet. Post your first shot for this board.',
  postYourFirst: 'Post your first shot',
  mineEmptyClosed: "You didn't post to this board.",
  mineEmptyBingo: 'No shots yet. Tap a prompt on your card to post one.',
  goToCard: 'Go to your card',
  yourCardOnWall: 'Your card on the wall',
  memberCard: (name) => `${name}'s card`,
  yourShots: 'Your shots',
  shotsBy: (name) => `Shots by ${name}`,
  wallFailed: "Couldn't load the board's shots.",
  tryAgain: 'Try again',
  listMembers: "Members' shots",
  listMine: 'Your shots on this board',
  membersH1: 'Members',
  you: 'You',
  remove: 'Remove',
  removing: 'Removing…',
  removeBlocked: REMOVE_BLOCKED,
  closeConfirm: (boardName) => `Close ${boardName}? Nobody can post to it after this. Members can still see every shot.`,
  leaveConfirm: (boardName) => `Leave ${boardName}? Your shots leave this board and stay in My shots. To come back, you need an invite link.`,
  removeConfirm: (name) =>
    `Remove ${name}? Their shots leave this board and stay in their My shots. The invite link changes too, so send the new one to anyone who hasn't joined yet.`,
  removedStatus: (name) => `${name} removed. The invite link has changed.`,
}

/** `?view=` to a tab; anything but the string `mine` is `members` (an array, empty, other case, unknown). */
export const parseBoardView = (value: unknown): BoardView => (value === 'mine' ? 'mine' : 'members')

/** "2 of 3"; the count is capped at `required` and never below 0 (extras stay on the wall). */
export const progressLabel = (count: number, required: number): string => `${Math.max(0, Math.min(count, required))} of ${required}`

/** Spec §3.3: which header controls and Options rows this viewer sees, and which are blocked with which reason. */
export function boardActions(input: { viewerId: string; ownerId: string; closed: boolean; swapStarted: boolean; grid?: boolean }): BoardActions {
  const { viewerId, ownerId, closed, swapStarted, grid = false } = input
  const owner = viewerId === ownerId
  // Nobody spins once the Board is closed, so the swap lock lifts then (spec §10, 1).
  const locked = swapStarted && !closed
  const open = !closed
  return {
    postShot: open && !grid, // a Bingo board posts from a Prompt, so the Shot marks it
    invite: owner && open && !swapStarted,
    regenerate: owner && open && !swapStarted,
    members: true,
    close: owner && open,
    leave: { show: !owner, blocked: !owner && locked ? LEAVE_BLOCKED : null },
    remove: { show: owner, blocked: owner && locked ? REMOVE_BLOCKED : null },
  }
}

/** Spec §3.2, §5.4: the Members tab. Same: one flat list in the order given with captions. Separate: one group per member, viewer first, then joined_at. */
export function wallGroups(input: {
  mode: 'same' | 'separate'
  members: readonly WallMember[]
  shots: readonly WallShot[]
  viewerId: string
  required: number
}): WallLayout {
  const { mode, members, shots, viewerId, required } = input
  if (mode === 'same') {
    return { kind: 'flat', items: shots.map((s) => ({ shotId: s.id, ownerId: s.ownerId, caption: memberName(s.ownerId, viewerId, members) })) }
  }
  return {
    kind: 'groups',
    groups: orderCards(members, viewerId).map((m) => {
      const shotIds = shots.filter((s) => s.ownerId === m.userId).map((s) => s.id)
      return {
        memberId: m.userId,
        heading: m.targetText ?? BOARD_PAGE_COPY.noTarget,
        line: `${memberName(m.userId, viewerId, members)} · ${progressLabel(shotIds.length, required)}`,
        shotIds,
      }
    }),
  }
}

/** Spec §2.7, §5.7: the text parts of a Boards list row's meta line. */
export function boardRowMeta(input: {
  members: number
  endsAt: string | null
  closed: boolean
  targetText: string | null
  /** The viewer's own board Shots; null when that read failed. */
  mine: number | null
  required: number
  mode: 'same' | 'separate' | 'grid'
}): RowMeta {
  const { members, endsAt, closed, targetText, mine, required, mode } = input
  const plain = mode === 'grid' || mine === null // B4 line only: Bingo (B7) or a failed progress read
  return {
    members: memberLabel(members),
    ends: closed ? { kind: 'closed', text: 'Closed' } : endsAt ? { kind: 'ends', endsAt } : null,
    target: plain ? null : targetText === null ? 'waiting for your target' : `your target: ${targetText}`,
    progress: plain ? null : progressLabel(mine, required),
  }
}

/** The thumb link of a board wall: `/shots/<id>?from=board:<boardId>` (Members tab) or `...:mine` (My shots). Parsed by shots' lightboxModel. */
export const boardShotHref = (input: { shotId: string; boardId: string; view: BoardView }): string =>
  `/shots/${input.shotId}?from=board:${input.boardId}${input.view === 'mine' ? ':mine' : ''}`

const SIGN_IN = { label: 'Sign in', href: '/login' }
const SIGNED_OUT = "You're signed out. Sign in, then try again."

/** Spec §5.5. `error` is a BoardError code or `offline`; anything unknown reads as server_error. */
export function closeErrorCopy(error: string): ActionCopy {
  switch (error) {
    case 'forbidden': return { message: "Only the board's creator can close it.", link: null }
    case 'unauthenticated': return { message: SIGNED_OUT, link: SIGN_IN }
    case 'offline': return { message: "You're offline, so the board wasn't closed.", link: null }
    default: return { message: "Couldn't close the board. Try again in a moment.", link: null }
  }
}
export function leaveErrorCopy(error: string): ActionCopy {
  switch (error) {
    case 'forbidden': return { message: "You're no longer on this board.", link: { label: 'Go to Boards', href: '/boards' } }
    case 'owner_cannot_leave': return { message: "The board's creator can't leave. Close the board instead.", link: null }
    case 'swap_started': return { message: LEAVE_BLOCKED, link: null }
    case 'unauthenticated': return { message: SIGNED_OUT, link: SIGN_IN }
    case 'offline': return { message: "You're offline, so you're still on this board.", link: null }
    default: return { message: "Couldn't leave the board. Try again in a moment.", link: null }
  }
}
/** Spec §5.6. */
export function removeErrorCopy(error: string, name: string): ActionCopy {
  switch (error) {
    case 'forbidden': return { message: "Only the board's creator can remove members.", link: null }
    case 'swap_started': return { message: REMOVE_BLOCKED, link: null }
    case 'unauthenticated': return { message: SIGNED_OUT, link: SIGN_IN }
    case 'offline': return { message: `You're offline, so ${name} wasn't removed.`, link: null }
    default: return { message: `Couldn't remove ${name}. Try again in a moment.`, link: null }
  }
}
