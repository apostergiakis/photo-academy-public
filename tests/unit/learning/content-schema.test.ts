import { describe, expect, it } from 'vitest'
import { parseAssignment, parseCourse, parseGearTip, parseLesson } from '@/domains/learning'

const course = { title: 'Composition', order: 1, summary: 'Frame it well.' }
const lesson = { title: 'Leading lines', device: 'any', order: 3, assignments: ['follow-me'] }
const assignment = {
  title: 'Follow me',
  kind: 'drill',
  covers: ['composition/leading-lines'],
  device: 'any',
  shots_required: 5,
  objective: 'Lead the eye to your subject.',
  constraint: 'The line starts at a frame edge.',
  brief: 'Go outside and find a line.',
  self_check: ['Does a line start at an edge?', 'Does it end at the subject?', 'Would it work without the line?'],
}

describe('parseCourse', () => {
  it('accepts title, order and summary', () => {
    expect(parseCourse(course)).toMatchObject(course)
  })
  it.each([
    ['missing title', { ...course, title: undefined }],
    ['empty title', { ...course, title: '' }],
    ['missing summary', { ...course, summary: undefined }],
    ['non-integer order', { ...course, order: 1.5 }],
    ['string order', { ...course, order: '1' }],
  ])('rejects %s', (_l, input) => {
    expect(() => parseCourse(input)).toThrow()
  })
})

describe('parseLesson', () => {
  it.each(['any', 'camera', 'phone'])('accepts device %s', (device) => {
    expect(parseLesson({ ...lesson, device }).device).toBe(device)
  })
  it('accepts a lesson without reading_minutes (reading time is computed from the body)', () => {
    expect(parseLesson(lesson)).toMatchObject({ title: 'Leading lines' })
  })
  it('rejects a lesson that still sets reading_minutes, so the stale field is not silently ignored', () => {
    expect(() => parseLesson({ ...lesson, reading_minutes: 6 })).toThrow(/reading_minutes/)
  })
  it.each([
    ['forged device', { ...lesson, device: 'hacker' }],
    ['device nikon-z30 (a gear profile, not a device)', { ...lesson, device: 'nikon-z30' }],
    ['missing device', { ...lesson, device: undefined }],
    ['reading_minutes 4 (no longer a field)', { ...lesson, reading_minutes: 4 }],
    ['reading_minutes as string (no longer a field)', { ...lesson, reading_minutes: '6' }],
    ['assignments not an array', { ...lesson, assignments: 'follow-me' }],
    ['assignments with a non-string', { ...lesson, assignments: [1] }],
    ['missing assignments', { ...lesson, assignments: undefined }],
    ['missing order', { ...lesson, order: undefined }],
  ])('rejects %s', (_l, input) => {
    expect(() => parseLesson(input)).toThrow()
  })
})

const credit = {
  author: 'Jane Doe',
  author_url: 'https://unsplash.com/@janedoe',
  source_url: 'https://unsplash.com/photos/abc123',
  licence: 'unsplash',
  licence_url: 'https://unsplash.com/license',
  modified: 'resized',
  retrieved: '2026-10-17',
}
const figure = { src: '/lessons/composition/leading-lines-tracks.webp', caption: 'The rails pull the eye.', width: 1600, height: 1067, credit }
const withFigure = (over: Record<string, unknown> = {}, creditOver: Record<string, unknown> = {}) => ({
  ...lesson,
  figures: [{ ...figure, ...over, credit: { ...credit, ...creditOver } }],
})
const without = (...keys: string[]) => Object.fromEntries(Object.entries(credit).filter(([k]) => !keys.includes(k)))

describe('parseLesson: figures', () => {
  it('accepts a lesson with no figures', () => {
    expect(parseLesson(lesson).figures ?? []).toEqual([])
  })
  it('accepts a figure with a full credit', () => {
    expect(parseLesson(withFigure()).figures?.[0]).toMatchObject({ src: figure.src, width: 1600, height: 1067 })
  })
  it.each([
    ['unsplash', 'https://unsplash.com/license'],
    ['pexels', 'https://www.pexels.com/license/'],
    ['cc0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
    ['pdm', 'https://creativecommons.org/publicdomain/mark/1.0/'],
    ['cc-by-4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ])('accepts licence %s', (licence, licence_url) => {
    expect(parseLesson(withFigure({}, { licence, licence_url })).figures?.[0]?.credit.licence).toBe(licence)
  })
  it.each(['none', 'resized', 'cropped'])('accepts modified %s', (modified) => {
    expect(parseLesson(withFigure({}, { modified })).figures?.[0]?.credit.modified).toBe(modified)
  })
  it('accepts an original figure with no author or URLs', () => {
    const f = { ...figure, src: '/lessons/composition/diagram.svg', credit: { licence: 'original', modified: 'none', retrieved: '2026-10-17' } }
    expect(parseLesson({ ...lesson, figures: [f] }).figures?.[0]?.credit.licence).toBe('original')
  })
  it('accepts an .svg src', () => {
    expect(parseLesson(withFigure({ src: '/lessons/composition/aperture-diagram.svg' })).figures).toHaveLength(1)
  })
  it.each([
    ['forged licence', withFigure({}, { licence: 'hacker' })],
    ['licence "all-rights-reserved"', withFigure({}, { licence: 'all-rights-reserved' })],
    ['forged modified', withFigure({}, { modified: 'photoshopped' })],
    ['missing licence', withFigure({}, { licence: undefined })],
    ['missing author (non-original)', { ...lesson, figures: [{ ...figure, credit: without('author') }] }],
    ['missing author_url (non-original)', { ...lesson, figures: [{ ...figure, credit: without('author_url') }] }],
    ['missing source_url (non-original)', { ...lesson, figures: [{ ...figure, credit: without('source_url') }] }],
    ['missing licence_url (non-original)', { ...lesson, figures: [{ ...figure, credit: without('licence_url') }] }],
    ['cc-by-4.0 without author, source_url and licence_url', { ...lesson, figures: [{ ...figure, credit: { ...without('author', 'source_url', 'licence_url'), licence: 'cc-by-4.0' } }] }],
    ['http author_url', withFigure({}, { author_url: 'http://unsplash.com/@janedoe' })],
    ['javascript: source_url', withFigure({}, { source_url: 'javascript:alert(1)' })],
    ['data: licence_url', withFigure({}, { licence_url: 'data:text/html,x' })],
    ['non-URL author_url', withFigure({}, { author_url: 'janedoe' })],
    ['retrieved not a date', withFigure({}, { retrieved: 'yesterday' })],
    ['missing retrieved', withFigure({}, { retrieved: undefined })],
    ['external src', withFigure({ src: 'https://example.com/x.webp' })],
    ['src without /lessons/ prefix', withFigure({ src: '/img/composition/x.webp' })],
    ['src with a jpg extension', withFigure({ src: '/lessons/composition/x.jpg' })],
    ['src with a subfolder', withFigure({ src: '/lessons/composition/a/b.webp' })],
    ['src with path traversal', withFigure({ src: '/lessons/composition/../x.webp' })],
    ['src with upper-case name', withFigure({ src: '/lessons/composition/Rails.webp' })],
    ['src with a query string', withFigure({ src: '/lessons/composition/x.webp?x=1' })],
    ['missing caption', withFigure({ caption: undefined })],
    ['empty caption', withFigure({ caption: '' })],
    ['width 0', withFigure({ width: 0 })],
    ['negative height', withFigure({ height: -1 })],
    ['fractional width', withFigure({ width: 10.5 })],
    ['width as string', withFigure({ width: '1600' })],
    ['figures not an array', { ...lesson, figures: figure }],
  ])('rejects %s', (_l, input) => {
    // The /figures/ match proves the figures schema refused it, not some unrelated missing field.
    expect(() => parseLesson(input)).toThrow(/figures/)
  })
})

describe('parseAssignment', () => {
  it('accepts a drill and keeps objective and constraint as their own fields', () => {
    const a = parseAssignment(assignment)
    expect(a.objective).toBe(assignment.objective)
    expect(a.constraint).toBe(assignment.constraint)
    expect(a.hard_mode).toBeUndefined()
  })
  it.each(['drill', 'checkpoint', 'capstone'])('accepts kind %s', (kind) => {
    expect(parseAssignment({ ...assignment, kind }).kind).toBe(kind)
  })
  it('accepts an optional hard_mode', () => {
    expect(parseAssignment({ ...assignment, hard_mode: 'Curved lines only.' }).hard_mode).toBe('Curved lines only.')
  })
  it.each([
    ['unknown kind', { ...assignment, kind: 'quiz' }],
    ['unknown device', { ...assignment, device: 'tablet' }],
    ['missing objective', { ...assignment, objective: undefined }],
    ['empty objective', { ...assignment, objective: '' }],
    ['missing constraint', { ...assignment, constraint: undefined }],
    ['empty constraint', { ...assignment, constraint: '' }],
    ['missing brief', { ...assignment, brief: undefined }],
    ['shots_required 0', { ...assignment, shots_required: 0 }],
    ['shots_required fractional', { ...assignment, shots_required: 2.5 }],
    ['shots_required as string', { ...assignment, shots_required: '5' }],
    ['self_check with 2 questions', { ...assignment, self_check: ['a?', 'b?'] }],
    ['self_check with 4 questions', { ...assignment, self_check: ['a?', 'b?', 'c?', 'd?'] }],
    ['self_check empty', { ...assignment, self_check: [] }],
    ['self_check with an empty question', { ...assignment, self_check: ['a?', 'b?', ''] }],
    ['covers not an array', { ...assignment, covers: 'composition/leading-lines' }],
    ['hard_mode wrong type', { ...assignment, hard_mode: 3 }],
  ])('rejects %s', (_l, input) => {
    expect(() => parseAssignment(input)).toThrow()
  })
})

describe('parseGearTip', () => {
  it('accepts a gear tip with a title', () => {
    expect(parseGearTip({ title: 'Z30 settings' }).title).toBe('Z30 settings')
  })
  it.each([
    ['missing title', {}],
    ['empty title', { title: '' }],
    ['title wrong type', { title: 4 }],
  ])('rejects %s', (_l, input) => {
    expect(() => parseGearTip(input)).toThrow()
  })
})

describe('slugs never come from frontmatter', () => {
  it('drops a forged slug key from parsed course and lesson data', () => {
    expect('slug' in parseCourse({ ...course, slug: 'hacked' })).toBe(false)
    expect('slug' in parseLesson({ ...lesson, slug: 'hacked' })).toBe(false)
    expect('slug' in parseAssignment({ ...assignment, slug: 'hacked' })).toBe(false)
  })
})
