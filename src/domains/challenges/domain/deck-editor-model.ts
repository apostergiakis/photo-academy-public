import { MAX_DECK_NAME_LENGTH, MAX_DECKS_PER_OWNER, MAX_PROMPT_TEXT_LENGTH, MAX_PROMPTS_PER_DECK } from './limits'
import type { DeckError } from './own-decks'
import type { SpinDeck } from './spin-decks'

// Spec: docs/design/specs/S6-own-decks.md §3 to §5. Pure: no React, no next/*, no Supabase. Numbers come from limits.ts.

export type DeckKind = 'prompt' | 'modifier'

/** Every user-visible string of S6 (spec §5). Parametrised strings are functions. */
export type DeckCopy = {
  manageDecks: string
  crumbSpin: string
  crumbDecks: string
  listTitle: string
  editorTitle: (name: string) => string
  listHeadingLead: string
  listHeadingAccent: string
  listLead: string
  ownSection: string
  builtinSection: string
  builtinLead: string
  newDeck: string
  deckName: string
  deckNameHint: string
  holds: string
  kindLabel: (kind: DeckKind) => string
  kindHint: (kind: DeckKind) => string
  createDeck: string
  creating: string
  cancel: string
  copy: string
  copying: string
  copyName: (title: string) => string
  copyingName: (title: string) => string
  deckMeta: (kind: DeckKind, count: number) => string
  countLabel: (count: number, kind: DeckKind) => string
  pickerOwnLine: (count: number, kind: DeckKind) => string
  pickerLoadFailed: string
  emptyOwn: string
  ownFailed: string
  saveName: string
  saving: string
  nameSaved: string
  itemsHeading: (kind: DeckKind) => string
  addLabel: (kind: DeckKind) => string
  addHint: (kind: DeckKind) => string
  add: string
  adding: string
  added: (text: string) => string
  edit: string
  remove: string
  save: string
  removing: string
  editName: (text: string) => string
  removeName: (text: string) => string
  removed: (text: string) => string
  editorEmpty: (kind: DeckKind) => string
  deleteSection: string
  deleteHelp: string
  deleteDeck: string
  deleteConfirm: (name: string, count: number, kind: DeckKind) => string
  deleting: string
  keepDeck: string
  deletedStatus: string
  signIn: string
  backToDecks: string
  notFoundTitle: string
  notFoundLead: string
  errorTitle: string
  errorLead: string
  tryAgain: string
}

const item = (kind: DeckKind) => (kind === 'modifier' ? 'twist' : 'prompt')
const countLabel = (count: number, kind: DeckKind) => `${count} ${item(kind)}${count === 1 ? '' : 's'}`

export const DECK_COPY: DeckCopy = {
  manageDecks: 'Manage decks',
  crumbSpin: 'Spin',
  crumbDecks: 'Decks',
  listTitle: 'Decks · Photo Academy',
  editorTitle: (name) => `${name} · Photo Academy`,
  listHeadingLead: 'Your ',
  listHeadingAccent: 'decks',
  listLead: 'Make a deck of things you want to shoot, or copy a built-in deck and change it.',
  ownSection: 'Your decks',
  builtinSection: 'Built-in decks',
  builtinLead: 'Copying makes your own version. The built-in deck stays as it is.',
  newDeck: 'New deck',
  deckName: 'Deck name',
  deckNameHint: `Up to ${MAX_DECK_NAME_LENGTH} characters.`,
  holds: 'What it holds',
  kindLabel: (kind) => (kind === 'modifier' ? 'Twist deck' : 'Prompt deck'),
  kindHint: (kind) => (kind === 'modifier' ? 'Ways to shoot them, like "From ground level".' : 'Things to photograph, like "A red door".'),
  createDeck: 'Create deck',
  creating: 'Creating…',
  cancel: 'Cancel',
  copy: 'Copy',
  copying: 'Copying…',
  copyName: (title) => `Copy ${title}`,
  copyingName: (title) => `Copying ${title}`,
  deckMeta: (kind, count) => `${kind === 'modifier' ? 'Twist deck' : 'Prompt deck'} · ${countLabel(count, kind)}`,
  countLabel,
  pickerOwnLine: (count, kind) => `Your deck · ${count === 0 ? `No ${item(kind)}s yet` : countLabel(count, kind)}`,
  pickerLoadFailed: "Couldn't load your own decks. Reload to try again.",
  emptyOwn: 'No decks of your own yet. Make one with New deck, or copy a built-in deck below.',
  ownFailed: "Couldn't load your decks. Reload to try again.",
  saveName: 'Save name',
  saving: 'Saving…',
  nameSaved: 'Name saved.',
  itemsHeading: (kind) => (kind === 'modifier' ? 'Twists' : 'Prompts'),
  addLabel: (kind) => `New ${item(kind)}`,
  addHint: (kind) =>
    `${kind === 'modifier' ? 'One way to shoot' : 'One thing to photograph'}, up to ${MAX_PROMPT_TEXT_LENGTH} characters.`,
  add: 'Add',
  adding: 'Adding…',
  added: (text) => `Added: ${text}`,
  edit: 'Edit',
  remove: 'Remove',
  save: 'Save',
  removing: 'Removing…',
  editName: (text) => `Edit ${text}`,
  removeName: (text) => `Remove ${text}`,
  removed: (text) => `Removed: ${text}`,
  editorEmpty: (kind) =>
    kind === 'modifier'
      ? 'No twists yet. Add a few ways to shoot, then use this deck as a twist.'
      : "No prompts yet. Add a few things you'd like to photograph, then spin this deck.",
  deleteSection: 'Delete deck',
  deleteHelp: 'Deleting a deck removes its prompts. Spins you already saved stay.',
  deleteDeck: 'Delete deck',
  deleteConfirm: (name, count, kind) =>
    `Delete "${name}" and its ${countLabel(count, kind)}? Past spins from this deck stay in Recent spins.`,
  deleting: 'Deleting…',
  keepDeck: 'Keep deck',
  deletedStatus: 'Deck deleted. Past spins from it stay in Recent spins.',
  signIn: 'Sign in',
  backToDecks: 'Back to decks',
  notFoundTitle: 'Deck not found',
  notFoundLead: "This deck doesn't exist or isn't available.",
  errorTitle: "Couldn't load this deck",
  errorLead: 'Something went wrong loading this deck. Try again, or go back to your decks.',
  tryAgain: 'Try again',
}

/** The message for a failed action (spec §5 error rows). `target` says what the action touched; `kind` is the deck's kind. */
export function deckErrorMessage(error: DeckError | 'offline', target: 'deck' | 'prompt', kind: DeckKind): string {
  switch (error) {
    case 'invalid':
      return "That didn't work. Reload the page and try again."
    case 'unauthenticated':
      return "You're signed out. Sign in, then try again."
    case 'not_found':
      return target === 'deck'
        ? "This deck isn't available any more."
        : "This prompt isn't available any more. Reload to see the deck as it is now."
    case 'limit_reached':
      return target === 'deck'
        ? `You have ${MAX_DECKS_PER_OWNER} decks, the most you can keep. Delete one to make another.`
        : `This deck has ${MAX_PROMPTS_PER_DECK} ${item(kind)}s, the most it can hold. Remove one to add another.`
    case 'offline':
      return "You're offline. Try again when you're back online."
    case 'server_error':
      return "Couldn't save that. Try again in a moment."
  }
}

/** Inline field message for the trimmed value, or null when it is valid. `kind` only words the empty message. */
export function fieldError(value: string, which: 'name' | 'prompt', kind: DeckKind = 'prompt'): string | null {
  const length = value.trim().length
  if (which === 'name') {
    if (length === 0) return 'Give the deck a name.'
    return length > MAX_DECK_NAME_LENGTH ? `Keep the name to ${MAX_DECK_NAME_LENGTH} characters or fewer.` : null
  }
  if (length === 0) return `Write a ${item(kind)} first.`
  return length > MAX_PROMPT_TEXT_LENGTH ? `Keep it to ${MAX_PROMPT_TEXT_LENGTH} characters or fewer.` : null
}

/** Id to focus after removing `removedId`: next row, else previous, else 'add' (also when the id is not in the list). */
export function focusAfterRemove(ids: readonly string[], removedId: string): string {
  const i = ids.indexOf(removedId)
  return i === -1 ? 'add' : (ids[i + 1] ?? ids[i - 1] ?? 'add')
}

export type PickerEntry = { slug: string; title: string; secondary: string; disabled: boolean; own: boolean }

/** Picker rows of one kind: built-ins first, then own decks, each group in input order. */
export function pickerEntries(decks: readonly SpinDeck[], kind: DeckKind): PickerEntry[] {
  const ofKind = decks.filter((d) => d.kind === kind)
  const builtins = ofKind.filter((d) => !d.own).map((d) => ({ slug: d.slug, title: d.title, secondary: d.summary, disabled: false, own: false }))
  const own = ofKind
    .filter((d) => d.own)
    .map((d) => ({
      slug: d.slug,
      title: d.title,
      secondary: DECK_COPY.pickerOwnLine(d.prompts.length, kind),
      disabled: d.prompts.length === 0,
      own: true,
    }))
  return [...builtins, ...own]
}

/** True when the owner already has the most decks (MAX_DECKS_PER_OWNER). */
export function atDeckLimit(count: number): boolean {
  return count >= MAX_DECKS_PER_OWNER
}

/** True when a deck already holds the most prompts (MAX_PROMPTS_PER_DECK). */
export function atPromptLimit(count: number): boolean {
  return count >= MAX_PROMPTS_PER_DECK
}
