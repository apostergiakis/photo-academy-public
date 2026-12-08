import { describe, expect, it } from 'vitest'
import { claimToast, SHARING_COPY, shareBadgeView, sharedCountLine, shareMessage, toastVisible, type ShareOutcome } from '@/domains/shots/domain/sharing'

// E1 design spec §3, §5, §6, §9 for the pure domain module. Key names are the spec's suggestions; the strings are fixed.
// shareBadgeView({ isShared, isHidden }) -> { kind, word, name, icon, nextShared }; nextShared is the value a tap posts
// (`shared` in the form), null when the badge is not a control. shareMessage(outcome, context) -> { tone, text, signIn };
// outcome is the setShotShared result plus 'offline'; context is 'assignment' (assignment wall and its lightbox) or 'other'.

const COPY = {
  switchLabel: 'Share to Everyone',
  sheetSubtitle: 'Friends with a Photo Academy account can see it. Location is always removed.',
  lightboxHelp: 'Friends see the photo and its camera settings (aperture, shutter, ISO, focal length). Never your location.',
  hiddenLine: 'Hidden from Everyone after a report.',
  hiddenNext: 'An admin will look at it. You can keep it private or delete it.', // E3 (spec §5.4)
  badgePrivate: 'Private',
  badgeShared: 'Shared',
  badgeHidden: 'Hidden',
  namePrivate: 'Private. Share to Everyone',
  nameShared: 'Shared. Make private',
  nameHidden: 'Hidden from Everyone after a report',
  sharedAssignment: "Shared. Friends see it on this assignment's Everyone tab.",
  sharedOther: "Shared. Friends see it on its assignment's Everyone tab.",
  unshared: 'Removed from Everyone. Anyone who has it open right now may still see it for up to an hour.',
  dismiss: 'Dismiss',
  notFound: "This shot couldn't be found. It may have been deleted.",
  signedOut: "You're signed out. Sign in and try again.",
  signIn: 'Sign in',
  serverError: "Couldn't change sharing. Try again.",
  offline: "You're offline. Try again when you're back online.",
  filterLabel: 'Shared only',
  noneShared: 'None of your shots are shared yet. Tap Private on a shot to share it to Everyone.',
  deleteShared: 'It will also leave Everyone.',
} as const

describe('SHARING_COPY', () => {
  it('holds every spec §5 string verbatim, and nothing else', () => {
    expect(SHARING_COPY).toEqual(COPY)
  })

  it('uses no emoji, error codes, counts or apology words', () => {
    for (const s of Object.values(SHARING_COPY)) {
      expect(s).not.toMatch(/\p{Extended_Pictographic}/u)
      expect(s).not.toMatch(/not_found|server_error|unauthenticated|42501|sorry|oops|unfortunately/i)
      expect(s).not.toMatch(/\d/)
    }
  })

  it('never promises a location is shared: the sheet and lightbox lines both say it is removed or never shown', () => {
    expect(SHARING_COPY.sheetSubtitle).toContain('Location is always removed.')
    expect(SHARING_COPY.lightboxHelp).toContain('Never your location.')
  })
})

describe('shareBadgeView', () => {
  it('private: the Private word, Lock icon, spec name, and a tap posts shared = true', () => {
    expect(shareBadgeView({ isShared: false, isHidden: false })).toEqual({ kind: 'private', word: 'Private', name: 'Private. Share to Everyone', icon: 'Lock', nextShared: true })
  })

  it('shared: the Shared word, Globe icon, spec name, and a tap posts shared = false', () => {
    expect(shareBadgeView({ isShared: true, isHidden: false })).toEqual({ kind: 'shared', word: 'Shared', name: 'Shared. Make private', icon: 'Globe', nextShared: false })
  })

  it('hidden: the Hidden word, EyeOff icon, the visually hidden name text, and no next value (not a control in E1)', () => {
    expect(shareBadgeView({ isShared: true, isHidden: true })).toEqual({ kind: 'hidden', word: 'Hidden', name: 'Hidden from Everyone after a report', icon: 'EyeOff', nextShared: null })
  })

  it('is hidden whenever is_hidden is true, even if is_shared is false', () => {
    expect(shareBadgeView({ isShared: false, isHidden: true })).toMatchObject({ kind: 'hidden', nextShared: null })
  })

  it('starts every control name with its visible word (WCAG 2.5.3 label in name)', () => {
    for (const isShared of [false, true]) {
      const v = shareBadgeView({ isShared, isHidden: false })
      expect(v.name.startsWith(v.word)).toBe(true)
    }
  })

  it('flips the next value on every state: one tap goes there and back', () => {
    const first = shareBadgeView({ isShared: false, isHidden: false }).nextShared
    expect(first).toBe(true)
    expect(shareBadgeView({ isShared: first as boolean, isHidden: false }).nextShared).toBe(false)
  })
})

describe('shareMessage', () => {
  it.each([
    ['assignment', COPY.sharedAssignment],
    ['other', COPY.sharedOther],
  ] as const)('after sharing in the %s context the toast is the spec line', (context, text) => {
    expect(shareMessage({ status: 'ok', shared: true }, context)).toEqual({ tone: 'success', text, signIn: false })
  })

  it.each(['assignment', 'other'] as const)('after unsharing in the %s context the toast carries the one-hour privacy fact', (context) => {
    expect(shareMessage({ status: 'ok', shared: false }, context)).toEqual({ tone: 'success', text: COPY.unshared, signIn: false })
  })

  it.each([
    ['not_found', COPY.notFound, false],
    ['invalid', COPY.notFound, false], // as L8 reads a Zod failure
    ['unauthenticated', COPY.signedOut, true],
    ['server_error', COPY.serverError, false],
    ['offline', COPY.offline, false],
  ] as [ShareOutcome['status'], string, boolean][])('%s gives the error line %j (signIn link: %s), in both contexts', (status, text, signIn) => {
    for (const context of ['assignment', 'other'] as const) {
      expect(shareMessage({ status } as ShareOutcome, context)).toEqual({ tone: 'error', text, signIn })
    }
  })

  it('only the signed-out message asks for the Sign in link', () => {
    const outcomes: ShareOutcome[] = [{ status: 'ok', shared: true }, { status: 'ok', shared: false }, { status: 'not_found' }, { status: 'invalid' }, { status: 'server_error' }, { status: 'offline' }, { status: 'unauthenticated' }]
    expect(outcomes.filter((o) => shareMessage(o, 'other').signIn).map((o) => o.status)).toEqual(['unauthenticated'])
  })

  it('never puts a status code or database text in any message', () => {
    const outcomes: ShareOutcome[] = [{ status: 'not_found' }, { status: 'invalid' }, { status: 'unauthenticated' }, { status: 'server_error' }, { status: 'offline' }]
    for (const o of outcomes) expect(shareMessage(o, 'other').text).not.toMatch(/not_found|invalid|server_error|unauthenticated|offline$|42501/)
  })
})

// E1 review round 1 (MEDIUM): one toast at a time across a page's badges. `owner` is the page-wide id of the badge that
// last claimed the toast ('' = nobody yet); `dismissed` is one badge's own flag. Every tap, online OR offline, must go
// through claimToast before anything returns early, so an offline tap after a Dismiss or after another badge took
// the toast still shows its message.
describe('toastVisible and claimToast', () => {
  const A = 'shot-a'
  const B = 'shot-b'
  const visible = (claim: { owner: string; dismissed: boolean }, shotId: string) => toastVisible({ ...claim, shotId })

  it('claimToast makes the tapping badge the owner and clears its dismissal', () => {
    expect(claimToast(A)).toEqual({ owner: A, dismissed: false })
  })

  it('shows for the owner, and for everyone while nobody has clicked (a no-JS result)', () => {
    expect(toastVisible({ owner: A, shotId: A, dismissed: false })).toBe(true)
    expect(toastVisible({ owner: '', shotId: A, dismissed: false })).toBe(true)
  })

  it('hides for a badge that is not the owner', () => {
    expect(toastVisible({ owner: B, shotId: A, dismissed: false })).toBe(false)
  })

  it('hides after the badge was dismissed, even for the owner', () => {
    expect(toastVisible({ owner: A, shotId: A, dismissed: true })).toBe(false)
  })

  it('an offline tap after a Dismiss is visible again', () => {
    const before = { owner: A, dismissed: true }
    expect(visible(before, A)).toBe(false)
    expect(visible(claimToast(A), A)).toBe(true)
  })

  it('an offline tap after another badge claimed the toast is visible and takes it', () => {
    const before = { owner: B, dismissed: false }
    expect(visible(before, A)).toBe(false)
    const after = claimToast(A)
    expect(visible(after, A)).toBe(true)
    expect(visible(after, B)).toBe(false) // the other badge's toast is gone
  })

  it("a second badge's toast hides the first", () => {
    expect(visible(claimToast(A), A)).toBe(true)
    const second = claimToast(B)
    expect(visible(second, B)).toBe(true)
    expect(visible(second, A)).toBe(false)
  })

  it('a dismissed badge stays hidden when the other badge claims, and shows again only when it claims itself', () => {
    expect(visible({ owner: B, dismissed: true }, A)).toBe(false)
    expect(visible(claimToast(A), A)).toBe(true)
  })
})

// E2 spec §3.2, §5, §9: the Me "N shots shared · Show them" line. The middle dot is the UI's (aria-hidden), so text excludes it.
// Red first: sharedCountLine is a stub that throws. If the implementer adds static keys to SHARING_COPY, the
// "holds every spec §5 string" test above needs them added to COPY (the count function itself is not a key).
describe('sharedCountLine (E2)', () => {
  const HREF = '/shots?shared=1'

  it('0: "No shots shared yet." and no link (the filter would be empty)', () => {
    expect(sharedCountLine(0)).toEqual({ text: 'No shots shared yet.', link: null })
  })

  it('1: "1 shot shared" with Show it to the Shared filter', () => {
    expect(sharedCountLine(1)).toEqual({ text: '1 shot shared', link: { label: 'Show it', href: HREF } })
  })

  it.each([
    [2, '2 shots shared'],
    [37, '37 shots shared'],
    [1200, '1,200 shots shared'],
  ])('%i: "%s" with Show them', (n, text) => {
    expect(sharedCountLine(n)).toEqual({ text, link: { label: 'Show them', href: HREF } })
  })

  it('null (count failed): says so and still offers Show shared shots', () => {
    expect(sharedCountLine(null)).toEqual({ text: "Couldn't count your shared shots.", link: { label: 'Show shared shots', href: HREF } })
  })

  it('only the zero state has no link, and every link goes to the Shared filter', () => {
    const lines = [0, 1, 2, 1200, null].map(sharedCountLine)
    expect(lines.filter((l) => l.link === null)).toHaveLength(1)
    for (const l of lines) if (l.link) expect(l.link.href).toBe(HREF)
  })

  it('never shows a failed count as 0 or as a number', () => {
    expect(sharedCountLine(null).text).not.toMatch(/\d|No shots shared yet/)
  })
})
