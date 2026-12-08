import { describe, expect, it } from 'vitest'
import { parseLesson, validateCatalog } from '@/domains/learning'
import { OVERLAYS, overlayLines } from '@/domains/learning/domain/composition-grid'
import { EMBEDS, lessonEmbedProblems, parseEmbed } from '@/domains/learning/domain/embeds'
import { CLEAN, NOTHING, attr, block, isChecked, isDisabled, labels, lesson, live, off, radios, tags } from './demo-helpers'

type Any = Record<string, unknown>
type Line = { x1: number; y1: number; x2: number; y2: number }
const IMG = '/lessons/alpha/beach.webp'
const credit = {
  author: 'Jane Doe',
  author_url: 'https://unsplash.com/@janedoe',
  source_url: 'https://unsplash.com/photos/abc123',
  licence: 'unsplash',
  licence_url: 'https://unsplash.com/license',
  modified: 'resized',
  retrieved: '2026-10-17',
}
const ALT = 'A surfer walks along a wide beach at low tide'
const fig = (over: Any = {}) => ({ src: IMG, caption: 'The horizon sits on the lower third.', width: 1600, height: 1067, alt: ALT, credit, ...over })
const grid = (extra = '', image = IMG) => block(`name: composition-grid\nimage: ${image}${extra}`)
const FILE = 'courses/01-alpha/01-one.md'
const problems = (body: string, figures: Any[]) => lessonEmbedProblems({ file: FILE, body, figures } as Parameters<typeof lessonEmbedProblems>[0])

// Lines are compared as unordered sets of segments, each with its end points sorted, so the draw order is the implementer's choice.
const norm = (l: Line) => {
  const [a, b] = [[l.x1, l.y1], [l.x2, l.y2]].sort((p, q) => (p[0] ?? 0) - (q[0] ?? 0) || (p[1] ?? 0) - (q[1] ?? 0))
  return [a, b]
}
const segments = (lines: Line[]) => lines.map(norm).sort((p, q) => JSON.stringify(p).localeCompare(JSON.stringify(q)))
const expectLines = (got: Line[], want: Line[]) => {
  expect(got).toHaveLength(want.length)
  const g = segments(got)
  const w = segments(want)
  g.forEach((seg, i) => seg.forEach((pt, j) => pt?.forEach((n, k) => expect(n).toBeCloseTo(w[i]?.[j]?.[k] ?? NaN, 6))))
}
const v = (x: number, h: number): Line => ({ x1: x, y1: 0, x2: x, y2: h })
const hz = (y: number, w: number): Line => ({ x1: 0, y1: y, x2: w, y2: y })

describe('composition grid model (domain/composition-grid.ts)', () => {
  it('offers four overlays: off, thirds, golden, diagonals', () => {
    expect(OVERLAYS).toHaveLength(4)
  })
  it('draws no lines when off', () => {
    expect(overlayLines('off', 900, 600)).toEqual([])
  })
  it('draws the rule of thirds: x at w/3 and 2w/3 full height, y at h/3 and 2h/3 full width', () => {
    expectLines(overlayLines('thirds', 900, 600), [v(300, 600), v(600, 600), hz(200, 900), hz(400, 900)])
  })
  it('draws the thirds for a portrait frame too', () => {
    expectLines(overlayLines('thirds', 600, 900), [v(200, 900), v(400, 900), hz(300, 600), hz(600, 600)])
  })
  it('draws the golden ratio grid at 0.382 and 0.618, rounded to 0.1', () => {
    expectLines(overlayLines('golden', 1000, 500), [v(382, 500), v(618, 500), hz(191, 1000), hz(309, 1000)])
    expectLines(overlayLines('golden', 600, 400), [v(229.2, 400), v(370.8, 400), hz(152.8, 600), hz(247.2, 600)])
  })
  it('draws the two diagonals corner to corner', () => {
    expectLines(overlayLines('diagonals', 900, 600), [
      { x1: 0, y1: 0, x2: 900, y2: 600 },
      { x1: 900, y1: 0, x2: 0, y2: 600 },
    ])
  })
  it('keeps every line inside the frame', () => {
    for (const kind of ['thirds', 'golden', 'diagonals'] as const) {
      const lines = overlayLines(kind, 640, 480)
      expect(lines.length).toBeGreaterThan(0)
      for (const l of lines) for (const [x, max] of [[l.x1, 640], [l.x2, 640], [l.y1, 480], [l.y2, 480]] as const) expect(x >= 0 && x <= max).toBe(true)
    }
  })
})

describe('registry: composition-grid', () => {
  it('is a demo', () => {
    expect((EMBEDS as Record<string, { kind: string }>)['composition-grid']?.kind).toBe('demo')
  })
  it('takes an image and defaults start to "thirds"', () => {
    expect(parseEmbed('name: composition-grid\nimage: /lessons/composition/a.webp')).toEqual({
      ok: true,
      name: 'composition-grid',
      kind: 'demo',
      params: { image: '/lessons/composition/a.webp', start: 'thirds' },
    })
  })
  it.each(['off', 'thirds', 'golden', 'diagonals'])('accepts start %s', (start) => {
    expect(parseEmbed(`name: composition-grid\nimage: /lessons/composition/a.webp\nstart: ${start}`)).toMatchObject({ ok: true, params: { start } })
  })
  const OK = 'name: composition-grid\nimage: /lessons/composition/a.webp'
  it.each([
    ['no image', 'name: composition-grid'],
    ['an https URL', 'name: composition-grid\nimage: https://x/a.webp'],
    ['an http URL', 'name: composition-grid\nimage: http://x/a.webp'],
    ['a protocol-relative URL', 'name: composition-grid\nimage: //x/a.webp'],
    ['a javascript: URL', 'name: composition-grid\nimage: "javascript:alert(1)"'],
    ['a data: URL', 'name: composition-grid\nimage: "data:image/webp;base64,AAAA"'],
    ['path traversal', 'name: composition-grid\nimage: /lessons/../a.webp'],
    ['path traversal below a course', 'name: composition-grid\nimage: /lessons/c/../../x.webp'],
    ['a nested folder', 'name: composition-grid\nimage: /lessons/c/sub/a.webp'],
    ['a diagram (.svg)', 'name: composition-grid\nimage: /lessons/c/a.svg'],
    ['another extension (.jpg)', 'name: composition-grid\nimage: /lessons/c/a.jpg'],
    ['a query string', 'name: composition-grid\nimage: /lessons/c/a.webp?x=1'],
    ['a fragment', 'name: composition-grid\nimage: /lessons/c/a.webp#x'],
    ['upper case', 'name: composition-grid\nimage: /lessons/C/A.webp'],
    ['a trailing newline in the value', 'name: composition-grid\nimage: "/lessons/c/a.webp\\n"'],
    ['markup', 'name: composition-grid\nimage: "<img src=x onerror=alert(1)>"'],
    ['an attribute break', 'name: composition-grid\nimage: "/lessons/c/a.webp\\" onload=\\"x"'],
    ['a number', 'name: composition-grid\nimage: 5'],
    ['a list', 'name: composition-grid\nimage: [/lessons/c/a.webp]'],
    ['null', 'name: composition-grid\nimage: null'],
    ['start not in the list (grid)', `${OK}\nstart: grid`],
    ['start a different case (Thirds)', `${OK}\nstart: Thirds`],
    ['start a number', `${OK}\nstart: 3`],
    ['start markup', `${OK}\nstart: "<b>x</b>"`],
    ['an extra key (alt)', `${OK}\nalt: A photo`],
    ['an extra key (src)', `${OK}\nsrc: /lessons/c/b.webp`],
    ['a forged __proto__ key', `${OK}\n__proto__: {start: off}`],
  ])('rejects %s', (_l, src) => {
    expect(parseEmbed(OK).ok).toBe(true)
    expect(parseEmbed(src).ok).toBe(false)
  })
})

describe('figures entry: optional alt', () => {
  const lessonInput = { title: 'T', device: 'any', order: 1, assignments: [] }
  const withAlt = (alt: unknown) => ({ ...lessonInput, figures: [{ src: IMG, caption: 'c', width: 1600, height: 1067, alt, credit }] })
  it('accepts and keeps a non-empty alt', () => {
    expect(parseLesson(withAlt(ALT)).figures?.[0]).toMatchObject({ alt: ALT })
  })
  it('accepts a figure with no alt (alt is only needed when a grid uses it)', () => {
    const { alt, ...rest } = withAlt(ALT).figures[0] ?? {}
    void alt
    expect(parseLesson({ ...lessonInput, figures: [rest] }).figures).toHaveLength(1)
  })
  it.each([
    ['empty', ''],
    ['not a string', 5],
    ['null', null],
  ])('rejects an alt that is %s', (_l, alt) => {
    expect(parseLesson(withAlt(ALT)).figures?.[0]).toMatchObject({ alt: ALT })
    expect(() => parseLesson(withAlt(alt))).toThrow(/alt/)
  })
})

describe('content check: a composition-grid image must be one of the lesson figures', () => {
  const body = `Before.\n\n${grid()}\n\nAfter.`
  it('passes when the image is a figure with alt, and that figure is not shown elsewhere', () => {
    expect(problems(body, [fig()])).toEqual([])
  })
  it('counts the grid as the figure use in the body, so lessonFigureProblems adds no "not used" error', () => {
    const c = {
      courses: [{ slug: 'alpha', file: 'courses/01-alpha/course.md', title: 'A', order: 1, summary: 's' }],
      lessons: [{ slug: 'alpha/one', course: 'alpha', file: FILE, title: 'one', device: 'any', order: 1, assignments: ['drill'], body, figures: [fig()] }],
      assignments: [
        {
          slug: 'alpha/drill',
          course: 'alpha',
          file: 'courses/01-alpha/assignments/drill.md',
          title: 'd',
          kind: 'drill',
          covers: ['alpha/one'],
          device: 'any',
          shots_required: 3,
          objective: 'o',
          constraint: 'c',
          brief: 'b',
          body: 'Body.',
          self_check: ['a?', 'b?', 'c?'],
        },
      ],
      tips: [],
      profiles: [],
    }
    expect(validateCatalog(c as unknown as Parameters<typeof validateCatalog>[0])).toEqual([])
    const unused = { ...c, lessons: [{ ...c.lessons[0], body: 'No grid here.' }] }
    expect(validateCatalog(unused as unknown as Parameters<typeof validateCatalog>[0]).join('\n')).toContain('is not used in the body')
  })
  it('fails an image that is not in the lesson figures, with the file and the image named', () => {
    const out = problems(grid('', '/lessons/alpha/other.webp'), [fig()])
    expect(out).toEqual([`${FILE}: composition-grid image "/lessons/alpha/other.webp" is not one of this lesson's figures`])
  })
  it('fails when the lesson has no figures at all', () => {
    expect(problems(body, [])).toEqual([`${FILE}: composition-grid image "${IMG}" is not one of this lesson's figures`])
    expect(lessonEmbedProblems({ file: FILE, body }).join('\n')).toContain("is not one of this lesson's figures")
  })
  it("fails an image from another course's folder", () => {
    const out = problems(grid('', '/lessons/beta/beach.webp'), [fig()])
    expect(out.join('\n')).toContain("is not one of this lesson's figures")
  })
  it('fails a matching figure that has no alt', () => {
    const { alt, ...noAlt } = fig()
    void alt
    expect(problems(body, [noAlt])).toEqual([`${FILE}: figure "${IMG}" is used by composition-grid and needs alt`])
  })
  it.each(['', '   '])('fails a matching figure whose alt is %j', (alt) => {
    expect(problems(body, [fig({ alt })]).join('\n')).toContain('needs alt')
  })
  it('reports each bad grid and not the good one in the same body', () => {
    const two = `${grid()}\n\n${grid('', '/lessons/alpha/x.webp')}\n\n${grid('', '/lessons/alpha/y.webp')}`
    expect(problems(two, [fig()])).toHaveLength(2)
  })
  it('still reports a free URL as an invalid embed (the schema), once', () => {
    expect(problems(grid(), [fig()])).toEqual([])
    const out = problems(grid('', 'https://x/a.webp'), [fig()])
    expect(out).toHaveLength(1)
    expect(out[0]).toContain(FILE)
  })
})

describe('Markdown embeds: composition-grid demo, server default', () => {
  const html = lesson(grid(), [fig()])
  const rs = radios(html)
  it('renders a figure named "Composition grid demo", no code block', () => {
    expect(html).toMatch(/<figure[^>]*data-embed="composition-grid"/)
    expect(html).toMatch(/<figure[^>]*aria-label="Composition grid demo"/)
    expect(html).not.toContain('<pre')
  })
  it('renders the figure photo with its src, size and alt', () => {
    const img = tags(html, 'img')[0] ?? ''
    expect(attr(img, 'src')).toBe(IMG)
    expect(attr(img, 'width')).toBe('1600')
    expect(attr(img, 'height')).toBe('1067')
    expect(attr(img, 'alt')).toBe(ALT)
    expect(tags(html, 'img')).toHaveLength(1)
  })
  it('draws the thirds overlay by default: decorative svg, 4 halo and 4 grid lines', () => {
    const svg = tags(html, 'svg').find((t) => attr(t, 'data-overlay') !== undefined) ?? ''
    expect(attr(svg, 'data-overlay')).toBe('thirds')
    expect(svg).toContain('aria-hidden="true"')
    expect(attr(svg, 'viewBox')).toBe('0 0 1600 1067')
    const lines = tags(html, 'line')
    expect(lines.filter((t) => /class="[^"]*halo/.test(t))).toHaveLength(4)
    expect(lines.filter((t) => /class="[^"]*gridLine/.test(t))).toHaveLength(4)
  })
  it('renders the Grid group: legend, four radios Off Thirds Golden ratio Diagonals, Thirds checked, all disabled', () => {
    expect(html).toMatch(/<legend[^>]*>Grid<\/legend>/)
    expect(rs.map((r) => attr(r, 'value'))).toEqual(['off', 'thirds', 'golden', 'diagonals'])
    expect(rs.filter(isChecked).map((r) => attr(r, 'value'))).toEqual(['thirds'])
    for (const r of rs) expect(isDisabled(r)).toBe(true)
    expect(new Set(rs.map((r) => attr(r, 'name'))).size).toBe(1)
    const inner = labels(html)
    for (const [val, text] of [['off', 'Off'], ['thirds', 'Thirds'], ['golden', 'Golden ratio'], ['diagonals', 'Diagonals']] as const)
      expect(inner.some((l) => l.includes(`value="${val}"`) && l.includes(text))).toBe(true)
  })
  it('explains the thirds overlay in a polite live region', () => {
    expect(live(html)).toContain('Rule of thirds: two lines each way make nine equal boxes. Subjects often sit on a line or where two cross.')
  })
  it('keeps the figure caption and the credit line under the photo', () => {
    expect(html).toMatch(/<figcaption[\s\S]*The horizon sits on the lower third\.[\s\S]*<\/figcaption>/)
    expect(html).toContain('Jane Doe')
    expect(html).toContain('Unsplash License')
  })
  it.each([
    ['off', 0, 'Grid off: look at the photo on its own, then turn a grid on and compare.'],
    ['thirds', 4, 'Rule of thirds: two lines each way make nine equal boxes.'],
    ['golden', 4, 'Golden ratio grid: like thirds, but the lines sit closer to the centre, at about 0.38 and 0.62 of the frame.'],
    ['diagonals', 2, 'Diagonals: lines from corner to corner. Lines and subjects along them add energy.'],
  ])('start %s checks that radio, draws %i grid lines and shows its explanation', (start, n, text) => {
    const h = lesson(grid(`\nstart: ${start}`), [fig()])
    expect(radios(h).filter(isChecked).map((r) => attr(r, 'value'))).toEqual([start])
    expect(tags(h, 'svg').some((t) => attr(t, 'data-overlay') === start)).toBe(true)
    expect(tags(h, 'line').filter((t) => /class="[^"]*gridLine/.test(t))).toHaveLength(n)
    expect(live(h)).toContain(text)
    expect(tags(h, 'img')).toHaveLength(1)
  })
  it('golden lines sit at 0.382 and 0.618 of the frame', () => {
    const h = lesson(grid('\nstart: golden'), [fig({ width: 1000, height: 500 })])
    for (const n of ['382', '618', '191', '309']) expect(h).toMatch(new RegExp(`[xy][12]="${n}"`))
  })
  it('gives two grids on one page distinct radio group names', () => {
    const h = lesson(`${grid()}\n\n${grid('\nstart: off')}`, [fig()])
    expect(new Set(radios(h).map((r) => attr(r, 'name'))).size).toBe(2)
  })
  it('has no hard-coded colour, style string, script or handler', () => {
    CLEAN(html)
  })
})

describe('Markdown embeds: composition-grid renders nothing when unsafe, unmatched or off', () => {
  const ok = () => expect(lesson(grid(), [fig()])).toContain('data-embed="composition-grid"')
  it.each([
    ['an image not in the figures', grid('', '/lessons/alpha/other.webp')],
    ["another course's image", grid('', '/lessons/beta/beach.webp')],
    ['a free URL', grid('', 'https://x/a.webp')],
    ['a javascript: URL', grid('', '"javascript:alert(1)"')],
    ['path traversal', grid('', '/lessons/../beach.webp')],
    ['a bad start', grid('\nstart: grid')],
    ['an extra key', grid('\nalt: x')],
    ['no image', block('name: composition-grid')],
  ])('%s', (_l, src) => {
    ok()
    NOTHING(lesson(src, [fig()]))
  })
  it('renders nothing when the page has no figures', () => {
    ok()
    NOTHING(lesson(grid()))
  })
  it('renders nothing for a matching figure that has no alt', () => {
    ok()
    const { alt, ...noAlt } = fig()
    void alt
    NOTHING(lesson(grid(), [noAlt]))
  })
  it('renders nothing in an assignment or gear tip (embeds off)', () => {
    ok()
    NOTHING(off(grid()))
  })
  it('renders nothing when nested in a list', () => {
    ok()
    NOTHING(lesson(`- \`\`\`embed\n  name: composition-grid\n  image: ${IMG}\n  \`\`\``, [fig()]))
  })
})
