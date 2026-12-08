import { describe, expect, it } from 'vitest'
import {
  arrivedByHash, canSaveCritique, charactersLeftText, critiqueKeyAction, SELF_CRITIQUE_COPY, SELF_CRITIQUE_ID, SELF_CRITIQUE_MAX, selfCritiqueSchema,
} from '@/domains/shots/domain/self-critique'
import { SHOT_A } from './support'

// P2: the Self-critique rules, no database. The schema is the server action's boundary; the DB CHECK (1..280) is the backstop.
const parse = (text: unknown, shotId: unknown = SHOT_A) => selfCritiqueSchema.safeParse({ shotId, text })

describe('selfCritiqueSchema', () => {
  it('shares one id between the Posted row link and the field (seam 2)', () => {
    expect(SELF_CRITIQUE_ID).toBe('self-critique')
    expect(SELF_CRITIQUE_MAX).toBe(280)
  })

  it.each([['a', 'a'], ['  Soften the shadows \n', 'Soften the shadows'], ['a'.repeat(280), 'a'.repeat(280)], [`  ${'a'.repeat(280)}  `, 'a'.repeat(280)]])(
    'accepts %j and trims it to %j',
    (input, out) => {
      const r = parse(input)
      expect(r.success && r.data.text).toBe(out)
    },
  )

  it.each([[''], ['   '], ['\n\t ']])('accepts %j as empty (a request to delete the note), stored as ""', (input) => {
    const r = parse(input)
    expect(r.success && r.data.text).toBe('')
  })

  it('rejects 281 characters, and 281 after trimming', () => {
    expect(parse('a'.repeat(281)).success).toBe(false)
    expect(parse(` ${'a'.repeat(281)} `).success).toBe(false)
  })

  it.each([[undefined], [null], [42], [{}], [['a']], [true]])('rejects the non-string text %j', (text) => {
    expect(parse(text).success).toBe(false)
  })

  it.each([[null], [''], ['nope'], [`../${SHOT_A}`], [`${SHOT_A} `], [42]])('rejects the shotId %j', (shotId) => {
    expect(parse('ok', shotId).success).toBe(false)
  })

  // Bypasses `parse`: its default parameter would swap undefined for SHOT_A.
  it('rejects an undefined shotId and a missing shotId', () => {
    expect(selfCritiqueSchema.safeParse({ shotId: undefined, text: 'ok' }).success).toBe(false)
    expect(selfCritiqueSchema.safeParse({ text: 'ok' }).success).toBe(false)
  })

  it('never carries an owner_id or other extra field through (it is stripped or the input refused)', () => {
    const r = selfCritiqueSchema.safeParse({ shotId: SHOT_A, text: 'ok', owner_id: SHOT_A, ownerId: SHOT_A })
    expect(r.success ? Object.keys(r.data).sort() : []).not.toContain('owner_id')
    expect(r.success ? Object.keys(r.data).sort() : []).not.toContain('ownerId')
  })
})

describe('Self-critique copy and rules (design spec §5)', () => {
  it('pins the strings', () => {
    expect(SELF_CRITIQUE_COPY).toMatchObject({
      heading: 'Self-critique',
      label: 'What would I change?',
      hint: 'Optional. Only you can see this.',
      save: 'Save',
      saving: 'Saving…',
      cancel: 'Cancel',
      edit: 'Edit',
      editName: 'Edit self-critique',
      saved: 'Self-critique saved',
      removed: 'Self-critique removed',
      nearLimit: '20 characters left',
      error: "Couldn't save your self-critique. Try again.",
      offline: "You're offline. Your text is still here; save it when you're back online.",
      addNote: 'Add a note',
    })
    expect(SELF_CRITIQUE_COPY.addNoteName(1)).toBe('Add a note to posted shot 1')
    expect(SELF_CRITIQUE_COPY.addNoteName(3)).toBe('Add a note to posted shot 3')
  })

  it('never lets the error copy carry a streak, a loss or a placeholder for the note or shot id', () => {
    expect(SELF_CRITIQUE_COPY.error).not.toMatch(/\$\{|%s|\{|undefined/)
  })

  it.each([[280, '280 characters left'], [20, '20 characters left'], [2, '2 characters left'], [1, '1 character left'], [0, 'No characters left']])(
    'counts %i left as %j',
    (left, text) => expect(charactersLeftText(left)).toBe(text),
  )

  it.each([
    ['', null, false], ['   ', null, false], ['x', null, true], ['x', 'x', false], [' x ', 'x', false], ['', 'x', true], ['  ', 'x', true], ['y', 'x', true],
  ])('canSaveCritique(%j, %j) is %s: Save needs the trimmed draft to differ from the saved text', (draft, saved, ok) => {
    expect(canSaveCritique(draft, saved)).toBe(ok)
  })

  it('Enter saves, Shift+Enter inserts a line break, Enter during IME composition does nothing', () => {
    expect(critiqueKeyAction({ key: 'Enter', shiftKey: false, isComposing: false })).toBe('save')
    expect(critiqueKeyAction({ key: 'Enter', shiftKey: true, isComposing: false })).toBeNull()
    expect(critiqueKeyAction({ key: 'Enter', shiftKey: false, isComposing: true })).toBeNull()
    expect(critiqueKeyAction({ key: 'a', shiftKey: false, isComposing: false })).toBeNull()
  })

  it('Escape in the field is always claimed (so the lightbox does not navigate away and lose the draft)', () => {
    expect(critiqueKeyAction({ key: 'Escape', shiftKey: false, isComposing: false })).toBe('escape')
  })

  it('arrives focused only for the exact #self-critique hash', () => {
    expect(arrivedByHash('#self-critique')).toBe(true)
    for (const h of ['', '#', '#self-critique-2', '#shot-x', 'self-critique', '#Self-critique']) expect(arrivedByHash(h)).toBe(false)
  })
})
