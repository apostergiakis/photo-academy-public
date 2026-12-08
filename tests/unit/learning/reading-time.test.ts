import { describe, expect, it } from 'vitest'
import { readingMinutes } from '@/domains/learning/domain/reading-time'

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')
const img = (n = 1) => Array.from({ length: n }, (_, i) => `![Railway tracks near the horizon](/lessons/c/x${i}.webp)`).join('\n\n')
const embed = '```embed\nname: aperture-dof\nstart: 5.6\n```'

describe('readingMinutes: round(words/200 + 0.2 per figure + 0.5 per demo), minimum 1', () => {
  it.each([
    [0, 1],
    [1, 1],
    [233, 1],
    [299, 1],
    [300, 2],
    [400, 2],
    [499, 2],
    [500, 3],
    [1000, 5],
  ])('%i words read as %i min (round half up)', (w, expected) => {
    expect(readingMinutes(words(w))).toBe(expected)
  })
  it('is at least 1 for an empty or whitespace-only body', () => {
    expect(readingMinutes('')).toBe(1)
    expect(readingMinutes('  \n\t ')).toBe(1)
  })
  it('counts whitespace-separated tokens across newlines and repeated spaces', () => {
    expect(readingMinutes(`${words(150)}\n\n   ${words(150)}`)).toBe(2)
  })
  it('adds 0.2 min per image reference and does not count its alt text or URL as words', () => {
    expect(readingMinutes(`${words(255)}\n\n${img()}`)).toBe(1) // 1.275 + 0.2 = 1.475; counting the 5 alt words gives 1.5, which would be 2
    expect(readingMinutes(`${words(240)}\n\n${img(2)}`)).toBe(2) // 1.2 + 0.4 = 1.6
    expect(readingMinutes(`${words(200)}\n\n${img(1)}`)).toBe(1) // 1.2
    expect(readingMinutes(`${words(250)}\n\n${img(3)}`)).toBe(2) // 1.25 + 0.6 = 1.85
  })
  it('adds 0.5 min per embed block and does not count the embed contents as words', () => {
    expect(readingMinutes(`${words(200)}\n\n${embed}`)).toBe(2) // 1.5
    expect(readingMinutes(`${words(199)}\n\n${embed}`)).toBe(1) // 1.495
    expect(readingMinutes(`${words(0)}\n\n${embed}\n\n${embed}`)).toBe(1)
    expect(readingMinutes(`${words(100)}\n\n${embed}`)).toBe(1) // 0.5 + 0.5 = 1.0, contents not counted
  })
  it('adds 0.2 min for a diagram embed and 0.5 min for a demo embed, by registry kind', () => {
    const diagram = '```embed\nname: aperture-openings\n```'
    expect(readingMinutes(`${words(240)}\n\n${diagram}`)).toBe(1) // 1.2 + 0.2 = 1.4; counted as a demo it would be 1.7 = 2
    expect(readingMinutes(`${words(270)}\n\n${diagram}`)).toBe(2) // 1.35 + 0.2 = 1.55
    expect(readingMinutes(`${words(240)}\n\n${embed}`)).toBe(2) // demo: 1.7
    expect(readingMinutes(`${words(200)}\n\n${diagram}\n\n${diagram}`)).toBe(1) // 1.4
    expect(readingMinutes(`${words(200)}\n\n${diagram}\n\n${embed}`)).toBe(2) // 1.7
  })
  it('counts an embed block with an unknown name as a demo (it fails the content check anyway)', () => {
    expect(readingMinutes(`${words(240)}\n\n\`\`\`embed\nname: nope\n\`\`\``)).toBe(2) // 1.7
  })
  it('reads 1,000 words, 2 images and 1 embed as 6 min (5 + 0.4 + 0.5 = 5.9)', () => {
    expect(readingMinutes(`${words(1000)}\n\n${img(2)}\n\n${embed}`)).toBe(6)
  })
  it('counts link text but not the link URL', () => {
    expect(readingMinutes(`${words(298)} [two words](https://a.example/long/url/with/many/segments)`)).toBe(2) // 300 words
    expect(readingMinutes(`${words(297)} [two words](https://a.example/long/url/with/many/segments)`)).toBe(1) // 299 words
  })
})
