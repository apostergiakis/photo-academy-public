import { describe, expect, it } from 'vitest'
import { visibleLessons, type Lesson } from '@/domains/learning'

type L = Lesson
const lesson = (slug: string, device: 'any' | 'camera' | 'phone') => ({ slug, device }) as L
const lessons = [lesson('c/a', 'any'), lesson('c/b', 'camera'), lesson('c/c', 'phone'), lesson('c/d', 'camera')]
const slugs = (ls: L[]) => ls.map((l) => l.slug)

describe('visibleLessons', () => {
  it('hides phone lessons for a camera device and counts them', () => {
    const r = visibleLessons(lessons, 'camera')
    expect(slugs(r.lessons)).toEqual(['c/a', 'c/b', 'c/d'])
    expect(r.hiddenCount).toBe(1)
  })
  it('hides camera lessons for a phone device and counts them', () => {
    const r = visibleLessons(lessons, 'phone')
    expect(slugs(r.lessons)).toEqual(['c/a', 'c/c'])
    expect(r.hiddenCount).toBe(2)
  })
  it('shows every lesson when there is no Gear profile (device null)', () => {
    const r = visibleLessons(lessons, null)
    expect(slugs(r.lessons)).toEqual(['c/a', 'c/b', 'c/c', 'c/d'])
    expect(r.hiddenCount).toBe(0)
  })
  it('always shows device-any lessons', () => {
    for (const d of ['camera', 'phone', null] as const) {
      expect(slugs(visibleLessons([lesson('c/a', 'any')], d).lessons)).toEqual(['c/a'])
    }
  })
  it('reports zero hidden when nothing matches the filter, and keeps order', () => {
    const r = visibleLessons([lesson('c/z', 'camera'), lesson('c/y', 'any')], 'camera')
    expect(slugs(r.lessons)).toEqual(['c/z', 'c/y'])
    expect(r.hiddenCount).toBe(0)
  })
  it('handles an empty list and does not mutate its input', () => {
    expect(visibleLessons([], 'phone')).toEqual({ lessons: [], hiddenCount: 0 })
    const copy = [...lessons]
    visibleLessons(lessons, 'phone')
    expect(lessons).toEqual(copy)
  })
})
