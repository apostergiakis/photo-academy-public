import { describe, expect, it } from 'vitest'
import { MAX_INPUT_BYTES } from '@/domains/shots/domain/limits'
import {
  bannerFor, canPost, queueInputs, SHEET_SHARE_DEFAULT, shareAfterPost as shareAfterPostTyped, sheetShareDefault, sheetShareValue, chosenFor, destinationFromPath, holdActive, postedIds, refreshServerAfter, rowStatus, linksFor, postLabel, techniqueChips, UPLOAD_COPY, validatePick, toSpinDestination, type Destination,
} from '@/domains/shots/domain/upload-sheet-model'

// E2: shareAfterPost becomes (choice: boolean | null, failed) => boolean | null. The src signature still has the E1 one
// (boolean, boolean) => boolean until the implementer changes it, so the tests call it through this wider type.
const shareAfterPost = shareAfterPostTyped as unknown as (choice: boolean | null, failed: boolean) => boolean | null

const covers = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((s) => ({ slug: `c1/${s}`, title: `Lesson ${s}` }))
const dest = (slug: string, kind: Destination['kind'], cov = covers): Destination => ({ slug: `c1/${slug}`, title: `Assignment ${slug}`, courseTitle: 'Course c1', kind, covers: cov })
const drill = dest('drill-a', 'drill')
const check = dest('check', 'checkpoint')
const cap = dest('cap', 'capstone')
const file = (name: string, type: string, size = 1000) => ({ name, type, size })

describe('validatePick', () => {
  it('accepts image files by index', () => {
    expect(validatePick([file('a.jpg', 'image/jpeg'), file('b.png', 'image/png'), file('c.heic', 'image/heic')])).toEqual({ accepted: [0, 1, 2], errors: [] })
  })
  it.each([['a.pdf', 'application/pdf'], ['a.txt', 'text/plain'], ['a.mp4', 'video/mp4'], ['mystery', '']])('rejects %s (%j) as not a photo', (name, type) => {
    const r = validatePick([file(name, type)])
    expect(r.accepted).toEqual([])
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0]?.name).toBe(name)
    expect(r.errors[0]?.message).toContain('not a photo. Choose an image file.')
  })
  it('accepts exactly 20 MB and rejects one byte more', () => {
    expect(MAX_INPUT_BYTES).toBe(20 * 1024 * 1024)
    expect(validatePick([file('ok.jpg', 'image/jpeg', MAX_INPUT_BYTES)])).toEqual({ accepted: [0], errors: [] })
    const r = validatePick([file('big.jpg', 'image/jpeg', MAX_INPUT_BYTES + 1)])
    expect(r.accepted).toEqual([])
    expect(r.errors[0]).toMatchObject({ name: 'big.jpg' })
    expect(r.errors[0]?.message).toContain('over 20 MB. Choose a smaller photo.')
  })
  it('keeps the good files and reports each bad one by name, in a mixed pick', () => {
    const r = validatePick([file('1.jpg', 'image/jpeg'), file('2.pdf', 'application/pdf'), file('3.jpg', 'image/jpeg'), file('4.jpg', 'image/jpeg', MAX_INPUT_BYTES + 1)])
    expect(r.accepted).toEqual([0, 2])
    expect(r.errors.map((e) => e.name)).toEqual(['2.pdf', '4.jpg'])
  })
  it('an empty pick is empty', () => {
    expect(validatePick([])).toEqual({ accepted: [], errors: [] })
  })
})

describe('destinationFromPath', () => {
  const dests = [drill, cap]
  it('preselects the assignment on /learn/<course>/assignments/<stem>', () => {
    expect(destinationFromPath('/learn/c1/assignments/drill-a', dests)).toBe('c1/drill-a')
    expect(destinationFromPath('/learn/c1/assignments/cap', dests)).toBe('c1/cap')
  })
  it.each(['/learn', '/learn/c1', '/learn/c1/lessons/a', '/learn/c1/assignments', '/learn/c1/assignments/', '/learn/c1/assignments/drill-a/extra', '/shots', '/me', '/'])(
    'leaves %s to the picker',
    (path) => expect(destinationFromPath(path, dests)).toBeNull(),
  )
  it('does not preselect an assignment that is not in the catalog', () => {
    expect(destinationFromPath('/learn/c1/assignments/ghost', dests)).toBeNull()
  })
})

describe('techniqueChips and linksFor', () => {
  it('offers the covered lessons as chips only on a capstone', () => {
    expect(techniqueChips(cap)).toEqual(covers)
    expect(techniqueChips(drill)).toEqual([])
    expect(techniqueChips(check)).toEqual([])
  })
  it('links the destination with the picked techniques that are chips', () => {
    expect(linksFor(cap, ['c1/a', 'c1/c'])).toEqual([{ assignmentSlug: 'c1/cap', techniques: expect.arrayContaining(['c1/a', 'c1/c']) }])
    expect(linksFor(cap, ['c1/a', 'c1/c'])[0]?.techniques).toHaveLength(2)
  })
  it('drops a picked technique that is not a chip (a forged or stale one)', () => {
    expect(linksFor(cap, ['c1/a', 'c1/zzz', 'other/x'])[0]?.techniques).toEqual(['c1/a'])
  })
  it('gives a drill or checkpoint no techniques, whatever was picked', () => {
    expect(linksFor(drill, ['c1/a'])).toEqual([{ assignmentSlug: 'c1/drill-a', techniques: [] }])
    expect(linksFor(check, ['c1/a'])).toEqual([{ assignmentSlug: 'c1/check', techniques: [] }])
  })
  it('caps techniques at 5 and drops duplicates', () => {
    expect(linksFor(cap, covers.map((c) => c.slug))[0]?.techniques).toHaveLength(5)
    expect(linksFor(cap, ['c1/a', 'c1/a'])[0]?.techniques).toEqual(['c1/a'])
  })
  it('with nothing picked, still links the destination', () => {
    expect(linksFor(cap, [])).toEqual([{ assignmentSlug: 'c1/cap', techniques: [] }])
  })
})

describe('postLabel and canPost', () => {
  it.each([[0, 'Post shots'], [1, 'Post 1 shot'], [2, 'Post 2 shots'], [3, 'Post 3 shots'], [10, 'Post 10 shots']])('postLabel(%i) is %s', (n, label) => {
    expect(postLabel(n)).toBe(label)
  })
  it('can post only with at least one prepared photo and a destination', () => {
    expect(canPost(1, drill)).toBe(true)
    expect(canPost(5, cap)).toBe(true)
    expect(canPost(0, drill)).toBe(false)
    expect(canPost(3, null)).toBe(false)
    expect(canPost(0, null)).toBe(false)
  })
})

describe('UPLOAD_COPY (design spec §5)', () => {
  const strings = Object.values(UPLOAD_COPY).filter((v): v is string => typeof v === 'string')
  it('has the offline note verbatim', () => {
    expect(strings).toContain("Posts when you're back online. Location is removed.")
  })
  it.each([
    'Location is removed before upload.', 'Choose photos', 'Up to 20 MB each', 'Add more photos', 'Photos not added', 'Posting to', 'Choose an assignment',
    'Technique (optional)', 'Up to 5 techniques.', 'Choose photos to post.', 'Choose where to post them.', 'Preparing photos…',
    'Nothing to post to yet. Assignments appear once a course is published.', 'Posting', 'Waiting to upload', 'Waiting for a connection',
    'Uploading', 'Trying again soon', 'Posted', "Couldn't post this shot.", 'Retry', 'Discard',
    "You're signed out. Sign in and your shots will post.", "You've reached the limit of 2,000 shots. These stay here until you make room.",
    "You've posted a lot in the last hour. The rest will post in about 10 minutes.", "Uploads aren't working right now. We'll keep trying.",
    'Sign in', 'Go to My shots', 'Try now', 'Shot posted', "A shot couldn't be posted",
  ])('has %j', (text) => {
    expect(strings).toContain(text)
  })
})

describe('UPLOAD_COPY save failure', () => {
  it('tells the user the shots were not saved on this device and what to do', () => {
    expect(UPLOAD_COPY.saveFailed).toBe("Couldn't save these shots on this device. Free up some space and try again.")
  })
})

describe('rowStatus (spec §3)', () => {
  const row = (state: string, nextAttemptAt?: number) => ({ state, nextAttemptAt })
  it.each(['processed', 'signed', 'put'])('a %s row with no backoff waits to upload', (state) => {
    expect(rowStatus(row(state), 'idle', { online: true })).toBe(UPLOAD_COPY.waiting)
  })
  it.each(['processed', 'signed', 'put'])('a %s row with a backoff is trying again soon', (state) => {
    expect(rowStatus(row(state, 123), 'stopped:unavailable', { online: true })).toBe(UPLOAD_COPY.backingOff)
  })
  it('a failed row says it could not post, online or not, stopped or not', () => {
    expect(rowStatus(row('failed'), 'idle', { online: true })).toBe(UPLOAD_COPY.failed)
    expect(rowStatus(row('failed'), 'stopped:rate_limited', { online: false })).toBe(UPLOAD_COPY.failed)
  })
  it('a row waits for a connection while offline (not failed)', () => {
    expect(rowStatus(row('processed'), 'stopped:offline', { online: false })).toBe(UPLOAD_COPY.waitingOffline)
    expect(rowStatus(row('put', 5), 'idle', { online: false })).toBe(UPLOAD_COPY.waitingOffline)
  })
  it('the item being worked on is Uploading', () => {
    expect(rowStatus(row('signed'), 'idle', { online: true, uploading: true })).toBe(UPLOAD_COPY.uploading)
  })
  it('under a rate-limit hold a held row reads Waiting to upload, not Trying again soon', () => {
    expect(rowStatus(row('processed', 999), 'stopped:rate_limited', { online: true })).toBe(UPLOAD_COPY.waiting)
  })
  it('stopped signed out or over quota, rows keep their state words', () => {
    expect(rowStatus(row('processed'), 'stopped:unauthenticated', { online: true })).toBe(UPLOAD_COPY.waiting)
    expect(rowStatus(row('put'), 'stopped:quota', { online: true })).toBe(UPLOAD_COPY.waiting)
  })
})

describe('bannerFor (spec §3 stopped states)', () => {
  it('signed out: copy and a Sign in link to /login', () => {
    expect(bannerFor('stopped:unauthenticated')).toEqual({ text: UPLOAD_COPY.bannerSignedOut, action: { label: 'Sign in', href: '/login' } })
  })
  it('quota: copy and Go to My shots to /shots', () => {
    expect(bannerFor('stopped:quota')).toEqual({ text: UPLOAD_COPY.bannerQuota, action: { label: 'Go to My shots', href: '/shots' } })
  })
  it('rate limited: copy, no action', () => {
    expect(bannerFor('stopped:rate_limited')).toEqual({ text: UPLOAD_COPY.bannerRateLimited, action: null })
  })
  it('unavailable: copy and a Try now retry action', () => {
    expect(bannerFor('stopped:unavailable')).toEqual({ text: UPLOAD_COPY.bannerUnavailable, action: 'retry' })
  })
  it.each(['idle', 'stopped:offline', 'constructor', 'toString', '__proto__', 'stopped:hacker', ''])('has no banner for %j (no prototype lookups either)', (r) => {
    expect(bannerFor(r)).toBeNull()
  })
})

describe('postedIds (a row that left the queue without Discard was posted)', () => {
  it('is the ids that left the queue, in their old order', () => {
    expect(postedIds(['a', 'b', 'c'], ['b'], new Set())).toEqual(['a', 'c'])
  })
  it('leaves out ids discarded here', () => {
    expect(postedIds(['a', 'b', 'c'], ['c'], new Set(['b']))).toEqual(['a'])
  })
  it('is empty when nothing left, and ignores new ids', () => {
    expect(postedIds(['a'], ['a', 'z'], new Set())).toEqual([])
    expect(postedIds([], ['a'], new Set())).toEqual([])
  })
  it('a discarded id that was not in the queue changes nothing', () => {
    expect(postedIds(['a'], [], new Set(['zzz']))).toEqual(['a'])
  })
})

describe('refreshServerAfter (server components re-render once a flush posts a Shot)', () => {
  it('is true when at least one Shot was posted', () => {
    expect(refreshServerAfter(1)).toBe(true)
    expect(refreshServerAfter(3)).toBe(true)
  })
  it('is false when nothing was posted (a Discard, a new enqueue, a failed row)', () => {
    expect(refreshServerAfter(0)).toBe(false)
  })
})

describe('holdActive (a 10-minute rate-limit hold survives an idle flush)', () => {
  const NOW = 1_000_000
  it('is true for a rate_limited result, whatever the hold', () => {
    expect(holdActive('stopped:rate_limited', 0, NOW)).toBe(true)
  })
  it('is true for an idle result while the hold has not ended', () => {
    expect(holdActive('idle', NOW + 1, NOW)).toBe(true)
  })
  it('is false for an idle result once the hold ended (or none was set)', () => {
    expect(holdActive('idle', NOW, NOW)).toBe(false)
    expect(holdActive('idle', NOW - 1, NOW)).toBe(false)
    expect(holdActive('idle', 0, NOW)).toBe(false)
  })
  it('is false for other stops: they show their own banner', () => {
    expect(holdActive('stopped:unauthenticated', NOW + 1, NOW)).toBe(false)
    expect(holdActive('stopped:quota', NOW + 1, NOW)).toBe(false)
  })
})

describe('chosenFor (a manual choice belongs to the page it was made on)', () => {
  const dests = [drill, cap]
  const onDrill = '/learn/c1/assignments/drill-a'
  it('keeps a manual choice on the pathname it was made on', () => {
    expect(chosenFor('/shots', { slug: 'c1/cap', pathname: '/shots' }, dests)).toBe('c1/cap')
    expect(chosenFor(onDrill, { slug: 'c1/cap', pathname: onDrill }, dests)).toBe('c1/cap')
  })
  it('drops it after navigating: an assignment page preselects its own assignment', () => {
    expect(chosenFor(onDrill, { slug: 'c1/cap', pathname: '/shots' }, dests)).toBe('c1/drill-a')
  })
  it('drops it after navigating to a page with no assignment: back to the picker', () => {
    expect(chosenFor('/me', { slug: 'c1/cap', pathname: '/shots' }, dests)).toBeNull()
  })
  it('without a choice follows the path', () => {
    expect(chosenFor(onDrill, null, dests)).toBe('c1/drill-a')
    expect(chosenFor('/shots', null, dests)).toBeNull()
  })
  it('ignores a choice that is not in the catalog', () => {
    expect(chosenFor('/shots', { slug: 'c1/ghost', pathname: '/shots' }, dests)).toBeNull()
  })
})

// E1 review round 1 (MEDIUM): the sheet's "Share to Everyone" choice reaches every queued item, and the switch resets
// to the default only after a Post that saved. The component calls these two functions instead of building inputs inline.
describe('queueInputs (the sheet hands its choice to the queue)', () => {
  const exif = { deviceType: 'camera' } as const
  const links = [{ assignmentSlug: 'c1/drill-a', techniques: ['c1/a'] }]
  const blob = (n: number) => new Blob([new Uint8Array(n)], { type: 'image/jpeg' })
  const tiles = [
    { key: 'k1', full: blob(9), thumb: blob(3), exif },
    { key: 'k2', full: blob(8), thumb: blob(2), exif },
    { key: 'k3', full: blob(7), thumb: blob(1), exif },
  ]

  it.each([true, false])('carries isShared %s onto every input, with the owner, links and the tile blobs unchanged', (isShared) => {
    const out = queueInputs(tiles, { owner: 'ann', links, isShared })
    expect(out.map((o) => o.key)).toEqual(['k1', 'k2', 'k3'])
    for (const [i, o] of out.entries()) {
      expect(o.input).toEqual({ owner: 'ann', full: tiles[i]!.full, thumb: tiles[i]!.thumb, exif, links, isShared })
      expect(o.input.full).toBe(tiles[i]!.full)
      expect(o.input.thumb).toBe(tiles[i]!.thumb)
    }
  })

  it('skips a tile still missing its full blob, thumb or EXIF, and keeps the order and keys of the rest', () => {
    const partial = [tiles[0]!, { key: 'nofull', thumb: blob(1), exif }, { key: 'nothumb', full: blob(1), exif }, { key: 'noexif', full: blob(1), thumb: blob(1) }, tiles[2]!]
    expect(queueInputs(partial, { owner: 'ann', links, isShared: true }).map((o) => o.key)).toEqual(['k1', 'k3'])
  })

  it('returns nothing for no tiles', () => {
    expect(queueInputs([], { owner: 'ann', links, isShared: true })).toEqual([])
  })
})

describe('the switch after Post', () => {
  it('is private by default (and when the setting could not be read)', () => {
    expect(SHEET_SHARE_DEFAULT).toBe(false)
  })

  // E2 CHANGED expectation (was: resets to SHEET_SHARE_DEFAULT, i.e. hard off). After a Post that saved the choice goes
  // back to untouched (null), so the switch shows the learner's Me default again.
  it('CHANGED (E2): goes back to untouched (null) after a Post that saved, whichever way it was set', () => {
    expect(shareAfterPost(true, false)).toBeNull()
    expect(shareAfterPost(false, false)).toBeNull()
    expect(shareAfterPost(null, false)).toBeNull()
  })

  // Unchanged expectations (E1): a failed save keeps the choice so the retry posts what the learner saw.
  it('keeps the choice when a save failed, so the retry posts what the learner chose', () => {
    expect(shareAfterPost(true, true)).toBe(true)
    expect(shareAfterPost(false, true)).toBe(false)
  })

  it('keeps an untouched choice (null) when a save failed', () => {
    expect(shareAfterPost(null, true)).toBeNull()
  })
})

// E2 spec §7 and G8: the Me setting seeds the sheet switch for assignment destinations only.
describe('sheetShareDefault (G8: assignment destinations only)', () => {
  it.each([drill, check, cap])('with the setting on, $kind starts shared', (d) => {
    expect(sheetShareDefault(true, d)).toBe(true)
  })

  it('with the setting on and no destination chosen yet, starts shared (every option is an assignment)', () => {
    expect(sheetShareDefault(true, null)).toBe(true)
  })

  it.each([drill, check, cap, null])('with the setting off, stays private (%#)', (d) => {
    expect(sheetShareDefault(false, d)).toBe(false)
  })

  it('with the setting on, a destination kind that is not an assignment starts private (PRD 4/5 decide later)', () => {
    for (const kind of ['spin', 'board', 'free', '']) {
      expect(sheetShareDefault(true, { ...drill, kind } as unknown as Destination)).toBe(false)
    }
  })
})

// S5 x E2: a real SpinDestination (kind 'spin', slug spin:<uuid>) never pre-selects sharing; PRD 4 decides later.
const spin = toSpinDestination({ id: '3f1c9a52-7d0e-4b8a-9c11-0a5e2d6b7f10', prompt_text: 'Shoot a doorway', modifier_text: null, spun_at: '2026-10-17T08:00:00Z', timer_ends_at: null })

describe('spin destination (S5 x E2 G8)', () => {
  it('sheetShareDefault: setting on + spin starts private', () => {
    expect(sheetShareDefault(true, spin)).toBe(false)
  })

  it('sheetShareValue: untouched on a spin follows the private default, setting on or off', () => {
    expect(sheetShareValue(null, true, spin)).toBe(false)
    expect(sheetShareValue(null, false, spin)).toBe(false)
  })

  it('sheetShareValue: an explicit choice wins on a spin, both ways', () => {
    expect(sheetShareValue(true, true, spin)).toBe(true)
    expect(sheetShareValue(true, false, spin)).toBe(true)
    expect(sheetShareValue(false, true, spin)).toBe(false)
  })

  it('null destination is unchanged: follows the setting', () => {
    expect(sheetShareValue(null, true, null)).toBe(true)
    expect(sheetShareValue(null, false, null)).toBe(false)
  })
})

describe('sheetShareValue (the switch value shown and posted)', () => {
  it('untouched (null) follows the default for the destination', () => {
    expect(sheetShareValue(null, true, drill)).toBe(true)
    expect(sheetShareValue(null, false, drill)).toBe(false)
    expect(sheetShareValue(null, true, null)).toBe(true)
    expect(sheetShareValue(null, false, null)).toBe(false)
  })

  it('a learner choice wins over the setting, both ways', () => {
    expect(sheetShareValue(false, true, drill)).toBe(false)
    expect(sheetShareValue(true, false, drill)).toBe(true)
    expect(sheetShareValue(true, true, drill)).toBe(true)
    expect(sheetShareValue(false, false, drill)).toBe(false)
  })

  it('an explicit false is a choice, not "untouched" (does not fall back to the setting)', () => {
    expect(sheetShareValue(false, true, cap)).toBe(false)
  })

  it('a choice wins on a non-assignment destination too', () => {
    const other = { ...drill, kind: 'spin' } as unknown as Destination
    expect(sheetShareValue(true, false, other)).toBe(true)
    expect(sheetShareValue(null, true, other)).toBe(false)
  })
})

// E2 acceptance: "the switch state at the moment of posting is what gets stored, even if the setting changes while the
// item is queued". Queue inputs are plain data built at Post; nothing re-reads the setting afterwards.
describe('queue snapshot (the setting at Post time, not later)', () => {
  const exif = { deviceType: 'camera' } as const
  const links = [{ assignmentSlug: 'c1/drill-a', techniques: [] as string[] }]
  const blob = (n: number) => new Blob([new Uint8Array(n)], { type: 'image/jpeg' })
  const tiles = [
    { key: 'k1', full: blob(9), thumb: blob(3), exif },
    { key: 'k2', full: blob(8), thumb: blob(2), exif },
  ]

  it('with the setting on and the switch untouched, every input carries isShared true', () => {
    const out = queueInputs(tiles, { owner: 'ann', links, isShared: sheetShareValue(null, true, drill) })
    expect(out.map((o) => o.input.isShared)).toEqual([true, true])
  })

  it('a later change of the setting does not alter inputs already built (and a new sheet value would differ)', () => {
    const out = queueInputs(tiles, { owner: 'ann', links, isShared: sheetShareValue(null, true, drill) })
    const afterSettingOff = sheetShareValue(null, false, drill)
    expect(afterSettingOff).toBe(false) // the sheet would now show private...
    expect(out.map((o) => o.input.isShared)).toEqual([true, true]) // ...but the queued items keep what was posted
  })

  it('with the setting off and the switch turned on, the input carries true (the choice, not the setting)', () => {
    const out = queueInputs(tiles, { owner: 'ann', links, isShared: sheetShareValue(true, false, drill) })
    expect(out.map((o) => o.input.isShared)).toEqual([true, true])
  })

  // Characterisation (green by design: queueInputs exists): the builder copies ctx.isShared unchanged and has no
  // notion of the setting, so a stray shareByDefault in ctx cannot change the value.
  it('queueInputs copies ctx.isShared unchanged and never derives it from a shareByDefault in ctx', () => {
    const ctx = { owner: 'ann', links, isShared: false, shareByDefault: true }
    const out = queueInputs(tiles, ctx)
    expect(out.map((o) => o.input.isShared)).toEqual([false, false])
  })
})
