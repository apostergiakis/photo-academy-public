import { describe, expect, it } from 'vitest'
import { isPublicPath } from '@/domains/identity'

describe('isPublicPath', () => {
  it.each(['/login', '/auth/logout'])('treats %s as a public login path', (p) => {
    expect(isPublicPath(p)).toBe(true)
  })

  // 4.6: browsers fetch these without cookies, so the proxy must not redirect them to /login
  it.each([
    '/manifest.webmanifest', '/sw.js', '/offline',
    '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png',
  ])('treats %s as a public PWA path', (p) => {
    expect(isPublicPath(p)).toBe(true)
  })

  // 4.7: Vercel Cron sends no cookies; the route authorises itself with CRON_SECRET
  it('treats /api/cron/keepalive as a public cron path', () => {
    expect(isPublicPath('/api/cron/keepalive')).toBe(true)
  })

  // The static marketing page is for people without an account, so it must not redirect to /login
  it('treats /about.html as a public marketing page', () => {
    expect(isPublicPath('/about.html')).toBe(true)
  })

  it.each(['/about', '/about.html/x', '/about.htm', '/ABOUT.HTML'])('treats %s as protected (marketing page is an exact match only)', (p) => {
    expect(isPublicPath(p)).toBe(false)
  })

  it.each([
    '/api/cron/keepalive/x', '/api/cron/keepalive/', '/api/cron', '/api/cron/', '/api/cron/other', '/api/cron/keepalivex',
    '/API/CRON/KEEPALIVE', '/api/keepalive',
  ])('treats %s as protected (cron path is an exact match only)', (p) => {
    expect(isPublicPath(p)).toBe(false)
  })

  it.each([
    '/offline/x', '/offline/', '/OFFLINE', '/sw.js/x', '/sw.jsx', '/manifest.webmanifestx', '/manifest.webmanifest/x',
    '/iconsx', '/icons', '/icon/icon-192.png', '/learn/icons/x.png',
    '/icons/', '/icons/x.png', '/icons/other-192.png', '/icons/x/y', '/icons/icon-192.js', '/icons/icon-192.png/x',
    '/icons/../learn',
  ])('treats %s as protected (PWA paths are exact matches only)', (p) => {
    expect(isPublicPath(p)).toBe(false)
  })

  it.each([
    '/', '/learn', '/me', '/loginx', '/login/x', '/auth', '/auth/confirmx', '/auth/callback',
    '/auth/confirm', // magic-link route is gone (ADR 0018): protected like any other path
    '/api/x', '/login/', '/LOGIN', '/auth/confirm/x',
  ])('treats %s as protected (exact match only)', (p) => {
    expect(isPublicPath(p)).toBe(false)
  })
})
