export type ExactLocation = { status: 'ok'; lat: number; lon: number } | { status: 'denied' } | { status: 'unavailable' }

const round1 = (n: number) => Math.round(n * 10) / 10

/** A device position rounded to 0.1 degree (about 10 km), or null when it is not a real latitude and longitude. */
export function roundCoords(coords: Partial<Record<'latitude' | 'longitude', unknown>> | null | undefined): { lat: number; lon: number } | null {
  const latitude = coords?.latitude
  const longitude = coords?.longitude
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { lat: round1(latitude), lon: round1(longitude) }
}

/**
 * One low-accuracy read of the device position. Rounds inside the callback, so raw coordinates never leave it; errors
 * collapse to denied or unavailable and carry no detail.
 */
export function readExactLocation(geo: Pick<Geolocation, 'getCurrentPosition'> | undefined): Promise<ExactLocation> {
  return new Promise((resolve) => {
    if (!geo) return resolve({ status: 'unavailable' })
    try {
      geo.getCurrentPosition(
        (p) => {
          const rounded = roundCoords(p.coords)
          resolve(rounded ? { status: 'ok', ...rounded } : { status: 'unavailable' })
        },
        (e) => resolve({ status: e.code === 1 ? 'denied' : 'unavailable' }),
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
      )
    } catch {
      resolve({ status: 'unavailable' })
    }
  })
}
