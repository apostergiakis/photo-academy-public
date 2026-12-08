import { describe, expect, it } from 'vitest'
import { archiveFilterHref, pairPickHref, parseArchiveFilters } from '@/domains/shots/domain/archive'

// P3 contract seam 2: lightbox "Pair with…" -> L8 archive pick mode. pairPickHref builds /shots?pairWith=<id>; parseArchiveFilters reads it
// back (uuid via Zod; anything else is dropped); archiveFilterHref keeps it so Clear filters stays in pick mode.
const ID = '11111111-1111-4111-8111-111111111111'
const options = { courses: ['composition', 'light'], assignments: ['composition/follow-me', 'light/golden-hour'] }
const paramsOf = (href: string) => Object.fromEntries(new URL(href, 'https://x.test').searchParams)
const pairWith = (params: Parameters<typeof parseArchiveFilters>[0]) => parseArchiveFilters(params, options).pairWith ?? null

describe('pairPickHref', () => {
  it('is /shots with the id as pairWith and nothing else', () => {
    expect(pairPickHref(ID)).toBe(`/shots?pairWith=${ID}`)
  })

  it('carries filters alongside pairWith', () => {
    const q = paramsOf(pairPickHref(ID, { course: 'composition', device: 'phone' }))
    expect(q).toEqual({ pairWith: ID, course: 'composition', device: 'phone' })
  })

  it('round trip: the href parses back to the same pairWith and filters', () => {
    const filters = { course: 'composition', assignment: 'composition/follow-me', device: 'camera' as const }
    expect(parseArchiveFilters(paramsOf(pairPickHref(ID, filters)), options)).toMatchObject({ ...filters, pairWith: ID })
    expect(pairWith(paramsOf(pairPickHref(ID)))).toBe(ID)
  })
})

describe('parseArchiveFilters: pairWith', () => {
  it('is null (or absent) when not in the URL', () => {
    expect(pairWith({})).toBeNull()
  })

  it('keeps a valid uuid, lowercased or not', () => {
    expect(pairWith({ pairWith: ID })).toBe(ID)
    expect(pairWith({ pairWith: ID.toUpperCase() })?.toLowerCase()).toBe(ID)
  })

  it.each([
    ['a non-uuid', 'nope'],
    ['an empty value', ''],
    ['a path-like value', `../${ID}`],
    ['a uuid with trailing text', `${ID}&course=x`],
    ['a SQL-ish value', "' or 1=1 --"],
    ['a repeated parameter', [ID, ID]],
    ['a repeated parameter with a bad value', ['nope', ID]],
    ['undefined', undefined],
  ])('drops %s', (_n, value) => {
    expect(pairWith({ pairWith: value as string })).toBeNull()
  })

  it('a dropped pairWith does not disturb the other filters', () => {
    expect(parseArchiveFilters({ pairWith: 'nope', course: 'light', device: 'phone' }, options)).toMatchObject({ course: 'light', assignment: null, device: 'phone' })
  })
})

describe('archiveFilterHref keeps pairWith', () => {
  it('Clear filters in pick mode goes to /shots?pairWith=<id>', () => {
    expect(archiveFilterHref({ pairWith: ID })).toBe(`/shots?pairWith=${ID}`)
  })

  it('keeps pairWith next to a filter, and /shots alone stays /shots', () => {
    expect(paramsOf(archiveFilterHref({ pairWith: ID, device: 'phone' }))).toEqual({ pairWith: ID, device: 'phone' })
    expect(archiveFilterHref({})).toBe('/shots')
    expect(archiveFilterHref({ pairWith: null })).toBe('/shots')
  })
})
