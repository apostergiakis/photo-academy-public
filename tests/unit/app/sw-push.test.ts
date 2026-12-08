import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N3): public/sw.js has no push or notificationclick handler yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.4, design spec N3 sections 5.1 and 9, ADR 0041; payload from notificationPayload:
// { title, body, url }). The worker is loaded as a classic script in a vm context with a fake `self`; nothing reaches a network.
//   push: always shows exactly one notification (iOS and Chrome require userVisibleOnly pushes to show one), inside
//     event.waitUntil: self.registration.showNotification(title, { body, icon: '/icons/icon-192.png', data: { url } }).
//     A body that is missing, not JSON or lacks fields falls back to title "Photo Academy" and url "/notifications". A url that
//     is not a same-origin path (does not start with a single "/") falls back to "/notifications" as well.
//     setAppBadge: when navigator.setAppBadge exists it is called (inside waitUntil); when absent nothing throws.
//   notificationclick: closes the notification, clears the app badge when navigator.clearAppBadge exists (absence or rejection
//     is harmless, CR-M2); if an open window client is already at the target URL it is focused, otherwise
//     clients.openWindow(<target>) is called; all inside event.waitUntil. The target is notification.data.url, with the same
//     "/notifications" fallback.
//   Unchanged: install, activate, message and fetch listeners and the offline-v2 cache prefix.
const SOURCE = readFileSync(new URL('../../../public/sw.js', import.meta.url), 'utf8')
const ORIGIN = 'https://academy.example.test'

type Listener = (event: Record<string, unknown>) => unknown
type Client = { url: string; focus: ReturnType<typeof vi.fn> }
const h = {
  listeners: new Map<string, Listener>(),
  showNotification: vi.fn(),
  setAppBadge: vi.fn(),
  clearAppBadge: vi.fn(),
  matchAll: vi.fn(),
  openWindow: vi.fn(),
  clients: [] as Client[],
  cacheMatch: vi.fn(),
  fetchMock: vi.fn(),
}

function load(opts: { badge?: boolean } = {}) {
  h.listeners = new Map()
  const navigator = opts.badge === false ? {} : { setAppBadge: h.setAppBadge, clearAppBadge: h.clearAppBadge }
  const self = {
    addEventListener: (type: string, fn: Listener) => void h.listeners.set(type, fn),
    location: { origin: ORIGIN },
    registration: { showNotification: h.showNotification, navigationPreload: { enable: vi.fn(async () => {}) } },
    clients: { matchAll: h.matchAll, openWindow: h.openWindow, claim: vi.fn(async () => {}) },
    navigator,
  }
  runInNewContext(SOURCE, {
    self,
    navigator,
    caches: { match: h.cacheMatch, open: vi.fn(), keys: vi.fn(async () => []), delete: vi.fn() },
    fetch: h.fetchMock,
    Request,
    Response,
    URL,
    Promise,
    Date,
    JSON,
    Set,
    Number,
    console,
  })
}

/** Fires an event and returns what it handed to waitUntil, awaited. */
async function fire(type: string, event: Record<string, unknown>) {
  const listener = h.listeners.get(type)
  if (!listener) throw new Error(`no ${type} listener registered`)
  const waits: Promise<unknown>[] = []
  await listener({ ...event, waitUntil: (p: Promise<unknown>) => void waits.push(Promise.resolve(p)) })
  await Promise.all(waits)
  return waits.length
}
const pushEvent = (payload: unknown) => ({
  data: payload === undefined ? null : { json: () => (typeof payload === 'string' ? JSON.parse(payload) : payload), text: () => String(payload) },
})
const shown = () => h.showNotification.mock.calls.map(([title, options]) => ({ title: title as string, options: options as { body?: string; icon?: string; data?: { url?: string } } }))

beforeEach(() => {
  h.showNotification.mockReset().mockResolvedValue(undefined)
  h.setAppBadge.mockReset().mockResolvedValue(undefined)
  h.clearAppBadge.mockReset().mockResolvedValue(undefined)
  h.openWindow.mockReset().mockResolvedValue(null)
  h.clients = []
  h.matchAll.mockReset().mockImplementation(async () => h.clients)
  h.cacheMatch.mockReset()
  h.fetchMock.mockReset()
  load()
})

describe('sw.js push', () => {
  const payload = { title: 'Photo Academy', body: 'Apo sent you a friend request', url: '/notifications/open/5b0f0d54-8a53-4a53-9d0a-1f6f0c7f2a11' }

  it('shows the notification from the payload JSON: title, body, icon and data.url', async () => {
    expect(await fire('push', pushEvent(payload))).toBeGreaterThan(0) // waitUntil was used
    expect(shown()).toEqual([
      { title: 'Photo Academy', options: expect.objectContaining({ body: payload.body, icon: '/icons/icon-192.png', data: expect.objectContaining({ url: payload.url }) }) },
    ])
  })

  it('shows exactly one notification per push', async () => {
    await fire('push', pushEvent(payload))
    expect(h.showNotification).toHaveBeenCalledTimes(1)
  })

  it('calls setAppBadge when the browser has it', async () => {
    await fire('push', pushEvent(payload))
    expect(h.setAppBadge).toHaveBeenCalled()
  })

  it('does not fail when setAppBadge is absent (most desktop browsers)', async () => {
    load({ badge: false })
    await expect(fire('push', pushEvent(payload))).resolves.toBeGreaterThan(0)
    expect(h.showNotification).toHaveBeenCalledTimes(1)
  })

  it('a rejecting setAppBadge does not stop the notification', async () => {
    h.setAppBadge.mockRejectedValue(new Error('not allowed'))
    await expect(fire('push', pushEvent(payload))).resolves.toBeGreaterThan(0)
    expect(h.showNotification).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['no data', undefined],
    ['text that is not JSON', 'not json at all'],
    ['an empty object', {}],
    ['a JSON null', 'null'],
    ['a JSON string', '"hello"'],
    ['a JSON array', '[1,2]'],
  ])('still shows one notification (title Photo Academy, url /notifications) for %s', async (_n, body) => {
    await fire('push', pushEvent(body))
    expect(h.showNotification).toHaveBeenCalledTimes(1)
    const [n] = shown()
    expect(n?.title).toBe('Photo Academy')
    expect(n?.options.data?.url).toBe('/notifications')
  })

  it.each([
    ['an absolute URL', 'https://evil.example.test/x'],
    ['a scheme-relative URL', '//evil.example.test/x'],
    ['a javascript URL', 'javascript:alert(1)'],
    ['a relative path', 'notifications/open/1'],
    ['a backslash trick', '/\\evil.example.test'],
    ['a number', 5],
    ['an empty string', ''],
  ])('falls back to /notifications for %s as the url', async (_n, url) => {
    await fire('push', pushEvent({ ...payload, url }))
    expect(shown()[0]?.options.data?.url).toBe('/notifications')
  })

  it('never puts a non-string title or body into the notification', async () => {
    await fire('push', pushEvent({ title: { x: 1 }, body: ['y'], url: payload.url }))
    const [n] = shown()
    expect(typeof n?.title).toBe('string')
    expect(n?.options.body === undefined || typeof n.options.body === 'string').toBe(true)
  })
})

describe('sw.js notificationclick', () => {
  const click = (url: unknown) => {
    const notification = { close: vi.fn(), data: url === undefined ? undefined : { url } }
    return { notification }
  }
  const target = '/notifications/open/abc'

  it('closes the notification and opens a window at the target when no client is there', async () => {
    const e = click(target)
    expect(await fire('notificationclick', e)).toBeGreaterThan(0)
    expect(e.notification.close).toHaveBeenCalledTimes(1)
    expect(h.openWindow).toHaveBeenCalledTimes(1)
    expect(new URL(String(h.openWindow.mock.calls[0]?.[0]), ORIGIN).href).toBe(ORIGIN + target)
  })

  it('looks at window clients, including ones the worker does not control yet', async () => {
    await fire('notificationclick', click(target))
    expect(h.matchAll).toHaveBeenCalledWith(expect.objectContaining({ type: 'window', includeUncontrolled: true }))
  })

  it('focuses an open client that is already at the target URL instead of opening another', async () => {
    const other: Client = { url: `${ORIGIN}/friends`, focus: vi.fn(async () => undefined) }
    const there: Client = { url: ORIGIN + target, focus: vi.fn(async () => undefined) }
    h.clients = [other, there]
    await fire('notificationclick', click(target))
    expect(there.focus).toHaveBeenCalledTimes(1)
    expect(other.focus).not.toHaveBeenCalled()
    expect(h.openWindow).not.toHaveBeenCalled()
  })

  it('opens a window when the only open clients are at other URLs', async () => {
    const other: Client = { url: `${ORIGIN}/friends`, focus: vi.fn(async () => undefined) }
    h.clients = [other]
    await fire('notificationclick', click(target))
    expect(h.openWindow).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['missing data', undefined],
    ['an absolute URL', 'https://evil.example.test/x'],
    ['a scheme-relative URL', '//evil.example.test/x'],
    ['a javascript URL', 'javascript:alert(1)'],
    ['a non-string url', 5],
  ])('opens /notifications for %s', async (_n, url) => {
    await fire('notificationclick', click(url))
    expect(new URL(String(h.openWindow.mock.calls[0]?.[0]), ORIGIN).href).toBe(`${ORIGIN}/notifications`)
  })

  it('clears the app badge when the browser has it (the badge counted unseen pushes)', async () => {
    await fire('notificationclick', click(target))
    expect(h.clearAppBadge).toHaveBeenCalledTimes(1)
  })

  it('does not fail when clearAppBadge is absent, and still opens the window', async () => {
    load({ badge: false })
    await expect(fire('notificationclick', click(target))).resolves.toBeGreaterThan(0)
    expect(h.openWindow).toHaveBeenCalledTimes(1)
  })

  it('a rejecting clearAppBadge does not stop the window from opening or the notification from closing', async () => {
    h.clearAppBadge.mockRejectedValue(new Error('not allowed'))
    const e = click(target)
    await expect(fire('notificationclick', e)).resolves.toBeGreaterThan(0)
    expect(e.notification.close).toHaveBeenCalledTimes(1)
    expect(h.openWindow).toHaveBeenCalledTimes(1)
  })

  it('a clearAppBadge that throws synchronously does not stop the window either', async () => {
    h.clearAppBadge.mockImplementation(() => {
      throw new Error('boom')
    })
    await expect(fire('notificationclick', click(target))).resolves.toBeGreaterThan(0)
    expect(h.openWindow).toHaveBeenCalledTimes(1)
  })

  it('a rejecting matchAll still closes the notification and does not throw', async () => {
    h.matchAll.mockRejectedValue(new Error('boom'))
    const e = click(target)
    await expect(fire('notificationclick', e)).resolves.toBeGreaterThanOrEqual(0)
    expect(e.notification.close).toHaveBeenCalledTimes(1)
  })
})

describe('sw.js offline behaviour is unchanged (characterisation, passes today)', () => {
  it('still registers install, activate, message and fetch listeners', () => {
    for (const type of ['install', 'activate', 'message', 'fetch']) expect(h.listeners.has(type), type).toBe(true)
  })

  it('keeps the offline-v2 cache prefix', () => {
    expect(SOURCE).toContain("const PREFIX = 'offline-v2'")
  })

  it('a navigation that fails offline is answered from the cached /offline page', async () => {
    const cached = new Response('offline page')
    h.cacheMatch.mockResolvedValue(cached)
    h.fetchMock.mockRejectedValue(new TypeError('offline'))
    let answered: Promise<Response> | undefined
    h.listeners.get('fetch')?.({
      request: { mode: 'navigate', url: `${ORIGIN}/learn`, method: 'GET' },
      preloadResponse: undefined,
      respondWith: (p: Promise<Response>) => void (answered = p),
    })
    expect(await answered).toBe(cached)
  })

  it('does not intercept a cross-origin or non-static request', () => {
    const respondWith = vi.fn()
    h.listeners.get('fetch')?.({ request: { mode: 'cors', url: 'https://other.example.test/_next/static/x.js', method: 'GET' }, respondWith })
    h.listeners.get('fetch')?.({ request: { mode: 'cors', url: `${ORIGIN}/api/shots`, method: 'GET' }, respondWith })
    expect(respondWith).not.toHaveBeenCalled()
  })
})
