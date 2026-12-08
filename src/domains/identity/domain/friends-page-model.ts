import type { Friend, FriendError, FriendRequestOutcome } from './friends'

export type FriendsSectionKey = 'requests' | 'declined' | 'friends' | 'requested'
/** A row as client components get it: no `since`: F1 keeps the requester's `since` stable (DL-0052), and withholding it is a second layer against leaking a decline. */
export type ClientFriend = Omit<Friend, 'since'>
export type FriendsSection = { key: FriendsSectionKey; rows: Friend[] }
export type RowAction = 'accept' | 'decline' | 'undo' | 'remove' | 'withdraw'
export type RowButton = RowAction | 'removeConfirm'
export type SendResult = FriendRequestOutcome | FriendError | 'empty' | 'offline'
export type RowResult = 'ok' | 'invalid' | 'server_error' | 'unauthenticated' | 'offline'
export type PageMessage = { kind: 'status' | 'alert'; text: string }
/** The Send request form's `useActionState` state; `username` is the normalised name ('' when none could be parsed). */
export type SendFriendState = { status: 'idle' } | { status: 'done'; result: SendResult; username: string }

/** Every static string of the Friends page (design spec F2 §5); messages with a username are built by the functions below. */
export const FRIENDS_PAGE_COPY = {
  title: 'Friends · Photo Academy',
  heading: 'Friends',
  empty: 'No friends yet. Add a friend by their username. They need a Photo Academy account first; ask the owner for the invite code.',
  addHeading: 'Add a friend',
  usernameLabel: 'Username',
  send: 'Send request',
  sending: 'Sending…',
  help: 'Friends see your username and name on boards, nothing else. You can remove a friend at any time.',
  signIn: 'Sign in',
  requestsHeading: 'Requests',
  declinedHeading: 'Declined',
  declinedHelp: "They aren't told you declined. Undo puts a request back under Requests.",
  friendsHeading: 'Friends',
  requestedHeading: 'Requested',
  buttons: {
    accept: { idle: 'Accept', busy: 'Accepting…' },
    decline: { idle: 'Decline', busy: 'Declining…' },
    undo: { idle: 'Undo', busy: 'Undoing…' },
    remove: { idle: 'Remove', busy: 'Removing…' },
    withdraw: { idle: 'Withdraw', busy: 'Withdrawing…' },
  },
  removeFriend: 'Remove friend',
  cancel: 'Cancel',
  errorHeading: "Couldn't load your friends",
  errorLine: 'Something went wrong loading Friends. Try again.',
  retry: 'Try again',
} as const

const SIGNED_OUT = "You're signed out. Sign in, then try again."
const ROW_ERROR = "Couldn't save that. Try again in a moment."
const ROW_OFFLINE = "You're offline. Try again when you're back online."
const CHANGED = 'This has already changed. The list is now up to date.'

const alert = (text: string): PageMessage => ({ kind: 'alert', text })
const status = (text: string): PageMessage => ({ kind: 'status', text })

/** Groups rows into the page's sections in display order; empty sections are left out. Friends and Requested A-Z, the rest newest first. */
export function groupFriends(rows: readonly Friend[]): { sections: FriendsSection[]; empty: boolean } {
  const byName = (a: Friend, b: Friend) => (a.username < b.username ? -1 : a.username > b.username ? 1 : 0)
  const newest = (a: Friend, b: Friend) => Date.parse(b.since) - Date.parse(a.since)
  const pick = (state: Friend['state'], key: FriendsSectionKey, order: (a: Friend, b: Friend) => number): FriendsSection => ({
    key,
    // Only friend and incoming rows may show a display name (F1 contract), whatever arrives.
    rows: rows
      .filter((r) => r.state === state)
      .map((r) => (state === 'requested' || state === 'declined' ? { ...r, displayName: null } : r))
      .sort(order),
  })
  return {
    sections: [
      pick('incoming', 'requests', newest),
      pick('declined', 'declined', newest),
      pick('friend', 'friends', byName),
      // Sort by name, not `since`: a second layer behind F1's stable `since`, so a decline can never re-order the list (G4).
      pick('requested', 'requested', byName),
    ].filter((s) => s.rows.length > 0),
    empty: rows.length === 0,
  }
}

/** The row's name: the username, then " · Display name" for friend and incoming rows that have one. */
export function rowName({ username, displayName, state }: Pick<Friend, 'username' | 'displayName' | 'state'>): string {
  const shown = state === 'friend' || state === 'incoming' ? displayName?.trim() : ''
  return shown ? `${username} · ${shown}` : username
}

/** What the Add a friend input holds after a send: empty on a status result, the raw typed text on any error (F2 spec 3.2). */
export function usernameAfterSend(typed: string, result: SendResult): string {
  return sendOutcomeMessage(result, '').kind === 'status' ? '' : typed
}

/** The status or alert for the Send request result; `username` is the normalised name. */
export function sendOutcomeMessage(result: SendResult, username: string): PageMessage {
  switch (result) {
    case 'sent':
      return status(`Request sent to ${username}.`)
    case 'accepted':
      return status(`You and ${username} are friends.`)
    case 'already_friends':
      return status(`You and ${username} are already friends.`)
    case 'already_requested':
      return status(`You already sent ${username} a request.`)
    case 'not_found':
      return alert('No member with that username. Check the spelling.')
    case 'self':
      return alert("That's your own username. Enter a friend's username.")
    case 'limit_reached':
      return alert("You've sent too many requests for now. Try again in an hour, or withdraw one you no longer need.")
    case 'unauthenticated':
      return alert(SIGNED_OUT)
    case 'invalid_username':
      return alert('Use 3 to 20 letters, numbers or underscores.')
    case 'empty':
      return alert('Enter a username.')
    case 'offline':
      return alert("You're offline, so the request wasn't sent. Try again when you're back online.")
    case 'request_invalid':
    case 'server_error':
      return alert("Couldn't send the request. Try again in a moment.")
  }
}

/** The status or alert after a row action; Withdraw reads the same whether the other person declined or not (G4). */
export function rowResultMessage(action: RowAction, result: RowResult, username: string): PageMessage {
  switch (result) {
    case 'ok':
      return status(
        {
          accept: `You and ${username} are friends.`,
          decline: `You declined ${username}'s request. Undo it under Declined.`,
          undo: `${username}'s request is back under Requests.`,
          remove: `You and ${username} are no longer friends.`,
          withdraw: `Request to ${username} withdrawn.`,
        }[action],
      )
    case 'invalid':
      return status(CHANGED)
    case 'unauthenticated':
      return alert(SIGNED_OUT)
    case 'offline':
      return alert(ROW_OFFLINE)
    case 'server_error':
      return alert(ROW_ERROR)
  }
}

/** The accessible name of the nav link: "Friends", plus ", n request(s)" when there are requests. */
export function requestCountName(count: number | null): string {
  if (count === null || !Number.isInteger(count) || count < 1) return 'Friends'
  return `Friends, ${count} ${count === 1 ? 'request' : 'requests'}`
}

/** Accessible name of a row button; starts with the visible label (WCAG 2.5.3). */
export function rowButtonName(button: RowButton, username: string): string {
  return {
    accept: `Accept ${username}`,
    decline: `Decline ${username}`,
    undo: `Undo decline for ${username}`,
    remove: `Remove ${username}`,
    removeConfirm: `Remove friend ${username}`,
    withdraw: `Withdraw request to ${username}`,
  }[button]
}

/** The inline confirm text of Remove. */
export function removeConfirmText(username: string): string {
  return `Remove ${username} as a friend? You can send a new request later. Boards you share don't change.`
}
