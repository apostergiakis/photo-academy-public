export type EscapeEvent = { key: string; defaultPrevented: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }

/** `href` for a plain Escape that nothing else handled; null otherwise. */
export function escapeTarget(e: EscapeEvent, href: string): string | null {
  return e.key === 'Escape' && !e.defaultPrevented && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey ? href : null
}

const SHOT_HASH = /^#((?:shot|card)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

/** The element id for a `#shot-<uuid>` or `#card-<uuid>` (Bingo cell) hash (no `#`); null for anything else. */
export const hashTargetId = (hash: string): string | null => SHOT_HASH.exec(hash)?.[1] ?? null
