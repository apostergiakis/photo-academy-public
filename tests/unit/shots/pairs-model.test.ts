import { describe, expect, it } from 'vitest'
import {
  PAIRS_COPY,
  pairPickView,
  pairsModel,
  partnerRows,
  unpairView,
  type PairShot,
  type PairViewState,
  type ShotPair,
} from '@/domains/shots/domain/pairs'

// P3 design spec §3, §5, §9: the pure model behind the My shots Pairs block, the lightbox partner rows and the alert lines.
const S1 = '11111111-1111-4111-8111-111111111111'
const S2 = '22222222-2222-4222-8222-222222222222'
const S3 = '33333333-3333-4333-8333-333333333333'
const S4 = '44444444-4444-4444-8444-444444444444'
const shot = (id: string, takenAt: string | null, createdAt = '2026-06-01T00:00:00Z', thumbUrl: string | null = `https://r2.test/${id}`): PairShot => ({ id, takenAt, createdAt, thumbUrl })
const pair = (id: string, createdAt: string, before: PairShot, after: PairShot): ShotPair => ({ id, createdAt, before, after })

const mar3 = shot(S1, '2026-03-03T10:00:00Z')
const apr9 = shot(S2, null, '2026-04-09T10:00:00Z')
const may1 = shot(S3, '2026-05-01T10:00:00Z')
const jun2 = shot(S4, '2026-06-02T10:00:00Z', '2026-06-02T11:00:00Z', null)

describe('PAIRS_COPY: spec §5 strings', () => {
  const all = Object.values(PAIRS_COPY)
  it.each([
    'Before and after',
    'Pair this shot with an older or newer shot of the same subject.',
    'Pair with…',
    'Unpair',
    'Unpairing…',
    'Unpaired',
    "Couldn't unpair these shots. Try again.",
    "You're offline. Unpair when you're back online.",
    'Cancel pairing',
    'You need one more shot to make a pair. Post a newer shot of the same subject, then pair them.',
    'Post a shot',
    'Pairing…',
    'The newer of these shots already has a Before. Unpair it in its lightbox first, or choose another shot.',
    "One of these shots couldn't be found. It may have been deleted.",
    "Couldn't pair these shots. Try again.",
    "You're offline. Pair these shots when you're back online.",
    "Pair an early shot with a newer one of the same subject to see what's changed. Open either shot and choose Pair with…",
    'All shots',
    "Couldn't load your pairs. Reload to try again.",
  ])('has %j', (s) => expect(all).toContain(s))

  it('uses the single ellipsis character and no streak, loss or countdown wording (PRD 7 copy rule)', () => {
    expect(all.length).toBeGreaterThanOrEqual(19)
    for (const s of all) {
      expect(s).not.toContain('...')
      expect(s).not.toMatch(/streak|lost|missed|days? left|countdown/i)
    }
  })
})

describe('pairsModel: states', () => {
  it('is hidden with fewer than two shots, with no pairs', () => {
    expect(pairsModel([], 0)).toEqual({ kind: 'hidden' })
    expect(pairsModel([], 1)).toEqual({ kind: 'hidden' })
  })

  it('shows the hint with two or more shots and no pairs', () => {
    const m = pairsModel([], 2)
    expect(m.kind).toBe('hint')
    expect((m as { text: string }).text).toMatch(/^Pair an early shot with a newer one/)
  })

  it('shows the failed line when the pairs read failed and the learner has two or more shots', () => {
    expect(pairsModel([], 5, true)).toMatchObject({ kind: 'failed', text: "Couldn't load your pairs. Reload to try again." })
  })

  it('stays hidden when the read failed but there are fewer than two shots', () => {
    expect(pairsModel([], 1, true)).toEqual({ kind: 'hidden' })
  })
})

describe('pairsModel: pairs', () => {
  const older = pair('p1', '2026-07-01T00:00:00Z', mar3, apr9)
  const newer = pair('p2', '2026-08-01T00:00:00Z', may1, jun2)

  it('lists the newest pair first (created_at desc)', () => {
    const m = pairsModel([older, newer], 4)
    expect(m.kind).toBe('pairs')
    expect((m as { pairs: { id: string }[] }).pairs.map((p) => p.id)).toEqual(['p2', 'p1'])
  })

  it('puts Before left and After right, labelled, dated by shotDate, linking to each lightbox with Back to My shots', () => {
    const m = pairsModel([older], 2) as Extract<ReturnType<typeof pairsModel>, { kind: 'pairs' }>
    const [left, right] = m.pairs[0]!.sides
    expect(left).toMatchObject({ label: 'Before', shotId: S1, date: '3 March 2026', alt: 'Before, 3 March 2026', thumbUrl: `https://r2.test/${S1}`, href: `/shots/${S1}?from=%2Fshots` })
    expect(right).toMatchObject({ label: 'After', shotId: S2, date: '9 April 2026', alt: 'After, 9 April 2026', href: `/shots/${S2}?from=%2Fshots` })
  })

  it('keeps a null thumb URL as null (the UI shows the unavailable tile, still a link)', () => {
    const m = pairsModel([newer], 2) as Extract<ReturnType<typeof pairsModel>, { kind: 'pairs' }>
    expect(m.pairs[0]!.sides[1].thumbUrl).toBeNull()
    expect(m.pairs[0]!.sides[1].href).toContain(S4)
  })

  it('shows pairs even when the read has pairs and a failed flag is false', () => {
    expect(pairsModel([older], 2, false).kind).toBe('pairs')
  })
})

describe('partnerRows (lightbox)', () => {
  const p = (id: string, before: PairShot, after: PairShot) => pair(id, '2026-07-01T00:00:00Z', before, after)

  it('a shot in no pair has no rows', () => {
    expect(partnerRows(S1, [])).toEqual([])
  })

  it('an "after" shows one Before row with the older partner', () => {
    const rows = partnerRows(S2, [p('p1', mar3, apr9)])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ pairId: 'p1', label: 'Before', shotId: S1, date: '3 March 2026', alt: 'Before, 3 March 2026', href: `/shots/${S1}?from=%2Fshots` })
  })

  it('a "before" of several shows its After rows oldest first', () => {
    const rows = partnerRows(S1, [p('p2', mar3, may1), p('p1', mar3, apr9)])
    expect(rows.map((r) => [r.label, r.shotId, r.pairId])).toEqual([['After', S2, 'p1'], ['After', S3, 'p2']])
    expect(rows[0]!.alt).toBe('After, 9 April 2026')
  })

  it('both: the Before row comes first, then the After rows', () => {
    const rows = partnerRows(S2, [p('p2', apr9, may1), p('p1', mar3, apr9)])
    expect(rows.map((r) => [r.label, r.shotId])).toEqual([['Before', S1], ['After', S3]])
  })

  it('never lists the shot itself as its own partner', () => {
    for (const r of partnerRows(S2, [p('p2', apr9, may1), p('p1', mar3, apr9)])) expect(r.shotId).not.toBe(S2)
  })
})

describe('pairPickView: the pick-mode alert (spec §3)', () => {
  const err = (code: Extract<PairViewState, { status: 'error' }>['code'], message = 'm'): PairViewState => ({ status: 'error', code, message })

  it('shows nothing when idle and online', () => {
    expect(pairPickView({ status: 'idle' }, false)).toEqual({ message: null, link: null })
  })

  it('offline wins over any state and sends nothing to retry with', () => {
    expect(pairPickView({ status: 'idle' }, true)).toEqual({ message: "You're offline. Pair these shots when you're back online.", link: null })
    expect(pairPickView(err('failed'), true).message).toBe("You're offline. Pair these shots when you're back online.")
  })

  it.each([
    ['already_paired', 'The newer of these shots already has a Before. Unpair it in its lightbox first, or choose another shot.', null],
    ['not_found', "One of these shots couldn't be found. It may have been deleted.", { label: 'Back to My shots', href: '/shots' }],
    ['invalid', "One of these shots couldn't be found. It may have been deleted.", { label: 'Back to My shots', href: '/shots' }],
    ['failed', "Couldn't pair these shots. Try again.", null],
    ['unauthenticated', "You're signed out. Sign in and try again.", { label: 'Sign in', href: '/login' }],
  ] as const)('code %s maps to the spec message and link, whatever message text the state carries', (code, message, link) => {
    expect(pairPickView(err(code, 'some other text'), false)).toEqual({ message, link })
  })
})

describe('unpairView: the lightbox alert', () => {
  it('shows nothing when idle or done, online', () => {
    expect(unpairView({ status: 'idle' }, false).message).toBeNull()
    expect(unpairView({ status: 'done' }, false).message).toBeNull()
  })

  it('offline reads the offline line', () => {
    expect(unpairView({ status: 'idle' }, true).message).toBe("You're offline. Unpair when you're back online.")
  })

  it.each(['failed', 'not_found', 'invalid', 'unauthenticated'] as const)('error %s reads the one unpair error', (code) => {
    expect(unpairView({ status: 'error', code, message: 'x' }, false).message).toBe("Couldn't unpair these shots. Try again.")
  })
})
