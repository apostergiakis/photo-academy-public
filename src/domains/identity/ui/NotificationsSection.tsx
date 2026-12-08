'use client'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { readInstallHelpDismissed, runInstallPrompt, writeInstallHelpDismissed } from '../domain/install-help'
import { installOutcome, stepsToggle, turnOffOutcome, turnOnOutcome, type FocusTarget as Focus, type Messages } from '../domain/notification-outcomes'
import { installPlatform, isIosDevice, type InstallPlatform } from '../domain/install-platform'
import {
  blockedHelp,
  NOTIFICATIONS_COPY as C,
  pushDeviceState,
  type NotificationPrefState,
} from '../domain/notification-settings'
import { createPushDevice, type TurnOffResult, type TurnOnResult } from '../domain/push-device'
import { deletePushSubscription, savePushSubscription } from '../server/push-subscription-actions'
import { NotificationsView } from './NotificationsView'

type Prefs = { status: 'loaded'; friends: boolean; board_invites: boolean; board_shots: boolean } | { status: 'error' }
type Props = {
  prefs: Prefs
  action: (prev: NotificationPrefState, formData: FormData) => Promise<NotificationPrefState>
  /** NEXT_PUBLIC_VAPID_PUBLIC_KEY: public by design; null when unset. Never rendered into the markup. */
  vapidPublicKey: string | null
}
type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const READY_TIMEOUT_MS = 5000
const NONE: Messages = { status: null, alert: null }

function isInstallEvent(event: Event): event is InstallEvent {
  return 'prompt' in event && typeof event.prompt === 'function' && 'userChoice' in event
}

type Env = { supported: boolean; platform: InstallPlatform; ios: boolean; standalone: boolean; dismissed: boolean }
let envCache: Env | null = null
/** What the browser is, read once on the client (the server render has none, so it shows Checking). */
function readEnv(): Env {
  if (envCache) return envCache
  const device = { userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints }
  const standalone = window.matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true)
  envCache = {
    supported: 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    platform: installPlatform({ ...device, standalone, hasInstallPrompt: false }),
    ios: isIosDevice(device),
    standalone,
    dismissed: readInstallHelpDismissed(() => localStorage),
  }
  return envCache
}
const subscribeNever = () => () => {}

/** The Notifications box in Me: this device's push state (client only) plus the per-account kind switches. It never asks for permission on mount. */
export function NotificationsSection({ prefs, action, vapidPublicKey }: Props) {
  const env = useSyncExternalStore(subscribeNever, readEnv, () => null)
  const [detected, setDetected] = useState<{ permission: NotificationPermission; subscribed: boolean } | null>(null)
  const [busy, setBusy] = useState<'on' | 'off' | null>(null)
  const [messages, setMessages] = useState<Messages>(NONE)
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null)
  const [dismissedNow, setDismissedNow] = useState(false)
  const [stepsShown, setStepsShown] = useState(false)
  const [focus, setFocus] = useState<{ target: Focus } | null>(null) // a fresh object each time, so the same target can be focused again

  const device = useMemo(
    () =>
      createPushDevice({
        isOnline: () => navigator.onLine,
        permission: () => Notification.permission,
        requestPermission: () => Notification.requestPermission(),
        // A page with no worker never resolves `ready`; do not sit in Checking forever.
        ready: () =>
          Promise.race([
            navigator.serviceWorker.ready,
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error('no worker')), READY_TIMEOUT_MS)),
          ]),
        vapidPublicKey,
        save: savePushSubscription,
        remove: (endpoint) => deletePushSubscription({ endpoint }),
      }),
    [vapidPublicKey],
  )

  // Detect on mount and when the learner returns from system settings. Detection never prompts or subscribes.
  const detectable = env !== null && env.supported && env.platform !== 'ios'
  useEffect(() => {
    if (!detectable) return
    let live = true
    const run = () => void device.detect().then((result) => live && setDetected(result))
    run()
    const onVisible = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [detectable, device])

  // Keep the install prompt for the Install app button; the browser's own mini-infobar is suppressed.
  useEffect(() => {
    const onPrompt = (event: Event) => {
      if (!isInstallEvent(event)) return
      event.preventDefault()
      setInstallEvent(event)
    }
    const onInstalled = () => {
      setInstallEvent(null)
      setMessages({ status: C.installing, alert: null })
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  // Focus moves of spec section 4, applied after the render that shows their target.
  useEffect(() => {
    if (!focus) return
    document.querySelector<HTMLElement>(`#notifications [data-focus="${focus.target}"]`)?.focus()
  }, [focus])

  const state = pushDeviceState({
    hydrated: env !== null && (!env.supported || env.platform === 'ios' || detected !== null),
    platform: env?.platform ?? 'unsupported',
    supported: env?.supported ?? false,
    permission: detected?.permission ?? 'default',
    subscribed: detected?.subscribed ?? false,
  })
  const dismissed = dismissedNow || (env?.dismissed ?? false)
  const platform = env && installPlatform({ userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints, standalone: env.standalone, hasInstallPrompt: installEvent !== null })

  const apply = (outcome: { message: Messages | null; focusTarget?: Focus | null }) => {
    if (outcome.message) setMessages(outcome.message)
    if (outcome.focusTarget) setFocus({ target: outcome.focusTarget })
  }
  const afterOn = (result: TurnOnResult) => {
    const outcome = turnOnOutcome(result)
    setBusy(null)
    if (outcome.state) setDetected(outcome.state)
    apply(outcome)
  }
  const afterOff = (result: TurnOffResult) => {
    const outcome = turnOffOutcome(result)
    setBusy(null)
    const { state } = outcome
    if (state) setDetected((d) => ({ permission: d?.permission ?? 'default', ...state }))
    apply(outcome)
  }

  return (
    <NotificationsView
      state={state}
      busy={busy}
      blockedHelp={blockedHelp({ ios: env?.ios ?? false })}
      iosStepsHidden={!stepsShown && dismissed}
      kinds={prefs.status === 'loaded' ? { friends: prefs.friends, board_invites: prefs.board_invites, board_shots: prefs.board_shots } : null}
      kindsAction={action}
      showInstall={platform === 'promptable' && !dismissed && installEvent !== null}
      status={messages.status}
      alert={messages.alert}
      // The click runs turnOn() directly: requestPermission() has to happen in the gesture's own turn (iOS).
      onTurnOn={() => {
        setBusy('on')
        setMessages(NONE)
        void device.turnOn().then(afterOn)
      }}
      onTurnOff={() => {
        setBusy('off')
        setMessages(NONE)
        void device.turnOff().then(afterOff)
      }}
      onToggleSteps={() => {
        const next = stepsToggle({ dismissed, stepsShown })
        if (next.persist) writeInstallHelpDismissed(() => localStorage)
        setDismissedNow(next.dismissed)
        setStepsShown(next.stepsShown)
        setFocus({ target: next.focusTarget })
      }}
      onInstall={() => {
        const event = installEvent
        if (!event) return
        setInstallEvent(null) // one use per event
        setFocus({ target: 'heading' })
        void runInstallPrompt(event).then((outcome) => apply(installOutcome(outcome)))
      }}
      onNotNow={() => {
        writeInstallHelpDismissed(() => localStorage)
        setDismissedNow(true)
        setFocus({ target: 'heading' })
      }}
    />
  )
}
