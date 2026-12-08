export const FRIEND_REQUEST_OUTCOMES = ['sent', 'not_found', 'self', 'already_friends', 'already_requested', 'accepted'] as const
/** What `send_friend_request` reports for a well-formed username. */
export type FriendRequestOutcome = (typeof FRIEND_REQUEST_OUTCOMES)[number]

export const FRIEND_STATES = ['friend', 'incoming', 'requested', 'declined'] as const
/** `friend` accepted; `incoming` pending to me; `requested` I asked (pending or declined); `declined` I declined. */
export type FriendState = (typeof FRIEND_STATES)[number]

/** One row of the caller's Friends list. `displayName` is null unless the state is `friend` or `incoming`. */
export type Friend = { username: string; displayName: string | null; state: FriendState; since: string }

export type FriendError = 'invalid_username' | 'unauthenticated' | 'limit_reached' | 'request_invalid' | 'server_error'

/** Blueprint 261017c section 3: status strings for the Friends page. */
export const FRIENDS_COPY = {
  sent: (u: string) => `Request sent to ${u}`,
  not_found: 'No member with that username. Check the spelling.',
  self: "That's your own username.",
  already_friends: (u: string) => `You and ${u} are already friends`,
  already_requested: (u: string) => `You already sent ${u} a request`,
  accepted: (u: string) => `You and ${u} are friends`,
} as const

/** The status line for a send-request outcome. */
export function friendOutcomeMessage(outcome: FriendRequestOutcome, username: string): string {
  const copy = FRIENDS_COPY[outcome]
  return typeof copy === 'string' ? copy : copy(username)
}

/** Narrows the RPC's text result to a FriendRequestOutcome; null for anything else. */
export function parseFriendOutcome(value: unknown): FriendRequestOutcome | null {
  return FRIEND_REQUEST_OUTCOMES.find((o) => o === value) ?? null
}

/** Narrows an RPC state string to a FriendState; null for anything else. */
export function parseFriendState(value: unknown): FriendState | null {
  return FRIEND_STATES.find((s) => s === value) ?? null
}
