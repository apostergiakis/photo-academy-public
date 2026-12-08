import { createHash, timingSafeEqual } from 'node:crypto'

// Hashing first gives equal-length buffers, so neither the comparison nor an early length check leaks length.
const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest()

/** Constant-time string comparison (SHA-256 both sides, then timingSafeEqual). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b))
}
