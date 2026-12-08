import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { reshootHref } from '@/domains/shots/domain/year-ago'
import {
  addTileShown, chosenFor, parseReshoot, picksToDrop, postLabel, queueInputs, sheetMode, type Destination, type ReshootRead,
} from '@/domains/shots/domain/upload-sheet-model'

// P4 reshoot mode as pure functions (no DOM library: UploadSheet's effects and events are for the verifier by hand). Siblings of upload-sheet-model.test.ts,
// kept in their own file so the concurrent S5 edit to that file does not collide.
// Assumed (STUBS in upload-sheet-model.ts): parseReshoot(params with getAll), sheetMode(reshootId, read), addTileShown(readyCount, multiple),
// postLabel(n, reshoot?), chosenFor(..., reshootSlug?), queueInputs ctx { pairWith? }.
const ID = '11111111-1111-4111-8111-111111111111'
const dest = (slug: string): Destination => ({ slug: `c1/${slug}`, title: `Assignment ${slug}`, courseTitle: 'Course c1', kind: 'drill', covers: [] })
const dests = [dest('drill-a'), dest('drill-b')]
const params = (q: string) => new URLSearchParams(q)

describe('parseReshoot: only one valid uuid turns reshoot mode on', () => {
  it('returns the uuid when reshoot appears once', () => {
    expect(parseReshoot(params(`post&reshoot=${ID}`))).toBe(ID)
  })

  it('returns it in canonical lowercase', () => {
    expect(parseReshoot(params('post&reshoot=AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAA1'))).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')
  })

  it.each([
    ['missing', 'post'],
    ['an empty value', 'post&reshoot='],
    ['a bare key', 'post&reshoot'],
    ['a word', 'post&reshoot=not-a-uuid'],
    ['a number', 'post&reshoot=123'],
    ['a uuid with junk after it', `post&reshoot=${ID}x`],
    ['a uuid with a path after it', `post&reshoot=${ID}/../x`],
    ['an encoded filter fragment', `post&reshoot=${encodeURIComponent(`${ID},owner_id.neq.x`)}`],
    ['a uuid with a space', `post&reshoot=${ID}%20`],
    ['a 5000-character value', `post&reshoot=${'a'.repeat(5000)}`],
    ['repeated, both valid', `post&reshoot=${ID}&reshoot=22222222-2222-4222-8222-222222222222`],
    ['repeated, one valid one not', `post&reshoot=${ID}&reshoot=nope`],
    ['repeated, the same id twice', `post&reshoot=${ID}&reshoot=${ID}`],
  ])('ignores %s (the normal sheet opens, nothing said)', (_name, q) => {
    expect(parseReshoot(params(q))).toBeNull()
  })

  it('does not need `post`: opening is the sheet\'s job, parsing is only about the id', () => {
    expect(parseReshoot(params(`reshoot=${ID}`))).toBe(ID)
  })
})

describe('reshootHref <-> parseReshoot (seam 3: card and lightbox -> upload sheet)', () => {
  it.each([ID, '33333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'])('round-trips %s: the href opens the sheet (post) and parses back to the same id', (id) => {
    const href = reshootHref(id)
    expect(href).toBe(`?post&reshoot=${id}`)
    const q = params(href.replace(/^\?/, ''))
    expect(q.has('post')).toBe(true)
    expect(parseReshoot(q)).toBe(id)
  })
})

describe('sheetMode: what the sheet shows for the reshoot id and what the one read found', () => {
  const read = { ready: { status: 'ready', date: '3 March 2025', slug: 'c1/drill-a' }, readyNoSlug: { status: 'ready', date: '3 March 2025', slug: null }, finding: { status: 'finding' }, gone: { status: 'gone' }, unavailable: { status: 'unavailable' } } satisfies Record<string, ReshootRead>
  const NORMAL = { reshoot: false, title: 'Post shots', choose: 'Choose photos', multiple: true, context: null, pairWith: null }

  it('no reshoot id: the normal L5 sheet whatever the read says (a bad parameter is ignored)', () => {
    for (const r of Object.values(read)) expect(sheetMode(null, r)).toEqual(NORMAL)
  })

  it.each([
    ['finding the earlier shot', read.finding, 'Finding your earlier shot…'],
    ['ready, with an assignment', read.ready, 'Pairs with your shot from 3 March 2025.'],
    ['ready, no assignment link', read.readyNoSlug, 'Pairs with your shot from 3 March 2025.'],
    ['offline or the read failed', read.unavailable, 'Pairs with your earlier shot once it posts.'],
  ])('reshoot mode while %s: header Reshoot, one file, "Choose a photo", pairWith the old shot, and the §5 context line', (_name, r, context) => {
    expect(sheetMode(ID, r)).toEqual({ reshoot: true, title: 'Reshoot', choose: 'Choose a photo', multiple: false, context, pairWith: ID })
  })

  it('old shot deleted before open: the normal sheet with the explanatory line, multi-select on, and NO pairWith', () => {
    expect(sheetMode(ID, read.gone)).toEqual({ ...NORMAL, context: "Your earlier shot couldn't be found, so this posts without a pair." })
  })

  it('uses the date label it is given', () => {
    expect(sheetMode(ID, { status: 'ready', date: '12 October 2025', slug: null }).context).toBe('Pairs with your shot from 12 October 2025.')
  })

  it('obeys the copy rule in every context string', () => {
    const all = Object.values(read).map((r) => sheetMode(ID, r).context ?? '').join(' ')
    expect(all.length).toBeGreaterThan(50)
    expect(all).not.toMatch(/don'?t (miss|lose)|countdown|streak|days? (left|remaining)|hurry|last chance|expire|reminder|notif|running out/i)
  })
})

describe('single file in reshoot mode', () => {
  it('shows the small + add tile only in multi-select mode and once a photo is ready', () => {
    expect(addTileShown(0, true)).toBe(false)
    expect(addTileShown(1, true)).toBe(true)
    expect(addTileShown(5, true)).toBe(true)
  })

  it('never shows it in single-file mode: Remove brings the Choose tile back instead', () => {
    expect(addTileShown(0, false)).toBe(false)
    expect(addTileShown(1, false)).toBe(false)
  })
})

describe('postLabel: reshoot mode', () => {
  it('reads "Post reshoot" for any count in reshoot mode', () => {
    expect(postLabel(0, true)).toBe('Post reshoot')
    expect(postLabel(1, true)).toBe('Post reshoot')
  })

  it('is unchanged without it', () => {
    expect([postLabel(0), postLabel(1), postLabel(3), postLabel(1, false)]).toEqual(['Post shots', 'Post 1 shot', 'Post 3 shots', 'Post 1 shot'])
  })
})

describe('chosenFor: preselection precedence (own choice > old shot slug > path > none)', () => {
  const onShots = '/shots'
  const learn = '/learn/c1/assignments/drill-b'

  it("preselects the old shot's assignment when it is a destination", () => {
    expect(chosenFor(onShots, null, dests, 'c1/drill-a')).toBe('c1/drill-a')
  })

  it("the learner's own choice on this pathname beats the old shot's slug", () => {
    expect(chosenFor(onShots, { slug: 'c1/drill-b', pathname: onShots }, dests, 'c1/drill-a')).toBe('c1/drill-b')
  })

  it("a choice made on another pathname does not count: the old shot's slug wins", () => {
    expect(chosenFor(onShots, { slug: 'c1/drill-b', pathname: '/learn/c1/assignments/drill-b' }, dests, 'c1/drill-a')).toBe('c1/drill-a')
  })

  it("the old shot's slug beats the page's own assignment", () => {
    expect(chosenFor(learn, null, dests, 'c1/drill-a')).toBe('c1/drill-a')
  })

  it("a slug that is not a destination (unpublished or removed) is ignored: falls to the path, then to none", () => {
    expect(chosenFor(learn, null, dests, 'c9/gone')).toBe('c1/drill-b')
    expect(chosenFor(onShots, null, dests, 'c9/gone')).toBeNull()
  })

  it('no reshoot slug: exactly the old behaviour', () => {
    expect(chosenFor(learn, null, dests)).toBe('c1/drill-b')
    expect(chosenFor(learn, null, dests, null)).toBe('c1/drill-b')
    expect(chosenFor(onShots, null, dests, null)).toBeNull()
  })
})

describe('queueInputs: pairWith', () => {
  const full = new Blob(['f'])
  const thumb = new Blob(['t'])
  const exif = { deviceType: 'camera' as const }
  const links = [{ assignmentSlug: 'c1/drill-a', techniques: [] }]
  const tiles = [{ key: 'k1', full, thumb, exif }, { key: 'k2', full, thumb, exif }]

  it('puts the reshoot source on the queued input', () => {
    for (const o of queueInputs(tiles, { owner: 'ann', links, isShared: false, pairWith: ID })) expect(o.input).toMatchObject({ pairWith: ID, owner: 'ann', isShared: false })
  })

  it.each([['absent', {}], ['null', { pairWith: null }]])('leaves pairWith off the input when it is %s (a normal post)', (_n, extra) => {
    for (const o of queueInputs(tiles, { owner: 'ann', links, isShared: true, ...extra })) expect(o.input).not.toHaveProperty('pairWith')
  })
})

// Rework 1 (review MEDIUM 1): parseReshoot must accept only what the confirm route's `pairWith` (z.uuid(), uploads.ts) accepts, or a queued pair fails the whole upload.
// The confirm schema is not exported, so this mirrors its `shotId` field; keep the two in step.
describe('parseReshoot agrees with the confirm route pairWith validation', () => {
  const confirmId = z.uuid().transform((s) => s.toLowerCase())
  const REGEX_ONLY = [
    ['version nibble 0', '11111111-1111-0111-8111-111111111111'],
    ['version nibble 9', '11111111-1111-9111-8111-111111111111'],
    ['variant nibble c', '11111111-1111-4111-c111-111111111111'],
    ['variant nibble 7', '11111111-1111-4111-7111-111111111111'],
  ] as const
  const VALID = [
    ['version 1 (time based)', '11111111-1111-1111-8111-111111111111'],
    ['version 4, variant 8', ID],
    ['version 4, variant b', '11111111-1111-4111-b111-111111111111'],
    ['version 7', '11111111-1111-7111-a111-111111111111'],
    ['uppercase', 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAA1'],
    ['the nil uuid', '00000000-0000-0000-0000-000000000000'],
    ['the max uuid', 'ffffffff-ffff-ffff-ffff-ffffffffffff'],
  ] as const

  it.each(REGEX_ONLY)('the edge id (%s) really is rejected by z.uuid()', (_n, id) => {
    expect(confirmId.safeParse(id).success).toBe(false)
  })

  it.each(REGEX_ONLY)('ignores a uuid-shaped id the confirm route would reject (%s): the normal sheet opens, the pair is never queued', (_n, id) => {
    expect(parseReshoot(params(`post&reshoot=${id}`))).toBeNull()
  })

  it.each([...REGEX_ONLY, ...VALID])('every id parseReshoot accepts, confirm accepts as pairWith unchanged (%s)', (_n, id) => {
    const got = parseReshoot(params(`post&reshoot=${id}`))
    if (got !== null) expect(confirmId.safeParse(got)).toEqual({ success: true, data: got })
  })

  it.each(VALID)('still accepts a z.uuid()-valid id (%s)', (_n, id) => {
    expect(parseReshoot(params(`post&reshoot=${id}`))).toBe(id.toLowerCase())
  })
})

// Rework 1 (review MEDIUM 2, gate G7): reshoot mode takes one file. queueInputs is where the rule lives: a pairWith (reshoot mode) queues at most one tile,
// the most recently picked ready one (the spec is silent on which; the last pick is what the user just chose). Normal mode queues every ready tile.
describe('queueInputs: reshoot mode queues one photo (G7)', () => {
  const full = new Blob(['f'])
  const thumb = new Blob(['t'])
  const exif = { deviceType: 'camera' as const }
  const links = [{ assignmentSlug: 'c1/drill-a', techniques: [] }]
  const three = [{ key: 'k1', full, thumb, exif }, { key: 'k2', full, thumb, exif }, { key: 'k3', full, thumb, exif }]

  it('with pairWith and 3 ready tiles: exactly one input, and it carries pairWith', () => {
    const out = queueInputs(three, { owner: 'ann', links, isShared: false, pairWith: ID })
    expect(out).toHaveLength(1)
    expect(out[0]!.input.pairWith).toBe(ID)
  })

  it('the one queued is the last-picked ready tile', () => {
    expect(queueInputs(three, { owner: 'ann', links, isShared: false, pairWith: ID }).map((o) => o.key)).toEqual(['k3'])
  })

  it('a last tile still preparing is skipped: the last READY tile is queued', () => {
    const tiles = [three[0]!, three[1]!, { key: 'k3' }]
    expect(queueInputs(tiles, { owner: 'ann', links, isShared: false, pairWith: ID }).map((o) => o.key)).toEqual(['k2'])
  })

  it('with pairWith and no ready tile: nothing', () => {
    expect(queueInputs([{ key: 'k1' }], { owner: 'ann', links, isShared: false, pairWith: ID })).toEqual([])
  })

  it.each([['absent', {}], ['null', { pairWith: null }]])('normal mode (pairWith %s): all 3 ready tiles queue, none paired', (_n, extra) => {
    const out = queueInputs(three, { owner: 'ann', links, isShared: false, ...extra })
    expect(out.map((o) => o.key)).toEqual(['k1', 'k2', 'k3'])
    for (const o of out) expect(o.input).not.toHaveProperty('pairWith')
  })
})

describe('picksToDrop: reshoot takes one photo, so turning it on clears the picked tiles', () => {
  const picked = [{ key: 'k1' }, { key: 'k2' }, { key: 'k3' }]

  it('returns every picked key when reshoot turns on (false to true)', () => {
    expect(picksToDrop(false, true, picked)).toEqual(['k1', 'k2', 'k3'])
  })

  it('returns nothing when reshoot turns on with no tiles picked', () => {
    expect(picksToDrop(false, true, [])).toEqual([])
  })

  it.each([
    ['stays on (true to true)', true, true],
    ['stays off (false to false)', false, false],
    ['turns off (true to false)', true, false],
  ])('keeps every tile when reshoot %s', (_n, was, now) => {
    expect(picksToDrop(was, now, picked)).toEqual([])
  })
})
