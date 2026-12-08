// Web Push (ADR 0041, N3): `push` always shows one notification and `notificationclick` opens its page. The payload
// ({ title, body, url }) is untrusted input: only a same-origin path survives as the target.
//
// Offline fallback (4.6) and the offline spinner (S7). Nothing personal is ever stored: the worker keeps the /offline
// page, fetched without cookies, and the static scripts and styles that page needs to run (content-hashed, the same
// for everyone). Never cached: app HTML, API answers, RSC payloads, anything else.
//
// Cache names are `offline-v2` or `offline-v2-<time>` (a refresh builds a new one, then deletes the old, so a failed
// refresh leaves the old copy). Bump the prefix when this file's caching rules change; activate deletes every cache that
// does not start with it.
const PREFIX = 'offline-v2'
const OFFLINE_URL = '/offline'
// The page's script, style and font URLs, in the HTML tags and in the flight payload (which omits the /_next/ prefix).
// A `?dpl=` deployment query stays part of the URL: it is what the page asks for.
const STATIC_URL = /(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'\\\s)]+/g
const REFRESH_EVERY_MS = 10 * 60_000

/**
 * Fetches /offline cookie-less and stores it with the static files it points at, in the cache named `name`. With
 * `strict`, every static file must cache or this throws (a refresh then keeps the old copy whole); without it a
 * missing file is skipped, so a first install still gets the page.
 */
async function populate(name, strict) {
  // credentials: 'omit' keeps any session, theme or other personal value out of the cached copy.
  const res = await fetch(new Request(OFFLINE_URL, { credentials: 'omit', cache: 'reload' }))
  if (!res.ok) throw new Error('offline page answered ' + res.status)
  const html = await res.clone().text()
  // The page text is untrusted input to this worker: keep only same-origin /_next/static/ URLs, never a '..' path.
  const urls = new Set()
  for (const match of html.match(STATIC_URL) ?? []) {
    let url
    try {
      url = new URL(match.startsWith('/_next/') ? match : '/_next/' + match, self.location.origin)
    } catch {
      continue
    }
    if (url.origin === self.location.origin && url.pathname.startsWith('/_next/static/') && !url.pathname.includes('..')) urls.add(url.href)
  }
  const cache = await caches.open(name)
  await cache.put(OFFLINE_URL, res)
  const add = (u) =>
    fetch(new Request(u, { credentials: 'omit' })).then((r) => {
      if (!r.ok) throw new Error('static file answered ' + r.status)
      return cache.put(u, r)
    })
  const results = await Promise.allSettled([...urls].map(add))
  if (strict && results.some((r) => r.status === 'rejected')) throw new Error('a static file did not cache')
}

/** True when the cached /offline answer is under REFRESH_EVERY_MS old by its Date header; survives worker restarts. */
async function freshEnough() {
  const cached = await caches.match(OFFLINE_URL)
  const at = Date.parse(cached?.headers.get('date') ?? '')
  // A Date in the future (a skewed clock) would never expire, so it does not count as fresh.
  return Number.isFinite(at) && at <= Date.now() && Date.now() - at < REFRESH_EVERY_MS
}

let refreshing = null
/** Concurrent callers share one run, so two tabs opening at once do not build two caches. */
function refresh() {
  refreshing ??= run().finally(() => (refreshing = null))
  return refreshing
}

/** Rebuilds the offline copy under a new name, then drops the old ones. Any failure keeps what is already cached. */
async function run() {
  if (await freshEnough()) return
  const name = PREFIX + '-' + Date.now()
  try {
    await populate(name, true)
  } catch {
    await caches.delete(name)
    return
  }
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== name) await caches.delete(key)
}

self.addEventListener('install', (event) => {
  event.waitUntil(populate(PREFIX, false))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(PREFIX)).map((key) => caches.delete(key))))
      // Preload lets the browser start the navigation request while the worker boots (weak signal on phones).
      .then(() => self.registration.navigationPreload?.enable())
      .then(() => self.clients.claim()),
  )
})

// SwRegister sends this when the app opens online, so the cached page and scripts follow the latest deploy.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'pa-refresh-offline') event.waitUntil(refresh())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.mode === 'navigate') {
    // Network first; the response is never stored. Offline, the cached page answers at the requested URL.
    event.respondWith(
      Promise.resolve(event.preloadResponse)
        .then((preloaded) => preloaded || fetch(request))
        .catch(() => caches.match(OFFLINE_URL).then((cached) => cached || Response.error())),
    )
    return
  }
  const url = new URL(request.url)
  // Only files stored above can match, by exact URL; anything else under /_next/static/ goes to the network as usual.
  if (request.method === 'GET' && url.origin === self.location.origin && url.pathname.startsWith('/_next/static/')) {
    event.respondWith(caches.match(request.url).then((hit) => hit || fetch(request)))
  }
})

const NOTIFICATIONS_URL = '/notifications'
/** The url when it is a same-origin path ("/x", not "//host", not "/\\host", no whitespace); else the notifications list. */
function safePath(url) {
  return typeof url === 'string' && /^\/(?![/\\])\S*$/.test(url) ? url : NOTIFICATIONS_URL
}

self.addEventListener('push', (event) => {
  let data = null
  try {
    data = event.data ? event.data.json() : null
  } catch {
    // not JSON: fall back below
  }
  const fields = data !== null && typeof data === 'object' && !Array.isArray(data) ? data : {}
  const options = { icon: '/icons/icon-192.png', data: { url: safePath(fields.url) } }
  if (typeof fields.body === 'string') options.body = fields.body
  // A push must show something (userVisibleOnly), so a bad payload still shows the default.
  const title = typeof fields.title === 'string' && fields.title ? fields.title : 'Photo Academy'
  const badge = typeof self.navigator?.setAppBadge === 'function' ? Promise.resolve(self.navigator.setAppBadge()).catch(() => {}) : undefined
  event.waitUntil(Promise.all([self.registration.showNotification(title, options), badge]))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = safePath(event.notification.data?.url)
  const absolute = new URL(target, self.location.origin).href
  // The badge counted unseen pushes; opening the app clears it. Absence, a rejection or a throw is harmless.
  let cleared
  try {
    cleared = typeof self.navigator?.clearAppBadge === 'function' ? Promise.resolve(self.navigator.clearAppBadge()).catch(() => {}) : undefined
  } catch {
    // ignore
  }
  event.waitUntil(
    Promise.all([
      cleared,
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((windows) => {
          const open = windows.find((client) => client.url === absolute)
          return open ? open.focus() : self.clients.openWindow(target)
        })
        .catch(() => self.clients.openWindow(target))
        .catch(() => {}),
    ]),
  )
})
