import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPushDevice, base64UrlToBytes, type PushDeviceDeps } from '@/domains/identity/domain/push-device'
import { INSTALL_HELP_KEY, readInstallHelpDismissed, runInstallPrompt, writeInstallHelpDismissed } from '@/domains/identity/domain/install-help'

// Red first (N3): neither module exists yet.
//
// WHY THIS SEAM (reported to the coordinator): the repo has no DOM test environment (vitest runs .test.ts in node; no
// jsdom, happy-dom or testing-library; component tests use react-dom/server, see friends-page.test.ts). The click flows of
// design spec N3 section 4 therefore cannot be driven through React here. They are pinned on a framework-free controller
// with every browser API injected, which NotificationsSection calls from its handlers. Adding jsdom would be a new
// dependency and needs the owner.
//
// PINNED CONTRACT
//   src/domains/identity/domain/push-device.ts (pure TypeScript, no react/next/window)
//     createPushDevice(deps: PushDeviceDeps) -> { detect(), turnOn(), turnOff() }
//     PushDeviceDeps = {
//       isOnline(): boolean
//       permission(): NotificationPermission
//       requestPermission(): Promise<NotificationPermission>
//       ready(): Promise<{ pushManager: { getSubscription(): Promise<Sub | null>; subscribe(o): Promise<Sub> } }>
//       vapidPublicKey: string | null              base64url, 65 bytes; null when NEXT_PUBLIC_VAPID_PUBLIC_KEY is unset
//       save(json: unknown): Promise<{ ok: true } | { ok: false; error: string }>     savePushSubscription
//       remove(endpoint: string): Promise<{ ok: true } | { ok: false; error: string }> deletePushSubscription
//     }                                          Sub = { endpoint: string; toJSON(): unknown; unsubscribe(): Promise<boolean> }
//     detect()  -> { permission, subscribed }; never prompts and never subscribes; with an existing subscription it re-saves it
//                  once (spec 3.1), silently
//     turnOn()  -> { status: 'on' } | { status: 'closed' } | { status: 'blocked' } | { status: 'offline' }
//                  | { status: 'error'; reason: 'not_ready' | 'unsupported' | 'failed' }
//     turnOff() -> { status: 'off' } | { status: 'offline' } | { status: 'error' }
//     base64UrlToBytes(key) -> Uint8Array | null
//   src/domains/identity/domain/install-help.ts
//     INSTALL_HELP_KEY = 'pa-install-help-dismissed'
//     readInstallHelpDismissed(getStorage) / writeInstallHelpDismissed(getStorage): `getStorage` is `() => Pick<Storage,
//       'getItem' | 'setItem'>` so a throwing localStorage getter is covered; neither ever throws
//     runInstallPrompt(event) -> 'accepted' | 'dismissed' | 'error': calls event.prompt() once, awaits userChoice
const KEY_BYTES = Uint8Array.from({ length: 65 }, (_, i) => (i * 7 + 3) % 256)
const toB64Url = (b: Uint8Array) => Buffer.from(b).toString('base64url')
const VAPID = toB64Url(KEY_BYTES) // 87 characters
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/fixture-endpoint-not-real'
const JSON_SUB = { endpoint: ENDPOINT, expirationTime: null, keys: { p256dh: 'p256dh-fixture-not-real', auth: 'auth-fixture-not-real' } }

type Result = { ok: true } | { ok: false; error: string }
const h = {
  order: [] as string[],
  online: true,
  permission: 'default' as NotificationPermission,
  requestResult: 'granted' as NotificationPermission,
  existing: null as null | ReturnType<typeof makeSub>,
  subscribeError: null as null | Error,
  readyError: null as null | Error,
  saveResult: { ok: true } as Result,
  saveThrows: false,
  removeResult: { ok: true } as Result,
  removeThrows: false,
  unsubscribeThrows: false,
  created: null as null | ReturnType<typeof makeSub>,
  vapid: VAPID as string | null,
}
function makeSub() {
  return {
    endpoint: ENDPOINT,
    toJSON: () => JSON_SUB,
    unsubscribe: vi.fn(async () => {
      h.order.push('unsubscribe')
      if (h.unsubscribeThrows) throw new Error(`unsubscribe failed ${ENDPOINT}`)
      return true
    }),
  }
}
const subscribe = vi.fn()
const getSubscription = vi.fn()
const requestPermission = vi.fn()
const save = vi.fn()
const remove = vi.fn()

function deps(): PushDeviceDeps {
  return {
    isOnline: () => h.online,
    permission: () => h.permission,
    requestPermission,
    ready: async () => {
      if (h.readyError) throw h.readyError
      return { pushManager: { getSubscription, subscribe } }
    },
    vapidPublicKey: h.vapid,
    save,
    remove,
  } as PushDeviceDeps
}
const device = () => createPushDevice(deps())

beforeEach(() => {
  Object.assign(h, {
    order: [], online: true, permission: 'default', requestResult: 'granted', existing: null, subscribeError: null, readyError: null,
    saveResult: { ok: true }, saveThrows: false, removeResult: { ok: true }, removeThrows: false, unsubscribeThrows: false, created: null, vapid: VAPID,
  })
  requestPermission.mockReset().mockImplementation(async () => {
    h.order.push('requestPermission')
    h.permission = h.requestResult
    return h.requestResult
  })
  getSubscription.mockReset().mockImplementation(async () => h.existing)
  subscribe.mockReset().mockImplementation(async () => {
    h.order.push('subscribe')
    if (h.subscribeError) throw h.subscribeError
    h.created = makeSub()
    return h.created
  })
  save.mockReset().mockImplementation(async () => {
    h.order.push('save')
    if (h.saveThrows) throw new TypeError('Failed to fetch')
    return h.saveResult
  })
  remove.mockReset().mockImplementation(async () => {
    h.order.push('remove')
    if (h.removeThrows) throw new TypeError('Failed to fetch')
    return h.removeResult
  })
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('detect (no prompt on mount)', () => {
  it('reports the permission and no subscription, and never prompts, subscribes or saves', async () => {
    h.permission = 'granted'
    expect(await device().detect()).toEqual({ permission: 'granted', subscribed: false })
    expect(requestPermission).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it.each(['default', 'denied'] as const)('does not prompt at permission %s', async (permission) => {
    h.permission = permission
    await device().detect()
    expect(requestPermission).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('with an existing subscription reports subscribed and re-saves it once, never subscribing again', async () => {
    h.permission = 'granted'
    h.existing = makeSub()
    expect(await device().detect()).toEqual({ permission: 'granted', subscribed: true })
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith(JSON_SUB)
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('a failed or rejected re-save is silent: still subscribed, nothing thrown, nothing logged with the endpoint', async () => {
    h.permission = 'granted'
    h.existing = makeSub()
    h.saveResult = { ok: false, error: 'server_error' }
    expect(await device().detect()).toEqual({ permission: 'granted', subscribed: true })
    h.saveThrows = true
    await expect(device().detect()).resolves.toEqual({ permission: 'granted', subscribed: true })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(ENDPOINT)
  })

  it('does not re-save while the permission is denied (blocked wins; nothing to repair)', async () => {
    h.permission = 'denied'
    h.existing = makeSub()
    await device().detect()
    expect(save).not.toHaveBeenCalled()
  })

  it('a worker that is not ready yields not subscribed rather than throwing', async () => {
    h.readyError = new Error('no worker')
    await expect(device().detect()).resolves.toEqual({ permission: 'default', subscribed: false })
  })
})

describe('detect re-saves only once per controller (CR-L)', () => {
  beforeEach(() => {
    h.permission = 'granted'
    h.existing = makeSub()
  })

  it('the first detect() re-saves; later detect() calls (visibilitychange) do not, and still report subscribed', async () => {
    const d = device()
    await d.detect()
    expect(save).toHaveBeenCalledTimes(1)
    expect(await d.detect()).toEqual({ permission: 'granted', subscribed: true })
    expect(await d.detect()).toEqual({ permission: 'granted', subscribed: true })
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('a failed first re-save is not retried by a later detect()', async () => {
    h.saveResult = { ok: false, error: 'server_error' }
    const d = device()
    await d.detect()
    await d.detect()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('a new controller (a new page load) re-saves again', async () => {
    await device().detect()
    await device().detect()
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('later detect() calls still pick up a permission change (Blocked back to Off)', async () => {
    const d = device()
    h.permission = 'denied'
    expect((await d.detect()).permission).toBe('denied')
    h.permission = 'default'
    h.existing = null
    expect(await d.detect()).toEqual({ permission: 'default', subscribed: false })
  })
})

describe('turnOn', () => {
  it('prompts synchronously from the call (no await first, iOS needs the gesture), then subscribes with userVisibleOnly and the key as bytes, then saves', async () => {
    const pending = device().turnOn()
    expect(requestPermission).toHaveBeenCalledTimes(1) // before any microtask ran
    expect(await pending).toEqual({ status: 'on' })
    expect(h.order).toEqual(['requestPermission', 'subscribe', 'save'])
    const options = subscribe.mock.calls[0]?.[0] as { userVisibleOnly: boolean; applicationServerKey: unknown }
    expect(options.userVisibleOnly).toBe(true)
    expect(options.applicationServerKey).toBeInstanceOf(Uint8Array)
    expect(Array.from(options.applicationServerKey as Uint8Array)).toEqual(Array.from(KEY_BYTES))
    expect(save).toHaveBeenCalledWith(JSON_SUB)
    expect(h.created?.unsubscribe).not.toHaveBeenCalled()
  })

  it('with permission already granted skips the prompt and goes straight to subscribe', async () => {
    h.permission = 'granted'
    expect(await device().turnOn()).toEqual({ status: 'on' })
    expect(requestPermission).not.toHaveBeenCalled()
    expect(h.order).toEqual(['subscribe', 'save'])
  })

  it('the learner choosing Don\'t Allow is blocked: nothing subscribed or saved', async () => {
    h.requestResult = 'denied'
    expect(await device().turnOn()).toEqual({ status: 'blocked' })
    expect(subscribe).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('a closed prompt (still default) is closed: back to off, nothing subscribed or saved', async () => {
    h.requestResult = 'default'
    expect(await device().turnOn()).toEqual({ status: 'closed' })
    expect(subscribe).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('permission already denied is blocked and does not even ask again', async () => {
    h.permission = 'denied'
    expect(await device().turnOn()).toEqual({ status: 'blocked' })
    expect(requestPermission).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('offline at the tap changes nothing: no prompt, no subscribe, no save', async () => {
    h.online = false
    expect(await device().turnOn()).toEqual({ status: 'offline' })
    expect(requestPermission).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it.each([null, ''])('a missing public key (%j) is not_ready and does not prompt', async (vapid) => {
    h.vapid = vapid
    expect(await device().turnOn()).toEqual({ status: 'error', reason: 'not_ready' })
    expect(requestPermission).not.toHaveBeenCalled()
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('a public key that is not base64url is not_ready and does not prompt', async () => {
    h.vapid = 'not base64url!!'
    expect(await device().turnOn()).toEqual({ status: 'error', reason: 'not_ready' })
    expect(requestPermission).not.toHaveBeenCalled()
  })

  it('subscribe rejecting is a failed error, saves nothing and logs no endpoint', async () => {
    h.subscribeError = new Error(`push service said no for ${ENDPOINT}`)
    expect(await device().turnOn()).toEqual({ status: 'error', reason: 'failed' })
    expect(save).not.toHaveBeenCalled()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(ENDPOINT)
  })

  it('a worker that is not ready is a failed error', async () => {
    h.readyError = new Error('no worker')
    expect(await device().turnOn()).toEqual({ status: 'error', reason: 'failed' })
  })

  it('a save that answers unsupported (the host is not allowed) unsubscribes the new subscription and reports unsupported', async () => {
    h.saveResult = { ok: false, error: 'unsupported' }
    expect(await device().turnOn()).toEqual({ status: 'error', reason: 'unsupported' })
    expect(h.created?.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it.each(['server_error', 'unauthenticated', 'invalid'])('a save that answers %s unsubscribes the new subscription and reports failed', async (error) => {
    h.saveResult = { ok: false, error }
    expect(await device().turnOn()).toEqual({ status: 'error', reason: 'failed' })
    expect(h.created?.unsubscribe).toHaveBeenCalledTimes(1)
    expect(h.order).toEqual(['requestPermission', 'subscribe', 'save', 'unsubscribe'])
  })

  it('a save that rejects (network) unsubscribes the new subscription and reports offline', async () => {
    h.saveThrows = true
    expect(await device().turnOn()).toEqual({ status: 'offline' })
    expect(h.created?.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('a failing cleanup unsubscribe never throws out of turnOn', async () => {
    h.saveResult = { ok: false, error: 'server_error' }
    h.unsubscribeThrows = true
    await expect(device().turnOn()).resolves.toEqual({ status: 'error', reason: 'failed' })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(ENDPOINT)
  })
})

describe('turnOff', () => {
  beforeEach(() => {
    h.permission = 'granted'
    h.existing = makeSub()
  })

  it('deletes the server row by endpoint first, then unsubscribes the device', async () => {
    expect(await device().turnOff()).toEqual({ status: 'off' })
    expect(remove).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledWith(ENDPOINT)
    expect(h.existing?.unsubscribe).toHaveBeenCalledTimes(1)
    expect(h.order).toEqual(['remove', 'unsubscribe'])
  })

  it('a failed delete keeps On: the error is reported and the device is not unsubscribed', async () => {
    h.removeResult = { ok: false, error: 'server_error' }
    expect(await device().turnOff()).toEqual({ status: 'error' })
    expect(h.existing?.unsubscribe).not.toHaveBeenCalled()
  })

  it('a delete that rejects (network) is offline and the device stays subscribed', async () => {
    h.removeThrows = true
    expect(await device().turnOff()).toEqual({ status: 'offline' })
    expect(h.existing?.unsubscribe).not.toHaveBeenCalled()
  })

  it('a failed local unsubscribe after a good delete still reports off (no row means no pushes)', async () => {
    h.unsubscribeThrows = true
    await expect(device().turnOff()).resolves.toEqual({ status: 'off' })
  })

  it('offline at the tap changes nothing', async () => {
    h.online = false
    expect(await device().turnOff()).toEqual({ status: 'offline' })
    expect(remove).not.toHaveBeenCalled()
    expect(h.existing?.unsubscribe).not.toHaveBeenCalled()
  })

  it('with no subscription on the device there is nothing to delete and the result is off', async () => {
    h.existing = null
    expect(await device().turnOff()).toEqual({ status: 'off' })
    expect(remove).not.toHaveBeenCalled()
  })
})

describe('base64UrlToBytes', () => {
  it('decodes unpadded base64url, including - and _', () => {
    const bytes = Uint8Array.from([251, 255, 190, 0, 1, 2, 3])
    const text = toB64Url(bytes)
    expect(text).toMatch(/[-_]/)
    expect(Array.from(base64UrlToBytes(text) ?? [])).toEqual(Array.from(bytes))
  })
  it('decodes the 87-character VAPID public key to 65 bytes', () => {
    expect(base64UrlToBytes(VAPID)?.length).toBe(65)
  })
  it.each(['', 'a b', 'ab+/', 'ab==', 'é', '<script>'])('returns null for %j', (text) => {
    expect(base64UrlToBytes(text)).toBeNull()
  })
})

describe('install help', () => {
  const store = (initial: Record<string, string> = {}) => {
    const data = { ...initial }
    return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) }
  }

  it('uses the key pa-install-help-dismissed with the value "1"', () => {
    expect(INSTALL_HELP_KEY).toBe('pa-install-help-dismissed')
    const s = store()
    writeInstallHelpDismissed(() => s)
    expect(s.data).toEqual({ 'pa-install-help-dismissed': '1' })
  })

  it('reads dismissed only for exactly "1"', () => {
    expect(readInstallHelpDismissed(() => store({ [INSTALL_HELP_KEY]: '1' }))).toBe(true)
    for (const v of ['0', 'true', '', 'yes', '11']) expect(readInstallHelpDismissed(() => store({ [INSTALL_HELP_KEY]: v }))).toBe(false)
    expect(readInstallHelpDismissed(() => store())).toBe(false)
  })

  it('a throwing storage (getter, getItem or setItem) never throws: read says not dismissed, write is a no-op', () => {
    const getter = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    const getItemThrows = () => ({ getItem: () => { throw new Error('x') }, setItem: () => {} })
    const setItemThrows = () => ({ getItem: () => null, setItem: () => { throw new DOMException('full', 'QuotaExceededError') } })
    expect(readInstallHelpDismissed(getter)).toBe(false)
    expect(readInstallHelpDismissed(getItemThrows)).toBe(false)
    expect(() => writeInstallHelpDismissed(getter)).not.toThrow()
    expect(() => writeInstallHelpDismissed(setItemThrows)).not.toThrow()
  })

  it.each(['accepted', 'dismissed'] as const)('runInstallPrompt calls prompt() once and returns the %s outcome', async (outcome) => {
    const prompt = vi.fn(async () => {})
    expect(await runInstallPrompt({ prompt, userChoice: Promise.resolve({ outcome }) })).toBe(outcome)
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  it('runInstallPrompt returns error when prompt() throws, and when userChoice rejects, without throwing', async () => {
    expect(await runInstallPrompt({ prompt: async () => { throw new Error('already used') }, userChoice: Promise.resolve({ outcome: 'accepted' as const }) })).toBe('error')
    expect(await runInstallPrompt({ prompt: async () => {}, userChoice: Promise.reject(new Error('gone')) })).toBe('error')
  })
})
