import { describe, expect, it } from 'vitest'
import { hiddenNote, gearTipFor, resolveGear, type Catalog, type GearTip } from '@/domains/learning'

const profiles = [
  { slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' as const },
  { slug: 'phone', name: 'Phone', device: 'phone' as const },
]
const tip = (lesson: string, profile: string, title: string) => ({ lesson, profile, title, body: `${title} body`, file: 'x.md' }) as GearTip
const catalog = {
  courses: [],
  lessons: [],
  assignments: [],
  profiles: ['nikon-z30', 'phone'],
  tips: [tip('c/a', 'nikon-z30', 'Z30 tip'), tip('c/a', 'phone', 'Phone tip'), tip('c/b', 'nikon-z30', 'Only Z30 on b')],
} as Catalog

describe('resolveGear', () => {
  it('sets the Gear profile name and device when the slug is a known profile', () => {
    expect(resolveGear({ status: 'loaded', slug: 'nikon-z30' }, profiles)).toEqual({ status: 'set', slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' })
    expect(resolveGear({ status: 'loaded', slug: 'phone' }, profiles)).toEqual({ status: 'set', slug: 'phone', name: 'Phone', device: 'phone' })
  })
  it('is none for a null slug', () => {
    expect(resolveGear({ status: 'loaded', slug: null }, profiles)).toEqual({ status: 'none' })
  })
  it('is none for a slug that no longer exists in the profiles (forged or removed)', () => {
    expect(resolveGear({ status: 'loaded', slug: 'hacker' }, profiles)).toEqual({ status: 'none' })
    expect(resolveGear({ status: 'loaded', slug: 'nikon-z30' }, [])).toEqual({ status: 'none' })
  })
  it('is error when identity could not load the gear, even with profiles present', () => {
    expect(resolveGear({ status: 'error' }, profiles)).toEqual({ status: 'error' })
  })
})

describe('hiddenNote', () => {
  const z30 = resolveGear({ status: 'loaded', slug: 'nikon-z30' }, profiles)
  const phone = resolveGear({ status: 'loaded', slug: 'phone' }, profiles)
  it('names phone-only lessons for camera gear, singular and plural', () => {
    expect(hiddenNote(1, z30)).toBe('1 phone-only lesson hidden')
    expect(hiddenNote(2, z30)).toBe('2 phone-only lessons hidden')
  })
  it('names camera-only lessons for phone gear, singular and plural', () => {
    expect(hiddenNote(1, phone)).toBe('1 camera-only lesson hidden')
    expect(hiddenNote(3, phone)).toBe('3 camera-only lessons hidden')
  })
  it('is null when nothing is hidden', () => {
    expect(hiddenNote(0, z30)).toBeNull()
    expect(hiddenNote(0, phone)).toBeNull()
  })
  it('is null when gear is not set, whatever the count', () => {
    expect(hiddenNote(2, { status: 'none' })).toBeNull()
    expect(hiddenNote(2, { status: 'error' })).toBeNull()
  })
})

describe('gearTipFor', () => {
  it('returns the tip for the exact (lesson, profile) pair', () => {
    expect(gearTipFor(catalog, 'c/a', 'nikon-z30')?.title).toBe('Z30 tip')
    expect(gearTipFor(catalog, 'c/a', 'phone')?.title).toBe('Phone tip')
  })
  it('never returns another profile\'s tip', () => {
    expect(gearTipFor(catalog, 'c/b', 'phone')).toBeNull()
  })
  it('is null when the lesson has no tip file at all', () => {
    expect(gearTipFor(catalog, 'c/zzz', 'nikon-z30')).toBeNull()
  })
  it('is null with no profile (null slug) even though tips exist for the lesson', () => {
    expect(gearTipFor(catalog, 'c/a', null)).toBeNull()
  })
  it('is null for a profile slug no tip matches (forged or unknown)', () => {
    expect(gearTipFor(catalog, 'c/a', 'hacker')).toBeNull()
    expect(gearTipFor(catalog, 'c/a', '')).toBeNull()
  })
})
