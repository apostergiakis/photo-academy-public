type Sub = { endpoint: string; toJSON(): unknown; unsubscribe(): Promise<boolean> }
type Saved = { ok: true } | { ok: false; error: string }

/** Every browser and server call the device flow makes, injected so the flow is testable without a DOM. */
export type PushDeviceDeps = {
  isOnline(): boolean
  permission(): NotificationPermission
  requestPermission(): Promise<NotificationPermission>
  ready(): Promise<{
    pushManager: {
      getSubscription(): Promise<Sub | null>
      subscribe(options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array<ArrayBuffer> }): Promise<Sub>
    }
  }>
  /** NEXT_PUBLIC_VAPID_PUBLIC_KEY, base64url; null when unset. */
  vapidPublicKey: string | null
  save(json: unknown): Promise<Saved>
  remove(endpoint: string): Promise<Saved>
}

export type TurnOnResult =
  | { status: 'on' }
  | { status: 'closed' }
  | { status: 'blocked' }
  | { status: 'offline' }
  | { status: 'error'; reason: 'not_ready' | 'unsupported' | 'failed' }
export type TurnOffResult = { status: 'off' | 'offline' | 'error' }

/** Decodes unpadded base64url to bytes; null for anything else (padding, standard base64, other characters, empty). */
export function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text) || text.length % 4 === 1) return null
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

const FAILED = { status: 'error', reason: 'failed' } as const

/**
 * The device opt-in flow of design spec N3: detect never prompts or subscribes; turnOn asks permission straight from the
 * caller's click (iOS needs the gesture), subscribes, then saves, and undoes the subscription if the save fails so the
 * device and the server agree; turnOff deletes the server row first. Logs carry no endpoint, key or message.
 */
export function createPushDevice(deps: PushDeviceDeps) {
  let resaved = false // only the first detect() repairs the row; visibilitychange re-checks must not write
  async function cleanup(sub: Sub): Promise<void> {
    try {
      await sub.unsubscribe()
    } catch {
      console.error('push cleanup unsubscribe failed')
    }
  }

  async function subscribeAndSave(key: Uint8Array<ArrayBuffer>): Promise<TurnOnResult> {
    let sub: Sub
    try {
      sub = await (await deps.ready()).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    } catch {
      console.error('push subscribe failed')
      return FAILED
    }
    let saved: Saved
    try {
      saved = await deps.save(sub.toJSON())
    } catch {
      await cleanup(sub)
      return { status: 'offline' }
    }
    if (saved.ok) return { status: 'on' }
    await cleanup(sub)
    return saved.error === 'unsupported' ? { status: 'error', reason: 'unsupported' } : FAILED
  }

  return {
    /** The permission and whether this device holds a subscription; re-saves an existing one on the first call only, silently, to repair a dropped row. */
    async detect(): Promise<{ permission: NotificationPermission; subscribed: boolean }> {
      const permission = deps.permission()
      let sub: Sub | null
      try {
        sub = await (await deps.ready()).pushManager.getSubscription()
      } catch {
        return { permission, subscribed: false }
      }
      if (sub && permission !== 'denied' && !resaved) {
        resaved = true
        try {
          await deps.save(sub.toJSON())
        } catch {
          // silent: the next visit tries again
        }
      }
      return { permission, subscribed: sub !== null }
    },

    /** Not async on purpose: requestPermission() must run in the click's own turn, before any await. */
    turnOn(): Promise<TurnOnResult> {
      if (!deps.isOnline()) return Promise.resolve({ status: 'offline' })
      const key = deps.vapidPublicKey ? base64UrlToBytes(deps.vapidPublicKey) : null
      if (!key) return Promise.resolve({ status: 'error', reason: 'not_ready' })
      const permission = deps.permission()
      if (permission === 'denied') return Promise.resolve({ status: 'blocked' })
      if (permission === 'granted') return subscribeAndSave(key)
      let asked: Promise<NotificationPermission>
      try {
        asked = deps.requestPermission()
      } catch {
        return Promise.resolve(FAILED)
      }
      return asked.then(
        (result): TurnOnResult | Promise<TurnOnResult> => (result === 'denied' ? { status: 'blocked' } : result === 'default' ? { status: 'closed' } : subscribeAndSave(key)),
        () => FAILED,
      )
    },

    async turnOff(): Promise<TurnOffResult> {
      if (!deps.isOnline()) return { status: 'offline' }
      let sub: Sub | null
      try {
        sub = await (await deps.ready()).pushManager.getSubscription()
      } catch {
        return { status: 'error' }
      }
      if (!sub) return { status: 'off' }
      let removed: Saved
      try {
        removed = await deps.remove(sub.endpoint)
      } catch {
        return { status: 'offline' }
      }
      if (!removed.ok) return { status: 'error' }
      try {
        await sub.unsubscribe()
      } catch {
        console.error('push unsubscribe failed') // no row means no pushes, so the device still reads as off
      }
      return { status: 'off' }
    },
  }
}
