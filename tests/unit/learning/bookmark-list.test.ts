import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { learnHomeModel, lessonPageModel, type BookmarkItem, type Catalog } from '@/domains/learning'
import { BookmarkList } from '@/domains/learning/ui/BookmarkList'
import { LearnHomeView, LessonView } from '@/domains/learning/ui/views'

// N3 Learn home Bookmarks section (BookmarkList, spec §7) and its slots in LearnHomeView and LessonView (spec §7, §9).
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
const item = (slug: string, title: string, courseTitle: string): BookmarkItem => ({ slug, title, courseTitle, href: `/learn/${slug}` })
const items = [item('composition/leading-lines', 'Leading lines', 'Composition'), item('exposure/aperture', 'Aperture', 'Exposure'), item('composition/framing', 'Framing', 'Composition')]
const list = (i: BookmarkItem[]) => text(renderToStaticMarkup(createElement(BookmarkList, { items: i })))
const links = (html: string) => [...html.matchAll(/<a[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((m) => ({ href: m[1], name: m[2] }))

describe('BookmarkList', () => {
  it('is a region labelled by an h2 "Bookmarks", with a list named by the same heading', () => {
    const html = list(items)
    expect(html).toContain('<section aria-labelledby="bookmarks-heading"')
    expect(html).toMatch(/<h2[^>]*id="bookmarks-heading"[^>]*>Bookmarks<\/h2>/)
    expect(html).toMatch(/<ul[^>]*aria-labelledby="bookmarks-heading"/)
  })

  it('renders one lesson-title link per Bookmark to its lesson, in the order given (newest first), with the course title in the row', () => {
    const html = list(items)
    expect(links(html)).toEqual([
      { href: '/learn/composition/leading-lines', name: 'Leading lines' },
      { href: '/learn/exposure/aperture', name: 'Aperture' },
      { href: '/learn/composition/framing', name: 'Framing' },
    ])
    expect(html.split('<li').length - 1).toBe(3)
    expect(html).toContain('Exposure')
  })

  it('renders nothing at all for an empty list: no heading, no empty-state copy', () => {
    expect(list([])).toBe('')
  })

  it('does not render a title as markup (a hostile title stays text)', () => {
    const html = list([item('c/x', '<img src=x onerror=alert(1)>', 'Course')])
    expect(html).not.toContain('<img')
  })
})

describe('LearnHomeView bookmarks slot', () => {
  const catalog: Catalog = { profiles: [], courses: [{ slug: 'composition', order: 1, title: 'Composition', summary: 's', file: 'f' }], lessons: [], assignments: [], tips: [] }
  const model = learnHomeModel(catalog, { status: 'none' })
  const home = (bookmarks?: ReturnType<typeof createElement> | null) =>
    text(renderToStaticMarkup(createElement(LearnHomeView, { model, continueCard: createElement('section', { 'aria-label': 'Continue' }, 'continue'), bookmarks })))

  it('places Bookmarks after Continue and before the Courses heading', () => {
    const html = home(createElement(BookmarkList, { items }))
    const at = (needle: string) => html.indexOf(needle)
    expect(at('aria-label="Continue"')).toBeGreaterThan(-1)
    expect(at('aria-labelledby="bookmarks-heading"')).toBeGreaterThan(at('aria-label="Continue"'))
    expect(at('id="courses-heading"')).toBeGreaterThan(at('aria-labelledby="bookmarks-heading"'))
  })

  it('shows no Bookmarks region when the slot is empty or the list is empty', () => {
    expect(home()).not.toContain('Bookmarks')
    expect(home(null)).not.toContain('Bookmarks')
    expect(home(createElement(BookmarkList, { items: [] }))).not.toContain('Bookmarks')
  })
})

describe('LessonView bookmark slot', () => {
  const catalog: Catalog = {
    profiles: [],
    courses: [{ slug: 'c1', order: 1, title: 'Course', summary: 's', file: 'f' }],
    lessons: [{ slug: 'c1/a', course: 'c1', title: 'Lesson a', order: 1, device: 'any', assignments: [], body: 'Hello', file: 'f' }],
    assignments: [],
    tips: [],
  }
  const model = lessonPageModel(catalog, 'c1', 'a', { status: 'none' })

  it('renders the slot inside the header, after the h1 and the reading time', () => {
    if (!model) throw new Error('fixture lesson missing')
    const html = text(renderToStaticMarkup(createElement(LessonView, { model, bookmark: createElement('span', { id: 'bm' }, 'slot') })))
    const header = /<header[^>]*>([\s\S]*?)<\/header>/.exec(html)?.[1] ?? ''
    expect(header).toContain('id="bm"')
    expect(header.indexOf('id="bm"')).toBeGreaterThan(header.indexOf('min read'))
    expect(header.indexOf('min read')).toBeGreaterThan(header.indexOf('</h1>'))
  })

  it('renders no bookmark markup when the slot is absent (state unreadable: the toggle is simply missing)', () => {
    if (!model) throw new Error('fixture lesson missing')
    const html = renderToStaticMarkup(createElement(LessonView, { model }))
    expect(html).not.toContain('Bookmark')
  })
})
