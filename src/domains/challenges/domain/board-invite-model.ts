// Pure: no DOM, React, next or Supabase imports. Strings are design spec F4 §5. The row types are structural so F3's
// BoardInvite / InvitableFriend fit. No username, board name or id is ever logged here; the messages are the only echo.

export type InviteFriendRow = { username: string; displayName: string | null; state: 'invitable' | 'invited' }
export type BoardInviteRowData = { boardId: string; boardName: string; inviterUsername: string; inviterDisplayName: string | null; createdAt: string }
export type InviteAction = 'invite' | 'cancel' | 'join' | 'decline'
export type InviteResult = 'ok' | 'invalid' | 'forbidden' | 'server_error' | 'unauthenticated' | 'offline'
export type InviteMessage = { kind: 'status' | 'alert'; text: string }
export type InviteCallResult = { ok: true; boardId?: string } | { ok: false; error: string }

/** Every static string of design spec F4 §5. */
export const BOARD_INVITE_COPY = {
  invite: 'Invite',
  inviting: 'Inviting…',
  invited: 'Invited',
  cancel: 'Cancel',
  cancelling: 'Cancelling…',
  titleLead: 'Invite',
  titleEm: 'friends',
  emptyLink: 'Add friends',
  emptyRest: ' to invite them here.',
  loadFailed: "Couldn't load your friends. Close this and open Invite again.",
  help: 'Friends you invite see the board name until they accept. Only members see the board.',
  linkHeading: 'Or share the invite link',
  invitesHeading: 'Invites',
  boardsHeading: 'Your boards',
  join: 'Join',
  joining: 'Joining…',
  decline: 'Decline',
  declining: 'Declining…',
  boards: 'Boards',
  signIn: 'Sign in',
} as const

const SIGNED_OUT = "You're signed out. Sign in, then try again."
const CREATOR_ONLY = "Only the board's creator can invite friends."
const SAVE_FAILED = "Couldn't save that. Try again in a moment."
const OFFLINE = "You're offline. Try again when you're back online."
const STALE = 'This invite is no longer valid.'
const status = (text: string): InviteMessage => ({ kind: 'status', text })
const alert = (text: string): InviteMessage => ({ kind: 'alert', text })

/** Friends A-Z by username whatever their state; a new array. */
export const sortInvitableFriends = <T extends Pick<InviteFriendRow, 'username'>>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => (a.username < b.username ? -1 : a.username > b.username ? 1 : 0))

/** Invites newest `createdAt` first; a new array. */
export const sortBoardInvites = <T extends Pick<BoardInviteRowData, 'createdAt'>>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))

/** "ben · Ben", or "ben" without a (non-blank) display name. */
export const inviteRowName = ({ username, displayName }: Pick<InviteFriendRow, 'username' | 'displayName'>): string => {
  const shown = displayName?.trim()
  return shown ? `${username} · ${shown}` : username
}

/** The inviter's display name, else username. */
export const inviterName = ({ inviterUsername, inviterDisplayName }: Pick<BoardInviteRowData, 'inviterUsername' | 'inviterDisplayName'>): string =>
  inviterDisplayName?.trim() || inviterUsername

/** "Saturday walk — from Anna". */
export const inviteRowText = (invite: Pick<BoardInviteRowData, 'boardName' | 'inviterUsername' | 'inviterDisplayName'>): string =>
  `${invite.boardName} — from ${inviterName(invite)}`

/** The status or alert for an action's outcome; `subject` is the username (invite, cancel) or the board name (join, decline). */
export function inviteResultMessage(action: InviteAction, result: InviteResult, subject: string): InviteMessage {
  if (result === 'unauthenticated') return alert(SIGNED_OUT)
  const creator = action === 'invite' || action === 'cancel'
  if (result === 'offline') return alert(action === 'join' ? "You're offline. Join the board when you're back online." : OFFLINE)
  if (result === 'ok') {
    if (action === 'invite') return status(`${subject} invited.`)
    if (action === 'cancel') return status(`Invite to ${subject} cancelled.`)
    return status(action === 'decline' ? `Invite to ${subject} declined.` : '') // join: the client navigates instead
  }
  if (result === 'invalid') {
    if (action === 'invite') return status(`Couldn't invite ${subject}. The list is now up to date.`)
    if (action === 'cancel') return status(`Couldn't cancel the invite to ${subject}. The list is now up to date.`)
    return status(STALE)
  }
  if (creator) return alert(result === 'forbidden' ? CREATOR_ONLY : SAVE_FAILED)
  return alert(action === 'join' ? "Couldn't join the board. Try again in a moment." : "Couldn't decline the invite. Try again in a moment.")
}

/** Accessible name of a row button: the visible label first (WCAG 2.5.3), then who or what it is for. */
export const inviteButtonName = (kind: 'invite' | 'invited' | 'cancel' | 'join' | 'decline', subject: string): string =>
  ({
    invite: `Invite ${subject}`,
    invited: `Invited ${subject}`,
    cancel: `Cancel invite for ${subject}`,
    join: `Join ${subject}`,
    decline: `Decline invite to ${subject}`,
  })[kind]

/** Maps a wrapper or action error code to the result the UI words. */
export function inviteResultOf(error: string): InviteResult {
  if (error === 'board_invite_invalid' || error === 'invalid') return 'invalid'
  if (error === 'forbidden' || error === 'unauthenticated' || error === 'offline') return error
  return 'server_error'
}

/** Runs one action call: offline when `online` is false (no call made) or the call rejects. Never throws. */
export async function settleInviteCall(
  call: () => Promise<InviteCallResult>,
  online: boolean,
): Promise<{ result: InviteResult; boardId: string | null }> {
  if (!online) return { result: 'offline', boardId: null }
  try {
    const r = await call()
    if (!r.ok) return { result: inviteResultOf(r.error), boardId: null }
    return { result: 'ok', boardId: typeof r.boardId === 'string' ? r.boardId : null }
  } catch {
    return { result: 'offline', boardId: null }
  }
}

export type InviteSettlement = {
  navigateTo: string | null
  /** For the sheet's or page's live region. */
  status: string | null
  /** For the pressed row. */
  alert: { text: string; signIn: boolean } | null
  /** Re-read the page: the row's real state, or who may invite, changed. */
  refresh: boolean
  /** Where focus goes after the refresh; `want` is the action just done (the opposite button follows), null when the row left. */
  focus: { id: string; want: InviteAction | null; leaveTo: string | null } | null
}

/**
 * What the UI does once an action answered: navigate on a join, status or row alert, refresh (ok, invalid, and forbidden for the
 * creator's actions), and the focus plan. `id` is the row's key within `ids` (board id or username); `subject` words the message.
 */
export function settleInviteResult(
  action: InviteAction,
  result: InviteResult,
  { subject, id, ids, boardId }: { subject: string; id: string; ids: readonly string[]; boardId: string | null },
): InviteSettlement {
  if (action === 'join' && result === 'ok' && boardId) return { navigateTo: `/boards/${boardId}`, status: null, alert: null, refresh: false, focus: null }
  const m = inviteResultMessage(action, result, subject)
  const changed = result === 'ok' || result === 'invalid'
  return {
    navigateTo: null,
    status: m.kind === 'status' && m.text ? m.text : null,
    alert: m.kind === 'alert' ? { text: m.text, signIn: result === 'unauthenticated' } : null,
    refresh: changed || (result === 'forbidden' && (action === 'invite' || action === 'cancel')),
    focus: changed ? { id, want: result === 'ok' ? action : null, leaveTo: nextFocusAfterLeave(ids, id) } : null,
  }
}

/** The id to focus after `leaving` leaves `ids`: the next, else the previous, else null. */
export function nextFocusAfterLeave(ids: readonly string[], leaving: string): string | null {
  const i = ids.indexOf(leaving)
  return i < 0 ? null : (ids[i + 1] ?? ids[i - 1] ?? null)
}

/** The Boards nav link's accessible name: "Boards", "Boards, 1 invite", "Boards, n invites". */
export const boardInviteCountName = (count: number | null): string =>
  count === null || !Number.isInteger(count) || count < 1 ? 'Boards' : `Boards, ${count} ${count === 1 ? 'invite' : 'invites'}`
