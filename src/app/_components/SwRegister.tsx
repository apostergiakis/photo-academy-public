'use client'

import { useEffect } from 'react'

/** Registers the offline-fallback service worker (`public/sw.js`) for the whole origin and asks it to refresh its offline copy. Renders nothing. */
export function SwRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    // A failed registration only loses the offline page; the app itself works without it.
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        // Online app open: let the worker re-fetch the offline page and its scripts, so the cached copy matches the deploy.
        if (navigator.onLine) reg.active?.postMessage({ type: 'pa-refresh-offline' })
      })
      .catch(() => {})
  }, [])
  return null
}
