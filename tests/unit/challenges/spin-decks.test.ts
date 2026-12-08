import { describe, expect, it } from 'vitest'
import { decksForDevice } from '@/domains/challenges/domain/spin-decks'
import type { Deck } from '@/domains/challenges/domain/decks'

// Characterisation: decksForDevice already exists (S4 build); these pin it. Spec S4 §1: the page resolves each
// Prompt's text for the gear profile (`phoneText ?? text` on a phone) and filters lesson prompts to visible lessons.
const DECKS: Deck[] = [
  {
    slug: 'colours', title: 'Colours', kind: 'prompt', summary: 'Colour hunts',
    prompts: [
      { key: 'red', text: 'Something red', phoneText: 'Find red with your phone' },
      { key: 'blue', text: 'Something blue' },
    ],
  },
  {
    slug: 'find-the-lesson-in-the-wild', title: 'Find the Lesson in the Wild', kind: 'prompt', summary: 'Lessons outside',
    prompts: [
      { key: 'course-1--aperture', text: 'Find Aperture in the wild', phoneText: 'Find Aperture with your phone', lessonSlug: 'course-1/aperture' },
      { key: 'course-1--raw', text: 'Find RAW in the wild', lessonSlug: 'course-1/raw' },
    ],
  },
  { slug: 'modifiers', title: 'Modifiers', kind: 'modifier', summary: 'Twists', prompts: [{ key: 'ground', text: 'From ground level', phoneText: 'Ground level, phone low' }] },
]
const ALL = new Set(['course-1/aperture', 'course-1/raw'])
const texts = (decks: ReturnType<typeof decksForDevice>, slug: string) => decks.find((d) => d.slug === slug)?.prompts.map((p) => p.text)

describe('decksForDevice: text for the gear profile', () => {
  it('phone: uses phoneText where a Prompt has one, else its text', () => {
    const out = decksForDevice(DECKS, 'phone', ALL)
    expect(texts(out, 'colours')).toEqual(['Find red with your phone', 'Something blue'])
    expect(texts(out, 'find-the-lesson-in-the-wild')).toEqual(['Find Aperture with your phone', 'Find RAW in the wild'])
  })

  it('phone: twist decks resolve too', () => {
    expect(texts(decksForDevice(DECKS, 'phone', ALL), 'modifiers')).toEqual(['Ground level, phone low'])
  })

  it.each([['camera' as const], [null]])('%s profile: text unchanged, phoneText ignored', (device) => {
    const out = decksForDevice(DECKS, device, ALL)
    expect(texts(out, 'colours')).toEqual(['Something red', 'Something blue'])
    expect(texts(out, 'modifiers')).toEqual(['From ground level'])
  })

  it('the output carries no phoneText, so the client has one text per Prompt', () => {
    for (const d of decksForDevice(DECKS, 'phone', ALL)) for (const p of d.prompts) expect(p).not.toHaveProperty('phoneText')
  })
})

describe('decksForDevice: visible lessons', () => {
  it('drops a lesson Prompt whose lesson is hidden and keeps the visible one', () => {
    const out = decksForDevice(DECKS, 'camera', new Set(['course-1/aperture']))
    expect(out.find((d) => d.slug === 'find-the-lesson-in-the-wild')?.prompts.map((p) => p.key)).toEqual(['course-1--aperture'])
  })

  it('keeps the lessonSlug on kept lesson Prompts and adds none to other Prompts', () => {
    const out = decksForDevice(DECKS, 'camera', ALL)
    expect(out.find((d) => d.slug === 'find-the-lesson-in-the-wild')?.prompts.map((p) => p.lessonSlug)).toEqual(['course-1/aperture', 'course-1/raw'])
    for (const p of out.find((d) => d.slug === 'colours')?.prompts ?? []) expect(p).not.toHaveProperty('lessonSlug')
  })

  it('decks without lesson Prompts are untouched by the filter, even with no visible lessons', () => {
    const out = decksForDevice(DECKS, 'camera', new Set())
    expect(texts(out, 'colours')).toEqual(['Something red', 'Something blue'])
    expect(texts(out, 'modifiers')).toEqual(['From ground level'])
  })

  it('a deck whose Prompts are all hidden comes back with no Prompts, and the other decks are intact', () => {
    const out = decksForDevice(DECKS, 'phone', new Set())
    expect(out.find((d) => d.slug === 'find-the-lesson-in-the-wild')?.prompts).toEqual([])
    expect(out.map((d) => d.slug)).toEqual(['colours', 'find-the-lesson-in-the-wild', 'modifiers'])
  })

  it('the filter applies the same on every profile', () => {
    for (const device of ['phone', 'camera', null] as const) {
      const keys = decksForDevice(DECKS, device, new Set(['course-1/raw'])).find((d) => d.slug === 'find-the-lesson-in-the-wild')?.prompts.map((p) => p.key)
      expect(keys).toEqual(['course-1--raw'])
    }
  })
})

describe('decksForDevice: shape', () => {
  it('keeps slug, title, summary, kind and order, and does not mutate its input', () => {
    const before = structuredClone(DECKS)
    const out = decksForDevice(DECKS, 'phone', ALL)
    expect(out.map(({ slug, title, summary, kind }) => ({ slug, title, summary, kind }))).toEqual(
      DECKS.map(({ slug, title, summary, kind }) => ({ slug, title, summary, kind })),
    )
    expect(DECKS).toEqual(before)
  })
  it('an empty deck list gives an empty list', () => expect(decksForDevice([], 'phone', ALL)).toEqual([]))
})
