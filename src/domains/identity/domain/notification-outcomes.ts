import { NOTIFICATIONS_COPY as C } from './notification-settings'
import type { TurnOffResult, TurnOnResult } from './push-device'

export type FocusTarget = 'friends' | 'turn-on' | 'heading' | 'steps-toggle'
export type Messages = { status: string | null; alert: string | null }
const NONE: Messages = { status: null, alert: null }

/** What a turnOn() result changes: the detected device state (null leaves it), the live-region text and the focus move (spec section 4). */
export function turnOnOutcome(result: TurnOnResult): {
  state: { permission: NotificationPermission; subscribed: boolean } | null
  message: Messages
  focusTarget: FocusTarget | null
} {
  switch (result.status) {
    case 'on':
      return { state: { permission: 'granted', subscribed: true }, message: { status: C.turnedOn, alert: null }, focusTarget: 'friends' }
    case 'closed':
      return { state: { permission: 'default', subscribed: false }, message: { status: C.promptClosed, alert: null }, focusTarget: null }
    case 'blocked':
      return { state: { permission: 'denied', subscribed: false }, message: NONE, focusTarget: 'heading' }
    case 'offline':
      return { state: null, message: { status: null, alert: C.offline }, focusTarget: null }
    case 'error': {
      const alert = result.reason === 'not_ready' ? C.notReady : result.reason === 'unsupported' ? C.unsupportedService : C.onError
      return { state: null, message: { status: null, alert }, focusTarget: null }
    }
  }
}

/** What a turnOff() result changes; a failure never reports the device as off. */
export function turnOffOutcome(result: TurnOffResult): { state: { subscribed: false } | null; message: Messages; focusTarget: FocusTarget | null } {
  if (result.status === 'off') return { state: { subscribed: false }, message: { status: C.turnedOff, alert: null }, focusTarget: 'turn-on' }
  return { state: null, message: { status: null, alert: result.status === 'offline' ? C.offline : C.offError }, focusTarget: null }
}

/** The iOS guide's Hide steps / Show steps: hidden exactly when dismissed and not shown; only a Hide persists the dismissal. */
export function stepsToggle({ dismissed, stepsShown }: { dismissed: boolean; stepsShown: boolean }): {
  dismissed: boolean
  stepsShown: boolean
  persist: boolean
  focusTarget: 'steps-toggle'
} {
  const hidden = dismissed && !stepsShown
  return hidden
    ? { dismissed: true, stepsShown: true, persist: false, focusTarget: 'steps-toggle' }
    : { dismissed: true, stepsShown: false, persist: true, focusTarget: 'steps-toggle' }
}

/** The announcement after the browser's install dialog; an error has nothing to say. */
export function installOutcome(outcome: 'accepted' | 'dismissed' | 'error'): { message: Messages | null } {
  if (outcome === 'accepted') return { message: { status: C.installing, alert: null } }
  if (outcome === 'dismissed') return { message: { status: C.installDeclined, alert: null } }
  return { message: null }
}
