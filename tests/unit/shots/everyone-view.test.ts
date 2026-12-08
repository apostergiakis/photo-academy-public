import { describe, expect, it } from 'vitest'
import { EVERYONE_COPY, parseWallView, settingsCaption, wallSection, wallViewHref } from '@/domains/shots/domain/everyone'

// E3 design spec §3.1, §4, §5.1: the Everyone / My shots tabs and the device segment as pure rules. Contract
// (src/domains/shots/domain/everyone.ts):
//   parseWallView({ view?, device? }) -> { view: 'everyone' | 'mine', device: 'all' | 'camera' | 'phone' }; defaults everyone/all;
//     anything else (unknown, wrong case, an array from a repeated parameter) is the default for that field, never an error;
//     `device` is ignored (all) on mine.
//   wallViewHref(view, device) -> '?view=everyone#wall' | '?view=everyone&device=camera#wall' | '…phone#wall' | '?view=mine#wall'.
//   settingsCaption({ device_type, aperture, shutter, focal_mm }) -> the Everyone thumb caption (settings, never people).
//   wallSection({ view, device, everyoneCount (null = unreadable), mineCount, shown (items in the grid) }) ->
//     { tabs, segment (null on mine), help (null on mine), empty ({ text, showAllHref } or null) }.
// Strings live in EVERYONE_COPY (key names are suggestions, so the strings are asserted through the model and by value).

describe('parseWallView', () => {
  it('defaults to Everyone and All', () => {
    expect(parseWallView({})).toEqual({ view: 'everyone', device: 'all' })
  })
  it.each([
    [{ view: 'everyone' }, { view: 'everyone', device: 'all' }],
    [{ view: 'mine' }, { view: 'mine', device: 'all' }],
    [{ view: 'everyone', device: 'camera' }, { view: 'everyone', device: 'camera' }],
    [{ view: 'everyone', device: 'phone' }, { view: 'everyone', device: 'phone' }],
    [{ device: 'phone' }, { view: 'everyone', device: 'phone' }],
    [{ view: 'everyone', device: 'all' }, { view: 'everyone', device: 'all' }],
  ])('reads %j', (input, expected) => {
    expect(parseWallView(input)).toEqual(expected)
  })
  it('ignores device on My shots', () => {
    expect(parseWallView({ view: 'mine', device: 'camera' })).toEqual({ view: 'mine', device: 'all' })
    expect(parseWallView({ view: 'mine', device: 'phone' })).toEqual({ view: 'mine', device: 'all' })
  })
  it.each([['EVERYONE'], ['Mine'], ['friends'], [''], ['mine '], ['everyone,mine'], ['<script>'], ["everyone' or 1=1"]])('falls back to Everyone for view=%j', (view) => {
    expect(parseWallView({ view }).view).toBe('everyone')
  })
  it.each([['CAMERA'], ['Phone'], ['drone'], [''], ['camera,phone'], ['<script>'], ["camera' or 1=1"]])('falls back to All for device=%j', (device) => {
    expect(parseWallView({ view: 'everyone', device })).toEqual({ view: 'everyone', device: 'all' })
  })
  it('falls back to the default for a repeated parameter (an array), even when it holds an allowed value', () => {
    expect(parseWallView({ view: ['mine', 'mine'] }).view).toBe('everyone')
    expect(parseWallView({ view: ['mine'] }).view).toBe('everyone')
    expect(parseWallView({ view: 'everyone', device: ['camera', 'phone'] }).device).toBe('all')
    expect(parseWallView({ view: 'everyone', device: ['camera'] }).device).toBe('all')
  })
  it('keeps a valid device when only the view is bad, and a valid view when only the device is bad', () => {
    expect(parseWallView({ view: 'nope', device: 'camera' })).toEqual({ view: 'everyone', device: 'camera' })
    expect(parseWallView({ view: 'mine', device: 'nope' })).toEqual({ view: 'mine', device: 'all' })
  })
})

describe('wallViewHref', () => {
  it.each([
    ['everyone', 'all', '?view=everyone#wall'],
    ['everyone', 'camera', '?view=everyone&device=camera#wall'],
    ['everyone', 'phone', '?view=everyone&device=phone#wall'],
    ['mine', 'all', '?view=mine#wall'],
    ['mine', 'camera', '?view=mine#wall'], // the active device is not carried to My shots
    ['mine', 'phone', '?view=mine#wall'],
  ] as const)('%s + %s -> %s', (view, device, href) => {
    expect(wallViewHref(view, device)).toBe(href)
  })
  it('round-trips through parseWallView', () => {
    for (const view of ['everyone', 'mine'] as const)
      for (const device of ['all', 'camera', 'phone'] as const) {
        const q = new URLSearchParams(wallViewHref(view, device).slice(1).replace('#wall', ''))
        expect(parseWallView({ view: q.get('view') ?? undefined, device: q.get('device') ?? undefined })).toEqual({ view, device: view === 'mine' ? 'all' : device })
      }
  })
})

describe('settingsCaption', () => {
  const cam = { device_type: 'camera' as const, aperture: 11, shutter: '1/250', focal_mm: 18 }
  it('camera: f-number, shutter and focal length, joined with " · "', () => {
    expect(settingsCaption(cam)).toBe('f/11 · 1/250 s · 18 mm')
  })
  it('camera: drops the fields it does not have, in order', () => {
    expect(settingsCaption({ ...cam, aperture: null })).toBe('1/250 s · 18 mm')
    expect(settingsCaption({ ...cam, shutter: null })).toBe('f/11 · 18 mm')
    expect(settingsCaption({ ...cam, focal_mm: null })).toBe('f/11 · 1/250 s')
    expect(settingsCaption({ ...cam, aperture: null, shutter: null })).toBe('18 mm')
  })
  it('drops trailing zeros like the lightbox (f/2.8, 24.5 mm)', () => {
    expect(settingsCaption({ ...cam, aperture: 2.8, focal_mm: 24.5 })).toBe('f/2.8 · 1/250 s · 24.5 mm')
  })
  it('phone: "Phone · 26 mm"', () => {
    expect(settingsCaption({ device_type: 'phone', aperture: null, shutter: null, focal_mm: 26 })).toBe('Phone · 26 mm')
  })
  it('a Shot with no settings reads Camera or Phone', () => {
    expect(settingsCaption({ device_type: 'camera', aperture: null, shutter: null, focal_mm: null })).toBe('Camera')
    expect(settingsCaption({ device_type: 'phone', aperture: null, shutter: null, focal_mm: null })).toBe('Phone')
  })
})

describe('wallSection: Everyone', () => {
  const sec = (over: Partial<Parameters<typeof wallSection>[0]> = {}) => wallSection({ view: 'everyone', device: 'all', everyoneCount: 41, mineCount: 2, shown: 41, ...over })

  it('has the two tabs in mockup order with counts, Everyone current', () => {
    expect(sec().tabs).toEqual([
      { key: 'everyone', label: 'Everyone · 41', href: '?view=everyone#wall', current: true },
      { key: 'mine', label: 'My shots · 2', href: '?view=mine#wall', current: false },
    ])
  })
  it('keeps the tab count as the all-device total whichever segment item is active', () => {
    expect(sec({ device: 'camera', shown: 5 }).tabs[0]!.label).toBe('Everyone · 41')
  })
  it('reads "Everyone" without a count when the count is unreadable', () => {
    const t = sec({ everyoneCount: null }).tabs
    expect(t[0]!.label).toBe('Everyone')
    expect(t[1]!.label).toBe('My shots · 2')
  })
  it('shows a zero count as "Everyone · 0"', () => {
    expect(sec({ everyoneCount: 0, shown: 0 }).tabs[0]!.label).toBe('Everyone · 0')
  })
  it('has the All, Camera, Phone segment with the active item current and hrefs from the view', () => {
    expect(sec({ device: 'phone' }).segment).toEqual([
      { key: 'all', label: 'All', href: '?view=everyone#wall', current: false },
      { key: 'camera', label: 'Camera', href: '?view=everyone&device=camera#wall', current: false },
      { key: 'phone', label: 'Phone', href: '?view=everyone&device=phone#wall', current: true },
    ])
    expect(sec().segment?.filter((i) => i.current).map((i) => i.key)).toEqual(['all'])
  })
  it('has the help line that points own Shots to My shots', () => {
    expect(sec().help).toBe('Shared by friends. Your shots are under My shots.')
  })
  it('has no empty state while the grid has Shots', () => {
    expect(sec().empty).toBeNull()
  })
  it('empty, filter All: "No one has shared a shot here yet." with no Show all link', () => {
    expect(sec({ everyoneCount: 0, shown: 0 }).empty).toEqual({ text: 'No one has shared a shot here yet.', showAllHref: null })
  })
  it.each([
    ['camera', 'No one has shared a camera shot here yet.'],
    ['phone', 'No one has shared a phone shot here yet.'],
  ] as const)('empty for the %s filter while other devices have Shots: filtered line and a Show all link to All', (device, text) => {
    expect(sec({ device, shown: 0 }).empty).toEqual({ text, showAllHref: '?view=everyone#wall' })
  })
  it('empty for a filter when nothing is shared on any device: the plain empty line, no Show all (it would lead nowhere)', () => {
    expect(sec({ device: 'camera', everyoneCount: 0, shown: 0 }).empty).toEqual({ text: 'No one has shared a shot here yet.', showAllHref: null })
  })
})

describe('wallSection: My shots', () => {
  const sec = (over: Partial<Parameters<typeof wallSection>[0]> = {}) => wallSection({ view: 'mine', device: 'all', everyoneCount: 41, mineCount: 2, shown: 2, ...over })

  it('marks My shots current and Everyone not, with the same hrefs', () => {
    expect(sec().tabs).toEqual([
      { key: 'everyone', label: 'Everyone · 41', href: '?view=everyone#wall', current: false },
      { key: 'mine', label: 'My shots · 2', href: '?view=mine#wall', current: true },
    ])
  })
  it('has no segment and no help line', () => {
    expect(sec().segment).toBeNull()
    expect(sec().help).toBeNull()
    expect(sec({ device: 'camera' }).segment).toBeNull()
  })
  it('empty: "No shots yet. Tap an empty frame above to post one."', () => {
    expect(sec({ mineCount: 0, shown: 0 }).empty).toEqual({ text: 'No shots yet. Tap an empty frame above to post one.', showAllHref: null })
    expect(sec().empty).toBeNull()
  })
})

describe('EVERYONE_COPY', () => {
  it('holds the spec §5.1 strings verbatim', () => {
    const values = Object.values(EVERYONE_COPY)
    for (const s of [
      'Shots on this assignment',
      'Shots',
      'Device',
      'All',
      'Camera',
      'Phone',
      'Shared by friends. Your shots are under My shots.',
      'No one has shared a shot here yet.',
      'No one has shared a camera shot here yet.',
      'No one has shared a phone shot here yet.',
      'Show all',
      'No shots yet. Tap an empty frame above to post one.',
      "Couldn't load shots from friends.",
      'Try again',
    ])
      expect(values).toContain(s)
  })
})
