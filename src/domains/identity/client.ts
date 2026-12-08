// Client-safe public entry (DL-0034): the pure zone functions only. The barrel in index.ts re-exports server modules,
// which a 'use client' component must not import at runtime.
export { resolveZone, zoneCoords, zoneOptions, type ZoneInfo } from './domain/zones'
