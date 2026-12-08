import { describe, expect, it } from 'vitest'
import { EMBEDS, parseEmbed } from '@/domains/learning/domain/embeds'
import { SHUTTER_STOPS, shutterIndex } from '@/domains/learning/domain/shutter-speed'
import { NOTHING, CLEAN, attr, block, isDisabled, labels, lesson, live, off, ranges } from './demo-helpers'

// Spec §11.3 copy table, written out here so the tests do not read the implementation back.
const STOPS = [
  ['1/1000', '1/1000 s', 'steady', 'Very fast: the ball looks frozen. Speeds like this stop very fast action.'],
  ['1/500', '1/500 s', 'steady', 'Fast: the ball still looks sharp. A good start for fairly fast subjects.'],
  ['1/250', '1/250 s', 'steady', 'Fast: about enough to stop a child on a bike.'],
  ['1/125', '1/125 s', 'steady', 'Medium: the ball starts to stretch. Each slower step doubles the streak.'],
  ['1/60', '1/60 s', 'risk', 'Medium: the streak is easy to see, and the still fence posts stay sharp.'],
  ['1/30', '1/30 s', 'risk', 'Slow: at this speed even a person walking casually looks blurred.'],
  ['1/15', '1/15 s', 'brace', 'Slow: the ball is a smear. Blur like this can show movement on purpose.'],
  ['1/8', '1/8 s', 'brace', 'Very slow: a long smear, the look used for running water and traffic.'],
  ['1/4', '1/4 s', 'brace', 'Very slow: the ball is a long streak, like the flow shot in your drill.'],
] as const
const HINT = {
  steady: 'Hand-held at 50 mm: fast enough to avoid shake.',
  risk: 'Hand-held at 50 mm: slower than about 1/80 s, so your own shake may show. VR helps.',
  brace: 'Hand-held: shake is likely. Brace the camera on a wall, post or table.',
} as const

describe('shutter speed model (domain/shutter-speed.ts)', () => {
  it('holds nine speeds from 1/1000 to 1/4, fast to slow', () => {
    expect(SHUTTER_STOPS).toHaveLength(9)
    expect(SHUTTER_STOPS.map((s) => s.label.replace(/ s$/, ''))).toEqual(STOPS.map((s) => s[0]))
  })
  it('doubles the streak on every slower stop: 1, 2, 4 ... 256', () => {
    expect(SHUTTER_STOPS.map((s) => s.streak)).toEqual([1, 2, 4, 8, 16, 32, 64, 128, 256])
  })
  it('flags shake steady for 1/1000-1/125, risk for 1/60-1/30, brace for 1/15-1/4', () => {
    expect(SHUTTER_STOPS.map((s) => s.shake)).toEqual(STOPS.map((s) => s[2]))
  })
  it.each(STOPS.map((s, i) => [s[0], i, s[3]] as const))('speed %s (index %i) carries its motion sentence', (_l, i, text) => {
    expect(SHUTTER_STOPS[i]?.explanation).toBe(text)
  })
  it('finds a stop by its schema label', () => {
    expect(shutterIndex('1/125')).toBe(3)
    expect(shutterIndex('1/1000')).toBe(0)
    expect(shutterIndex('1/4')).toBe(8)
  })
  it('round-trips every label through shutterIndex', () => {
    expect(SHUTTER_STOPS).toHaveLength(9)
    SHUTTER_STOPS.forEach((s, i) => expect(shutterIndex(s.label.replace(/ s$/, ''))).toBe(i))
  })
})

describe('registry: shutter-speed', () => {
  it('is a demo', () => {
    expect((EMBEDS as Record<string, { kind: string }>)['shutter-speed']?.kind).toBe('demo')
  })
  it('defaults start to "1/125"', () => {
    expect(parseEmbed('name: shutter-speed')).toEqual({ ok: true, name: 'shutter-speed', kind: 'demo', params: { start: '1/125' } })
  })
  it.each(STOPS.map((s) => s[0]))('accepts start %s, quoted or as unquoted YAML', (s) => {
    expect(parseEmbed(`name: shutter-speed\nstart: "${s}"`)).toMatchObject({ ok: true, params: { start: s } })
    expect(parseEmbed(`name: shutter-speed\nstart: ${s}`)).toMatchObject({ ok: true, params: { start: s } })
  })
  it.each([
    ['a speed outside the list (1/2000)', 'start: 1/2000'],
    ['a speed outside the list (1/2)', 'start: 1/2'],
    ['a number (0.25)', 'start: 0.25'],
    ['a number (250)', 'start: 250'],
    ['a label with a unit ("1/125 s")', 'start: "1/125 s"'],
    ['a decimal string ("0.25")', 'start: "0.25"'],
    ['null', 'start: null'],
    ['a list', 'start: [1/125]'],
    ['markup', 'start: "<b>x</b>"'],
    ['a script', 'start: "<script>alert(1)</script>"'],
    ['a URL', 'start: https://x'],
    ['a javascript: URL', 'start: "javascript:alert(1)"'],
    ['an attribute break', 'start: "1/125\\" onload=\\"x"'],
    ['an extra key', 'caption: x'],
    ['an extra key next to a valid start', 'start: 1/125\nstyle: color:red'],
    ['a forged __proto__ key', '__proto__: {start: 1/4}'],
  ])('rejects %s', (_l, params) => {
    // Baseline first: a rejection only counts when the name is registered (an unknown name is rejected too).
    expect(parseEmbed('name: shutter-speed').ok).toBe(true)
    expect(parseEmbed(`name: shutter-speed\n${params}`).ok).toBe(false)
  })
})

describe('Markdown embeds: shutter-speed demo, server default', () => {
  const html = lesson(block('name: shutter-speed\nstart: 1/4'))
  const input = ranges(html)[0] ?? ''
  it('renders a figure named "Shutter speed demo" and no code block', () => {
    expect(html).toMatch(/<figure[^>]*data-embed="shutter-speed"/)
    expect(html).toMatch(/<figure[^>]*aria-label="Shutter speed demo"/)
    expect(html).not.toContain('<pre')
  })
  it('renders one range 0-8 at start 1/4 with aria-valuetext "1/4 s", disabled before hydration', () => {
    expect(ranges(html)).toHaveLength(1)
    expect(attr(input, 'min')).toBe('0')
    expect(attr(input, 'max')).toBe('8')
    expect(attr(input, 'step')).toBe('1')
    expect(attr(input, 'value')).toBe('8')
    expect(attr(input, 'aria-valuetext')).toBe('1/4 s')
    expect(isDisabled(input)).toBe(true)
  })
  it('names the slider with a visible label "Shutter speed" whose for matches the input id', () => {
    const id = attr(input, 'id')
    expect(id).toBeTruthy()
    expect(html).toContain(`<label for="${id}">Shutter speed</label>`)
  })
  it('draws the streak as a rect 280 wide and keeps the scene hidden from assistive tech', () => {
    expect(html).toMatch(/<rect\b[^>]*\swidth="280"/)
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
    expect(html).not.toMatch(/<svg[^>]*role="img"/)
  })
  it('puts the motion sentence and the shake hint, tagged data-shake="brace", in one polite live region', () => {
    const region = live(html)
    expect(region).toContain('Very slow: the ball is a long streak, like the flow shot in your drill.')
    expect(region).toContain('data-shake="brace"')
    expect(region).toContain(HINT.brace)
  })
  it('shows the value and the two scale ends, hidden from assistive tech', () => {
    expect(html).toMatch(/<[a-z]+[^>]*aria-hidden="true"[^>]*>1\/4 s</)
    expect(html).toMatch(/<[a-z]+[^>]*aria-hidden="true"[^>]*>1\/1000 s</)
  })
  it('uses 1/125 with no start: value 3, "1/125 s", rect 32 wide, steady', () => {
    const h = lesson(block('name: shutter-speed'))
    const i = ranges(h)[0] ?? ''
    expect(attr(i, 'value')).toBe('3')
    expect(attr(i, 'aria-valuetext')).toBe('1/125 s')
    expect(h).toMatch(/<rect\b[^>]*\swidth="32"/)
    expect(live(h)).toContain('data-shake="steady"')
  })
  it.each(STOPS.map((s, i) => [...s, i] as const))('start %s: valuetext %s, shake %s, its own sentence, rect %#', (start, text, shake, sentence, i) => {
    const h = lesson(block(`name: shutter-speed\nstart: "${start}"`))
    const input = ranges(h)[0] ?? ''
    expect(attr(input, 'value')).toBe(String(i))
    expect(attr(input, 'aria-valuetext')).toBe(text)
    expect(h).toMatch(new RegExp(`<rect\\b[^>]*\\swidth="${24 + 2 ** i}"`))
    expect(live(h)).toContain(sentence)
    expect(live(h)).toContain(`data-shake="${shake}"`)
    expect(live(h)).toContain(HINT[shake])
  })
  it('gives two demos on one page distinct input ids', () => {
    const h = lesson(`${block('name: shutter-speed')}\n\n${block('name: shutter-speed\nstart: 1/4')}`)
    const ids = ranges(h).map((t) => attr(t, 'id'))
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
    expect(labels(h)).toHaveLength(2)
  })
  it('keeps the surrounding Markdown', () => {
    const h = lesson(`Before.\n\n${block('name: shutter-speed')}\n\nAfter.`)
    expect(h).toContain('data-embed="shutter-speed"')
    expect(h).toContain('<p>Before.</p>')
    expect(h).toContain('<p>After.</p>')
  })
  it('has no hard-coded colour, style string, script or handler', () => {
    CLEAN(html)
    CLEAN(lesson(block('name: shutter-speed')))
  })
})

describe('Markdown embeds: shutter-speed renders nothing when rejected or when embeds are off', () => {
  it.each([
    ['start outside the list', 'name: shutter-speed\nstart: 1/2000'],
    ['start a number', 'name: shutter-speed\nstart: 0.25'],
    ['start carrying markup', 'name: shutter-speed\nstart: "<b>x</b>"'],
    ['extra key', 'name: shutter-speed\ncaption: x'],
  ])('%s', (_l, src) => {
    expect(lesson(block('name: shutter-speed'))).toContain('data-embed="shutter-speed"')
    NOTHING(lesson(block(src)))
  })
  it('a valid demo renders nothing in an assignment or gear tip (embeds off)', () => {
    expect(lesson(block('name: shutter-speed'))).toContain('data-embed="shutter-speed"')
    NOTHING(off(block('name: shutter-speed')))
  })
  it('a nested demo renders nothing', () => {
    expect(lesson(block('name: shutter-speed'))).toContain('data-embed="shutter-speed"')
    NOTHING(lesson('- ```embed\n  name: shutter-speed\n  ```'))
  })
})
