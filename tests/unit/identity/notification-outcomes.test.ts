import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NOTIFICATIONS_COPY as C } from '@/domains/identity/domain/notification-settings'
import { installOutcome, stepsToggle, turnOffOutcome, turnOnOutcome } from '@/domains/identity/domain/notification-outcomes'

// Red first (N3 round 1, CR-M1): src/domains/identity/domain/notification-outcomes.ts and
// src/domains/identity/server/fail-soft-prefs.ts do not exist yet.
//
// PINNED CONTRACT. The section's result-to-state mapping moves out of NotificationsSection into pure functions, so each branch
// is unit-tested without a DOM. Pure TypeScript (domain/ has no next/react imports); the strings come from NOTIFICATIONS_COPY.
//   src/domains/identity/domain/notification-outcomes.ts
//     turnOnOutcome(result: TurnOnResult)  -> { state, message, focusTarget }
//     turnOffOutcome(result: TurnOffResult) -> { state, message, focusTarget }
//       state        what to apply to the detected device state, or null to leave it as it is:
//                    { permission: NotificationPermission; subscribed: boolean } for turn on;
//                    { subscribed: false } for a successful turn off (the permission is untouched)
//       message      { status: string | null; alert: string | null }; at most one of the two holds text
//       focusTarget  'friends' | 'turn-on' | 'heading' | 'steps-toggle' | null   (spec section 4 focus moves)
//     stepsToggle({ dismissed, stepsShown }) -> { dismissed, stepsShown, persist, focusTarget: 'steps-toggle' }
//       the iOS guide's Hide steps / Show steps; the guide is hidden exactly when dismissed && !stepsShown; `persist` says
//       whether to write the dismissal key (a Hide writes, a Show does not)
//     installOutcome('accepted' | 'dismissed' | 'error') -> { message }   message is null when there is nothing to announce
//   src/domains/identity/server/fail-soft-prefs.ts  (imports unstable_rethrow from 'next/navigation', so it is not domain/)
//     failSoftPrefs(promise) -> the resolved value, or { status: 'error' } when it rejects; a Next control-flow error
//     (redirect, notFound, dynamic bailout) is handed to unstable_rethrow(error) first and so escapes.
//     The page imports it from '@/domains/identity/server/fail-soft-prefs' only if the identity index exports it; the
//     implementer decides the export (src/app may import only from the index, ADR 0014).
const h = vi.hoisted(() => ({ rethrow: vi.fn() }))
vi.mock('next/navigation', () => ({ unstable_rethrow: h.rethrow }))
const NONE = { status: null, alert: null }

describe('turnOnOutcome', () => {
  it.each([
    [
      { status: 'on' },
      { state: { permission: 'granted', subscribed: true }, message: { status: C.turnedOn, alert: null }, focusTarget: 'friends' },
    ],
    [
      { status: 'closed' },
      { state: { permission: 'default', subscribed: false }, message: { status: C.promptClosed, alert: null }, focusTarget: null },
    ],
    [
      { status: 'blocked' },
      { state: { permission: 'denied', subscribed: false }, message: NONE, focusTarget: 'heading' },
    ],
    [{ status: 'offline' }, { state: null, message: { status: null, alert: C.offline }, focusTarget: null }],
    [{ status: 'error', reason: 'not_ready' }, { state: null, message: { status: null, alert: C.notReady }, focusTarget: null }],
    [
      { status: 'error', reason: 'unsupported' },
      { state: null, message: { status: null, alert: C.unsupportedService }, focusTarget: null },
    ],
    [{ status: 'error', reason: 'failed' }, { state: null, message: { status: null, alert: C.onError }, focusTarget: null }],
  ] as const)('maps %j', (result, expected) => {
    expect(turnOnOutcome(result as never)).toEqual(expected)
  })

  it('a push-service refusal says so, not "too many devices" or the generic error', () => {
    const { message } = turnOnOutcome({ status: 'error', reason: 'unsupported' })
    expect(message.alert).toBe("This browser's push service isn't supported.")
  })

  it('every variant holds text in at most one of status and alert', () => {
    for (const result of [{ status: 'on' }, { status: 'closed' }, { status: 'blocked' }, { status: 'offline' }, { status: 'error', reason: 'failed' }] as const) {
      const { message } = turnOnOutcome(result as never)
      expect(message.status !== null && message.alert !== null).toBe(false)
    }
  })

  it('only a successful turn on claims the device is subscribed', () => {
    for (const result of [{ status: 'closed' }, { status: 'blocked' }, { status: 'offline' }, { status: 'error', reason: 'failed' }] as const) {
      expect(turnOnOutcome(result as never).state?.subscribed ?? false).toBe(false)
    }
  })
})

describe('turnOffOutcome', () => {
  it.each([
    [{ status: 'off' }, { state: { subscribed: false }, message: { status: C.turnedOff, alert: null }, focusTarget: 'turn-on' }],
    [{ status: 'offline' }, { state: null, message: { status: null, alert: C.offline }, focusTarget: null }],
    [{ status: 'error' }, { state: null, message: { status: null, alert: C.offError }, focusTarget: null }],
  ] as const)('maps %j', (result, expected) => {
    expect(turnOffOutcome(result as never)).toEqual(expected)
  })

  it('a failed turn off keeps the device on: it never reports subscribed false', () => {
    expect(turnOffOutcome({ status: 'error' }).state).toBeNull()
    expect(turnOffOutcome({ status: 'offline' }).state).toBeNull()
  })

  it('a successful turn off does not touch the permission', () => {
    expect(Object.keys(turnOffOutcome({ status: 'off' }).state ?? {})).toEqual(['subscribed'])
  })
})

describe('stepsToggle (iOS guide)', () => {
  it('Hide steps from the open guide hides it and persists the dismissal', () => {
    expect(stepsToggle({ dismissed: false, stepsShown: false })).toEqual({ dismissed: true, stepsShown: false, persist: true, focusTarget: 'steps-toggle' })
  })

  it('Show steps from the hidden guide shows it for this visit and does not persist', () => {
    expect(stepsToggle({ dismissed: true, stepsShown: false })).toEqual({ dismissed: true, stepsShown: true, persist: false, focusTarget: 'steps-toggle' })
  })

  it('Hide steps after Show steps hides it again and persists', () => {
    expect(stepsToggle({ dismissed: true, stepsShown: true })).toEqual({ dismissed: true, stepsShown: false, persist: true, focusTarget: 'steps-toggle' })
  })

  it('cycles hide, show, hide, and the guide is hidden exactly when dismissed and not shown', () => {
    const hidden = (s: { dismissed: boolean; stepsShown: boolean }) => s.dismissed && !s.stepsShown
    let s = { dismissed: false, stepsShown: false }
    expect(hidden(s)).toBe(false)
    const seen: boolean[] = []
    for (let i = 0; i < 4; i++) {
      const { dismissed, stepsShown } = stepsToggle(s)
      s = { dismissed, stepsShown }
      seen.push(hidden(s))
    }
    expect(seen).toEqual([true, false, true, false])
  })

  it('focus always lands on the toggle that replaces the pressed button', () => {
    for (const s of [{ dismissed: false, stepsShown: false }, { dismissed: true, stepsShown: false }, { dismissed: true, stepsShown: true }]) {
      expect(stepsToggle(s).focusTarget).toBe('steps-toggle')
    }
  })
})

describe('installOutcome', () => {
  it('accepted announces the install', () => {
    expect(installOutcome('accepted')).toEqual({ message: { status: C.installing, alert: null } })
  })
  it('dismissed announces that nothing was installed', () => {
    expect(installOutcome('dismissed')).toEqual({ message: { status: C.installDeclined, alert: null } })
  })
  it('an error announces nothing (the one-use prompt is gone and the help has already left)', () => {
    expect(installOutcome('error')).toEqual({ message: null })
  })
})

describe('failSoftPrefs', () => {
  beforeEach(() => {
    h.rethrow.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('passes a resolved value through untouched and never calls unstable_rethrow', async () => {
    const { failSoftPrefs } = await import('@/domains/identity/server/fail-soft-prefs')
    const loaded = { status: 'loaded', friends: true, board_invites: false, board_shots: true }
    expect(await failSoftPrefs(Promise.resolve(loaded))).toBe(loaded)
    expect(h.rethrow).not.toHaveBeenCalled()
  })

  it('turns a rejection into { status: "error" } after offering the error to unstable_rethrow', async () => {
    const { failSoftPrefs } = await import('@/domains/identity/server/fail-soft-prefs')
    const boom = new Error('secret-db-text')
    expect(await failSoftPrefs(Promise.reject(boom))).toEqual({ status: 'error' })
    expect(h.rethrow).toHaveBeenCalledTimes(1)
    expect(h.rethrow).toHaveBeenCalledWith(boom)
  })

  it('lets a Next control-flow error escape: when unstable_rethrow throws, so does failSoftPrefs, with the same error', async () => {
    const { failSoftPrefs } = await import('@/domains/identity/server/fail-soft-prefs')
    const redirect = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/login;307;' })
    h.rethrow.mockImplementation((e: unknown) => {
      throw e
    })
    await expect(failSoftPrefs(Promise.reject(redirect))).rejects.toBe(redirect)
  })

  it('also fails soft for a non-Error rejection', async () => {
    const { failSoftPrefs } = await import('@/domains/identity/server/fail-soft-prefs')
    expect(await failSoftPrefs(Promise.reject('plain string'))).toEqual({ status: 'error' })
    expect(h.rethrow).toHaveBeenCalledWith('plain string')
  })

  it('never logs the error message (it can carry row data)', async () => {
    const { failSoftPrefs } = await import('@/domains/identity/server/fail-soft-prefs')
    await failSoftPrefs(Promise.reject(new Error('secret-db-text')))
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})
