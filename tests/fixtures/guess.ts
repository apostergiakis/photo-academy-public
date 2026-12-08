// B8 fixtures shared by the guess model, UI, action and lightbox route tests. Fake ids only; the technique slugs are REAL
// lesson slugs, and guess-model.test.ts checks them against the curriculum so a renamed lesson fails loudly.
export { BOARD_ID, BOARD_NAME, VIEWER, ANNA, SHOT_1 } from './board-page'

/** Lesson slugs of the Genres course (catalog order) and one Composition lesson. */
export const PORTRAIT = 'genres/portrait'
export const STREET = 'genres/street'
export const NIGHT = 'genres/night'
export const GENRES_ORDER = [
  'genres/portrait', 'genres/street-ethics', 'genres/street', 'genres/landscape', 'genres/hyperfocal-distance',
  'genres/night', 'genres/interval-timer-time-lapse', 'genres/close-up', 'genres/manual-focus-and-peaking', 'genres/wildlife-50-250',
] as const
/** Catalog titles of those lessons, same order (guess-model.test.ts checks them against the catalog). */
export const GENRES_TITLES = [
  'Portrait', 'Street ethics and consent', 'Street', 'Landscape', 'Hyperfocal distance', 'Night', 'Interval timer time-lapse',
  'Close-up', 'Manual focus and focus peaking', 'Wildlife with the 50-250',
] as const
/** The capstone assignment a tagged Shot is linked to. */
export const CAPSTONE = 'genres/portrait-capstone'

/** Distinctive EXIF values: none of these strings may appear in the open (hidden) state's HTML. */
export const EXIF_VALUES = { aperture: 2.8, shutter: '1/320', iso: 100, focal_mm: 50, lens: 'Zeiss Test Lens 50' } as const

/** The owner's string for "Answer: ..." and the §5 strings, verbatim. */
export const SPEC = {
  heading: 'Guess the technique',
  intro: 'One guess. Only you see it. Camera settings show after you guess.',
  legend: 'Which technique is this shot about?',
  submit: 'Submit guess',
  pending: 'Checking…',
  right: 'Right.',
  wrong: 'Not this time.',
  removedGuess: 'Your guess: a lesson no longer in the course',
  pickFirst: 'Pick a technique first.',
  notGuessable: "You can't guess on this shot any more.",
  tryAgainLater: "Couldn't send your guess. Try again in a moment.",
  signedOut: "You're signed out. Sign in, then try again.",
  offline: "You're offline, so your guess wasn't sent.",
  loadFailed: "Couldn't load your guess.",
} as const
