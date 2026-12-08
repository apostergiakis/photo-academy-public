import { describe, expect, it } from 'vitest'
import { EMBEDS, parseEmbed } from '@/domains/learning/domain/embeds'
import { APERTURES, ISOS, REFERENCE, SHUTTERS, exposureOffset, meterSentence, moveSetting } from '@/domains/learning/domain/exposure-triangle'
import * as model from '@/domains/learning/domain/exposure-triangle'
import { CLEAN, NOTHING, attr, block, isChecked, isDisabled, labels, lesson, live, off, radios, ranges, tags } from './demo-helpers'

type State = { a: number; s: number; i: number }
const at = (a: number, s: number, i: number): State => ({ a, s, i })
// Indexes by label, so the table below reads like the lesson.
const A = { 4: 0, 5.6: 1, 8: 2, 11: 3, 16: 4, 22: 5 } as const
const S = { 1000: 0, 500: 1, 250: 2, 125: 3, 60: 4, 30: 5, 15: 6 } as const
const I = { 100: 0, 200: 1, 400: 2, 800: 3, 1600: 4, 3200: 5, 6400: 6 } as const

describe('exposure stop lists (domain/exposure-triangle.ts)', () => {
  it('lists aperture f/4 to f/22, shutter 1/1000 s to 1/15 s, ISO 100 to 6400, in slider order', () => {
    expect(APERTURES.map((x) => x.label)).toEqual(['f/4', 'f/5.6', 'f/8', 'f/11', 'f/16', 'f/22'])
    expect(SHUTTERS.map((x) => x.label)).toEqual(['1/1000 s', '1/500 s', '1/250 s', '1/125 s', '1/60 s', '1/30 s', '1/15 s'])
    expect(ISOS.map((x) => x.label)).toEqual(['ISO 100', 'ISO 200', 'ISO 400', 'ISO 800', 'ISO 1600', 'ISO 3200', 'ISO 6400'])
  })
  it('gives each value its effect words', () => {
    expect(APERTURES.map((x) => x.effect)).toEqual([
      'shallowest depth of field',
      'shallow depth of field',
      'medium depth of field',
      'deep depth of field',
      'deeper depth of field',
      'deepest depth of field',
    ])
    expect(SHUTTERS.map((x) => x.effect)).toEqual([
      'freezes very fast action',
      'freezes fairly fast subjects',
      'stops a child on a bike',
      'fast subjects may blur',
      'moving subjects blur more',
      'a walking person blurs',
      'movement smears; brace the camera',
    ])
    expect(ISOS.map((x) => x.effect)).toEqual(['least noise', 'very little noise', 'little noise', 'some noise', 'more noise', 'a lot of noise', 'most noise'])
  })
  it('puts the reference at f/8, 1/125 s, ISO 400', () => {
    expect(REFERENCE).toEqual({ a: 2, s: 3, i: 2 })
    expect([APERTURES[2]?.label, SHUTTERS[3]?.label, ISOS[2]?.label]).toEqual(['f/8', '1/125 s', 'ISO 400'])
  })
})

describe('exposureOffset: stops brighter (+) or darker (-) than f/8, 1/125 s, ISO 400', () => {
  it.each([
    ['the reference f/8, 1/125 s, ISO 400', at(A[8], S[125], I[400]), 0],
    ['f/5.6 with 1/250 s stays correct (one stop in, one stop faster)', at(A[5.6], S[250], I[400]), 0],
    ['f/8 at 1/250 s is one stop under', at(A[8], S[250], I[400]), -1],
    ['f/8 at 1/60 s is one stop over', at(A[8], S[60], I[400]), 1],
    ['f/11 at 1/125 s is one stop under', at(A[11], S[125], I[400]), -1],
    ['f/5.6 at 1/125 s is one stop over', at(A[5.6], S[125], I[400]), 1],
    ['ISO 800 at the reference is one stop over', at(A[8], S[125], I[800]), 1],
    ['ISO 200 at the reference is one stop under', at(A[8], S[125], I[200]), -1],
    ['ISO 800 with 1/250 s cancels', at(A[8], S[250], I[800]), 0],
    ['f/16 with 1/30 s cancels (two stops each way)', at(A[16], S[30], I[400]), 0],
    ['f/4 at 1/15 s ISO 6400 is the brightest, +9', at(A[4], S[15], I[6400]), 9],
    ['f/22 at 1/1000 s ISO 100 is the darkest, -8', at(A[22], S[1000], I[100]), -8],
    ['f/4 at 1/1000 s ISO 100 (open 2, fast 3, low 2 = -3)', at(A[4], S[1000], I[100]), -3],
  ])('%s', (_l, state, offset) => {
    expect(exposureOffset(state)).toBe(offset)
  })
  it('follows (2 - a) + (s - 3) + (i - 2) on every combination', () => {
    let n = 0
    for (let a = 0; a < 6; a++)
      for (let s = 0; s < 7; s++)
        for (let i = 0; i < 7; i++) {
          expect(exposureOffset({ a, s, i })).toBe(2 - a + (s - 3) + (i - 2))
          n++
        }
    expect(n).toBe(294)
  })
  it('classifies the meter state: over above 0, correct at 0, under below 0', () => {
    expect(exposureOffset(at(A[5.6], S[125], I[400]))).toBeGreaterThan(0)
    expect(exposureOffset(at(A[8], S[125], I[400]))).toBe(0)
    expect(exposureOffset(at(A[8], S[250], I[200]))).toBeLessThan(0)
  })
})

describe('moveSetting: balance "keep it correct while changing one"', () => {
  it.each([
    ['shutter balances aperture to f/11', at(2, 3, 2), 'aperture', 3, 'shutter', at(3, 4, 2), 'shutter', '1/60 s', false],
    ['iso balances shutter to 1/1000 s', at(2, 3, 2), 'shutter', 0, 'iso', at(2, 0, 5), 'iso', 'ISO 3200', false],
    ['aperture balances shutter to 1/250 s by opening to f/5.6', at(2, 3, 2), 'shutter', 2, 'aperture', at(1, 2, 2), 'aperture', 'f/5.6', false],
    ['shutter balances iso to 1600', at(2, 3, 2), 'iso', 4, 'shutter', at(2, 1, 4), 'shutter', '1/500 s', false],
    ['aperture balances iso to 100', at(2, 3, 2), 'iso', 0, 'aperture', at(0, 3, 0), 'aperture', 'f/4', false],
  ] as const)('%s', (_l, from, setting, to, balance, expected, partner, label, clamped) => {
    const r = moveSetting(from, setting, to, balance)
    expect(r.state).toEqual(expected)
    expect(exposureOffset(r.state)).toBe(0)
    expect(r.note).toEqual({ partner, label, clamped })
  })
  it('clamps the partner at its end and leaves the leftover on the meter (balance aperture, ISO to 6400: f/22, +1)', () => {
    const r = moveSetting(at(2, 3, 2), 'iso', 6, 'aperture')
    expect(r.state).toEqual(at(5, 3, 6))
    expect(r.note).toEqual({ partner: 'aperture', label: 'f/22', clamped: true })
    expect(exposureOffset(r.state)).toBe(1)
  })
  it('clamps at the low end too (balance ISO, shutter to 1/15 s: ISO 100, +1)', () => {
    const r = moveSetting(at(2, 3, 2), 'shutter', 6, 'iso')
    expect(r.state).toEqual(at(2, 6, 0))
    expect(r.note).toMatchObject({ partner: 'iso', label: 'ISO 100', clamped: true })
    expect(exposureOffset(r.state)).toBe(1)
  })
  it.each(['none', 'aperture', 'shutter', 'iso'] as const)('with balance %s a move of the same setting moves only that setting and has no note', (balance) => {
    const setting = balance === 'none' ? 'shutter' : balance
    const to = setting === 'aperture' ? 4 : 5
    const r = moveSetting(at(2, 3, 2), setting, to, balance)
    expect(r.note).toBeNull()
    const expected = { ...at(2, 3, 2), [setting === 'aperture' ? 'a' : setting === 'shutter' ? 's' : 'i']: to }
    expect(r.state).toEqual(expected)
  })
  it('with balance none the meter shows the change (shutter to 1/1000 s: -3)', () => {
    const r = moveSetting(at(2, 3, 2), 'shutter', 0, 'none')
    expect(exposureOffset(r.state)).toBe(-3)
    expect(r.note).toBeNull()
  })
  it('keeps the correct exposure for every move of every setting that does not clamp, and never touches the third setting', () => {
    const lens = { aperture: 6, shutter: 7, iso: 7 } as const
    const key = { aperture: 'a', shutter: 's', iso: 'i' } as const
    const names = ['aperture', 'shutter', 'iso'] as const
    let checked = 0
    for (const setting of names)
      for (const balance of names.filter((n) => n !== setting))
        for (let to = 0; to < lens[setting]; to++) {
          const from = at(2, 3, 2)
          const r = moveSetting(from, setting, to, balance)
          const third = names.find((n) => n !== setting && n !== balance) ?? setting
          expect(r.state[key[third]]).toBe(from[key[third]])
          expect(r.state[key[setting]]).toBe(to)
          expect(r.note).not.toBeNull()
          // From a correct exposure: a full-size partner move keeps it correct; a clamped one leaves a leftover.
          if (r.note?.clamped) expect(exposureOffset(r.state)).not.toBe(0)
          else expect(exposureOffset(r.state)).toBe(0)
          checked++
        }
    expect(checked).toBeGreaterThan(30)
  })
  it('does not change the state it is given', () => {
    const from = Object.freeze(at(2, 3, 2))
    expect(() => moveSetting(from, 'aperture', 3, 'shutter')).not.toThrow()
    expect(from).toEqual(at(2, 3, 2))
  })
})

describe('meterSentence', () => {
  it.each([
    [0, 'Correct exposure.'],
    [1, '1 stop over: twice the light of a correct exposure.'],
    [2, '2 stops over: 4 times the light of a correct exposure.'],
    [3, '3 stops over: 8 times the light of a correct exposure.'],
    [4, '4 stops over: far too bright, past the end of the meter.'],
    [9, '9 stops over: far too bright, past the end of the meter.'],
    [-1, '1 stop under: half the light of a correct exposure.'],
    [-2, '2 stops under: a quarter of the light of a correct exposure.'],
    [-3, '3 stops under: an eighth of the light of a correct exposure.'],
    [-4, '4 stops under: far too dark, past the end of the meter.'],
    [-8, '8 stops under: far too dark, past the end of the meter.'],
  ])('offset %i', (offset, text) => {
    expect(meterSentence(offset)).toBe(text)
  })
})

// noteSentence and markerX are new pure exports; reached through the namespace so this file compiles before they exist.
const pure = model as unknown as {
  noteSentence: (note: { partner: 'aperture' | 'shutter' | 'iso'; label: string; clamped: boolean }) => string
  markerX: (offset: number) => number
}

describe('noteSentence: what a balanced move tells the learner', () => {
  it.each([
    ['aperture', 'f/11', 'Aperture moved to f/11 to keep the brightness.'],
    ['shutter', '1/60 s', 'Shutter speed moved to 1/60 s to keep the brightness.'],
    ['iso', 'ISO 3200', 'ISO moved to ISO 3200 to keep the brightness.'],
  ] as const)('partner %s moved the full amount', (partner, label, text) => {
    expect(pure.noteSentence({ partner, label, clamped: false })).toBe(text)
  })
  it.each([
    ['aperture', 'f/22', 'Aperture stopped at f/22, the end of its range, so the brightness changed.'],
    ['shutter', '1/15 s', 'Shutter speed stopped at 1/15 s, the end of its range, so the brightness changed.'],
    ['iso', 'ISO 100', 'ISO stopped at ISO 100, the end of its range, so the brightness changed.'],
  ] as const)('partner %s clamped at its end', (partner, label, text) => {
    expect(pure.noteSentence({ partner, label, clamped: true })).toBe(text)
  })
})

describe('markerX: meter marker position, clamped to the +-3 ticks', () => {
  it.each([
    [-8, 40],
    [-3, 40],
    [-1, 120],
    [0, 160],
    [1, 200],
    [3, 280],
    [9, 280],
  ])('offset %i sits at x %i', (offset, x) => {
    expect(pure.markerX(offset)).toBe(x)
  })
})

describe('registry: exposure-triangle', () => {
  it('is a demo', () => {
    expect((EMBEDS as Record<string, { kind: string }>)['exposure-triangle']?.kind).toBe('demo')
  })
  it('defaults balance to "none"', () => {
    expect(parseEmbed('name: exposure-triangle')).toEqual({ ok: true, name: 'exposure-triangle', kind: 'demo', params: { balance: 'none' } })
  })
  it.each(['none', 'aperture', 'shutter', 'iso'])('accepts balance %s', (balance) => {
    expect(parseEmbed(`name: exposure-triangle\nbalance: ${balance}`)).toMatchObject({ ok: true, params: { balance } })
  })
  it.each([
    ['a forged value', 'balance: flash'],
    ['a different case', 'balance: ISO'],
    ['a number', 'balance: 1'],
    ['null', 'balance: null'],
    ['a list', 'balance: [iso]'],
    ['markup', 'balance: "<b>x</b>"'],
    ['a URL', 'balance: https://x'],
    ['a javascript: URL', 'balance: "javascript:alert(1)"'],
    ['an unknown key (start: 8)', 'start: 8'],
    ['an extra key next to a valid balance', 'balance: iso\ncaption: x'],
    ['a starting value key (aperture: 11)', 'aperture: 11'],
    ['a forged __proto__ key', '__proto__: {balance: iso}'],
  ])('rejects %s', (_l, params) => {
    expect(parseEmbed('name: exposure-triangle').ok).toBe(true)
    expect(parseEmbed(`name: exposure-triangle\n${params}`).ok).toBe(false)
  })
})

describe('Markdown embeds: exposure-triangle demo, server default', () => {
  const html = lesson(block('name: exposure-triangle'))
  const sliders = ranges(html)
  const idFor = (text: string) => new RegExp(`<label for="([^"]+)">${text}</label>`).exec(html)?.[1]
  const sliderFor = (text: string) => sliders.find((t) => attr(t, 'id') === idFor(text)) ?? ''

  it('renders a figure named "Exposure triangle demo", no code block', () => {
    expect(html).toMatch(/<figure[^>]*data-embed="exposure-triangle"/)
    expect(html).toMatch(/<figure[^>]*aria-label="Exposure triangle demo"/)
    expect(html).not.toContain('<pre')
  })
  it('states the reference exposure in text', () => {
    expect(html).toContain('Correct for this scene: f/8, 1/125 s, ISO 400.')
  })
  it('renders three sliders named Aperture, Shutter speed and ISO by visible labels, disabled before hydration', () => {
    expect(sliders).toHaveLength(3)
    for (const name of ['Aperture', 'Shutter speed', 'ISO']) expect(sliderFor(name)).not.toBe('')
    for (const t of sliders) expect(isDisabled(t)).toBe(true)
  })
  it('puts each slider on its list: aperture 0-5 at 2, shutter 0-6 at 3, ISO 0-6 at 2', () => {
    expect([attr(sliderFor('Aperture'), 'min'), attr(sliderFor('Aperture'), 'max'), attr(sliderFor('Aperture'), 'value')]).toEqual(['0', '5', '2'])
    expect([attr(sliderFor('Shutter speed'), 'min'), attr(sliderFor('Shutter speed'), 'max'), attr(sliderFor('Shutter speed'), 'value')]).toEqual(['0', '6', '3'])
    expect([attr(sliderFor('ISO'), 'min'), attr(sliderFor('ISO'), 'max'), attr(sliderFor('ISO'), 'value')]).toEqual(['0', '6', '2'])
    for (const t of sliders) expect(attr(t, 'step')).toBe('1')
  })
  it('announces value and effect in aria-valuetext', () => {
    expect(attr(sliderFor('Aperture'), 'aria-valuetext')).toBe('f/8, medium depth of field')
    expect(attr(sliderFor('Shutter speed'), 'aria-valuetext')).toBe('1/125 s, fast subjects may blur')
    expect(attr(sliderFor('ISO'), 'aria-valuetext')).toBe('ISO 400, little noise')
  })
  it('shows the visible values and effect lines, hidden from assistive tech', () => {
    for (const t of ['f/8', '1/125 s', 'ISO 400', 'Medium depth of field', 'Fast subjects may blur', 'Little noise'])
      expect(html).toMatch(new RegExp(`<[a-z]+[^>]*aria-hidden="true"[^>]*>${t}<`))
  })
  it('reads "Correct exposure." with data-offset 0 in one polite live region, marker at the centre', () => {
    expect(html).toMatch(/<[a-z]+[^>]*aria-live="polite"[^>]*data-offset="0"|<[a-z]+[^>]*data-offset="0"[^>]*aria-live="polite"/)
    expect(live(html)).toContain('Correct exposure.')
    expect(html).toMatch(/<circle\b[^>]*\scx="160"/)
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/)
  })
  it('renders the Balance with group: legend, four radios, Nothing checked, all disabled, described by the hint', () => {
    expect(html).toMatch(/<legend[^>]*>Balance with<\/legend>/)
    const rs = radios(html)
    expect(rs.map((r) => attr(r, 'value'))).toEqual(['none', 'aperture', 'shutter', 'iso'])
    expect(rs.filter(isChecked).map((r) => attr(r, 'value'))).toEqual(['none'])
    for (const r of rs) expect(isDisabled(r)).toBe(true)
    expect(new Set(rs.map((r) => attr(r, 'name'))).size).toBe(1)
    const inner = labels(html)
    for (const [v, text] of [['none', 'Nothing'], ['aperture', 'Aperture'], ['shutter', 'Shutter speed'], ['iso', 'ISO']] as const)
      expect(inner.some((l) => l.includes(`value="${v}"`) && l.includes(text))).toBe(true)
    const hintId = /<fieldset[^>]*aria-describedby="([^"]+)"/.exec(html)?.[1]
    expect(hintId).toBeTruthy()
    expect(html).toMatch(new RegExp(`<p[^>]*id="${hintId}"[^>]*>Pick a setting to move the opposite way, so the brightness stays the same\\.</p>`))
  })
  it('renders a disabled Reset button named by its text', () => {
    const btn = tags(html, 'button')[0] ?? ''
    expect(attr(btn, 'type')).toBe('button')
    expect(isDisabled(btn)).toBe(true)
    expect(html).toMatch(/<button[^>]*>Reset to f\/8, 1\/125 s, ISO 400<\/button>/)
  })
  it('keeps the values at the reference whichever balance is chosen, and checks that radio', () => {
    const h = lesson(block('name: exposure-triangle\nbalance: iso'))
    expect(radios(h).filter(isChecked).map((r) => attr(r, 'value'))).toEqual(['iso'])
    expect(ranges(h).map((t) => attr(t, 'value')).sort()).toEqual(['2', '2', '3'])
    expect(live(h)).toContain('Correct exposure.')
  })
  it('gives two demos on one page distinct input ids and radio group names', () => {
    const h = lesson(`${block('name: exposure-triangle')}\n\n${block('name: exposure-triangle\nbalance: shutter')}`)
    const ids = ranges(h).map((t) => attr(t, 'id'))
    expect(ids).toHaveLength(6)
    expect(new Set(ids).size).toBe(6)
    expect(new Set(radios(h).map((r) => attr(r, 'name'))).size).toBe(2)
  })
  it('has no hard-coded colour, style string, script or handler', () => {
    CLEAN(html)
  })
})

describe('Markdown embeds: exposure-triangle renders nothing when rejected or when embeds are off', () => {
  const ok = () => expect(lesson(block('name: exposure-triangle'))).toContain('data-embed="exposure-triangle"')
  it.each([
    ['balance not in the list', 'name: exposure-triangle\nbalance: flash'],
    ['an unknown key', 'name: exposure-triangle\nstart: 8'],
    ['balance carrying markup', 'name: exposure-triangle\nbalance: "<b>x</b>"'],
  ])('%s', (_l, src) => {
    ok()
    NOTHING(lesson(block(src)))
  })
  it('a valid demo renders nothing in an assignment or gear tip (embeds off)', () => {
    ok()
    NOTHING(off(block('name: exposure-triangle')))
  })
  it('a nested demo renders nothing', () => {
    ok()
    NOTHING(lesson('> ```embed\n> name: exposure-triangle\n> ```'))
  })
})
