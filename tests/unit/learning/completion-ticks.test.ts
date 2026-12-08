import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { coursePageModel, lessonPageModel } from '@/domains/learning'
import { AssignmentList, LessonOutline } from '@/domains/learning/ui/LessonOutline'
import { CourseView, LessonView } from '@/domains/learning/ui/views'
import { camera, catalog, links, none, phone, progress, rowsOf } from './nav-fixtures'

// N2 completion ticks (design spec N2 §2 Completion ticks, §3, §9). Camera sequence: c0 lessons a b d. drill-bd is
// listed by both b and d, so it appears twice on the course page.
const READ = ['c0/a', 'c0/d']
const DONE = ['c0/drill-bd', 'c0/chk']
const model = (g = camera, p = progress(READ, DONE)) => {
  const m = coursePageModel(catalog, 'c0', g, p)
  if (!m) throw new Error('model')
  return m
}

// U2: a checkpoint or capstone that a visible lesson covers moves from `checkpoints` / `capstones` to that lesson's
// `milestones`. These helpers read both places, so the tick assertions hold before and after.
type Model = ReturnType<typeof model>
const cps = (m: Model) => [...m.checkpoints, ...m.lessons.flatMap((l) => l.milestones)].filter((a) => a.kind === 'checkpoint')
const caps = (m: Model) => [...m.capstones, ...m.lessons.flatMap((l) => l.milestones)].filter((a) => a.kind === 'capstone')

describe('coursePageModel ticks', () => {
  it('marks lessons read from the progress rows, by slug', () => {
    expect(model().lessons.map((l) => [l.title, l.read])).toEqual([['Lesson a', true], ['Lesson b', false], ['Lesson d', true]])
  })

  it('marks assignments under a lesson complete, and each entry of a drill that two lessons list', () => {
    const [a, b, d] = model().lessons
    expect(a?.assignments.map((x) => [x.slug, x.complete])).toEqual([['c0/drill-a', false]])
    expect(b?.assignments.map((x) => [x.slug, x.complete])).toEqual([['c0/drill-b', false], ['c0/drill-bd', true]])
    expect(d?.assignments.map((x) => [x.slug, x.complete])).toEqual([['c0/drill-bd', true]])
  })

  it('marks checkpoint and capstone rows complete from assignment progress', () => {
    expect(cps(model()).map((x) => [x.slug, x.complete])).toEqual([['c0/chk', true]])
    expect(caps(model()).map((x) => [x.slug, x.complete])).toEqual([['c0/cap', false]])
    expect(caps(model(camera, progress([], ['c0/cap'])))[0]?.complete).toBe(true)
  })

  it('shows no tick anywhere without progress, with empty progress, or on a new learner', () => {
    const flat = (m: ReturnType<typeof model>) => [
      ...m.lessons.map((l) => l.read),
      ...m.lessons.flatMap((l) => l.assignments.map((a) => a.complete)),
      ...cps(m).map((a) => a.complete),
      ...caps(m).map((a) => a.complete),
    ]
    for (const m of [coursePageModel(catalog, 'c0', camera), model(camera, progress())]) {
      const all = flat(m as ReturnType<typeof model>)
      expect(all.length).toBeGreaterThan(0)
      expect(all.every((x) => x === false)).toBe(true)
    }
  })

  it('ignores orphaned slugs: nothing changes and nothing extra is listed', () => {
    const orphans = progress([...READ, 'c0/ghost', 'gone/x', 'c0/a/extra', 'C0/A', ''], [...DONE, 'c0/vanished', 'c0/drill-a/extra', 'gone/y'])
    const m = model(camera, orphans)
    expect(m).toEqual(model())
    expect(m.lessons.map((l) => [l.slug, l.read])).toEqual([['c0/a', true], ['c0/b', false], ['c0/d', true]])
    expect(cps(m).map((a) => a.complete)).toEqual([true])
  })

  it('does not tick a hidden lesson or assignment that has a progress row (it is not listed)', () => {
    const m = model(camera, progress(['c0/c'], ['c0/drill-c']))
    expect(m.lessons.map((l) => l.slug)).not.toContain('c0/c')
    expect(m.lessons.every((l) => !l.read && l.assignments.every((a) => !a.complete))).toBe(true)
    // The same rows tick for the Gear that does show them.
    const p = model(phone, progress(['c0/c'], ['c0/drill-c']))
    expect(p.lessons.find((l) => l.slug === 'c0/c')).toMatchObject({ read: true })
    expect(p.lessons.find((l) => l.slug === 'c0/c')?.assignments[0]).toMatchObject({ slug: 'c0/drill-c', complete: true })
  })

  it('keeps lesson rows and assignment rows apart: a lesson slug in the assignment set, or the reverse, ticks nothing', () => {
    const m = model(camera, progress(['c0/chk', 'c0/drill-a'], ['c0/a', 'c0/b']))
    expect(m.lessons.every((l) => !l.read)).toBe(true)
    expect([...m.lessons.flatMap((l) => l.assignments), ...cps(m), ...caps(m)].every((a) => !a.complete)).toBe(true)
  })

  it('does not mutate the progress sets or the catalog', () => {
    const p = progress(READ, DONE)
    const before = JSON.stringify(catalog)
    coursePageModel(catalog, 'c0', camera, p)
    expect([...p.readLessons]).toEqual(READ)
    expect([...p.completedAssignments]).toEqual(DONE)
    expect(JSON.stringify(catalog)).toBe(before)
  })
})

describe('lessonPageModel ticks', () => {
  const outline = (g = camera, lesson = 'b', p = progress(READ, DONE)) => lessonPageModel(catalog, 'c0', lesson, g, p)?.outline.map((o) => [o.title, o.read])

  it('marks each outline entry read from the progress rows, the current lesson included', () => {
    expect(outline()).toEqual([['Lesson a', true], ['Lesson b', false], ['Lesson d', true]])
    expect(outline(camera, 'a')).toEqual([['Lesson a', true], ['Lesson b', false], ['Lesson d', true]])
  })

  it('ticks nothing without progress and ignores orphaned and other-device slugs', () => {
    expect(lessonPageModel(catalog, 'c0', 'b', camera)?.outline.every((o) => !o.read)).toBe(true)
    expect(outline(camera, 'b', progress(['c0/ghost', 'c0/c', 'x/y']))?.every(([, read]) => read === false)).toBe(true)
  })

  it('shows read for the outline of the Gear\'s own lessons only', () => {
    expect(outline(phone, 'a', progress(['c0/b', 'c0/c']))).toEqual([['Lesson a', false], ['Lesson c', true], ['Lesson d', false]])
    expect(outline(none, 'a', progress(['c0/b', 'c0/c']))).toEqual([['Lesson a', false], ['Lesson b', true], ['Lesson c', true], ['Lesson d', false]])
  })

  it('marks the lesson page\'s Assignments rows complete', () => {
    const m = lessonPageModel(catalog, 'c0', 'b', camera, progress(READ, DONE))
    expect(m?.assignments.map((a) => [a.slug, a.complete])).toEqual([['c0/drill-b', false], ['c0/drill-bd', true]])
    expect(lessonPageModel(catalog, 'c0', 'b', camera)?.assignments.every((a) => !a.complete)).toBe(true)
  })

  it('still builds the outline for a lesson for the other device, ticks from the same rows', () => {
    const m = lessonPageModel(catalog, 'c0', 'c', camera, progress(READ))
    expect(m?.outline.map((o) => [o.title, o.read])).toEqual([['Lesson a', true], ['Lesson b', false], ['Lesson d', true]])
  })
})

describe('ticks render with a text alternative, not colour alone', () => {
  const courseHtml = (p = progress(READ, DONE)) => renderToStaticMarkup(createElement(CourseView, { model: model(camera, p), gearName: 'Nikon Z30' }))
  const lessonHtml = (p = progress(READ, DONE)) => {
    const m = lessonPageModel(catalog, 'c0', 'b', camera, p)
    if (!m) throw new Error('model')
    return renderToStaticMarkup(createElement(LessonView, { model: m }))
  }
  const read = (rows: string[]) => rows.map((r) => /\bRead\b/.test(r))
  const complete = (rows: string[]) => rows.map((r) => /\bComplete\b/.test(r))

  it('course page: a read lesson says "Read" in its row, an unread one does not, and the link name stays the title', () => {
    const html = courseHtml()
    expect(read(rowsOf(html, 'Lesson a'))).toEqual([true])
    expect(read(rowsOf(html, 'Lesson b'))).toEqual([false])
    expect(read(rowsOf(html, 'Lesson d'))).toEqual([true])
    expect(rowsOf(html, 'Lesson a')[0]).toContain('1 min read') // the existing meta stays
    expect(links(html).map((l) => l.name)).toEqual(expect.arrayContaining(['Lesson a', 'Lesson b', 'Lesson d']))
    expect(links(html).filter((l) => /Read|Complete/.test(l.name))).toEqual([])
  })

  it('course page: assignments, checkpoints and the capstone say "Complete" only when complete', () => {
    const html = courseHtml()
    expect(complete(rowsOf(html, 'Assignment drill-bd'))).toEqual([true, true]) // listed under b and d
    expect(complete(rowsOf(html, 'Assignment drill-a'))).toEqual([false])
    expect(complete(rowsOf(html, 'Assignment chk'))).toEqual([true])
    expect(complete(rowsOf(html, 'Assignment cap'))).toEqual([false])
    expect(rowsOf(html, 'Assignment chk')[0]).toContain('2 shots')
  })

  it('course page: one decorative icon per tick (6 here), and a new learner sees no tick at all', () => {
    const svgs = (h: string) => h.match(/<svg[^>]*>/g) ?? []
    const fresh = courseHtml(progress())
    const ticked = courseHtml()
    // Read a and d, Complete drill-bd twice (under b and d), Complete chk, plus U2's tick disc on d (read, drill complete).
    expect(svgs(ticked).length - svgs(fresh).length).toBe(6)
    for (const s of svgs(ticked)) expect(s).toContain('aria-hidden="true"')
    expect(fresh).not.toMatch(/\bComplete\b/)
    expect(['Lesson a', 'Lesson b', 'Lesson d'].flatMap((t) => rowsOf(fresh, t)).some((r) => /\bRead\b/.test(r))).toBe(false)
  })

  it('compact outline: a read lesson gets a hidden "Read" beside the link, whose name stays the bare title', () => {
    const html = lessonHtml()
    // Two outlines render (drawer and column), so each title has two rows.
    expect(read(rowsOf(html, 'Lesson a'))).toEqual([true, true])
    expect(read(rowsOf(html, 'Lesson b'))).toEqual([false, false])
    expect(read(rowsOf(html, 'Lesson d'))).toEqual([true, true])
    const out = links(html).filter((l) => l.name.startsWith('Lesson'))
    expect(out.map((l) => l.name)).toEqual(['Lesson a', 'Lesson b', 'Lesson d', 'Lesson a', 'Lesson b', 'Lesson d'])
  })

  it('compact outline: the "Read" word is visually hidden, outside the link, with an aria-hidden icon', () => {
    const html = renderToStaticMarkup(
      createElement(LessonOutline, { variant: 'compact', lessons: [{ href: '/learn/c0/a', title: 'Lesson a', current: true, read: true }, { href: '/learn/c0/b', title: 'Lesson b', current: false, read: false }] }),
    )
    const [first, second] = html.split('</li>')
    expect(first).toMatch(/<\/a>.*<svg[^>]*aria-hidden="true"/s)
    expect(first).toMatch(/srOnly[^>]*>Read<\/span>/)
    expect(first).not.toMatch(/<a [^>]*>[^<]*Read/)
    expect(first).toContain('aria-current="page"')
    expect(second).not.toContain('Read')
    expect(second).not.toContain('<svg')
  })

  it('lesson page rail: AssignmentList says "Complete" for completed items only', () => {
    const m = lessonPageModel(catalog, 'c0', 'b', camera, progress(READ, DONE))
    const html = renderToStaticMarkup(createElement(AssignmentList, { items: m?.assignments ?? [], withKind: true }))
    expect(complete(rowsOf(html, 'Assignment drill-b'))).toEqual([false])
    expect(complete(rowsOf(html, 'Assignment drill-bd'))).toEqual([true])
    expect(rowsOf(html, 'Assignment drill-bd')[0]).toContain('Drill · 2 shots')
  })
})
