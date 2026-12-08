import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { learnHomeModel, resumeLesson, type Catalog } from '@/domains/learning'
import { ResumeLine } from '@/domains/learning/ui/ResumeLine'
import { LearnHomeView } from '@/domains/learning/ui/views'
import { db, USER_ID } from '../shots/support'
import { camera, catalog, gearError, links, none, phone, progress, words } from './nav-fixtures'

// N2 Resume (design spec N2 §3 "Resume rules, pinned for tests"). Camera sequence: c0/a c0/b c0/d, c4/x c4/y, tail/z.
const target = (c: string, s: string) => ({ title: `Lesson ${s}`, href: `/learn/${c}/${s}`, courseTitle: `Course ${c}` })
const ALL_CAMERA = ['c0/a', 'c0/b', 'c0/d', 'c4/x', 'c4/y', 'tail/z']

describe('resumeLesson', () => {
  it('rule 4: with nothing read, points to the first lesson of the sequence', () => {
    expect(resumeLesson(catalog, camera, progress())).toEqual(target('c0', 'a'))
    expect(resumeLesson(catalog, phone, progress())).toEqual(target('c0', 'a'))
  })

  it('rule 2: after the most recently read lesson, the next unread one, with its course title', () => {
    expect(resumeLesson(catalog, camera, progress(['c0/a']))).toEqual(target('c0', 'b'))
    expect(resumeLesson(catalog, camera, progress(['c0/b', 'c0/a']))).toEqual(target('c0', 'd')) // latest first: b
  })

  it('follows read_at order, not catalog order: the anchor is the first entry of readOrder', () => {
    expect(resumeLesson(catalog, camera, progress(['c0/d', 'c0/a']))).toEqual(target('c4', 'x')) // anchor d
    expect(resumeLesson(catalog, camera, progress(['c0/a', 'c0/d']))).toEqual(target('c0', 'b')) // anchor a
  })

  it('skips read lessons after the anchor and crosses into the next course', () => {
    expect(resumeLesson(catalog, camera, progress(['c0/b', 'c0/d']))).toEqual(target('c4', 'x'))
    expect(resumeLesson(catalog, camera, progress(['c0/d', 'c0/a', 'c0/b']))).toEqual(target('c4', 'x'))
  })

  it('crosses courses that have no visible lessons', () => {
    expect(resumeLesson(catalog, camera, progress(['c0/d']))).toEqual(target('c4', 'x')) // ph-only and empty skipped
    expect(resumeLesson(catalog, phone, progress(['c0/d']))).toEqual(target('ph-only', 'p1'))
  })

  it('rule 3: wraps to the first unread lesson from the start when none is left after the anchor', () => {
    expect(resumeLesson(catalog, camera, progress(['tail/z', 'c4/y', 'c4/x']))).toEqual(target('c0', 'a'))
    expect(resumeLesson(catalog, camera, progress(['c4/y', 'tail/z', 'c0/a', 'c4/x']))).toEqual(target('c0', 'b'))
  })

  it('rule 5: is null when every visible lesson is read, even if a hidden lesson is not', () => {
    expect(resumeLesson(catalog, camera, progress(ALL_CAMERA))).toBeNull() // c0/c and ph-only/p1 (phone) stay unread
    expect(resumeLesson(catalog, phone, progress(['c0/a', 'c0/c', 'c0/d', 'ph-only/p1', 'c4/x']))).toBeNull()
  })

  it('is not null when only a lesson hidden for this Gear is read', () => {
    expect(resumeLesson(catalog, camera, progress(['c0/c', 'ph-only/p1']))).toEqual(target('c0', 'a'))
  })

  it('rule 1: skips orphaned slugs and other-device lessons at the head of readOrder, using the next most recent', () => {
    expect(resumeLesson(catalog, camera, progress(['gone/x', 'c0/c', 'c0/a']))).toEqual(target('c0', 'b'))
    expect(resumeLesson(catalog, camera, progress(['c0/ghost', 'c0/b', 'c0/a']))).toEqual(target('c0', 'd'))
  })

  it('treats a progress set with only orphaned or other-device slugs as a new learner', () => {
    expect(resumeLesson(catalog, camera, progress(['gone/x', 'c0/c', 'c0/a/extra', 'C0/A']))).toEqual(target('c0', 'a'))
  })

  it('includes every lesson with no Gear or a Gear error', () => {
    for (const g of [none, gearError]) {
      expect(resumeLesson(catalog, g, progress(['c0/b']))).toEqual(target('c0', 'c'))
      expect(resumeLesson(catalog, g, progress(['c0/d']))).toEqual(target('ph-only', 'p1'))
    }
  })

  it('is null for an empty catalog and for a catalog where every lesson is hidden for the Gear', () => {
    expect(resumeLesson({ ...catalog, courses: [], lessons: [], assignments: [] }, camera, progress())).toBeNull()
    const phoneOnly: Catalog = { ...catalog, lessons: catalog.lessons.filter((l) => l.device === 'phone') }
    expect(resumeLesson(phoneOnly, camera, progress())).toBeNull()
  })

  it('never offers an assignment-only course: courses without lessons do not matter', () => {
    const c: Catalog = { ...catalog, lessons: catalog.lessons.filter((l) => l.course === 'empty') }
    expect(resumeLesson(c, camera, progress())).toBeNull()
  })

  it('does not mutate the progress or the catalog', () => {
    const p = progress(['c0/b', 'c0/a'])
    const before = JSON.stringify(catalog)
    resumeLesson(catalog, camera, p)
    expect(p.readOrder).toEqual(['c0/b', 'c0/a'])
    expect([...p.readLessons]).toEqual(['c0/b', 'c0/a'])
    expect(JSON.stringify(catalog)).toBe(before)
  })
})

describe('ResumeLine and Learn home', () => {
  const home = (resume?: ReturnType<typeof target> | null, continueCard?: string) =>
    renderToStaticMarkup(
      createElement(LearnHomeView, {
        model: learnHomeModel(catalog, camera),
        resume,
        continueCard: continueCard ? createElement('section', { 'aria-label': 'Continue' }, continueCard) : undefined,
      }),
    )

  it('ResumeLine is one link named "Next unread lesson: <title>" to the lesson, then the course title as plain text', () => {
    const html = renderToStaticMarkup(createElement(ResumeLine, { resume: target('c0', 'b') }))
    expect(links(html)).toEqual([{ href: '/learn/c0/b', name: 'Next unread lesson: Lesson b' }])
    expect(words(html)).toMatch(/^Next unread lesson: Lesson b\s*· Course c0$/)
    expect(html).toMatch(/^<p[ >]/)
    expect(html).not.toMatch(/<a [^>]*>[^<]*Course c0/) // the course is not part of the link
    for (const s of html.match(/<svg[^>]*>/g) ?? []) expect(s).toContain('aria-hidden="true"')
  })

  it('Learn home shows the resume line between the heading and the Continue card', () => {
    const html = home(target('c0', 'a'), 'CARD')
    const resume = html.indexOf('Next unread lesson')
    expect(html.indexOf('<h1')).toBeLessThan(resume)
    expect(resume).toBeLessThan(html.indexOf('aria-label="Continue"'))
    expect(html.indexOf('aria-label="Continue"')).toBeLessThan(html.indexOf('id="courses-heading"'))
  })

  it('Learn home shows the resume line without a Continue card', () => {
    const html = home(target('c0', 'a'))
    expect(links(html)).toContainEqual({ href: '/learn/c0/a', name: 'Next unread lesson: Lesson a' })
    expect(html).not.toContain('aria-label="Continue"')
  })

  it('Learn home has no resume line when resume is null or absent, and says nothing in its place', () => {
    for (const r of [null, undefined]) {
      const html = home(r)
      expect(html).not.toContain('Next unread lesson')
      expect(html).toContain('id="courses-heading"')
    }
  })
})

// loadProgress feeds resume: lesson_progress is read with read_at, latest first, so readOrder starts at the anchor.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))

describe('loadProgress readOrder', () => {
  beforeEach(() => db.reset())

  const load = async () => (await import('@/domains/learning')).loadProgress()

  it('selects read_at and orders lesson_progress latest first, with a stable slug tie-break', async () => {
    db.results['lesson_progress.select'] = { rows: [{ lesson_slug: 'c0/b', read_at: '2026-10-03T00:00:00Z' }, { lesson_slug: 'c0/a', read_at: '2026-10-01T00:00:00Z' }] }
    await load()
    const call = db.of('lesson_progress', 'select')[0]
    const select = call?.chain.find((c) => c[0] === 'select')
    expect(String(select?.[1])).toContain('read_at')
    expect(String(select?.[1])).toContain('lesson_slug')
    const orders = (call?.chain ?? []).filter((c) => c[0] === 'order')
    expect(orders[0]?.slice(1)).toEqual(['read_at', { ascending: false }])
    expect(orders[1]?.slice(1)).toEqual(['lesson_slug', { ascending: true }])
  })

  it('returns the slugs in the order the database gave them, next to the unchanged sets', async () => {
    db.results['lesson_progress.select'] = { rows: [{ lesson_slug: 'c0/b', read_at: '2026-10-03T00:00:00Z' }, { lesson_slug: 'c0/a', read_at: '2026-10-01T00:00:00Z' }] }
    db.results['assignment_progress.select'] = { rows: [{ assignment_slug: 'c0/chk' }] }
    const p = await load()
    expect(p.readOrder).toEqual(['c0/b', 'c0/a'])
    expect([...p.readLessons].sort()).toEqual(['c0/a', 'c0/b'])
    expect([...p.completedAssignments]).toEqual(['c0/chk'])
  })

  it('still scopes both reads to the signed-in user', async () => {
    await load()
    for (const t of ['lesson_progress', 'assignment_progress']) {
      expect(db.of(t, 'select')[0]?.chain).toContainEqual(['eq', 'user_id', USER_ID])
    }
  })

  it('gives an empty readOrder when signed out or when nothing is read', async () => {
    db.reset(null)
    expect((await load()).readOrder).toEqual([])
    db.reset()
    expect((await load()).readOrder).toEqual([])
  })

  it('throws, without leaking the message, when the read fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    db.results['lesson_progress.select'] = { error: { code: '57P01', message: 'secret db detail' } }
    await expect(load()).rejects.toThrow('loadProgress failed')
    expect(JSON.stringify((console.error as unknown as { mock: { calls: unknown[] } }).mock.calls)).not.toContain('secret db detail')
  })
})
