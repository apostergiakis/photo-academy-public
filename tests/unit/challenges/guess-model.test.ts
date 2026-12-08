import { describe, expect, it } from 'vitest'
import { GUESS_COPY, guessErrorCopy, guessOptions, guessView, type GuessError, type GuessLesson } from '@/domains/challenges/domain/guess-model'
// Direct import, like builtin-decks.test.ts: the learning barrel pulls in UI.
import { loadCatalog } from '@/domains/learning/server/catalog'
import { GENRES_ORDER, GENRES_TITLES, NIGHT, PORTRAIT, SPEC, STREET } from '../../fixtures/guess'

// B8 spec §3, §5, §7, §9: the pure model of Guess the Technique. Signatures are a proposal where the spec leaves them open
// (flagged in the handoff): guessErrorCopy(error) -> the sentence only (the Sign in link is the UI's); a revealed view carries
// `guessTitle: string | null` (null = the lesson left the catalog) and `answer: { slug, title }[]`.
// Red first: guess-model.ts is a stub that throws and GUESS_COPY is empty.
const catalog = await loadCatalog()
const lessons: GuessLesson[] = catalog.lessons
const title = (slug: string) => lessons.find((l) => l.slug === slug)?.title ?? 'MISSING'
const slugs = (items: { slug: string }[]) => items.map((i) => i.slug)
const COMPOSITION = catalog.lessons.find((l) => l.course === 'composition')?.slug ?? 'MISSING'
const view = (over: Partial<Parameters<typeof guessView>[0]> = {}) =>
  guessView({ viewer: 'other', boardContext: true, techniques: [PORTRAIT], lessons, guess: null, ...over })
/** Every string leaf of a copy object, whatever its key names. */
const leaves = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(leaves) : [])

describe('fixtures: the technique slugs the tests use are real curriculum lessons', () => {
  it('every slug in the Genres order, and the Composition probe, is a catalog lesson', () => {
    const all = new Set(lessons.map((l) => l.slug))
    for (const s of [...GENRES_ORDER, COMPOSITION]) expect(all.has(s), s).toBe(true)
  })
  it('the fixture titles are the catalog titles of those lessons', () => {
    expect(GENRES_ORDER.map(title)).toEqual([...GENRES_TITLES])
  })
  it('the catalog Genres lessons are exactly the ten, in that order', () => {
    expect(lessons.filter((l) => l.course === 'genres').map((l) => l.slug)).toEqual([...GENRES_ORDER])
  })
})

describe('guessOptions', () => {
  it('Genres tags -> the ten Genres lessons in catalog order, with their catalog titles', () => {
    const options = guessOptions([PORTRAIT], lessons)
    expect(slugs(options)).toEqual([...GENRES_ORDER])
    expect(options.map((o) => o.title)).toEqual(GENRES_ORDER.map(title))
    expect(options[0]?.title).toBe('Portrait')
  })
  it('the same options come back whichever lesson tags the Shot: order and content never leak the answer', () => {
    expect(guessOptions([NIGHT], lessons)).toEqual(guessOptions([PORTRAIT], lessons))
    expect(guessOptions([STREET, PORTRAIT], lessons)).toEqual(guessOptions([PORTRAIT], lessons))
  })
  it('every option slug passes the private.valid_techniques pattern', () => {
    for (const o of guessOptions([PORTRAIT], lessons)) {
      expect(o.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*\/[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(o.slug.length).toBeLessThanOrEqual(100)
    }
  })
  it('drops duplicates and unknown slugs; a repeated tag does not repeat a lesson', () => {
    expect(slugs(guessOptions([PORTRAIT, PORTRAIT, 'nope/missing', 'hacker', ''], lessons))).toEqual([...GENRES_ORDER])
  })
  it('lists nothing when every tag is unknown or there are no tags', () => {
    expect(guessOptions(['nope/missing', 'genres/not-a-lesson'], lessons)).toEqual([])
    expect(guessOptions([], lessons)).toEqual([])
  })
  it('two courses -> both courses\' lessons in course order, one flat list, whatever order the tags come in', () => {
    const composition = lessons.filter((l) => l.course === 'composition').map((l) => l.slug)
    const both = slugs(guessOptions([PORTRAIT, COMPOSITION], lessons))
    expect(both).toEqual([...composition, ...GENRES_ORDER])
    expect(slugs(guessOptions([COMPOSITION, PORTRAIT], lessons))).toEqual(both)
  })
  it('a lesson of the same stem in another course is not matched by stem alone', () => {
    const fake: GuessLesson[] = [{ slug: 'a/portrait', title: 'A portrait', course: 'a' }, { slug: 'genres/portrait', title: 'Portrait', course: 'genres' }]
    expect(slugs(guessOptions(['genres/portrait'], fake))).toEqual(['genres/portrait'])
  })
})

describe('guessView: unavailable', () => {
  it('is null for the owner, even tagged and even with a guess row', () => {
    expect(view({ viewer: 'owner' })).toBeNull()
    expect(view({ viewer: 'owner', guess: STREET })).toBeNull()
  })
  it('is null for an untagged Shot, and for one whose every slug is missing from the catalog', () => {
    expect(view({ techniques: [] })).toBeNull()
    expect(view({ techniques: ['nope/missing', 'hacker'] })).toBeNull()
  })
  it('is null outside a Board context (Everyone, assignment walls), even tagged and even with a guess row', () => {
    expect(view({ boardContext: false })).toBeNull()
    expect(view({ boardContext: false, guess: STREET })).toBeNull()
  })
  it('positive twin: a co-member\'s tagged board Shot is available', () => {
    expect(view()).not.toBeNull()
    expect(view({ techniques: [PORTRAIT, 'nope/missing'] })).not.toBeNull()
  })
})

describe('guessView: open (no guess yet)', () => {
  it('is { state: "open", options } with the course\'s lessons', () => {
    const v = view()
    expect(v?.state).toBe('open')
    expect(Object.keys(v ?? {}).sort()).toEqual(['options', 'state'])
    expect(slugs((v as { options: { slug: string }[] }).options)).toEqual([...GENRES_ORDER])
  })
  it('carries no answer: outside `options` the JSON holds no tag slug or title, no "correct" flag and no EXIF field', () => {
    const v = view({ techniques: [PORTRAIT, NIGHT] }) as { state: string; options: { slug: string; title: string }[] }
    const { options, ...rest } = v
    const json = JSON.stringify(rest)
    for (const s of [PORTRAIT, NIGHT, title(PORTRAIT), title(NIGHT)]) expect(json).not.toContain(s)
    expect(json).not.toMatch(/correct|answer|aperture|shutter|iso|focal|lens|exif|techniques/i)
    for (const o of options) expect(Object.keys(o).sort()).toEqual(['slug', 'title'])
  })
  it('is the same value whichever lesson the Shot is tagged with', () => {
    expect(view({ techniques: [NIGHT] })).toEqual(view({ techniques: [PORTRAIT] }))
  })
})

describe('guessView: revealed (a guess is stored)', () => {
  it('a guess in the tags is correct; the answer is the tagged lesson with its title', () => {
    expect(view({ guess: PORTRAIT })).toEqual({ state: 'revealed', correct: true, guessTitle: title(PORTRAIT), answer: [{ slug: PORTRAIT, title: title(PORTRAIT) }] })
  })
  it('a guess not in the tags is wrong; it names the guessed lesson and the answer', () => {
    expect(view({ guess: STREET })).toEqual({ state: 'revealed', correct: false, guessTitle: title(STREET), answer: [{ slug: PORTRAIT, title: title(PORTRAIT) }] })
  })
  it('two tags -> two answer items; either one is a right guess, a third lesson is wrong', () => {
    const tags = [PORTRAIT, NIGHT]
    const answer = (g: string) => view({ techniques: tags, guess: g }) as { correct: boolean; answer: { slug: string }[] }
    expect(slugs(answer(NIGHT).answer).sort()).toEqual([NIGHT, PORTRAIT].sort())
    expect(answer(NIGHT).correct).toBe(true)
    expect(answer(PORTRAIT).correct).toBe(true)
    expect(answer(STREET).correct).toBe(false)
  })
  it('answer items drop tags that left the catalog', () => {
    const v = view({ techniques: [PORTRAIT, 'nope/missing'], guess: STREET }) as { answer: { slug: string }[] }
    expect(slugs(v.answer)).toEqual([PORTRAIT])
  })
  it('a guess on a lesson that left the catalog has no title and counts wrong unless a tag matches it', () => {
    expect(view({ guess: 'nope/removed' })).toEqual({ state: 'revealed', correct: false, guessTitle: null, answer: [{ slug: PORTRAIT, title: title(PORTRAIT) }] })
    const matching = view({ techniques: [PORTRAIT, 'nope/removed'], guess: 'nope/removed' }) as { correct: boolean; guessTitle: string | null }
    expect(matching.correct).toBe(true)
    expect(matching.guessTitle).toBeNull()
  })
  it('never reveals when the viewer is the owner or off a Board, whatever was stored (positive twin above)', () => {
    expect(view({ guess: PORTRAIT, viewer: 'owner' })).toBeNull()
    expect(view({ guess: PORTRAIT, boardContext: false })).toBeNull()
  })
})

describe('GUESS_COPY and guessErrorCopy equal the spec §5 strings', () => {
  it('GUESS_COPY holds every §5.1 to §5.3 string by value', () => {
    const copy = leaves(GUESS_COPY)
    for (const s of [SPEC.heading, SPEC.intro, SPEC.legend, SPEC.submit, SPEC.pending, SPEC.right, SPEC.wrong, SPEC.removedGuess, SPEC.pickFirst, SPEC.notGuessable, SPEC.tryAgainLater, SPEC.signedOut, SPEC.offline, SPEC.loadFailed, 'Sign in', 'Try again'])
      expect(copy, s).toContain(s)
  })
  it.each([
    ['nothing_picked', SPEC.pickFirst],
    ['not_guessable', SPEC.notGuessable],
    ['invalid', SPEC.tryAgainLater],
    ['server_error', SPEC.tryAgainLater],
    ['unauthenticated', SPEC.signedOut],
    ['offline', SPEC.offline],
  ] as [GuessError, string][])('%s -> "%s"', (error, expected) => {
    expect(guessErrorCopy(error)).toBe(expected)
  })
  it('never echoes a code, a database message or a name', () => {
    for (const e of ['nothing_picked', 'not_guessable', 'invalid', 'server_error', 'unauthenticated', 'offline'] as const)
      expect(guessErrorCopy(e)).not.toMatch(/sorry|oops|unfortunately|42501|23505|\b\d{3,}\b|rls|policy|row/i)
  })
  it('falls back to the generic sentence for a value outside the union (a forged or future code)', () => {
    expect(guessErrorCopy('42501; drop table' as GuessError)).toBe(SPEC.tryAgainLater)
  })
})
