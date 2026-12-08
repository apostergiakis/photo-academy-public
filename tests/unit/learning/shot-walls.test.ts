import { describe, expect, it } from 'vitest'
import { lightboxModel } from '@/domains/shots'
import { shotWalls, type Assignment, type Catalog, type Lesson } from '@/domains/learning'

const lesson = (c: string, s: string, assignments: string[] = []): Lesson => ({ slug: `${c}/${s}`, course: c, title: `Lesson ${s}`, order: 1, device: 'any', assignments, body: 'b', file: `${c}/${s}.md` })
const assignment = (c: string, s: string, kind: 'drill' | 'capstone'): Assignment => ({
  slug: `${c}/${s}`, course: c, title: `Assignment ${s}`, kind, covers: [], device: 'any', shots_required: 3,
  objective: 'o', constraint: 'c', brief: 'b', self_check: [`${s} q1`, `${s} q2`, `${s} q3`], body: '', file: `${c}/assignments/${s}.md`,
})
const catalog: Catalog = {
  profiles: ['phone'],
  courses: [{ slug: 'composition', order: 1, title: 'Composition', summary: 's', file: 'composition/course.md' }],
  lessons: [lesson('composition', 'leading-lines', ['trace']), lesson('composition', 'framing')],
  assignments: [assignment('composition', 'follow-me', 'drill'), assignment('composition', 'trace', 'drill'), assignment('composition', 'cap', 'capstone')],
  tips: [],
}

describe('shotWalls', () => {
  it('maps an assignment slug to its page href, title and self_check', () => {
    expect(shotWalls(catalog, [{ assignmentSlug: 'composition/follow-me', techniques: [] }])).toEqual([
      { href: '/learn/composition/assignments/follow-me', title: 'Assignment follow-me', selfCheck: ['follow-me q1', 'follow-me q2', 'follow-me q3'] },
    ])
  })
  it('maps each technique to that lesson’s href and title with a null self-check', () => {
    expect(shotWalls(catalog, [{ assignmentSlug: 'composition/cap', techniques: ['composition/leading-lines', 'composition/framing'] }])).toEqual([
      { href: '/learn/composition/assignments/cap', title: 'Assignment cap', selfCheck: ['cap q1', 'cap q2', 'cap q3'] },
      { href: '/learn/composition/leading-lines', title: 'Lesson leading-lines', selfCheck: null },
      { href: '/learn/composition/framing', title: 'Lesson framing', selfCheck: null },
    ])
  })
  it('drops unknown assignment and technique slugs instead of inventing a wall', () => {
    expect(shotWalls(catalog, [{ assignmentSlug: 'composition/nope', techniques: ['composition/missing', '../../etc/passwd'] }])).toEqual([])
  })
  it('keeps the known entries when unknown ones sit beside them', () => {
    const walls = shotWalls(catalog, [{ assignmentSlug: 'composition/nope', techniques: ['composition/framing'] }])
    expect(walls.map((w) => w.href)).toEqual(['/learn/composition/framing'])
  })
  it('dedupes by href across links and techniques', () => {
    const walls = shotWalls(catalog, [
      { assignmentSlug: 'composition/follow-me', techniques: ['composition/framing', 'composition/framing'] },
      { assignmentSlug: 'composition/follow-me', techniques: ['composition/framing'] },
    ])
    expect(walls.map((w) => w.href)).toEqual(['/learn/composition/assignments/follow-me', '/learn/composition/framing'])
  })
  it('returns [] for no links', () => {
    expect(shotWalls(catalog, [])).toEqual([])
  })

  // Order contract per link: assignment wall, its owning lesson wall, then technique walls.
  describe('drill owned by a lesson (lesson.assignments lists its stem)', () => {
    const trace = { href: '/learn/composition/assignments/trace', title: 'Assignment trace', selfCheck: ['trace q1', 'trace q2', 'trace q3'] }
    const owner = { href: '/learn/composition/leading-lines', title: 'Lesson leading-lines', selfCheck: null }
    it('adds the owning lesson wall after the assignment wall, with a null self-check', () => {
      expect(shotWalls(catalog, [{ assignmentSlug: 'composition/trace', techniques: [] }])).toEqual([trace, owner])
    })
    it('lists the owning lesson once when a technique names it too', () => {
      expect(shotWalls(catalog, [{ assignmentSlug: 'composition/trace', techniques: ['composition/leading-lines', 'composition/framing'] }]).map((w) => w.href)).toEqual([
        trace.href, owner.href, '/learn/composition/framing',
      ])
    })
    it('lists the owning lesson once across repeated links', () => {
      const link = { assignmentSlug: 'composition/trace', techniques: [] }
      expect(shotWalls(catalog, [link, link])).toEqual([trace, owner])
    })
    it('never adds an unrelated lesson', () => {
      expect(shotWalls(catalog, [{ assignmentSlug: 'composition/trace', techniques: [] }]).map((w) => w.href)).not.toContain('/learn/composition/framing')
    })
    it('adds no lesson wall for a drill no lesson lists, nor for a capstone', () => {
      expect(shotWalls(catalog, [{ assignmentSlug: 'composition/follow-me', techniques: [] }]).map((w) => w.href)).toEqual(['/learn/composition/assignments/follow-me'])
      expect(shotWalls(catalog, [{ assignmentSlug: 'composition/cap', techniques: [] }]).map((w) => w.href)).toEqual(['/learn/composition/assignments/cap'])
    })
    it('adds no lesson wall for an unknown assignment slug', () => {
      expect(shotWalls(catalog, [{ assignmentSlug: 'composition/nope', techniques: [] }])).toEqual([])
    })
  })

  // Real content: layered-tele is listed by lessons 01 and 03 of the same course.
  describe('drill listed by two lessons of its course', () => {
    const shared: Catalog = {
      ...catalog,
      courses: [...catalog.courses, { slug: 'lenses', order: 2, title: 'Lenses', summary: 's', file: 'lenses/course.md' }],
      lessons: [
        lesson('composition', 'first', ['trace']),
        lesson('lenses', 'other-course', ['trace']),
        lesson('composition', 'second', ['trace']),
      ],
    }
    const link = [{ assignmentSlug: 'composition/trace', techniques: [] }]
    const hrefs = ['/learn/composition/assignments/trace', '/learn/composition/first', '/learn/composition/second']
    it('adds the assignment wall then both owning lesson walls, once each, in catalog lesson order', () => {
      expect(shotWalls(shared, link).map((w) => w.href)).toEqual(hrefs)
    })
    it('lists each owner once when a technique names one and the link repeats', () => {
      const links = [{ assignmentSlug: 'composition/trace', techniques: ['composition/second'] }, ...link]
      expect(shotWalls(shared, links).map((w) => w.href)).toEqual(hrefs)
    })
    it('never adds a lesson of another course that lists the same stem', () => {
      expect(shotWalls(shared, link).map((w) => w.href)).not.toContain('/learn/lenses/other-course')
    })
    it('lets a Shot opened from the second owner go back to that owner, not /shots', () => {
      const shot = { id: 's', taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera' as const, aperture: null, shutter: null, iso: null, focal_mm: null, lens: null }
      const model = lightboxModel(shot, shotWalls(shared, link), '/learn/composition/second')
      expect(model.back).toBe('/learn/composition/second')
    })
  })
})
