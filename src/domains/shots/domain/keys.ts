// Canonical lowercase UUID only: a key is never built from free text, and one shot has exactly one key spelling.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Derives a shot's R2 object keys from its owner and id (ADR 0020); throws on anything but a lowercase UUID. */
export function shotKeys(ownerId: string, shotId: string): { full: string; thumb: string } {
  if (!UUID.test(ownerId) || !UUID.test(shotId)) throw new Error('shotKeys: ownerId and shotId must be UUIDs')
  const base = `u/${ownerId}/${shotId}`
  return { full: `${base}/full`, thumb: `${base}/thumb` }
}
