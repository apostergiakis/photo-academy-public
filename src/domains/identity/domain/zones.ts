import zoneData from '../data/zones.generated.json'

/** Shape of an IANA zone name; the database CHECK on profiles.home_timezone uses the same pattern and cap. */
export const ZONE_NAME_PATTERN = /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){1,2}$/
export const ZONE_NAME_MAX = 64

export type HomeZoneState = { status: 'saved'; zone: string } | { status: 'cleared' } | { status: 'error' }
export type ZoneInfo = { zone: string; lat: number; lon: number; label: string }

// Maps, not object lookups: '__proto__' or 'constructor' must never resolve.
const zones = new Map<string, ZoneInfo>(zoneData.zones.map((z) => [z.zone, z]))
const aliases = new Map<string, string>(Object.entries(zoneData.aliases))
const options = zoneData.zones
  .map(({ zone, label }) => ({ zone, label }))
  .sort((a, b) => a.label.localeCompare(b.label, 'en'))

/** The canonical listed zone for a name (legacy names resolve), or null for anything else. */
export function resolveZone(name: unknown): string | null {
  if (typeof name !== 'string' || name.length > ZONE_NAME_MAX || !ZONE_NAME_PATTERN.test(name)) return null
  const zone = aliases.get(name) ?? name
  return zones.has(zone) ? zone : null
}

/** Coordinates and label of a zone (aliases resolved); null when the name is not a listed zone. */
export function zoneCoords(name: unknown): ZoneInfo | null {
  const zone = resolveZone(name)
  return zone ? (zones.get(zone) ?? null) : null
}

/** Every listed zone, sorted by label, for the picker. */
export function zoneOptions(): readonly { zone: string; label: string }[] {
  return options
}
