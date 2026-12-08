/** One Reaction prompt from content/reactions/prompts.md. `key` is also the DB `prompt_key` (checked there). */
export type ReactionPrompt = { key: string; label: string }

/** What `toggleReaction` answers; the UI switches on `status`, never on text. `on`/`off` are the new pressed state. */
export type ReactionState = { status: 'idle' | 'on' | 'off' | 'invalid' | 'unauthenticated' | 'gone' | 'error' }

/** Every E5 UI string (design spec section 5). Nothing here counts or names anyone. */
export const REACTION_COPY = {
  heading: 'Leave feedback',
  help: 'Only the photographer sees this, never with your name.',
  ownerHeading: 'Feedback on this shot',
  ownerPrivacy: 'Only you see feedback. Names are never shown.',
  ownerError: "Couldn't load feedback on this shot.",
  retry: 'Try again',
  marker: 'Feedback',
  markerName: '. Has feedback',
  notAvailable: "This shot isn't on Everyone any more.",
  backToEveryone: 'Back to Everyone',
  invalid: "Couldn't save that. Reload and try again.",
  signedOut: "You're signed out. Sign in and try again.",
  signIn: 'Sign in',
  serverError: "Couldn't save your feedback. Try again.",
  offline: "You're offline. Try again when you're back online.",
} as const

/** The chip message for an action outcome (`offline` is client-only: never sent); null when there is nothing to say. Depends on the status alone, never on server text. */
export function reactionMessage(state: ReactionState | { status: 'offline' }): { text: string; link: 'signIn' | 'backToEveryone' | null } | null {
  const c = REACTION_COPY
  switch (state.status) {
    case 'gone':
      return { text: c.notAvailable, link: 'backToEveryone' }
    case 'invalid':
      return { text: c.invalid, link: null }
    case 'unauthenticated':
      return { text: c.signedOut, link: 'signIn' }
    case 'error':
      return { text: c.serverError, link: null }
    case 'offline':
      return { text: c.offline, link: null }
    default:
      return null
  }
}
