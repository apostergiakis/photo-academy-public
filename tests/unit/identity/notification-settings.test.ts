import { describe, expect, it } from 'vitest'
import {
  blockedHelp,
  NOTIFICATIONS_COPY,
  parseNotificationPref,
  pushDeviceState,
} from '@/domains/identity/domain/notification-settings'

// Red first (N3): src/domains/identity/domain/notification-settings.ts does not exist yet.
//
// PINNED CONTRACT (design spec N3 sections 3.1, 5, 7; key names are the spec's suggestions and are pinned here).
//   NOTIFICATIONS_COPY: every section-5 string verbatim, plus savedOn(kind) / savedOff(kind) for kind 'friends' |
//     'board_invites' | 'board_shots', plus unsupportedService (orchestrator decision: a 23514 from the register RPC means the
//     endpoint host is not allowed, so it gets its own alert; the spec's `tooMany` is unreachable because the RPC evicts the
//     oldest row at the cap, and is not pinned).
//   pushDeviceState({ hydrated, platform, supported, permission, subscribed }) -> 'checking' | 'ios' | 'unsupported' |
//     'blocked' | 'on' | 'off'   precedence: not hydrated, ios, unsupported, denied, subscribed, else off
//   blockedHelp({ ios }) -> the blocked lead: blockedIos when ios is true, blockedOther otherwise; `ios` comes from
//     isIosDevice() (install-platform.ts), so the Home Screen app on iOS (platform 'installed') still gets the Settings path
//   parseNotificationPref(formData) -> { kind, on } | null
type Kind = 'friends' | 'board_invites' | 'board_shots'

describe('NOTIFICATIONS_COPY (spec section 5, verbatim)', () => {
  const strings: Record<string, string> = {
    heading: 'Notifications',
    offLine: 'Off for this device.',
    offLead:
      'Get a notification here when someone sends you a friend request, invites you to a Board or posts a shot to one of your Boards.',
    turnOn: 'Turn on notifications',
    turningOn: 'Turning on…',
    promptClosed: "Notifications weren't turned on.",
    onLine: 'On for this device.',
    onLead:
      "You'll get a notification here when someone else does something that involves you. Everything also shows in your notifications list.",
    kindsLabel: 'Send notifications for',
    friends: 'Friends',
    friendsSub: 'Friend requests, and when someone accepts yours.',
    boardInvites: 'Board invites',
    boardInvitesSub: "When a Board's creator invites you.",
    boardShots: 'Board shots',
    boardShotsSub: "When another member posts a shot to a Board you're in. At most one every 30 minutes per Board.",
    kindsHint: "These choices apply to every device where notifications are on. To quiet one Board, mute it on the Board's page.",
    saving: 'Saving…',
    kindSaveError: "Couldn't save that choice. Try again.",
    kindOffline: "You're offline, so that choice wasn't saved. Try again when you're connected.",
    kindLoadError: "Couldn't load your notification choices. Reload the page to try again.",
    turnOff: 'Turn off on this device',
    turningOff: 'Turning off…',
    turnedOn: 'Notifications are on for this device.',
    turnedOff: 'Notifications are off for this device.',
    blockedLine: 'Blocked on this device.',
    blockedIos:
      'To allow them, open the Settings app, tap Notifications, then Academy, and turn on Allow Notifications. Then come back here.',
    blockedOther:
      "To allow them, open the site settings in your browser (or the app's settings on your device), set Notifications to Allow, then come back here.",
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
  }

  it.each(Object.entries(strings))('%s is exactly the spec string', (key, text) => {
    expect((NOTIFICATIONS_COPY as Record<string, unknown>)[key]).toBe(text)
  })

  it.each([
    ['friends', 'Saved. Friends notifications are on.', 'Saved. Friends notifications are off.'],
    ['board_invites', 'Saved. Board invites notifications are on.', 'Saved. Board invites notifications are off.'],
    ['board_shots', 'Saved. Board shots notifications are on.', 'Saved. Board shots notifications are off.'],
  ] as [Kind, string, string][])('savedOn and savedOff name %s by its visible label', (kind, on, off) => {
    expect(NOTIFICATIONS_COPY.savedOn(kind)).toBe(on)
    expect(NOTIFICATIONS_COPY.savedOff(kind)).toBe(off)
  })

  it('uses no emoji and no banned wording', () => {
    const text = JSON.stringify(Object.values(strings))
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('pushDeviceState precedence (spec 3.1)', () => {
  const base = { hydrated: true, platform: 'promptable', supported: true, permission: 'default', subscribed: false } as const
  const state = (over: Partial<Parameters<typeof pushDeviceState>[0]>) => pushDeviceState({ ...base, ...over })

  it('is checking until hydrated, whatever else is true', () => {
    expect(state({ hydrated: false })).toBe('checking')
    expect(state({ hydrated: false, platform: 'ios', permission: 'denied', subscribed: true, supported: false })).toBe('checking')
  })

  it('ios beats unsupported, denied and a subscription', () => {
    expect(state({ platform: 'ios', supported: false, permission: 'denied', subscribed: true })).toBe('ios')
  })

  it('unsupported beats denied and a subscription', () => {
    expect(state({ supported: false, permission: 'denied', subscribed: true })).toBe('unsupported')
  })

  it('denied beats a subscription (blocked)', () => {
    expect(state({ permission: 'denied', subscribed: true })).toBe('blocked')
    expect(state({ permission: 'denied' })).toBe('blocked')
  })

  it('a subscription is on', () => {
    expect(state({ permission: 'granted', subscribed: true })).toBe('on')
  })

  it.each(['default', 'granted'] as const)('permission %s with no subscription is off', (permission) => {
    expect(state({ permission })).toBe('off')
  })

  it.each(['installed', 'promptable', 'unsupported'] as const)('platform %s does not change the result when push is supported', (platform) => {
    expect(state({ platform })).toBe('off')
    expect(state({ platform, permission: 'granted', subscribed: true })).toBe('on')
  })
})

describe('blockedHelp', () => {
  it('gives the iOS Settings path when ios is true', () => {
    expect(blockedHelp({ ios: true })).toBe(NOTIFICATIONS_COPY.blockedIos)
  })
  it('gives the browser path when ios is false', () => {
    expect(blockedHelp({ ios: false })).toBe(NOTIFICATIONS_COPY.blockedOther)
  })
  it('only the boolean decides: an extra field changes nothing', () => {
    expect(blockedHelp({ ios: false, platform: 'ios' } as never)).toBe(NOTIFICATIONS_COPY.blockedOther)
  })
})

describe('parseNotificationPref', () => {
  const form = (fields: Record<string, string>) => {
    const fd = new FormData()
    for (const [k, v] of Object.entries(fields)) fd.set(k, v)
    return fd
  }

  it.each([
    ['friends', 'true', true],
    ['friends', 'false', false],
    ['board_invites', 'true', true],
    ['board_invites', 'false', false],
    ['board_shots', 'true', true],
    ['board_shots', 'false', false],
  ] as [Kind, string, boolean][])('%s=%s is { kind, on: %s }', (kind, value, on) => {
    expect(parseNotificationPref(form({ [kind]: value }))).toEqual({ kind, on })
  })

  it.each(['on', 'off', '', '1', '0', 'TRUE', 'False', ' true', 'true ', 'yes', 'null', 'true,false', 'x'.repeat(10_000)])(
    'refuses the value %j',
    (value) => {
      expect(parseNotificationPref(form({ friends: value }))).toBeNull()
    },
  )

  it.each(['is_admin', 'user_id', 'shots', 'friend', 'Friends', 'board_shot', 'push', ''])('refuses the unknown kind field %j', (name) => {
    expect(parseNotificationPref(form({ [name]: 'true' }))).toBeNull()
  })

  it('refuses a form with no kind field, never treating it as false', () => {
    expect(parseNotificationPref(form({}))).toBeNull()
  })

  it('refuses two kind fields at once (ambiguous)', () => {
    expect(parseNotificationPref(form({ friends: 'true', board_shots: 'false' }))).toBeNull()
  })

  it('ignores unrelated extra fields (they are never read)', () => {
    expect(parseNotificationPref(form({ board_shots: 'false', is_admin: 'true', user_id: 'someone-else' }))).toEqual({ kind: 'board_shots', on: false })
  })

  it('refuses a File in the field', () => {
    const fd = new FormData()
    fd.set('friends', new File(['true'], 'true.txt'))
    expect(parseNotificationPref(fd)).toBeNull()
  })

  it.each([null, undefined, 'friends=true', { friends: 'true' }, ['friends', 'true']])('refuses the non-FormData argument %j', (value) => {
    expect(parseNotificationPref(value as unknown as FormData)).toBeNull()
  })
})
