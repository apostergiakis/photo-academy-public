import { describe, expect, it } from 'vitest'
import { validateCatalog } from '@/domains/learning'

type Catalog = Parameters<typeof validateCatalog>[0]
type Any = Record<string, unknown>

const asg = (course: string, name: string, over: Any = {}) => ({
  slug: `${course}/${name}`,
  course,
  file: `courses/01-${course}/assignments/${name}.md`,
  title: name,
  kind: 'drill',
  covers: [`${course}/one`],
  device: 'any',
  shots_required: 3,
  objective: 'o',
  constraint: 'c',
  brief: 'b',
  body: 'Body.',
  self_check: ['a?', 'b?', 'c?'],
  ...over,
})
const les = (course: string, name: string, over: Any = {}) => ({
  slug: `${course}/${name}`,
  course,
  file: `courses/01-${course}/01-${name}.md`,
  title: name,
  device: 'any',
  order: 1,
  assignments: ['drill'],
  body: 'Body.',
  ...over,
})

/** A valid two-lesson catalog; each test breaks exactly one thing. */
function base(over: Partial<Record<keyof Catalog, unknown>> = {}): Catalog {
  return {
    courses: [{ slug: 'alpha', file: 'courses/01-alpha/course.md', title: 'Alpha', order: 1, summary: 's' }],
    lessons: [les('alpha', 'one'), les('alpha', 'two', { assignments: ['drill-two'] })],
    assignments: [
      asg('alpha', 'drill'),
      asg('alpha', 'drill-two', { covers: ['alpha/two'] }),
      asg('alpha', 'check', { kind: 'checkpoint', covers: ['alpha/one', 'alpha/two'] }),
      asg('alpha', 'finale', { kind: 'capstone', covers: ['alpha/one', 'alpha/two'] }),
    ],
    tips: [{ file: 'gear/nikon-z30/tips/alpha/one.md', profile: 'nikon-z30', lesson: 'alpha/one', title: 't', body: 'Body.' }],
    profiles: ['nikon-z30', 'phone'],
    ...over,
  } as Catalog
}

const errors = (c: Catalog) => validateCatalog(c).join('\n')

describe('validateCatalog: valid catalog', () => {
  it('returns no errors', () => {
    expect(validateCatalog(base())).toEqual([])
  })
  it('accepts an empty catalog (no courses yet)', () => {
    expect(validateCatalog({ courses: [], lessons: [], assignments: [], tips: [], profiles: ['phone'] })).toEqual([])
  })
  it('accepts a capstone that covers a subset of lessons in its own course (genre mini-capstone)', () => {
    const c = base({ assignments: [asg('alpha', 'drill'), asg('alpha', 'drill-two', { covers: ['alpha/two'] }), asg('alpha', 'mini', { kind: 'capstone', covers: ['alpha/one'] })] })
    expect(validateCatalog(c)).toEqual([])
  })
})

describe('validateCatalog: references that do not resolve', () => {
  it('fails a covers slug that does not exist, naming the file and the slug (PRD 2: broken covers fails the build)', () => {
    const c = base({ assignments: [asg('alpha', 'drill', { covers: ['alpha/ghost'] }), asg('alpha', 'drill-two', { covers: ['alpha/two'] })] })
    const out = validateCatalog(c)
    expect(out).toHaveLength(1)
    expect(out[0]).toContain('courses/01-alpha/assignments/drill.md')
    expect(out[0]).toContain('alpha/ghost')
  })
  it('fails a covers ref to a lesson in a course that does not exist', () => {
    const c = base({ assignments: [asg('alpha', 'drill', { covers: ['nope/one'] }), asg('alpha', 'drill-two', { covers: ['alpha/two'] })] })
    expect(errors(c)).toContain('nope/one')
  })
  it('fails a lesson whose assignments[] names an assignment that does not exist', () => {
    const c = base({ lessons: [les('alpha', 'one', { assignments: ['missing-drill'] }), les('alpha', 'two', { assignments: ['drill-two'] })] })
    const out = errors(c)
    expect(out).toContain('courses/01-alpha/01-one.md')
    expect(out).toContain('missing-drill')
  })
  it('does not resolve a lesson assignment against another course', () => {
    const c = base({
      courses: [
        { slug: 'alpha', file: 'courses/01-alpha/course.md', title: 'A', order: 1, summary: 's' },
        { slug: 'beta', file: 'courses/02-beta/course.md', title: 'B', order: 2, summary: 's' },
      ],
      lessons: [les('alpha', 'one', { assignments: ['only-in-beta'] }), les('alpha', 'two', { assignments: ['drill-two'] }), les('beta', 'one')],
      assignments: [asg('alpha', 'drill-two', { covers: ['alpha/two'] }), asg('beta', 'drill', { covers: ['beta/one'] }), asg('beta', 'only-in-beta', { covers: ['beta/one'] })],
    })
    expect(errors(c)).toContain('only-in-beta')
  })
})

describe('validateCatalog: duplicate slugs', () => {
  it('fails two lessons with the same slug, naming both files and the slug', () => {
    const dup = les('alpha', 'one', { file: 'courses/01-alpha/02-one.md' })
    const out = errors(base({ lessons: [les('alpha', 'one'), dup, les('alpha', 'two', { assignments: ['drill-two'] })] }))
    expect(out).toContain('alpha/one')
    expect(out).toContain('courses/01-alpha/02-one.md')
  })
  it('fails two assignments with the same slug', () => {
    const dup = asg('alpha', 'drill', { file: 'courses/01-alpha/assignments/other/drill.md' })
    const out = errors(base({ assignments: [...base().assignments, dup] }))
    expect(out).toContain('alpha/drill')
    expect(out).toContain('courses/01-alpha/assignments/other/drill.md')
  })
  it('fails two courses with the same slug', () => {
    const c = base()
    const out = errors({ ...c, courses: [...c.courses, { slug: 'alpha', file: 'courses/09-alpha/course.md', title: 'Dup', order: 9, summary: 's' }] })
    expect(out).toContain('courses/09-alpha/course.md')
    expect(out).toContain('alpha')
  })
})

describe('validateCatalog: kind and covers arity', () => {
  const withAsg = (a: unknown) => base({ assignments: [asg('alpha', 'drill-two', { covers: ['alpha/two'] }), a] })
  it.each([
    ['drill covering 0 lessons', asg('alpha', 'drill', { covers: [] })],
    ['drill covering 2 lessons', asg('alpha', 'drill', { covers: ['alpha/one', 'alpha/two'] })],
    ['checkpoint covering 1 lesson', asg('alpha', 'drill', { kind: 'checkpoint', covers: ['alpha/one'] })],
    ['checkpoint covering 5 lessons', asg('alpha', 'drill', { kind: 'checkpoint', covers: ['alpha/one', 'alpha/two', 'alpha/one', 'alpha/two', 'alpha/one'] })],
    ['capstone covering nothing', asg('alpha', 'drill', { kind: 'capstone', covers: [] })],
  ])('fails %s, naming the file', (_l, a) => {
    expect(errors(withAsg(a))).toContain('courses/01-alpha/assignments/drill.md')
  })
  it.each([2, 3, 4])('accepts a checkpoint covering %i lessons', (n) => {
    const lessons = ['one', 'two', 'three', 'four'].map((x) => les('alpha', x, { assignments: [] }))
    const covers = ['one', 'two', 'three', 'four'].slice(0, n).map((x) => `alpha/${x}`)
    const c = base({ lessons, assignments: [asg('alpha', 'cp', { kind: 'checkpoint', covers })] })
    expect(validateCatalog(c)).toEqual([])
  })
  it('fails a capstone that covers a lesson from a different course', () => {
    const c = base({
      courses: [
        { slug: 'alpha', file: 'courses/01-alpha/course.md', title: 'A', order: 1, summary: 's' },
        { slug: 'beta', file: 'courses/02-beta/course.md', title: 'B', order: 2, summary: 's' },
      ],
      lessons: [les('alpha', 'one', { assignments: [] }), les('beta', 'one', { assignments: [] })],
      assignments: [asg('alpha', 'finale', { kind: 'capstone', covers: ['alpha/one', 'beta/one'] })],
    })
    const out = errors(c)
    expect(out).toContain('courses/01-alpha/assignments/finale.md')
    expect(out).toContain('beta/one')
  })
})

describe('validateCatalog: gear tips', () => {
  it('fails a tip for a lesson that does not exist, naming the file and lesson', () => {
    const out = errors(base({ tips: [{ file: 'gear/phone/tips/alpha/ghost.md', profile: 'phone', lesson: 'alpha/ghost', title: 't', body: 'Body.' }] }))
    expect(out).toContain('gear/phone/tips/alpha/ghost.md')
    expect(out).toContain('alpha/ghost')
  })
  it('fails a tip for a gear profile that does not exist, naming the file and profile', () => {
    const out = errors(base({ tips: [{ file: 'gear/hacker/tips/alpha/one.md', profile: 'hacker', lesson: 'alpha/one', title: 't', body: 'Body.' }] }))
    expect(out).toContain('gear/hacker/tips/alpha/one.md')
    expect(out).toContain('hacker')
  })
  it('reports every problem, not only the first', () => {
    const c = base({
      assignments: [asg('alpha', 'drill', { covers: ['alpha/ghost'] }), asg('alpha', 'drill-two', { covers: ['alpha/phantom'] })],
    })
    expect(validateCatalog(c).length).toBeGreaterThanOrEqual(2)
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
const fig = (name: string, over: Any = {}) => ({ src: `/lessons/alpha/${name}.webp`, caption: 'The rails pull the eye.', width: 1600, height: 1067, credit, ...over })
const img = (name: string, alt = 'Railway tracks narrowing to a point') => `![${alt}](/lessons/alpha/${name}.webp)`
const withLesson = (over: Any) => base({ lessons: [les('alpha', 'one', over), les('alpha', 'two', { assignments: ['drill-two'] })] })
const LESSON_FILE = 'courses/01-alpha/01-one.md'

describe('validateCatalog: lesson figures (Blueprint check rules)', () => {
  it('accepts a body image with a matching figures entry, among other text', () => {
    expect(validateCatalog(withLesson({ body: `Before.\n\n${img('rails')}\n\nAfter.`, figures: [fig('rails')] }))).toEqual([])
  })
  it('accepts several images, each with its own entry, including an .svg', () => {
    const body = `${img('rails')}\n\n![Diagram of the f-stops](/lessons/alpha/stops.svg)`
    const figures = [fig('rails'), fig('stops', { src: '/lessons/alpha/stops.svg' })]
    expect(validateCatalog(withLesson({ body, figures }))).toEqual([])
  })
  it.each([
    ['an external URL', '![Tracks](https://example.com/x.jpg)'],
    ['an external .webp URL', '![Tracks](https://example.com/lessons/alpha/rails.webp)'],
    ['a javascript: URL', '![Tracks](javascript:alert(1))'],
    ['a path in another course', '![Tracks](/lessons/beta/rails.webp)'],
    ['a path outside /lessons/', '![Tracks](/img/alpha/rails.webp)'],
    ['a relative path', '![Tracks](rails.webp)'],
    ['a jpg extension', '![Tracks](/lessons/alpha/rails.jpg)'],
    ['a path-traversal src', '![Tracks](/lessons/alpha/../beta/rails.webp)'],
    ['a nested folder', '![Tracks](/lessons/alpha/sub/rails.webp)'],
    ['a reference-style image to an external URL', '![Tracks][r]\n\n[r]: https://example.com/x.jpg'],
  ])('fails %s, naming the lesson file', (_l, body) => {
    const out = validateCatalog(withLesson({ body, figures: [fig('rails')] })).join('\n')
    expect(out).toContain(LESSON_FILE)
  })
  it('fails an image and a matching figures entry that both point into another course', () => {
    const body = '![Tracks](/lessons/beta/rails.webp)'
    expect(errors(withLesson({ body, figures: [fig('rails', { src: '/lessons/beta/rails.webp' })] }))).toContain(LESSON_FILE)
  })
  it('fails an image with no alt text', () => {
    expect(errors(withLesson({ body: '![](/lessons/alpha/rails.webp)', figures: [fig('rails')] }))).toContain(LESSON_FILE)
  })
  it('fails an image with whitespace-only alt text', () => {
    expect(errors(withLesson({ body: '![ ](/lessons/alpha/rails.webp)', figures: [fig('rails')] }))).toContain(LESSON_FILE)
  })
  it('fails a body image with no figures entry', () => {
    expect(errors(withLesson({ body: img('rails') }))).toContain(LESSON_FILE)
    expect(errors(withLesson({ body: img('rails'), figures: [] }))).toContain(LESSON_FILE)
  })
  it('fails a body image whose figures entry has a different src', () => {
    expect(errors(withLesson({ body: img('rails'), figures: [fig('other')] }))).toContain(LESSON_FILE)
  })
  it('fails a figures entry that no body image uses', () => {
    const out = validateCatalog(withLesson({ body: 'No images here.', figures: [fig('rails')] })).join('\n')
    expect(out).toContain(LESSON_FILE)
    expect(out).toContain('/lessons/alpha/rails.webp')
  })
  it('fails a figures entry when only one of two entries is used', () => {
    expect(errors(withLesson({ body: img('rails'), figures: [fig('rails'), fig('unused')] }))).toContain('/lessons/alpha/unused.webp')
  })
  it('fails two figures entries with the same src', () => {
    expect(errors(withLesson({ body: img('rails'), figures: [fig('rails'), fig('rails')] }))).toContain(LESSON_FILE)
  })
  it('fails an image inline in a sentence (it must sit on its own line)', () => {
    const out = errors(withLesson({ body: `Look at ${img('rails')} here.`, figures: [fig('rails')] }))
    expect(out).toContain(LESSON_FILE)
  })
  it('fails an image in an assignment body, naming the assignment file', () => {
    const c = base({ assignments: [asg('alpha', 'drill', { body: img('rails') }), asg('alpha', 'drill-two', { covers: ['alpha/two'] })] })
    expect(errors(c)).toContain('courses/01-alpha/assignments/drill.md')
  })
  it('fails an image in a gear tip body, naming the tip file', () => {
    const c = base({ tips: [{ file: 'gear/nikon-z30/tips/alpha/one.md', profile: 'nikon-z30', lesson: 'alpha/one', title: 't', body: img('rails') }] })
    expect(errors(c)).toContain('gear/nikon-z30/tips/alpha/one.md')
  })
  it('fails a gear tip or assignment image even when the lesson has a figures entry for it', () => {
    const c = base({
      lessons: [les('alpha', 'one', { body: img('rails'), figures: [fig('rails')] }), les('alpha', 'two', { assignments: ['drill-two'] })],
      tips: [{ file: 'gear/nikon-z30/tips/alpha/one.md', profile: 'nikon-z30', lesson: 'alpha/one', title: 't', body: img('rails') }],
    })
    expect(errors(c)).toContain('gear/nikon-z30/tips/alpha/one.md')
  })
})
