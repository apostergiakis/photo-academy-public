// PWA files (4.6) are public because browsers fetch the manifest, service worker and icons without cookies, and
// the service worker caches /offline with `credentials: 'omit'`; a redirect to /login would break install and offline.
// Icons are listed one by one, not as a `/icons/` prefix, so nothing else under that path is public. A new icon file
// in public/icons/ must be added here too.
// The keep-alive cron (4.7) is public because Vercel calls it without a session cookie; the route checks its own
// bearer secret.
// The marketing page (public/about.html) is for people without an account yet; it is static and holds no user data.
const PUBLIC_PATHS = new Set([
  '/login',
  '/auth/logout',
  '/manifest.webmanifest',
  '/sw.js',
  '/offline',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/api/cron/keepalive',
  '/about.html',
])

/** True for the few paths a logged-out visitor may open; exact match only, so `/login/x` stays protected. */
export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname)
}
