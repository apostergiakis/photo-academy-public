import { describe, expect, it } from 'vitest'
import {
  atDeckLimit, atPromptLimit, DECK_COPY, deckErrorMessage, fieldError, focusAfterRemove, pickerEntries,
} from '@/domains/challenges/domain/deck-editor-model'
import { MAX_DECKS_PER_OWNER, MAX_DECK_NAME_LENGTH, MAX_PROMPTS_PER_DECK, MAX_PROMPT_TEXT_LENGTH } from '@/domains/challenges/domain/limits'
import type { SpinDeck } from '@/domains/challenges/domain/spin-decks'

// Red first: deck-editor-model.ts is a throwing stub. Every string is pinned from docs/design/specs/S6-own-decks.md §5.
// Numbers are built from limits.ts so the copy can never drift from the bounds.

describe('DECK_COPY: spec §5 strings', () => {
  it.each([
    ['manageDecks', 'Manage decks'],
    ['listTitle', 'Decks · Photo Academy'],
    ['crumbSpin', 'Spin'],
    ['crumbDecks', 'Decks'],
    ['listHeadingLead', 'Your '],
    ['listHeadingAccent', 'decks'],
    ['listLead', 'Make a deck of things you want to shoot, or copy a built-in deck and change it.'],
    ['ownSection', 'Your decks'],
    ['builtinSection', 'Built-in decks'],
    ['builtinLead', 'Copying makes your own version. The built-in deck stays as it is.'],
    ['newDeck', 'New deck'],
    ['deckName', 'Deck name'],
    ['deckNameHint', `Up to ${MAX_DECK_NAME_LENGTH} characters.`],
    ['holds', 'What it holds'],
    ['createDeck', 'Create deck'],
    ['creating', 'Creating…'],
    ['cancel', 'Cancel'],
    ['copy', 'Copy'],
    ['copying', 'Copying…'],
    ['pickerLoadFailed', "Couldn't load your own decks. Reload to try again."],
    ['emptyOwn', 'No decks of your own yet. Make one with New deck, or copy a built-in deck below.'],
    ['ownFailed', "Couldn't load your decks. Reload to try again."],
    ['saveName', 'Save name'],
    ['saving', 'Saving…'],
    ['nameSaved', 'Name saved.'],
    ['add', 'Add'],
    ['adding', 'Adding…'],
    ['edit', 'Edit'],
    ['remove', 'Remove'],
    ['save', 'Save'],
    ['removing', 'Removing…'],
    ['deleteSection', 'Delete deck'],
    ['deleteHelp', 'Deleting a deck removes its prompts. Spins you already saved stay.'],
    ['deleteDeck', 'Delete deck'],
    ['deleting', 'Deleting…'],
    ['keepDeck', 'Keep deck'],
    ['deletedStatus', 'Deck deleted. Past spins from it stay in Recent spins.'],
    ['signIn', 'Sign in'],
    ['backToDecks', 'Back to decks'],
    ['notFoundTitle', 'Deck not found'],
    ['notFoundLead', "This deck doesn't exist or isn't available."],
    ['errorTitle', "Couldn't load this deck"],
    ['errorLead', 'Something went wrong loading this deck. Try again, or go back to your decks.'],
    ['tryAgain', 'Try again'],
  ] as const)('%s', (key, expected) => expect(DECK_COPY[key]).toBe(expected))

  it('titles the editor page by the deck name', () => expect(DECK_COPY.editorTitle('Colours')).toBe('Colours · Photo Academy'))
  it('names the kinds and their hints', () => {
    expect(DECK_COPY.kindLabel('prompt')).toBe('Prompt deck')
    expect(DECK_COPY.kindLabel('modifier')).toBe('Twist deck')
    expect(DECK_COPY.kindHint('prompt')).toBe('Things to photograph, like "A red door".')
    expect(DECK_COPY.kindHint('modifier')).toBe('Ways to shoot them, like "From ground level".')
  })
  it('words the add form per kind', () => {
    expect(DECK_COPY.itemsHeading('prompt')).toBe('Prompts')
    expect(DECK_COPY.itemsHeading('modifier')).toBe('Twists')
    expect(DECK_COPY.addLabel('prompt')).toBe('New prompt')
    expect(DECK_COPY.addLabel('modifier')).toBe('New twist')
    expect(DECK_COPY.addHint('prompt')).toBe(`One thing to photograph, up to ${MAX_PROMPT_TEXT_LENGTH} characters.`)
    expect(DECK_COPY.addHint('modifier')).toBe(`One way to shoot, up to ${MAX_PROMPT_TEXT_LENGTH} characters.`)
  })
  it('words the empty editor per kind', () => {
    expect(DECK_COPY.editorEmpty('prompt')).toBe("No prompts yet. Add a few things you'd like to photograph, then spin this deck.")
    expect(DECK_COPY.editorEmpty('modifier')).toBe('No twists yet. Add a few ways to shoot, then use this deck as a twist.')
  })
  it('names the row buttons and the status lines by the text', () => {
    expect(DECK_COPY.copyName('Colours')).toBe('Copy Colours')
    expect(DECK_COPY.editName('A red door')).toBe('Edit A red door')
    expect(DECK_COPY.removeName('A red door')).toBe('Remove A red door')
    expect(DECK_COPY.added('A red door')).toBe('Added: A red door')
    expect(DECK_COPY.removed('A red door')).toBe('Removed: A red door')
  })
  it('keeps the visible word first in each accessible name (WCAG 2.5.3)', () => {
    expect(DECK_COPY.copyName('x').startsWith(DECK_COPY.copy)).toBe(true)
    expect(DECK_COPY.editName('x').startsWith(DECK_COPY.edit)).toBe(true)
    expect(DECK_COPY.removeName('x').startsWith(DECK_COPY.remove)).toBe(true)
  })
  it('asks the delete question with the name and the count in the right noun', () => {
    expect(DECK_COPY.deleteConfirm('Street', 3, 'prompt')).toBe('Delete "Street" and its 3 prompts? Past spins from this deck stay in Recent spins.')
    expect(DECK_COPY.deleteConfirm('Street', 1, 'prompt')).toBe('Delete "Street" and its 1 prompt? Past spins from this deck stay in Recent spins.')
    expect(DECK_COPY.deleteConfirm('Angles', 2, 'modifier')).toBe('Delete "Angles" and its 2 twists? Past spins from this deck stay in Recent spins.')
    expect(DECK_COPY.deleteConfirm('Angles', 0, 'modifier')).toBe('Delete "Angles" and its 0 twists? Past spins from this deck stay in Recent spins.')
  })
  it('matches the confirm group name the E2E hook expects', () => {
    expect(DECK_COPY.deleteConfirm('Street', 3, 'prompt')).toMatch(/^Delete ".+" and its/)
  })
})

describe('counts: singular at exactly 1', () => {
  it.each([
    [0, 'prompt', '0 prompts'], [1, 'prompt', '1 prompt'], [2, 'prompt', '2 prompts'], [200, 'prompt', '200 prompts'],
    [0, 'modifier', '0 twists'], [1, 'modifier', '1 twist'], [3, 'modifier', '3 twists'],
  ] as const)('countLabel(%i, %s) is "%s"', (n, kind, label) => expect(DECK_COPY.countLabel(n, kind)).toBe(label))

  it.each([
    ['prompt', 3, 'Prompt deck · 3 prompts'], ['prompt', 1, 'Prompt deck · 1 prompt'], ['prompt', 0, 'Prompt deck · 0 prompts'],
    ['modifier', 1, 'Twist deck · 1 twist'], ['modifier', 4, 'Twist deck · 4 twists'],
  ] as const)('deckMeta(%s, %i) is "%s"', (kind, n, meta) => expect(DECK_COPY.deckMeta(kind, n)).toBe(meta))

  it('never calls a twist deck a modifier in learner-facing copy (glossary)', () => {
    expect(DECK_COPY.deckMeta('modifier', 2)).not.toMatch(/modifier/i)
    expect(DECK_COPY.kindLabel('modifier')).not.toMatch(/modifier/i)
    expect(DECK_COPY.editorEmpty('modifier')).not.toMatch(/modifier/i)
  })
})

describe('deckErrorMessage: one message per result code', () => {
  const E = (e: Parameters<typeof deckErrorMessage>[0], t: 'deck' | 'prompt' = 'deck', k: 'prompt' | 'modifier' = 'prompt') => deckErrorMessage(e, t, k)

  it('invalid: reload and try again', () => expect(E('invalid')).toBe("That didn't work. Reload the page and try again."))
  it('unauthenticated: signed out', () => expect(E('unauthenticated')).toBe("You're signed out. Sign in, then try again."))
  it('server_error: try again in a moment', () => expect(E('server_error')).toBe("Couldn't save that. Try again in a moment."))
  it('offline: try again when back online', () => expect(E('offline')).toBe("You're offline. Try again when you're back online."))

  it('not_found on a deck says the deck is gone (no link text: the link is separate)', () => {
    expect(E('not_found', 'deck')).toBe("This deck isn't available any more.")
  })
  it('not_found on a prompt says reload to see the deck as it is now', () => {
    expect(E('not_found', 'prompt')).toBe("This prompt isn't available any more. Reload to see the deck as it is now.")
  })
  it('not_found words do not depend on the kind of deck (spec gives one string each)', () => {
    expect(E('not_found', 'deck', 'modifier')).toBe(E('not_found', 'deck', 'prompt'))
    expect(E('not_found', 'prompt', 'modifier')).toBe(E('not_found', 'prompt', 'prompt'))
  })

  it('limit_reached on the decks cap names the number from limits.ts', () => {
    expect(E('limit_reached', 'deck')).toBe(`You have ${MAX_DECKS_PER_OWNER} decks, the most you can keep. Delete one to make another.`)
    expect(E('limit_reached', 'deck')).toContain('50 decks')
  })
  it('limit_reached on prompts names the prompt cap, and says twists in a twist deck', () => {
    expect(E('limit_reached', 'prompt', 'prompt')).toBe(`This deck has ${MAX_PROMPTS_PER_DECK} prompts, the most it can hold. Remove one to add another.`)
    expect(E('limit_reached', 'prompt', 'modifier')).toBe(`This deck has ${MAX_PROMPTS_PER_DECK} twists, the most it can hold. Remove one to add another.`)
  })
  it('limit_reached on a deck is not the prompt message, and the deck message ignores the kind', () => {
    expect(E('limit_reached', 'deck')).not.toBe(E('limit_reached', 'prompt'))
    expect(E('limit_reached', 'deck', 'modifier')).toBe(E('limit_reached', 'deck', 'prompt'))
  })
  it('every code gives a distinct, non-empty message for a deck target', () => {
    const codes = ['invalid', 'unauthenticated', 'not_found', 'limit_reached', 'server_error', 'offline'] as const
    const msgs = codes.map((c) => E(c))
    expect(msgs.every((m) => m.length > 0)).toBe(true)
    expect(new Set(msgs).size).toBe(codes.length)
  })
  it('never leaks a code, a database term or the word modifier', () => {
    for (const c of ['invalid', 'unauthenticated', 'not_found', 'limit_reached', 'server_error', 'offline'] as const) {
      for (const k of ['prompt', 'modifier'] as const) expect(E(c, 'prompt', k)).not.toMatch(/_|modifier|rls|postgres|42501|53400/i)
    }
  })
})

describe('fieldError: mirrors the Zod bounds (trimmed text)', () => {
  it('name: empty and whitespace-only ask for a name', () => {
    expect(fieldError('', 'name')).toBe('Give the deck a name.')
    expect(fieldError('   ', 'name')).toBe('Give the deck a name.')
    expect(fieldError('\t\n', 'name')).toBe('Give the deck a name.')
  })
  it('name: 60 characters is fine, 61 is too long', () => {
    expect(fieldError('a'.repeat(MAX_DECK_NAME_LENGTH), 'name')).toBeNull()
    expect(fieldError('a'.repeat(MAX_DECK_NAME_LENGTH + 1), 'name')).toBe('Keep the name to 60 characters or fewer.')
  })
  it('name: padding is trimmed before the length check, as Zod trims first', () => {
    expect(fieldError(`  ${'a'.repeat(MAX_DECK_NAME_LENGTH)}  `, 'name')).toBeNull()
  })
  it('name: an ordinary name is valid', () => expect(fieldError('Street', 'name')).toBeNull())

  it('prompt: empty and whitespace-only say write a prompt first', () => {
    expect(fieldError('', 'prompt')).toBe('Write a prompt first.')
    expect(fieldError('  ', 'prompt', 'prompt')).toBe('Write a prompt first.')
  })
  it('prompt: a twist deck says write a twist first', () => {
    expect(fieldError('', 'prompt', 'modifier')).toBe('Write a twist first.')
    expect(fieldError(' ', 'prompt', 'modifier')).toBe('Write a twist first.')
  })
  it('prompt: 120 is fine, 121 is too long, in both kinds', () => {
    for (const kind of ['prompt', 'modifier'] as const) {
      expect(fieldError('a'.repeat(MAX_PROMPT_TEXT_LENGTH), 'prompt', kind)).toBeNull()
      expect(fieldError('a'.repeat(MAX_PROMPT_TEXT_LENGTH + 1), 'prompt', kind)).toBe('Keep it to 120 characters or fewer.')
    }
  })
  it('prompt: an ordinary prompt is valid, and the name limit does not apply to it', () => {
    expect(fieldError('A red door', 'prompt')).toBeNull()
    expect(fieldError('a'.repeat(MAX_DECK_NAME_LENGTH + 1), 'prompt')).toBeNull()
  })
})

describe('focusAfterRemove: next row, else previous, else the add input', () => {
  const ids = ['a', 'b', 'c']
  it('focuses the next row when one follows', () => {
    expect(focusAfterRemove(ids, 'a')).toBe('b')
    expect(focusAfterRemove(ids, 'b')).toBe('c')
  })
  it('focuses the previous row when the last row is removed', () => expect(focusAfterRemove(ids, 'c')).toBe('b'))
  it('focuses the add input when the only row is removed', () => expect(focusAfterRemove(['a'], 'a')).toBe('add'))
  it('focuses the add input when the id is not in the list, or the list is empty', () => {
    expect(focusAfterRemove(ids, 'zzz')).toBe('add')
    expect(focusAfterRemove([], 'a')).toBe('add')
  })
  it('does not mutate the list', () => {
    const copy = [...ids]
    focusAfterRemove(copy, 'b')
    expect(copy).toEqual(ids)
  })
})

describe('pickerEntries: built-ins first, then own decks, per kind', () => {
  const builtin = (slug: string, title: string, kind: SpinDeck['kind'], summary = `About ${title}`): SpinDeck => ({
    slug, title, summary, kind, prompts: [{ key: 'k', text: 't' }],
  })
  const own = (slug: string, title: string, kind: SpinDeck['kind'], n: number): SpinDeck => ({
    slug, title, summary: '', kind, own: true, prompts: Array.from({ length: n }, (_, i) => ({ key: `${slug}-${i}`, text: `p${i}` })),
  })
  const DECKS = [
    own('00000000-0000-4000-8000-000000000001', 'My streets', 'prompt', 3),
    builtin('subjects', 'Subjects', 'prompt'),
    own('00000000-0000-4000-8000-000000000002', 'Empty one', 'prompt', 0),
    builtin('colours', 'Colours', 'prompt'),
    own('00000000-0000-4000-8000-000000000003', 'Single', 'prompt', 1),
    builtin('modifiers', 'Modifiers', 'modifier'),
    own('00000000-0000-4000-8000-000000000004', 'My angles', 'modifier', 2),
    own('00000000-0000-4000-8000-000000000005', 'Blank twists', 'modifier', 0),
  ]

  it('lists built-ins first, then own decks, each group in input order', () => {
    expect(pickerEntries(DECKS, 'prompt').map((e) => e.title)).toEqual(['Subjects', 'Colours', 'My streets', 'Empty one', 'Single'])
  })
  it('keeps only the asked kind', () => {
    expect(pickerEntries(DECKS, 'modifier').map((e) => e.title)).toEqual(['Modifiers', 'My angles', 'Blank twists'])
  })
  it('keys the entry by the deck slug (the deck uuid for an own deck)', () => {
    expect(pickerEntries(DECKS, 'prompt').map((e) => e.slug)).toEqual([
      'subjects', 'colours', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003',
    ])
  })
  it('a built-in shows its summary, is enabled and is not own', () => {
    expect(pickerEntries(DECKS, 'prompt')[0]).toEqual({ slug: 'subjects', title: 'Subjects', secondary: 'About Subjects', disabled: false, own: false })
  })
  it('an own deck shows "Your deck · n prompts" and is enabled', () => {
    expect(pickerEntries(DECKS, 'prompt')[2]).toEqual({
      slug: '00000000-0000-4000-8000-000000000001', title: 'My streets', secondary: 'Your deck · 3 prompts', disabled: false, own: true,
    })
  })
  it('an own deck with one prompt uses the singular', () => {
    expect(pickerEntries(DECKS, 'prompt')[4]?.secondary).toBe('Your deck · 1 prompt')
  })
  it('an own deck with no prompts is disabled and says "Your deck · No prompts yet"', () => {
    expect(pickerEntries(DECKS, 'prompt')[3]).toMatchObject({ title: 'Empty one', secondary: 'Your deck · No prompts yet', disabled: true, own: true })
  })
  it('an own twist deck counts twists; an empty one is disabled and says twists (assumption: spec §5 item rule)', () => {
    const [, mine, blank] = pickerEntries(DECKS, 'modifier')
    expect(mine).toMatchObject({ secondary: 'Your deck · 2 twists', disabled: false, own: true })
    expect(blank).toMatchObject({ secondary: 'Your deck · No twists yet', disabled: true, own: true })
  })
  it('only own decks with zero prompts are disabled', () => {
    expect(pickerEntries(DECKS, 'prompt').filter((e) => e.disabled).map((e) => e.title)).toEqual(['Empty one'])
  })
  it('returns no entries when no deck has the kind, and does not mutate the input', () => {
    const only = [builtin('subjects', 'Subjects', 'prompt')]
    expect(pickerEntries(only, 'modifier')).toEqual([])
    expect(only).toHaveLength(1)
    expect(pickerEntries([], 'prompt')).toEqual([])
  })
  it('never shows a built-in with an own-deck line, even when its summary is empty', () => {
    const [e] = pickerEntries([builtin('x', 'X', 'prompt', '')], 'prompt')
    expect(e).toMatchObject({ secondary: '', own: false })
  })
})

describe('limits up front', () => {
  it('atDeckLimit is false below 50 and true from 50', () => {
    expect(atDeckLimit(0)).toBe(false)
    expect(atDeckLimit(MAX_DECKS_PER_OWNER - 1)).toBe(false)
    expect(atDeckLimit(MAX_DECKS_PER_OWNER)).toBe(true)
    expect(atDeckLimit(MAX_DECKS_PER_OWNER + 1)).toBe(true)
  })
  it('atPromptLimit is false below 200 and true from 200', () => {
    expect(atPromptLimit(0)).toBe(false)
    expect(atPromptLimit(MAX_PROMPTS_PER_DECK - 1)).toBe(false)
    expect(atPromptLimit(MAX_PROMPTS_PER_DECK)).toBe(true)
    expect(atPromptLimit(MAX_PROMPTS_PER_DECK + 1)).toBe(true)
  })
  it('the two limits are independent', () => {
    expect(atDeckLimit(MAX_PROMPTS_PER_DECK - 1)).toBe(true)
    expect(atPromptLimit(MAX_DECKS_PER_OWNER)).toBe(false)
  })
})
