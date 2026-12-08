import type { InstallPlatform } from './install-platform'

export type NotificationKindKey = 'friends' | 'board_invites' | 'board_shots'
export type NotificationPrefState = { status: 'idle' } | { status: 'saved'; kind: NotificationKindKey; on: boolean } | { status: 'error' }
export type PushDeviceState = 'checking' | 'ios' | 'unsupported' | 'blocked' | 'on' | 'off'

const KIND_LABEL: Record<NotificationKindKey, string> = { friends: 'Friends', board_invites: 'Board invites', board_shots: 'Board shots' }

/** Design spec N3 section 5: every string of the Notifications box in Me. */
export const NOTIFICATIONS_COPY = {
  heading: 'Notifications',
  offLine: 'Off for this device.',
  offLead: 'Get a notification here when someone sends you a friend request, invites you to a Board or posts a shot to one of your Boards.',
  turnOn: 'Turn on notifications',
  turningOn: 'Turning on…',
  promptClosed: "Notifications weren't turned on.",
  onLine: 'On for this device.',
  onLead: "You'll get a notification here when someone else does something that involves you. Everything also shows in your notifications list.",
  kindsLabel: 'Send notifications for',
  friends: KIND_LABEL.friends,
  friendsSub: 'Friend requests, and when someone accepts yours.',
  boardInvites: KIND_LABEL.board_invites,
  boardInvitesSub: "When a Board's creator invites you.",
  boardShots: KIND_LABEL.board_shots,
  boardShotsSub: "When another member posts a shot to a Board you're in. At most one every 30 minutes per Board.",
  kindsHint: "These choices apply to every device where notifications are on. To quiet one Board, mute it on the Board's page.",
  saving: 'Saving…',
  savedOn: (kind: NotificationKindKey) => `Saved. ${KIND_LABEL[kind]} notifications are on.`,
  savedOff: (kind: NotificationKindKey) => `Saved. ${KIND_LABEL[kind]} notifications are off.`,
  kindSaveError: "Couldn't save that choice. Try again.",
  kindOffline: "You're offline, so that choice wasn't saved. Try again when you're connected.",
  kindLoadError: "Couldn't load your notification choices. Reload the page to try again.",
  turnOff: 'Turn off on this device',
  turningOff: 'Turning off…',
  turnedOn: 'Notifications are on for this device.',
  turnedOff: 'Notifications are off for this device.',
  blockedLine: 'Blocked on this device.',
  blockedIos: 'To allow them, open the Settings app, tap Notifications, then Academy, and turn on Allow Notifications. Then come back here.',
  blockedOther: "To allow them, open the site settings in your browser (or the app's settings on your device), set Notifications to Allow, then come back here.",
  unsupportedLine: "This browser can't show notifications.",
  unsupportedLead: 'Friend requests, Board invites and new shots still show in your notifications list.',
  seeList: 'See your notifications',
  iosLine: 'Add Photo Academy to your Home Screen to get notifications',
  iosLead: 'On iPhone and iPad, notifications only work in the app you open from the Home Screen.',
  iosStep1: "Tap Share in Safari. It's in the bar at the bottom on iPhone and at the top on iPad.",
  iosStep2: 'Scroll down, tap Add to Home Screen, then tap Add.',
  iosAfter: 'Then open Academy from your Home Screen and turn on notifications here.',
  hideSteps: 'Hide steps',
  showSteps: 'Show steps',
  iosHiddenLine: 'Notifications on iPhone and iPad need the Home Screen app.',
  installLine: 'Install Photo Academy to open it from your home screen like an app.',
  installApp: 'Install app',
  notNow: 'Not now',
  installing: 'Installing. Open Photo Academy from your home screen or app list.',
  installDeclined: "Not installed. You can install it later from your browser's menu.",
  offline: "You're offline, so notifications weren't changed. Try again when you're connected.",
  onError: "Couldn't turn on notifications. Try again.",
  offError: "Couldn't turn off notifications on this device. Try again.",
  notReady: "Notifications aren't available yet. Try again later.",
  unsupportedService: "This browser's push service isn't supported.",
} as const

/** The device block state; precedence: not hydrated, iOS browser tab, no push support, denied, subscribed, else off. */
export function pushDeviceState(input: {
  hydrated: boolean
  platform: InstallPlatform
  supported: boolean
  permission: NotificationPermission
  subscribed: boolean
}): PushDeviceState {
  if (!input.hydrated) return 'checking'
  if (input.platform === 'ios') return 'ios'
  if (!input.supported) return 'unsupported'
  if (input.permission === 'denied') return 'blocked'
  return input.subscribed ? 'on' : 'off'
}

/** How to re-enable notifications once blocked: the Settings app on iOS devices, the browser's site settings elsewhere. */
export function blockedHelp({ ios }: { ios: boolean }): string {
  return ios ? NOTIFICATIONS_COPY.blockedIos : NOTIFICATIONS_COPY.blockedOther
}

const KINDS: readonly NotificationKindKey[] = ['friends', 'board_invites', 'board_shots']

/** Exactly one of the three kind fields with "true" or "false"; anything else (unknown, missing, two kinds, a File, not FormData) is null. */
export function parseNotificationPref(formData: unknown): { kind: NotificationKindKey; on: boolean } | null {
  if (!(formData instanceof FormData)) return null
  const present = KINDS.filter((k) => formData.has(k))
  const kind = present[0]
  if (present.length !== 1 || !kind) return null
  const value = formData.get(kind)
  return value === 'true' ? { kind, on: true } : value === 'false' ? { kind, on: false } : null
}

/** The kinds status and alert lines; precedence: pending, offline, error, saved, load error. Never both at once. */
export function notificationKindsMessage(
  state: NotificationPrefState,
  { pending, offline, loadError }: { pending: boolean; offline: boolean; loadError: boolean },
): { status: string | null; alert: string | null } {
  const c = NOTIFICATIONS_COPY
  if (pending) return { status: c.saving, alert: null }
  if (offline) return { status: null, alert: c.kindOffline }
  if (state.status === 'error') return { status: null, alert: c.kindSaveError }
  if (state.status === 'saved') return { status: state.on ? c.savedOn(state.kind) : c.savedOff(state.kind), alert: null }
  return { status: null, alert: loadError ? c.kindLoadError : null }
}
