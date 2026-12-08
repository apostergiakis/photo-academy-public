import { describe, expect, it } from 'vitest'
import { RHYTHM_COPY, rhythmLabel } from '@/domains/shots/domain/rhythm'

// P5 spec §5: final strings, and the PRD 07 copy rule (no streak, loss framing, comparison or countdown).
const BANNED = /streak|missed|broke|lose|don't|dont|behind|keep up|days left/i

describe('rhythmLabel', () => {
  it.each([
    [0, 'Ready when you are'],
    [1, '1 of the last 4 weeks'],
    [2, '2 of the last 4 weeks'],
    [3, '3 of the last 4 weeks'],
    [4, '4 of the last 4 weeks'],
  ])('count %i reads "%s"', (count, label) => {
    expect(rhythmLabel(count)).toBe(label)
  })

  it('gives no celebratory variant at 4', () => {
    expect(rhythmLabel(4)).not.toMatch(/[!]|great|perfect|full|complete/i)
  })
})

describe('RHYTHM_COPY', () => {
  const strings = () => Object.values(RHYTHM_COPY).filter((v): v is string => typeof v === 'string')

  it('holds at least the zero line', () => {
    expect(strings()).toContain('Ready when you are')
  })

  it('no rhythm string uses streak, loss, countdown or comparison words', () => {
    for (const s of [...strings(), ...[0, 1, 2, 3, 4].map(rhythmLabel)]) expect(s).not.toMatch(BANNED)
  })

  it('the three rejected words from the Blueprint are each absent', () => {
    const all = [...strings(), ...[0, 1, 2, 3, 4].map(rhythmLabel)].join(' ')
    for (const w of ['streak', 'missed', 'broke', 'lose', "don't"]) expect(all.toLowerCase()).not.toContain(w)
  })
})
