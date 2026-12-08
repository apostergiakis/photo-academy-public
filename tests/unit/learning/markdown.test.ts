import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from '@/domains/learning'

type Figures = NonNullable<Parameters<typeof Markdown>[0]['figures']>
const render = (source: string, figures?: Figures) => renderToStaticMarkup(createElement(Markdown, { source, figures }))

describe('Markdown', () => {
  it('renders ordinary Markdown as HTML', () => {
    const html = render('# Title\n\nSome **bold** text.\n\n- one\n- two')
    expect(html).toContain('<h1>Title</h1>')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<li>one</li>')
  })
  it('renders raw <script> as escaped text, not an element', () => {
    const html = render('Hello\n\n<script>alert(1)</script>')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<script>alert(1)</script>')
  })
  it('renders <img onerror> as text, not an element with a handler', () => {
    const html = render('<img src=x onerror=alert(1)>')
    expect(html).not.toContain('<img')
    expect(html).not.toMatch(/<[^>]*onerror=/)
  })
  it('renders inline raw HTML (iframe, style) as text, not elements', () => {
    const html = render('a <iframe src="https://evil.example"></iframe> b <style>*{display:none}</style>')
    expect(html).not.toContain('<iframe')
    expect(html).not.toContain('<style')
  })
  it('does not emit a javascript: link', () => {
    expect(render('[click](javascript:alert(1))')).not.toMatch(/href="javascript:/i)
  })
})

const credit = {
  author: 'Jane Doe',
  author_url: 'https://unsplash.com/@janedoe',
  source_url: 'https://unsplash.com/photos/abc123',
  licence: 'unsplash' as const,
  licence_url: 'https://unsplash.com/license',
  modified: 'resized' as const,
  retrieved: '2026-10-17',
}
const SRC = '/lessons/composition/rails.webp'
const entry = (over: Record<string, unknown> = {}, creditOver: Record<string, unknown> = {}) =>
  ({ src: SRC, caption: 'The rails pull the eye to the far end.', width: 1600, height: 1067, ...over, credit: { ...credit, ...creditOver } }) as Figures[number]
const IMG = `![Railway tracks narrowing to a point](${SRC})`
const figure = (html: string) => /<figure[\s\S]*<\/figure>/.exec(html)?.[0] ?? ''
const credited = (html: string) => /<figcaption[\s\S]*<\/figcaption>/.exec(html)?.[0].replace(/<[^>]+>/g, '') ?? ''
const NOTHING = (html: string) => {
  expect(html).not.toContain('<img')
  expect(html).not.toContain('<figure')
  expect(html).not.toContain('<p></p>')
}

describe('Markdown: GFM tables and lists', () => {
  it('renders a GFM table as table, thead and th (aperture lesson shape)', () => {
    const html = render('| f-number | Opening | Light |\n|---|---|---|\n| f/2.8 | wide | more |\n| f/16 | narrow | less |')
    expect(html).toContain('<table>')
    expect(html).toContain('<thead>')
    expect(html).toContain('<th>f-number</th>')
    expect(html).toContain('<td>f/2.8</td>')
  })
  it('renders ul, ol and nested lists as plain list markup (markers come from CSS)', () => {
    const html = render('- one\n  - nested\n- two\n\n1. first\n2. second')
    expect(html).toContain('<ul>')
    expect(html).toContain('<ol>')
    expect(html).toContain('<li>two</li>')
    expect(html).toContain('<li>nested</li>')
  })
})

describe('Markdown: lesson figures', () => {
  it('renders an allowed image with an entry as figure, img attributes and figcaption', () => {
    const html = render(`Intro.\n\n${IMG}\n\nAfter.`, [entry()])
    expect(html.match(/<figure/g)).toHaveLength(1)
    const img = /<img[^>]*>/.exec(html)?.[0] ?? ''
    expect(img).toContain(`src="${SRC}"`)
    expect(img).toContain('width="1600"')
    expect(img).toContain('height="1067"')
    expect(img).toContain('loading="lazy"')
    expect(img).toContain('decoding="async"')
    expect(img).toContain('alt="Railway tracks narrowing to a point"')
    expect(html).toMatch(/<figcaption[\s\S]*The rails pull the eye to the far end\.[\s\S]*Photo: [\s\S]*<\/figcaption>/)
    expect(html).toContain('Intro.')
    expect(html).toContain('After.')
  })
  it('never wraps the figure in a paragraph', () => {
    const html = render(IMG, [entry()])
    expect(html).not.toMatch(/<p>\s*<figure/)
    expect(html).not.toContain('<p></p>')
  })
  it('renders credit links to author, source site and licence: https only, rel noopener noreferrer, no target', () => {
    const f = figure(render(IMG, [entry()]))
    for (const [url, text] of [
      [credit.author_url, 'Jane Doe'],
      [credit.source_url, 'Unsplash'],
      [credit.licence_url, 'Unsplash License'],
    ]) {
      expect(f).toMatch(new RegExp(`<a (?=[^>]*href="${url}")(?=[^>]*rel="noopener noreferrer")[^>]*>${text}</a>`))
    }
    expect(f).not.toContain('target=')
  })
  it.each([
    ['unsplash', 'https://unsplash.com/license', 'Photo: Jane Doe, Unsplash, Unsplash License'],
    ['pexels', 'https://www.pexels.com/license/', 'Photo: Jane Doe, Pexels, Pexels License'],
    ['cc0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'Photo: Jane Doe, Wikimedia Commons, CC0 1.0'],
    ['pdm', 'https://creativecommons.org/publicdomain/mark/1.0/', 'Photo: Jane Doe, Wikimedia Commons, Public Domain Mark 1.0'],
    ['cc-by-4.0', 'https://creativecommons.org/licenses/by/4.0/', 'Photo: Jane Doe, Wikimedia Commons, CC BY 4.0'],
  ] as const)('credit line for licence %s', (licence, licence_url, line) => {
    const text = credited(render(IMG, [entry({}, { licence, licence_url })]))
    expect(text).toContain(line)
    expect(text).not.toContain(`${line},`)
  })
  it('appends ", cropped" only for modified cropped', () => {
    expect(credited(render(IMG, [entry({}, { modified: 'cropped' })]))).toContain('Unsplash License, cropped')
    expect(credited(render(IMG, [entry({}, { modified: 'resized' })]))).not.toContain('cropped')
    expect(credited(render(IMG, [entry({}, { modified: 'none' })]))).not.toContain('cropped')
  })
  it('renders an original photo as "Photo: original, taken for this lesson" with no link', () => {
    const f = figure(render(IMG, [entry({}, { licence: 'original' })]))
    expect(credited(f)).toContain('Photo: original, taken for this lesson')
    expect(/<figcaption[\s\S]*<\/figcaption>/.exec(f)?.[0]).not.toContain('<a')
  })
  it('renders an original .svg as "Diagram: original, made for this lesson" with no link', () => {
    const src = '/lessons/composition/stops.svg'
    const f = figure(render(`![Diagram of f-stops](${src})`, [entry({ src }, { licence: 'original', author_url: undefined, source_url: undefined, licence_url: undefined })]))
    expect(credited(f)).toContain('Diagram: original, made for this lesson')
    expect(/<figcaption[\s\S]*<\/figcaption>/.exec(f)?.[0]).not.toContain('<a')
  })
  it('renders a non-https credit URL as plain text, not a link', () => {
    const f = figure(render(IMG, [entry({}, { author_url: 'http://unsplash.com/@janedoe', source_url: 'javascript:alert(1)' })]))
    expect(credited(f)).toContain('Jane Doe')
    expect(f).not.toContain('http://unsplash.com/@janedoe')
    expect(f).not.toContain('javascript:')
    expect(f).toContain(credit.licence_url)
  })
  it('adds a portrait class when height exceeds width, and not for a landscape figure', () => {
    expect(figure(render(IMG, [entry({ width: 1067, height: 1600 })]))).toMatch(/<figure[^>]*class="[^"]*[Pp]ortrait/)
    expect(figure(render(IMG, [entry()]))).not.toMatch(/[Pp]ortrait/)
  })
  it('escapes markup in the caption and author instead of rendering it', () => {
    const html = render(IMG, [entry({ caption: '<script>alert(1)</script>' }, { author: '<b onclick=x>Eve</b>' })])
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<b ')
  })
})

describe('Markdown: rejected images render nothing', () => {
  it.each([
    ['external URL', '![Tracks](https://example.com/x.jpg)', [entry()]],
    ['external URL even with a matching entry', '![Tracks](https://example.com/lessons/composition/rails.webp)', [entry({ src: 'https://example.com/lessons/composition/rails.webp' })]],
    ['protocol-relative URL', '![Tracks](//example.com/lessons/composition/rails.webp)', [entry()]],
    ['javascript: URL', '![Tracks](javascript:alert(1))', [entry()]],
    ['data: URL', '![Tracks](data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=)', [entry()]],
    ['path in another course (no entry for it)', '![Tracks](/lessons/other/rails.webp)', [entry()]],
    ['path traversal, even with a matching entry', '![Tracks](/lessons/composition/../x.webp)', [entry({ src: '/lessons/composition/../x.webp' })]],
    ['path outside /lessons/, even with a matching entry', '![Tracks](/img/rails.webp)', [entry({ src: '/img/rails.webp' })]],
    ['jpg extension, even with a matching entry', '![Tracks](/lessons/composition/rails.jpg)', [entry({ src: '/lessons/composition/rails.jpg' })]],
    ['no figures entry for the src', IMG, [entry({ src: '/lessons/composition/other.webp' })]],
    ['empty figures list', IMG, []],
    ['no figures prop at all', IMG, undefined],
    ['empty alt text', `![](${SRC})`, [entry()]],
  ] as const)('%s', (_l, source, figures) => {
    NOTHING(render(source, figures as Figures | undefined))
  })
  it('keeps the surrounding text when it drops an image', () => {
    const html = render('Before.\n\n![Tracks](https://example.com/x.jpg)\n\nAfter.')
    expect(html).toContain('Before.')
    expect(html).toContain('After.')
    expect(html).not.toContain('<p></p>')
  })
  it('renders nothing for an image inside a sentence, even with an entry', () => {
    const html = render(`Look at ${IMG} here.`, [entry()])
    expect(html).not.toContain('<figure')
    expect(html).not.toContain('<img')
  })
  it('does not turn a link into an image: the default urlTransform still drops javascript: links', () => {
    expect(render('[click](javascript:alert(1))', [entry()])).not.toMatch(/href="javascript:/i)
  })
})
