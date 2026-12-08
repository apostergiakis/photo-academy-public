'use client'

import { useEffect } from 'react'
import { hashTargetId } from '../domain/keyboard'

/** After arriving from a lightbox (`#shot-<id>`), focuses that thumb so keyboard users keep their place. */
export function FocusFromHash() {
  useEffect(() => {
    const id = hashTargetId(window.location.hash)
    const el = id ? document.getElementById(id) : null
    el?.focus()
    el?.scrollIntoView({ block: 'nearest' })
  }, [])
  return null
}
