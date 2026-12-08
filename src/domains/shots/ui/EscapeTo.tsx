'use client'

import { useEffect } from 'react'
import { escapeTarget } from '../domain/keyboard'

/** Escape (without a modifier key) navigates to `href`, the same target as the Back link. */
export function EscapeTo({ href }: { href: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A full navigation, not router.push: it needs no router context and the wall page then reads the hash fresh.
      // Escape belongs to an open dialog (delete confirm, upload sheet): it closes that, it never also navigates.
      const to = document.querySelector('dialog[open]') ? null : escapeTarget(e, href)
      if (to) window.location.assign(to)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [href])
  return null
}
