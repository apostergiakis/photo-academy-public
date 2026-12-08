import { describe, expect, it } from 'vitest'
import { MAX_SHOTS_PER_USER, SHOT_QUOTA_WARN_AT } from '@/domains/shots/domain/limits'
import { quotaDisplay, quotaLineFor } from '@/domains/shots/domain/quota'

// L8 design spec §3 and §9: Me Storage count, the 80% warning and the full state. Boundaries are the point.

describe('quotaDisplay', () => {
  it('reads its thresholds from the Shot limits (2,000 and 80%)', () => {
    expect(MAX_SHOTS_PER_USER).toBe(2000)
    expect(SHOT_QUOTA_WARN_AT).toBe(1600)
  })

  it.each([
    [0, '0 of 2,000 shots'],
    [1, '1 of 2,000 shots'],
    [999, '999 of 2,000 shots'],
    [1000, '1,000 of 2,000 shots'],
    [1599, '1,599 of 2,000 shots'],
    [1600, '1,600 of 2,000 shots'],
    [1999, '1,999 of 2,000 shots'],
    [2000, '2,000 of 2,000 shots'],
  ])('labels %i Shots as "%s" (en-US grouping, "shots" even for 1)', (used, label) => {
    expect(quotaDisplay(used).label).toBe(label)
  })

  it.each([0, 1, 1599])('does not warn at %i', (used) => {
    expect(quotaDisplay(used).warn).toBe(false)
  })
  it.each([1600, 1601, 1999, 2000])('warns at %i', (used) => {
    expect(quotaDisplay(used).warn).toBe(true)
  })

  it.each([0, 1600, 1999])('is not full at %i', (used) => {
    expect(quotaDisplay(used).full).toBe(false)
  })
  it.each([2000, 2001])('is full at %i', (used) => {
    expect(quotaDisplay(used).full).toBe(true)
  })
})

// Spec §5 and §9 "Sheet line": one line above Post, never a duplicate of the "Stopped, quota" banner.
describe('quotaLineFor (upload sheet)', () => {
  const WARN = "You're close to the limit of 2,000 shots. Delete shots you no longer need to make room."
  const FULL = "You've reached the limit of 2,000 shots. Delete shots to post new ones."

  it.each([null, 0, 1, 1599])('shows nothing for used = %s', (used) => {
    expect(quotaLineFor(used, false)).toBeNull()
  })
  it.each([1600, 1601, 1999])('shows the warning at %i', (used) => {
    expect(quotaLineFor(used, false)).toBe(WARN)
  })
  it.each([2000, 2001])('shows the full line at %i', (used) => {
    expect(quotaLineFor(used, false)).toBe(FULL)
  })
  it.each([null, 0, 1599, 1600, 1999, 2000, 2001])('shows nothing at used = %s while the sheet is stopped on quota (the banner says it)', (used) => {
    expect(quotaLineFor(used, true)).toBeNull()
  })
})
