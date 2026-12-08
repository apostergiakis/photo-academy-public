import * as shots from '@/domains/shots'
import { describe, expect, it } from 'vitest'
import { MAX_INPUT_BYTES, MAX_SHOTS_PER_USER, SHOT_QUOTA_WARN_AT, UPLOAD_URLS_PER_HOUR } from '@/domains/shots'

describe('shot limits (spec §6)', () => {
  it('pins the per-user and per-hour limits', () => {
    expect(MAX_SHOTS_PER_USER).toBe(2000)
    expect(UPLOAD_URLS_PER_HOUR).toBe(60)
    expect(MAX_INPUT_BYTES).toBe(20 * 1024 * 1024)
  })

  it('warns at 80% of the quota', () => {
    expect(SHOT_QUOTA_WARN_AT).toBe(1600)
    expect(SHOT_QUOTA_WARN_AT).toBe(MAX_SHOTS_PER_USER * 0.8)
  })

  // Read through the namespace so a missing export fails the assertion, not typecheck (red-first; no src stub added).
  it('caps links per shot and Techniques per link', () => {
    const limits = shots as Record<string, unknown>
    expect(limits.MAX_LINKS_PER_SHOT).toBe(10)
    expect(limits.MAX_TECHNIQUES_PER_LINK).toBe(5)
  })
})
