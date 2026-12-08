import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from '@/domains/learning'
import { EMBEDS, lessonEmbedProblems, parseEmbed } from '@/domains/learning/domain/embeds'

// V4 diagrams, spec docs/design/specs/V4-lesson-diagrams.md §5 (exact copy) and §9 (test hooks).
type Props = Parameters<typeof Markdown>[0]
const on = (source: string) => renderToStaticMarkup(createElement(Markdown, { source, embeds: true } as Props))
const off = (source: string) => renderToStaticMarkup(createElement(Markdown, { source } as Props))
const block = (src: string) => '```embed\n' + src + '\n```'
const tag = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => m[0])
const attr = (t: string, a: string) => new RegExp(`\\s${a}="([^"]*)"`).exec(t)?.[1]
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')
const texts = (html: string) => [...html.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((m) => m[1])

type Spec = { name: string; src: string; label: string; caption: string; text: string[] }
const SPECS: Spec[] = [
  { name: 'focal-length-view', src: 'name: focal-length-view',
    label: "Three frames taken from one spot with the Nikon Z30's two kit lenses. At 16 mm the whole scene fits and a distant tree is tiny. At 50 mm the frame shows a smaller piece of the same scene and the tree is bigger. At 250 mm the tree fills the frame.",
    caption: "Same spot, three focal lengths on the Z30's two kit lenses: a longer lens shows a smaller piece of the scene, so the subject fills more of the frame.",
    text: ['16 mm', '50 mm', '250 mm', 'wide', 'middle', 'long'] },
  { name: 'distance-and-blur', src: 'name: distance-and-blur',
    label: 'Three views with the same settings and the same distance to a flower. As the background moves from near to farther to far behind it, the flower stays sharp and the background gets softer.',
    caption: 'Same settings, same subject: the farther the background sits behind it, the softer it looks.',
    text: ['near', 'farther', 'far'] },
  { name: 'light-direction', src: 'name: light-direction',
    label: 'A ball lit from three directions, then by overhead sun. Front, light from behind you: evenly lit with few shadows. Side, light from the left: the right half is in shadow. Back, light from behind the ball: the front is dark and the edge glows as a rim. Set apart, overhead midday sun: the lower half is in shadow with a small shadow underneath; this is the light to avoid.',
    caption: 'Three directions: front is even and flat, side shows shape, back draws a rim. Midday sun overhead drops deep shadows underneath, so avoid it for people.',
    text: ['Front', 'Side', 'Back', 'Overhead', 'behind you', 'left or right', 'behind it', 'midday sun'] },
  { name: 'stops-ladder', src: 'name: stops-ladder',
    label: 'One stop halves the light. Each setting takes one step to the right, one stop darker. Aperture: f/5.6 to f/8. Shutter speed: 1/250 s to 1/500 s. ISO: 400 to 200.',
    caption: 'One stop halves the light: f/5.6 to f/8, 1/250 s to 1/500 s, or ISO 400 to ISO 200. Any one of these steps makes the photo one stop darker.',
    text: ['Light', 'one stop', 'Aperture', 'Shutter', 'ISO', 'f/5.6', 'f/8', '1/250 s', '1/500 s', 'ISO 400', 'ISO 200'] },
  { name: 'metering-patterns', src: 'name: metering-patterns',
    label: 'Three metering modes on a camera frame. Matrix reads a wide area. Centre-weighted favours the middle. Spot reads a small circle on the focus point.',
    caption: 'Each mode measures a different part of the frame, and every one still aims for a middle grey.',
    text: ['Matrix', 'Centre-weighted', 'Spot', 'wide area', 'favours middle', 'small circle'] },
  { name: 'mode-dial', src: 'name: mode-dial',
    label: 'Four positions of a camera mode dial: P, S, A and M. P: the camera picks the aperture and the shutter speed. S: you pick the shutter speed. A: you pick the aperture. M: you pick both.',
    caption: "Four of the dial's positions; the real dial has more, such as Auto. Each letter splits the job: who picks the aperture, and who picks the shutter speed.",
    text: ['P', 'S', 'A', 'M', 'P', 'S', 'A', 'M', 'camera picks both', 'you pick shutter speed', 'you pick aperture', 'you pick both'] },
  { name: 'tap-to-focus', src: 'name: tap-to-focus',
    label: 'Two phone screens. Left: a tap on a mug places a focus square there. Right: the same square with a lock, so focus and exposure are held.',
    caption: 'Tap a spot to set focus there. Lock to hold focus and exposure; how you lock depends on your phone.',
    text: ['Tap', 'Lock', 'sets focus', 'holds focus and exposure'] },
  { name: 'histogram-reading', src: 'name: histogram-reading',
    label: 'Histogram with shadows on the left, midtones in the middle and highlights on the right. Tall spikes at both edges show clipped shadows and clipped highlights.',
    caption: 'Tones piled against an edge are clipped: pure black on the left, pure white on the right, with the detail gone.',
    text: ['shadows', 'midtones', 'highlights', 'clipped', 'clipped'] },
]
const HIST: Spec[] = [
  { ...SPECS[7]!, src: 'name: histogram-reading\nshape: clipped' },
  { name: 'histogram-reading', src: 'name: histogram-reading\nshape: high-key',
    label: 'Histogram of a high-key photo: most tones bunch toward the highlights on the right.',
    caption: 'High-key: the tones bunch to the right. Clipped highlights can be part of the look.',
    text: ['shadows', 'midtones', 'highlights'] },
  { name: 'histogram-reading', src: 'name: histogram-reading\nshape: low-key',
    label: 'Histogram of a low-key photo: most tones bunch toward the shadows on the left.',
    caption: 'Low-key: the tones bunch to the left. Clipped shadows can be part of the look.',
    text: ['shadows', 'midtones', 'highlights'] },
]
const NAMES = SPECS.map((s) => s.name)
const PARAMLESS = NAMES.filter((n) => n !== 'histogram-reading')

describe('V4 registry: eight diagrams', () => {
  it.each(NAMES)('%s is registered with kind diagram', (n) => {
    expect((EMBEDS as Record<string, { kind: string } | undefined>)[n]?.kind).toBe('diagram')
  })
  it.each(PARAMLESS)('%s with no other key is valid and has no params', (n) => {
    expect(parseEmbed(`name: ${n}`)).toEqual({ ok: true, name: n, kind: 'diagram', params: {} })
  })
  it('histogram-reading defaults shape to clipped', () => {
    expect(parseEmbed('name: histogram-reading')).toEqual({ ok: true, name: 'histogram-reading', kind: 'diagram', params: { shape: 'clipped' } })
  })
  it.each(['clipped', 'high-key', 'low-key'])('histogram-reading shape %s is valid', (shape) => {
    expect(parseEmbed(`name: histogram-reading\nshape: ${shape}`)).toMatchObject({ ok: true, params: { shape } })
  })
  it.each(PARAMLESS.flatMap((n) => [
    [n, 'show: front'], [n, 'caption: x'], [n, 'shape: clipped'], [n, 'href: https://x'], [n, 'style: color:red'],
  ]))('%s rejects extra key (%s)', (n, extra) => {
    expect(parseEmbed(`name: ${n}\n${extra}`).ok).toBe(false)
  })
  it.each([
    ['unknown value', 'shape: balanced'],
    ['wrong case', 'shape: High-Key'],
    ['a number', 'shape: 1'],
    ['markup', 'shape: "<b>x</b>"'],
    ['a URL', 'shape: https://x'],
    ['a javascript: URL', 'shape: "javascript:alert(1)"'],
    ['null', 'shape: null'],
    ['a list', 'shape: [clipped]'],
    ['an extra key next to a valid shape', 'shape: high-key\ncaption: x'],
  ])('histogram-reading rejects %s', (_l, extra) => {
    expect(parseEmbed(`name: histogram-reading\n${extra}`).ok).toBe(false)
  })
})

describe('V4 lessonEmbedProblems', () => {
  const file = 'courses/03-light/06-dynamic-range-and-hdr.md'
  it('reports an invalid histogram-reading shape, naming the file', () => {
    const out = lessonEmbedProblems({ file, body: block('name: histogram-reading\nshape: balanced') })
    expect(out).toHaveLength(1)
    expect(out[0]).toContain(file)
  })
  it('reports nothing for the eight valid diagrams', () => {
    expect(lessonEmbedProblems({ file, body: [...SPECS.map((s) => s.src), 'name: histogram-reading\nshape: low-key'].map(block).join('\n\n') })).toEqual([])
  })
})

describe('V4 render: each diagram', () => {
  it.each([...SPECS.slice(0, 7).map((s) => [s.name, s] as const), ...HIST.map((s) => [`${s.name} ${s.src.split('\n')[1]}`, s] as const)])(
    '%s',
    (_n, s) => {
      const html = on(block(s.src))
      expect(html).toMatch(new RegExp(`<figure[^>]*data-embed="${s.name}"`))
      const roots = tag(html, 'svg').filter((t) => /\srole="img"/.test(t))
      expect(roots).toHaveLength(1)
      expect(attr(roots[0]!, 'aria-label')).toBe(esc(s.label))
      expect(html).toMatch(/<figcaption[\s\S]*<\/figcaption>/)
      expect(html).toContain(esc(s.caption))
      const t = texts(html)
      for (const w of new Set(s.text)) expect(t.filter((x) => x === w).length).toBeGreaterThanOrEqual(s.text.filter((x) => x === w).length)
      for (const bad of ['<pre', '<input', '<button', '<script', 'dangerouslySetInnerHTML', '<a ']) expect(html).not.toContain(bad)
      expect(html).not.toMatch(/\son[a-z]+=/i)
      expect(html).not.toMatch(/\bstyle=/)
      // Colour comes from classes over tokens: strip url(#id) refs, then no hex, rgb/hsl, or named colour in fill/stroke.
      const bare = html.replace(/url\(#[^)]*\)/g, 'url()')
      expect(bare).not.toMatch(/#[0-9a-fA-F]{3,6}\b/)
      expect(bare).not.toMatch(/rgba?\(|hsla?\(/i)
      for (const m of bare.matchAll(/\s(?:fill|stroke)="([^"]*)"/g)) expect(['none', 'url()', 'currentColor']).toContain(m[1])
    },
  )

  it('focal-length-view crops the same scene to the three nested viewBoxes', () => {
    const vb = tag(on(block('name: focal-length-view')), 'svg').map((t) => attr(t, 'viewBox'))
    for (const v of ['0 0 96 64', '44.64 29.76 30.72 20.48', '56.928 37.952 6.144 4.096']) expect(vb).toContain(v)
  })
  it('distance-and-blur blurs by 1, 2.5, 4.5 with three different filter ids', () => {
    const html = on(block('name: distance-and-blur'))
    expect([...html.matchAll(/stdDeviation="([^"]*)"/g)].map((m) => m[1])).toEqual(['1', '2.5', '4.5'])
    expect(new Set([...html.matchAll(/<filter[^>]*\sid="([^"]*)"/g)].map((m) => m[1])).size).toBe(3)
  })
  it('focal-length-view names the Z30 in its aria-label and caption', () => {
    const html = on(block('name: focal-length-view'))
    expect(attr(tag(html, 'svg').find((t) => /role="img"/.test(t))!, 'aria-label')).toContain('Z30')
    expect(html.match(/<figcaption[\s\S]*<\/figcaption>/)?.[0]).toContain('Z30')
  })
  it('light-direction has one hatch pattern, one 2-unit accent rim and one dashed divider at x 240', () => {
    const html = on(block('name: light-direction'))
    expect(html.match(/<pattern\b/g)).toHaveLength(1)
    expect(tag(html, 'circle').filter((c) => attr(c, 'stroke-width') === '2' && /accent/i.test(c))).toHaveLength(1)
    const dashed = tag(html, 'line').filter((l) => attr(l, 'stroke-dasharray'))
    expect(dashed).toHaveLength(1)
    expect([attr(dashed[0]!, 'x1'), attr(dashed[0]!, 'x2')]).toEqual(['240', '240'])
  })
  it('light-direction says Overhead and midday sun, never Top or lower-case overhead as a label', () => {
    const t = texts(on(block('name: light-direction')))
    expect(t).toContain('Overhead')
    expect(t).toContain('midday sun')
    expect(t).not.toContain('Top')
    expect(t).not.toContain('overhead')
  })
  it('histogram-reading shows two clipped words by default and none for high-key or low-key', () => {
    expect(texts(on(block('name: histogram-reading'))).filter((x) => x === 'clipped')).toHaveLength(2)
    for (const shape of ['high-key', 'low-key']) expect(texts(on(block(`name: histogram-reading\nshape: ${shape}`)))).not.toContain('clipped')
  })
  it('stops-ladder draws exactly two accent bars, 48 then 24 wide, and one "one stop" word', () => {
    const html = on(block('name: stops-ladder'))
    expect(tag(html, 'rect').filter((r) => /accent/i.test(r)).map((r) => attr(r, 'width'))).toEqual(['48', '24'])
    expect(texts(html).filter((x) => x === 'one stop')).toHaveLength(1)
  })
  it.each(['f/11', '1/1000 s', 'ISO 100'])('stops-ladder has no %s anywhere in the markup', (gone) => {
    expect(on(block('name: stops-ladder'))).not.toContain(gone)
  })
  it('metering-patterns leaves out Highlight-weighted', () => {
    expect(on(block('name: metering-patterns'))).not.toContain('Highlight-weighted')
  })
  it('mode-dial uses no accent, says four positions and that the real dial has more', () => {
    const html = on(block('name: mode-dial'))
    expect(html).not.toMatch(/accent/i)
    expect(attr(tag(html, 'svg').find((t) => /role="img"/.test(t))!, 'aria-label')).toMatch(/^Four positions of/)
    expect(html).toContain('the real dial has more')
  })
  it('tap-to-focus draws no AE/AF text and no exposure control', () => {
    const html = on(block('name: tap-to-focus'))
    expect(html).not.toContain('AE/AF')
    expect(html).not.toMatch(/reframe/i)
    expect(attr(tag(html, 'svg').find((t) => /role="img"/.test(t))!, 'aria-label')).not.toMatch(/exposure control/i)
    expect(tag(html, 'line').filter((l) => attr(l, 'x1') === '68' || attr(l, 'x2') === '68')).toEqual([])
    expect(tag(html, 'circle').filter((c) => attr(c, 'cx') === '68')).toEqual([])
  })
  it('tap-to-focus accent elements are only two focus squares, one tap ring and the padlock', () => {
    const accent = tag(on(block('name: tap-to-focus')), '(?:rect|circle|line|path|polyline|ellipse)').filter((t) => /accent/i.test(t))
    const sig = accent.map((t) => `${t.match(/^<(\w+)/)![1]} ${['x', 'y', 'width', 'cx', 'cy', 'r'].map((a) => attr(t, a) ?? '').join(',')}`)
    expect(sig.sort()).toEqual(
      ['rect 34,27,28,,,', 'rect 34,27,28,,,', 'circle ,,,48,41,9', 'rect 61,6,10,,,', 'path ,,,,,'].sort(),
    )
  })

  describe('histogram-reading geometry (spec 2.4 table)', () => {
    const XS = [16, 40, 64, 88, 112, 136, 160, 184, 208, 232, 256, 280, 304]
    const HEIGHTS = {
      clipped: [48, 30, 16, 10, 8, 8, 10, 8, 8, 10, 16, 30, 48],
      'high-key': [0, 0, 2, 4, 6, 10, 16, 28, 46, 66, 76, 56, 12],
      'low-key': [12, 56, 76, 66, 46, 28, 16, 10, 6, 4, 2, 0, 0],
    } as const
    const pts = (shape: keyof typeof HEIGHTS) => XS.map((x, i) => [x, 104 - HEIGHTS[shape][i]!] as const)
    const render = (shape: string) => on(block(`name: histogram-reading\nshape: ${shape}`))
    const area = (html: string) => {
      const d = attr(tag(html, 'path')[0]!, 'd')!
      const p = [...d.matchAll(/L\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const)
      return { d, p }
    }

    it.each(['clipped', 'high-key', 'low-key'] as const)('%s area path is M16 104, the 13 spec points, L304 104 Z', (shape) => {
      const { d, p } = area(render(shape))
      expect(d.startsWith('M16 104')).toBe(true)
      expect(p.slice(0, 13)).toEqual(pts(shape))
      expect(p[13]).toEqual([304, 104])
      expect(d.trim().endsWith('Z')).toBe(true)
    })
    it('high-key peaks right of centre (x 256, height 76) and ends at height 12', () => {
      const { p } = area(render('high-key'))
      const top = p.slice(0, 13).reduce((a, b) => (b[1] < a[1] ? b : a))
      expect(top).toEqual([256, 104 - 76])
      expect(top[0]).toBeGreaterThan(160)
      expect(p[12]).toEqual([304, 104 - 12])
    })
    it('low-key peaks left of centre (x 64, height 76) and starts at height 12', () => {
      const { p } = area(render('low-key'))
      const top = p.slice(0, 13).reduce((a, b) => (b[1] < a[1] ? b : a))
      expect(top).toEqual([64, 104 - 76])
      expect(top[0]).toBeLessThan(160)
      expect(p[0]).toEqual([16, 104 - 12])
    })
    it.each(['high-key', 'low-key'] as const)('%s has an accent polyline on the same 13 points and no accent rect', (shape) => {
      const html = render(shape)
      const lines = tag(html, 'polyline').filter((t) => /accent/i.test(t))
      expect(lines).toHaveLength(1)
      expect(attr(lines[0]!, 'points')!.trim().split(/\s+L?\s*/).join(' ').replace(/(\d+) (\d+)/g, '$1,$2').split(' ')
        .map((q) => q.split(',').map(Number))).toEqual(pts(shape).map(([x, y]) => [x, y]))
      expect(attr(lines[0]!, 'stroke-width')).toBe('2')
      expect(tag(html, 'rect').filter((r) => /accent/i.test(r))).toEqual([])
    })
    it('clipped has two accent spike rects (16 and 298, 6 x 80 from y 24) and no polyline', () => {
      const html = render('clipped')
      expect(tag(html, 'polyline')).toEqual([])
      const rects = tag(html, 'rect').filter((r) => /accent/i.test(r)).map((r) => ['x', 'y', 'width', 'height'].map((a) => attr(r, a)))
      expect(rects).toEqual([['16', '24', '6', '80'], ['298', '24', '6', '80']])
    })
  })
})

describe('V4 render: ids and rejection', () => {
  it.each(NAMES)('two copies of %s on one page share no id', (n) => {
    const html = on(`${block(`name: ${n}`)}\n\n${block(`name: ${n}`)}`)
    expect(html.match(/data-embed=/g)).toHaveLength(2)
    const ids = [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1])
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-zA-Z0-9-]+$/)
  })
  it.each(['balanced', '"<b>x</b>"', 'https://x', '1'])('histogram-reading shape %s renders nothing', (shape) => {
    const html = on(block(`name: histogram-reading\nshape: ${shape}`))
    for (const x of ['data-embed', '<figure', '<pre', '<svg']) expect(html).not.toContain(x)
  })
  it.each(NAMES)('%s renders nothing when embeds are off (assignment, gear tip)', (n) => {
    const html = off(block(`name: ${n}`))
    for (const x of ['data-embed', '<figure', '<pre', '<svg']) expect(html).not.toContain(x)
  })
})
