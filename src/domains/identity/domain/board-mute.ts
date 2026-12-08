export type BoardMuteState = { status: 'idle' } | { status: 'saved'; muted: boolean } | { status: 'error' }

/** Design spec N4 section 5: the strings of the Board's Mute notifications row. */
export const BOARD_MUTE_COPY = {
  muteLabel: 'Mute notifications',
  muteOffSub: 'You get a notification when another member posts a shot here.',
  muteOnSub: 'Muted. New shots here still show in your notifications list.',
  muteUnknownSub: 'Stops notifications for new shots on this Board.',
  saving: 'Saving…',
  muted: 'Saved. This Board is muted.',
  unmuted: "Saved. You'll get notifications for this Board.",
  muteError: "Couldn't save your mute setting. Try again.",
  muteOffline: "You're offline, so your mute setting wasn't saved. Try again when you're connected.",
  muteLoadError: "Couldn't load your mute setting. Reload the page to try again.",
} as const

/** The subtitle under the switch; null (setting unknown) gets the neutral line. */
export function boardMuteSubtitle(muted: boolean | null): string {
  return muted === null ? BOARD_MUTE_COPY.muteUnknownSub : muted ? BOARD_MUTE_COPY.muteOnSub : BOARD_MUTE_COPY.muteOffSub
}

/** The status and alert lines; precedence: pending, offline, error, saved, load error. Never both at once. */
export function boardMuteMessage(
  state: BoardMuteState,
  { pending, offline, loadError }: { pending: boolean; offline: boolean; loadError: boolean },
): { status: string | null; alert: string | null } {
  const c = BOARD_MUTE_COPY
  if (pending) return { status: c.saving, alert: null }
  if (offline) return { status: null, alert: c.muteOffline }
  if (state.status === 'error') return { status: null, alert: c.muteError }
  if (state.status === 'saved') return { status: state.muted ? c.muted : c.unmuted, alert: null }
  return { status: null, alert: loadError ? c.muteLoadError : null }
}
