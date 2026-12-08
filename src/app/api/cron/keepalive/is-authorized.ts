import { safeEqual } from '@/lib/safe-equal'

/** True only when the Authorization header is exactly `Bearer <secret>`; false when no secret is configured. */
export function isAuthorized(authorization: string | null, secret: string | undefined): boolean {
  if (!secret) return false
  return safeEqual(authorization ?? '', `Bearer ${secret}`)
}
