export type ShareDefaultState = { status: 'idle' } | { status: 'saved'; on: boolean } | { status: 'error' }

const SHARED_LINE = 'Shots you already posted stay as they are.' // J4: the setting is not retroactive

/** Spec E2 §5: every Me string for the share-by-default setting. */
export const SHARE_DEFAULT_COPY = {
  heading: 'Sharing',
  label: 'Share assignment shots by default',
  subtitleOff: `Off: new shots stay private until you share them. ${SHARED_LINE}`,
  subtitleOn: `On: Share to Everyone starts on when you post to an assignment. ${SHARED_LINE}`,
  subtitleUnknown: `Applies to new shots only. ${SHARED_LINE}`,
  saving: 'Saving…',
  savedOn: 'Saved. Sharing by default is on.',
  savedOff: 'Saved. Sharing by default is off.',
  saveError: "Couldn't save your sharing setting. Try again.",
  offline: "You're offline, so your sharing setting wasn't saved. Try again when you're connected.",
  loadError: "Couldn't load your sharing setting. Reload the page to try again.",
} as const

/** "true" is on, "false" is off; any other value (spelling, case, type, File) is null and never coerced. */
export function parseShareDefaultChoice(value: unknown): boolean | null {
  return value === 'true' ? true : value === 'false' ? false : null
}

/** The line under the switch; null (setting unknown) gets the neutral line. */
export function shareDefaultSubtitle(on: boolean | null): string {
  return on === null ? SHARE_DEFAULT_COPY.subtitleUnknown : on ? SHARE_DEFAULT_COPY.subtitleOn : SHARE_DEFAULT_COPY.subtitleOff
}

/** The status and alert lines; precedence: pending, offline, error, saved, load error. Never both at once. */
export function shareDefaultMessage(
  state: ShareDefaultState,
  { pending, offline, loadError }: { pending: boolean; offline: boolean; loadError: boolean },
): { status: string | null; alert: string | null } {
  const c = SHARE_DEFAULT_COPY
  if (pending) return { status: c.saving, alert: null }
  if (offline) return { status: null, alert: c.offline }
  if (state.status === 'error') return { status: null, alert: c.saveError }
  if (state.status === 'saved') return { status: state.on ? c.savedOn : c.savedOff, alert: null }
  return { status: null, alert: loadError ? c.loadError : null }
}
