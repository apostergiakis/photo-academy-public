// Pure model of Guess the Technique (design spec B8 §3, §5, §7): no DOM, React, next or Supabase imports.

export type GuessError = 'nothing_picked' | 'not_guessable' | 'invalid' | 'server_error' | 'unauthenticated' | 'offline'
export type GuessResult = { ok: true } | { ok: false; error: Exclude<GuessError, 'nothing_picked' | 'offline'> }
/** The catalog lesson fields the model reads; `lessons` arrive in catalog order. */
export type GuessLesson = { slug: string; title: string; course: string }
export type GuessItem = { slug: string; title: string }
export type GuessView =
  | { state: 'open'; options: GuessItem[] }
  | { state: 'revealed'; correct: boolean; guessTitle: string | null; answer: GuessItem[] }

/** Spec §5 strings, verbatim. */
export const GUESS_COPY = {
  heading: 'Guess the technique',
  intro: 'One guess. Only you see it. Camera settings show after you guess.',
  legend: 'Which technique is this shot about?',
  submit: 'Submit guess',
  pending: 'Checking…',
  right: 'Right.',
  wrong: 'Not this time.',
  guessLabel: 'Your guess:',
  answerLabel: 'Answer:',
  removedGuess: 'Your guess: a lesson no longer in the course',
  signIn: 'Sign in',
  tryAgain: 'Try again',
  loadFailed: "Couldn't load your guess.",
  errors: {
    nothing_picked: 'Pick a technique first.',
    not_guessable: "You can't guess on this shot any more.",
    invalid: "Couldn't send your guess. Try again in a moment.",
    server_error: "Couldn't send your guess. Try again in a moment.",
    unauthenticated: "You're signed out. Sign in, then try again.",
    offline: "You're offline, so your guess wasn't sent.",
  } satisfies Record<GuessError, string>,
} as const

/** The lessons of the course(s) the known tags belong to, grouped by course (courses in order of first appearance in the catalog), lessons in catalog order; unknown slugs are dropped. */
export function guessOptions(techniques: readonly string[], lessons: readonly GuessLesson[]): GuessItem[] {
  const tagged = new Set(lessons.filter((l) => techniques.includes(l.slug)).map((l) => l.course))
  // The catalog interleaves courses by lesson order, so group by course here.
  return [...new Set(lessons.map((l) => l.course))]
    .filter((c) => tagged.has(c))
    .flatMap((c) => lessons.filter((l) => l.course === c).map(({ slug, title }) => ({ slug, title })))
}

/** What the section shows: null = unavailable, `open` carries no answer, `revealed` is built from the stored guess. */
export function guessView(input: {
  viewer: 'owner' | 'other'
  boardContext: boolean
  techniques: readonly string[]
  lessons: readonly GuessLesson[]
  guess: string | null
}): GuessView | null {
  const { viewer, boardContext, techniques, lessons, guess } = input
  if (viewer !== 'other' || !boardContext) return null
  const options = guessOptions(techniques, lessons)
  if (options.length === 0) return null
  if (guess === null) return { state: 'open', options }
  const title = (slug: string) => lessons.find((l) => l.slug === slug)?.title ?? null
  const answer = [...new Set(techniques)].flatMap((slug) => {
    const t = title(slug)
    return t === null ? [] : [{ slug, title: t }]
  })
  return { state: 'revealed', correct: techniques.includes(guess), guessTitle: title(guess), answer }
}

/** The sentence for an error; a value outside the union gets the generic one. */
export function guessErrorCopy(error: GuessError): string {
  return Object.hasOwn(GUESS_COPY.errors, error) ? GUESS_COPY.errors[error] : GUESS_COPY.errors.server_error
}
