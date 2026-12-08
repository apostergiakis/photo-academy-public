import { describe, expect, it } from 'vitest'
import { pastSpinFrames, pastSpinName } from '@/domains/challenges/domain/past-spins'

// S5 red-first (design spec §2 past spins thumbnails, §5, §6). Data arrives as plain values: the route composes the
// first thumbnail URLs per spin from the shots context (null = the URL failed to sign).
describe('pastSpinFrames (exactly 2 mini frames)', () => {
  it('shows 2 dashed frames for a spin with no shots', () => {
    expect(pastSpinFrames([])).toEqual([{ kind: 'empty' }, { kind: 'empty' }])
  })
  it('shows 1 photo then 1 dashed frame for one shot', () => {
    expect(pastSpinFrames(['https://r2.test/a'])).toEqual([{ kind: 'photo', url: 'https://r2.test/a' }, { kind: 'empty' }])
  })
  it('shows the first two photos for two or more shots, never a third frame', () => {
    expect(pastSpinFrames(['a', 'b'])).toEqual([{ kind: 'photo', url: 'a' }, { kind: 'photo', url: 'b' }])
    expect(pastSpinFrames(['a', 'b', 'c', 'd'])).toEqual([{ kind: 'photo', url: 'a' }, { kind: 'photo', url: 'b' }])
  })
  it('shows an unsigned thumbnail as a missing frame, not as an empty one (a shot exists)', () => {
    expect(pastSpinFrames([null, 'b'])).toEqual([{ kind: 'missing' }, { kind: 'photo', url: 'b' }])
    expect(pastSpinFrames([null])).toEqual([{ kind: 'missing' }, { kind: 'empty' }])
  })
})

describe('pastSpinName (the row link name)', () => {
  it('appends the count in words after a comma', () => {
    expect(pastSpinName('Something red', 2)).toBe('Something red, 2 shots')
    expect(pastSpinName('Something red', 12)).toBe('Something red, 12 shots')
  })
  it('uses the singular for one shot', () => {
    expect(pastSpinName('Something red', 1)).toBe('Something red, 1 shot')
  })
  it('says "no shots yet" for zero', () => {
    expect(pastSpinName('Something red', 0)).toBe('Something red, no shots yet')
  })
  it('is the prompt alone when the thumbnails read failed (count unknown)', () => {
    expect(pastSpinName('Something red', null)).toBe('Something red')
  })
})
