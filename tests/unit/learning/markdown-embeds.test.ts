import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from '@/domains/learning'

type Props = Parameters<typeof Markdown>[0]
// `embeds` is a new prop (V2); cast until the implementer adds it to the props type.
const render = (source: string, embeds?: boolean) => renderToStaticMarkup(createElement(Markdown, { source, embeds } as Props))
const on = (source: string) => render(source, true)
const block = (src: string) => '```embed\n' + src + '\n```'

const DOF = (extra = '') => block(`name: aperture-dof${extra}`)
const OPENINGS = block('name: aperture-openings')
const tag = (html: string, name: string) => new RegExp(`<${name}\\b[^>]*>`).exec(html)?.[0] ?? ''
const attr = (t: string, a: string) => new RegExp(`\\s${a}="([^"]*)"`).exec(t)?.[1]
const NOTHING = (html: string) => {
  expect(html).not.toContain('data-embed')
  expect(html).not.toContain('<pre')
  expect(html).not.toContain('<figure')
  expect(html).not.toContain('<svg')
}

describe('Markdown embeds: aperture-dof demo', () => {
  const html = on(DOF('\nstart: 8'))
  const input = tag(html, 'input')
  it('renders the demo figure, named "Aperture demo", and no code block', () => {
    expect(html).toMatch(/<figure[^>]*data-embed="aperture-dof"/)
    expect(html).toMatch(/<figure[^>]*aria-label="Aperture demo"/)
    expect(html).not.toContain('<pre')
  })
  it('renders a range input at start 8 with the f-number as aria-valuetext, disabled before hydration', () => {
    expect(attr(input, 'type')).toBe('range')
    expect(attr(input, 'min')).toBe('0')
    expect(attr(input, 'max')).toBe('6')
    expect(attr(input, 'step')).toBe('1')
    expect(attr(input, 'value')).toBe('3')
    expect(attr(input, 'aria-valuetext')).toBe('f/8')
    expect(input).toMatch(/\sdisabled(=""|\s|>)/)
  })
  it('names the slider with a visible label "Aperture" whose for matches the input id', () => {
    const id = attr(input, 'id')
    expect(id).toBeTruthy()
    expect(html).toContain(`<label for="${id}">Aperture</label>`)
  })
  it('blurs the scene by the stop (stdDeviation 3.5), draws the opening radius 10.5, and shows the f/8 explanation in a polite live region', () => {
    expect(html).toContain('stdDeviation="3.5"')
    expect(html).toContain('r="10.5"')
    expect(html).toMatch(/<[a-z]+[^>]*aria-live="polite"[^>]*>Middle opening: less light, and the background sits between soft and sharp\.</)
  })
  it('shows the current value and the seven-number scale, hidden from assistive tech', () => {
    expect(html).toMatch(/<[a-z]+[^>]*aria-hidden="true"[^>]*>f\/8</)
    for (const n of ['3.5', '4', '5.6', '8', '11', '16', '22']) expect(html).toContain(`>${n}<`)
  })
  it('hides the decorative scene SVG from assistive tech', () => {
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
    expect(html).not.toMatch(/<svg[^>]*role="img"/)
  })
  it('uses the default start 5.6 with no start given', () => {
    const h = on(DOF())
    const i = tag(h, 'input')
    expect(attr(i, 'aria-valuetext')).toBe('f/5.6')
    expect(attr(i, 'value')).toBe('2')
    expect(h).toContain('stdDeviation="5"')
    expect(h).toContain('Fairly wide opening')
  })
  it.each([
    [3.5, 0, 'f/3.5', '8', 'Widest opening on the 16-50 kit zoom'],
    [22, 6, 'f/22', '0.5', 'Narrowest opening'],
  ])('start %s renders index %i, %s, blur %s and its own explanation', (start, index, label, blur, text) => {
    const h = on(DOF(`\nstart: ${start}`))
    const i = tag(h, 'input')
    expect(attr(i, 'value')).toBe(String(index))
    expect(attr(i, 'aria-valuetext')).toBe(label)
    expect(h).toContain(`stdDeviation="${blur}"`)
    expect(h).toContain(text)
  })
  it('gives two demos on one page distinct input ids and filter ids that only hold [a-zA-Z0-9-]', () => {
    const h = on(`${DOF()}\n\n${DOF('\nstart: 8')}`)
    const ids = [...h.matchAll(/<input[^>]*\sid="([^"]*)"/g)].map((m) => m[1])
    const filters = [...h.matchAll(/<filter[^>]*\sid="([^"]*)"/g)].map((m) => m[1])
    expect(new Set(ids).size).toBe(2)
    expect(new Set(filters).size).toBe(2)
    for (const f of filters) {
      expect(f).toMatch(/^blur-[a-zA-Z0-9-]*$/)
      expect(h).toContain(`filter="url(#${f})"`)
    }
  })
  it('keeps the surrounding Markdown', () => {
    const h = on(`Before.\n\n${DOF()}\n\nAfter.`)
    expect(h).toContain('<p>Before.</p>')
    expect(h).toContain('<p>After.</p>')
  })
})

describe('Markdown embeds: aperture-openings diagram', () => {
  const html = on(OPENINGS)
  it('renders the diagram figure with an image role and the fixed aria-label', () => {
    expect(html).toMatch(/<figure[^>]*data-embed="aperture-openings"/)
    expect(html).toMatch(/<svg[^>]*role="img"/)
    expect(html).toContain('aria-label="Three lens openings side by side: f/2.8 is wide, f/8 is medium, f/16 is narrow."')
    expect(html).not.toContain('<pre')
  })
  it('labels the three openings with f-numbers and words', () => {
    const texts = [...html.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((m) => m[1])
    expect(texts).toEqual(expect.arrayContaining(['f/2.8', 'f/8', 'f/16', 'wide', 'medium', 'narrow']))
  })
  it('draws the opening radii 30, 10.5 and 5.5 from the shared model', () => {
    for (const r of ['30', '10.5', '5.5']) expect(html).toContain(`r="${r}"`)
  })
  it('has the fixed caption in a figcaption and no slider or script', () => {
    expect(html).toMatch(/<figcaption[\s\S]*A small f-number is a wide opening; a big f-number is a narrow one\.[\s\S]*<\/figcaption>/)
    expect(html).not.toContain('<input')
    expect(html).not.toContain('<script')
  })
})

describe('Markdown embeds: no hard-coded colour, style string or raw markup', () => {
  it.each([
    ['aperture-dof', on(DOF('\nstart: 3.5'))],
    ['aperture-dof at f/22', on(DOF('\nstart: 22'))],
    ['aperture-openings', on(OPENINGS)],
  ])('%s', (_n, html) => {
    expect(html).toMatch(/data-embed=/)
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b/)
    expect(html).not.toMatch(/\bstyle=/)
    expect(html).not.toMatch(/rgb\(|hsl\(/i)
    expect(html).not.toContain('<script')
    expect(html).not.toMatch(/\son[a-z]+=/i)
    expect(html).not.toMatch(/\bhref=|<a\b/)
  })
})

describe('Markdown embeds: ordinary code blocks are unchanged', () => {
  it.each([true, false])('renders a ts fence as pre and code with a language class (embeds=%s)', (flag) => {
    const html = render('```ts\nconst a = 1\n```', flag)
    expect(html).toContain('<pre><code class="language-ts">')
    expect(html).toContain('const a = 1')
  })
  it('renders a fence with no language as pre and code', () => {
    expect(on('```\nplain\n```')).toContain('<pre><code>plain')
  })
  it('does not treat a language that only starts with "embed" as an embed', () => {
    const html = on('```embedded\nname: aperture-dof\n```')
    expect(html).toContain('<pre>')
    expect(html).not.toContain('data-embed')
  })
  it('renders an embed example inside a longer fence as code, not as an embed', () => {
    const html = on('````md\n```embed\nname: aperture-dof\n```\n````')
    expect(html).toContain('<pre>')
    expect(html).not.toContain('data-embed')
  })
  it('renders inline code unchanged', () => {
    expect(on('Use `embed` here.')).toContain('<code>embed</code>')
  })
})

describe('Markdown embeds: rejected embeds render nothing at all', () => {
  it.each([
    ['unknown name', 'name: nope'],
    ['missing name', 'start: 8'],
    ['start not a stop', 'name: aperture-dof\nstart: 6.3'],
    ['start a string', 'name: aperture-dof\nstart: "5.6"'],
    ['start carrying markup', 'name: aperture-dof\nstart: "<b>x</b>"'],
    ['start carrying a URL', 'name: aperture-dof\nstart: https://x'],
    ['extra key', 'name: aperture-dof\ncaption: x'],
    ['any key on aperture-openings', 'name: aperture-openings\nstart: 8'],
    ['YAML that does not parse', 'name: [unclosed'],
    ['YAML that is a list', '- aperture-dof'],
    ['!!js/function tag', 'name: aperture-dof\nstart: !!js/function "function(){}"'],
    ['empty block', ''],
  ])('%s', (_l, src) => {
    const html = on(block(src))
    NOTHING(html)
    expect(html).not.toContain('<p></p>')
  })
  it('keeps the surrounding text when it drops an embed', () => {
    const html = on(`Before.\n\n${block('name: nope')}\n\nAfter.`)
    expect(html).toContain('Before.')
    expect(html).toContain('After.')
    NOTHING(html)
  })
})

describe('Markdown embeds: embeds nested in a quote or list render nothing (the content check rejects them)', () => {
  it.each([
    ['a blockquote', '> ```embed\n> name: aperture-dof\n> ```'],
    ['a list item', '- ```embed\n  name: aperture-dof\n  ```'],
    ['an indented continuation of a list item', '- item\n\n  ```embed\n  name: aperture-dof\n  ```'],
    ['a "* " list item', '* ```embed\n  name: aperture-dof\n  ```'],
    ['a "+ " list item', '+ ```embed\n  name: aperture-dof\n  ```'],
    ['a "1. " ordered item', '1. ```embed\n   name: aperture-dof\n   ```'],
    ['a "1) " ordered item', '1) ```embed\n   name: aperture-dof\n   ```'],
    ['a blockquote with a ~~~ fence', '> ~~~embed\n> name: aperture-dof\n> ~~~'],
    ['a doubly nested blockquote', '>> ```embed\n>> name: aperture-dof\n>> ```'],
    ['an ordered item with a fence indented 4 spaces', '1. item\n\n    ```embed\n    name: aperture-dof\n    ```'],
    ['a bullet item with a fence indented 4 spaces', '- item\n\n    ```embed\n    name: aperture-dof\n    ```'],
    ['a bullet item with a tab-indented fence', '- item\n\n\t```embed\n\tname: aperture-dof\n\t```'],
  ])('%s', (_l, src) => {
    NOTHING(on(src))
  })
})

describe('Markdown embeds: off by default (assignments and gear tips)', () => {
  it.each([
    ['prop omitted', undefined],
    ['prop false', false],
  ])('a valid demo renders nothing (%s)', (_l, flag) => {
    NOTHING(render(DOF('\nstart: 8'), flag))
  })
  it('a valid diagram renders nothing when embeds are off', () => {
    NOTHING(render(OPENINGS))
  })
  it('keeps surrounding text and does not leak the embed YAML as text', () => {
    const html = render(`Before.\n\n${DOF()}\n\nAfter.`)
    expect(html).toContain('Before.')
    expect(html).toContain('After.')
    expect(html).not.toContain('aperture-dof')
  })
})
