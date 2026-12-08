import { describe, expect, it } from 'vitest'
import { earliestSpinWake, queuedSpinIdSet, sheetCloseUrl, sheetOpenUrl, spinsLeft } from '@/domains/shots/domain/upload-sheet-model'

// S7 rework 1 (code-review MEDIUM 2 and 3). Pure helpers behind UploadSheet's spin wake timer, its "a spin left the
// queue" refresh, and the offline-safe open/close of the sheet. Red first: none of the four exports exists yet.
//   earliestSpinWake(queued: { nextAttemptAt?: number }[], now: number): number | null   // absolute ms of the earliest future retry
//   queuedSpinIdSet(queued: { body: { id: string } }[]): ReadonlySet<string>
//   spinsLeft(prevIds: ReadonlySet<string>, nowIds: ReadonlySet<string>): boolean
//   sheetNav(onLine: boolean): 'router' | 'history' (since removed: every opener now goes through sheetOpenUrl)
const NOW = 1_800_000_000_000

describe('earliestSpinWake', () => {
  it('is null for an empty queue', () => {
    expect(earliestSpinWake([], NOW)).toBeNull()
  })
  it('is null when every spin is due now (no nextAttemptAt)', () => {
    expect(earliestSpinWake([{}, { nextAttemptAt: undefined }], NOW)).toBeNull()
  })
  it('is null when every retry time is in the past or exactly now', () => {
    expect(earliestSpinWake([{ nextAttemptAt: NOW - 1 }, { nextAttemptAt: NOW }], NOW)).toBeNull()
  })
  it('returns the single future retry time', () => {
    expect(earliestSpinWake([{ nextAttemptAt: NOW + 5000 }], NOW)).toBe(NOW + 5000)
  })
  it('returns the earliest of several future times, ignoring due and past ones', () => {
    const q = [{ nextAttemptAt: NOW + 600_000 }, {}, { nextAttemptAt: NOW - 10 }, { nextAttemptAt: NOW + 5000 }, { nextAttemptAt: NOW + 20_000 }]
    expect(earliestSpinWake(q, NOW)).toBe(NOW + 5000)
  })
  it('does not use Math.min of an empty list (never Infinity or NaN)', () => {
    expect(earliestSpinWake([{ nextAttemptAt: NOW - 5 }], NOW)).not.toBe(Infinity)
  })
})

describe('queuedSpinIdSet', () => {
  it('collects the body ids of queued spins', () => {
    expect(queuedSpinIdSet([{ body: { id: 'a' } }, { body: { id: 'b' } }])).toEqual(new Set(['a', 'b']))
  })
  it('is empty for an empty queue', () => {
    expect(queuedSpinIdSet([]).size).toBe(0)
  })
})

describe('spinsLeft', () => {
  it('is true when a previously queued spin is gone (synced or refused)', () => {
    expect(spinsLeft(new Set(['a', 'b']), new Set(['b']))).toBe(true)
  })
  it('is true when everything left', () => {
    expect(spinsLeft(new Set(['a']), new Set())).toBe(true)
  })
  it('is false when nothing changed', () => {
    expect(spinsLeft(new Set(['a', 'b']), new Set(['a', 'b']))).toBe(false)
  })
  it('is false when a spin was only added (a new queued spin is not a departure)', () => {
    expect(spinsLeft(new Set(['a']), new Set(['a', 'c']))).toBe(false)
  })
  it('is true when one left while another arrived', () => {
    expect(spinsLeft(new Set(['a']), new Set(['b']))).toBe(true)
  })
  it('is false for two empty sets', () => {
    expect(spinsLeft(new Set(), new Set())).toBe(false)
  })
})

// Opening the sheet with the router waited for the server to re-render the (app) layout and the page (0.8–2.3 s
// locally). The sheet catches every plain click on a same-page ?post link and pushes the href natively instead.
describe('sheetOpenUrl', () => {
  const HERE = 'http://localhost:3000/shots?course=k1'
  const plain = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }
  const link = (href: string, extra: { target?: string; download?: boolean } = {}) => ({ href: new URL(href, HERE).href, target: extra.target ?? '', download: extra.download ?? false })
  // The server does not re-render on open, so the page's own params (filters, Board tab) must stay in the URL to keep
  // matching what is on screen; dropping them made a later router.refresh() swap the page under the learner.
  it('adds ?post to the page params of a plain click on a ?post link', () => {
    expect(sheetOpenUrl(plain, link('?post'), HERE)).toBe('http://localhost:3000/shots?course=k1&post')
    expect(sheetOpenUrl(plain, link('?post'), 'http://localhost:3000/shots')).toBe('http://localhost:3000/shots?post')
  })
  it('keeps every param the opener carries (Bingo cell, reshoot)', () => {
    expect(sheetOpenUrl(plain, link('?post&board=b1&cell=c1'), HERE)).toBe('http://localhost:3000/shots?course=k1&post&board=b1&cell=c1')
    expect(sheetOpenUrl(plain, link('?post&reshoot=s1'), HERE)).toBe('http://localhost:3000/shots?course=k1&post&reshoot=s1')
  })
  it('lets the link win over a page param of the same name, and replaces leftover sheet params', () => {
    expect(sheetOpenUrl(plain, link('?post&course=k2'), HERE)).toBe('http://localhost:3000/shots?post&course=k2')
    const board = 'http://localhost:3000/boards/b1?view=mine&board=b9&cell=c9&reshoot=s9'
    expect(sheetOpenUrl(plain, { ...link('?post'), href: new URL('?post', board).href }, board)).toBe('http://localhost:3000/boards/b1?view=mine&post')
  })
  it('leaves modifier and non-primary clicks to the browser (new tab or window)', () => {
    for (const k of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const) expect(sheetOpenUrl({ ...plain, [k]: true }, link('?post'), HERE)).toBeNull()
    expect(sheetOpenUrl({ ...plain, button: 1 }, link('?post'), HERE)).toBeNull()
  })
  it('leaves links with a target or download to the browser', () => {
    expect(sheetOpenUrl(plain, link('?post', { target: '_blank' }), HERE)).toBeNull()
    expect(sheetOpenUrl(plain, link('?post', { target: '_self' }), HERE)).toBe('http://localhost:3000/shots?course=k1&post')
    expect(sheetOpenUrl(plain, link('?post', { download: true }), HERE)).toBeNull()
  })
  it('leaves links that are not to the sheet on this page to the router', () => {
    expect(sheetOpenUrl(plain, null, HERE)).toBeNull()
    expect(sheetOpenUrl(plain, link('?course=k2'), HERE)).toBeNull()
    expect(sheetOpenUrl(plain, link('/learn?post'), HERE)).toBeNull() // another page: the server must render it
    expect(sheetOpenUrl(plain, link('https://example.com/shots?post'), HERE)).toBeNull()
  })
})

describe('sheetCloseUrl', () => {
  it('drops only the sheet params, keeping the page params the server rendered', () => {
    expect(sheetCloseUrl('http://localhost:3000/shots?course=k1&post')).toBe('/shots?course=k1')
    expect(sheetCloseUrl('http://localhost:3000/boards/b1?view=mine&post&board=b1&cell=c1')).toBe('/boards/b1?view=mine')
    expect(sheetCloseUrl('http://localhost:3000/shots?post&reshoot=s1&from=archive')).toBe('/shots?from=archive')
  })
  it('returns the bare path when only sheet params were there', () => {
    expect(sheetCloseUrl('http://localhost:3000/shots?post')).toBe('/shots')
    expect(sheetCloseUrl('http://localhost:3000/shots?post=&board=b1')).toBe('/shots')
  })
})

// Glue: the components must call the helpers, not repeat the inline logic.
import { readFileSync } from 'node:fs'
describe('UploadSheet and PostShotsLink use the helpers', () => {
  const sheet = readFileSync('src/domains/shots/ui/UploadSheet.tsx', 'utf8')
  const link = readFileSync('src/domains/shots/ui/PostShotsLink.tsx', 'utf8')
  it('UploadSheet schedules the wake with earliestSpinWake, detects departures with spinsLeft and closes without a server round trip', () => {
    expect(sheet).toMatch(/earliestSpinWake\(/)
    expect(sheet).toMatch(/spinsLeft\(/)
    // Close is instant online too: router.replace waited for the (app) layout to re-render on the server.
    expect(sheet).toMatch(/const close = useCallback\(\(\) => window\.history\.replaceState\(null, '', sheetCloseUrl\(/)
    expect(sheet).not.toMatch(/router\.replace\(/)
    expect(sheet).not.toMatch(/Math\.min\(\.\.\.next\)/)
  })
  it('UploadSheet opens itself from one capture-phase document click listener that uses sheetOpenUrl', () => {
    expect(sheet).toMatch(/document\.addEventListener\('click', \w+, true\)/)
    expect(sheet).toMatch(/sheetOpenUrl\(/)
    expect(sheet).toMatch(/window\.history\.pushState\(/)
  })
  it('PostShotsLink has no click handler of its own: the sheet listener covers it online and offline', () => {
    expect(link).not.toMatch(/onClick|pushState|navigator\.onLine/)
  })
})
