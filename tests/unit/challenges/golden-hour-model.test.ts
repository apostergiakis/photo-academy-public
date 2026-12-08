import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  alertFor,
  canSave,
  locationNotice,
  resolvePosition,
  statusFor,
  sunView,
  type Position,
} from '@/domains/challenges/domain/golden-hour-model'
import { sunDay } from '@/domains/challenges/domain/sun'
import { zoneCoords } from '@/domains/identity/client'

// Red first: challenges/domain/golden-hour-model.ts and identity/client.ts do not exist yet.
// Contract pins used here (design spec S9 section 9 + s9-contract.md):
//   resolvePosition(input, lookup)  - the zone lookup is the SECOND positional argument (contract: "takes the zone
//                                     lookup as a parameter"; the spec's suggested shape omitted it). The test passes
//                                     the REAL zoneCoords from @/domains/identity/client (contract pin, no copy).
//   sunView(position, now), locationNotice(code), statusFor(event, position), alertFor(result, op), canSave(a, b).
// Times are for "today in the position's zone", shown as HH:mm (24 h) in that zone.
type Input = { exact: { lat: number; lon: number } | null; session: string | null; saved: string | null; browser: string | null }
const none: Input = { exact: null, session: null, saved: null, browser: null }
const resolve = (input: Partial<Input>) => resolvePosition({ ...none, ...input }, zoneCoords)
const at = (iso: string) => new Date(iso)

/** "HH:MM" to minutes since midnight. */
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
/** Minutes-since-midnight difference, tolerant of the 00:00 wrap. */
const gap = (a: string, b: string) => Math.min(Math.abs(minutes(a) - minutes(b)), 1440 - Math.abs(minutes(a) - minutes(b)))
const range = (value: string) => {
  const m = /^(\d\d:\d\d)–(\d\d:\d\d)$/.exec(value)
  expect(value).toMatch(/^\d\d:\d\d–\d\d:\d\d$/)
  return [m![1]!, m![2]!] as const
}
/** The independent NOAA-formula expectation for Athens on 2026-06-21, in local time (UTC+3), within 3 min. */
const ATHENS_JUNE = {
  blueMorning: ['05:31', '05:43'],
  goldenMorning: ['05:43', '06:42'],
  goldenEvening: ['20:11', '21:10'],
  blueEvening: ['21:10', '21:22'],
} as const
const expectRange = (value: string, expected: readonly [string, string]) => {
  const [start, end] = range(value)
  expect(gap(start, expected[0])).toBeLessThanOrEqual(3)
  expect(gap(end, expected[1])).toBeLessThanOrEqual(3)
}
const hm = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)

const ATHENS_JUN_21_NOON = at('2026-06-21T09:00:00Z') // 12:00 in Athens, UTC+3

describe('resolvePosition: source chain exact > session pick > saved Home zone > browser zone > unknown', () => {
  it('browser zone alone resolves to a browser position with the zone coordinates and label', () => {
    const p = resolve({ browser: 'Europe/Athens' })
    expect(p).toMatchObject({ kind: 'browser', zone: 'Europe/Athens', label: 'Athens (Europe)' })
    expect(p).toMatchObject(zoneCoords('Europe/Athens') as object)
  })

  it('a saved Home zone beats the browser zone (and the browser zone alone does not claim to be saved)', () => {
    expect(resolve({ saved: 'Asia/Tokyo', browser: 'Europe/Athens' })).toMatchObject({ kind: 'saved', zone: 'Asia/Tokyo', label: 'Tokyo (Asia)' })
    expect(resolve({ browser: 'Asia/Tokyo' })).toMatchObject({ kind: 'browser' })
  })

  it('a session pick beats the saved Home zone and the browser zone', () => {
    const p = resolve({ session: 'Europe/Lisbon', saved: 'Asia/Tokyo', browser: 'Europe/Athens' })
    expect(p).toMatchObject({ kind: 'session', zone: 'Europe/Lisbon', label: 'Lisbon (Europe)' })
  })

  it('exact location beats everything, keeps the active zone for formatting, and carries only the rounded pair', () => {
    const p = resolve({ exact: { lat: 38, lon: 23.7 }, session: 'Asia/Tokyo', saved: 'Europe/Lisbon', browser: 'Europe/Athens' })
    expect(p).toMatchObject({ kind: 'exact', zone: 'Asia/Tokyo', label: 'Tokyo (Asia)', lat: 38, lon: 23.7 })
  })

  it('exact location uses the saved Home zone, else the browser zone, as its active zone', () => {
    expect(resolve({ exact: { lat: 38, lon: 23.7 }, saved: 'Europe/Lisbon', browser: 'Europe/Athens' })).toMatchObject({ kind: 'exact', zone: 'Europe/Lisbon' })
    expect(resolve({ exact: { lat: 38, lon: 23.7 }, browser: 'Europe/Athens' })).toMatchObject({ kind: 'exact', zone: 'Europe/Athens' })
  })

  it('a legacy browser zone name resolves through the alias list: Asia/Calcutta is Asia/Kolkata', () => {
    expect(resolve({ browser: 'Asia/Calcutta' })).toMatchObject({ kind: 'browser', zone: 'Asia/Kolkata', label: 'Kolkata (Asia)' })
  })

  it('a legacy saved zone name resolves too', () => {
    expect(resolve({ saved: 'Asia/Calcutta' })).toMatchObject({ kind: 'saved', zone: 'Asia/Kolkata' })
  })

  it.each([
    ['an unlisted browser zone', { browser: 'Mars/Base' }],
    ['no browser zone', { browser: null }],
    ['the UTC browser zone, which is not a listed place', { browser: 'UTC' }],
    ['a prototype key as the browser zone', { browser: '__proto__' }],
    ['an empty string', { browser: '' }],
    ['an unlisted saved zone and no browser zone', { saved: 'Mars/Base' }],
  ])('%s with nothing else is unknown, so the card shows the picker', (_name, input) => {
    expect(resolve(input)).toEqual({ kind: 'none' })
  })

  it('an unlisted session pick or saved zone is skipped, not trusted: the next source in the chain is used', () => {
    expect(resolve({ session: 'Mars/Base', saved: 'Asia/Tokyo' })).toMatchObject({ kind: 'saved', zone: 'Asia/Tokyo' })
    expect(resolve({ saved: 'Mars/Base', browser: 'Europe/Athens' })).toMatchObject({ kind: 'browser', zone: 'Europe/Athens' })
  })

  it('does not mutate its input', () => {
    const input = Object.freeze({ exact: Object.freeze({ lat: 38, lon: 23.7 }), session: null, saved: 'Asia/Tokyo', browser: 'Europe/Athens' })
    expect(() => resolvePosition(input, zoneCoords)).not.toThrow()
  })

  it('uses the injected lookup, not a hidden zone list', () => {
    const lookup = (name: unknown) => (name === 'Test/Zone' ? { zone: 'Test/Zone', lat: 1, lon: 2, label: 'Test (Zone)' } : null)
    expect(resolvePosition({ ...none, browser: 'Test/Zone' }, lookup)).toMatchObject({ kind: 'browser', zone: 'Test/Zone', label: 'Test (Zone)', lat: 1, lon: 2 })
    expect(resolvePosition({ ...none, browser: 'Europe/Athens' }, lookup)).toEqual({ kind: 'none' })
  })
})

describe('sunView: approx times for a zone', () => {
  let athens!: Position
  beforeAll(() => {
    athens = resolve({ browser: 'Europe/Athens' })
  })

  it('shows the next window, four rows in order, and approx true', () => {
    const view = sunView(athens, ATHENS_JUN_21_NOON)
    expect(view.next).toMatch(/^Golden hour \d\d:\d\d–\d\d:\d\d · approx\.$/)
    expect(view.approx).toBe(true)
    expect(view.rows.map((r) => [r.group, r.name])).toEqual([
      ['Morning', 'Blue hour'],
      ['Morning', 'Golden hour'],
      ['Evening', 'Golden hour'],
      ['Evening', 'Blue hour'],
    ])
    expect(view.polar).toBeNull()
  })

  it('formats every row as HH:mm–HH:mm in Athens time, matching the sun maths within 3 min', () => {
    const rows = sunView(athens, ATHENS_JUN_21_NOON).rows
    expectRange(rows[0]!.value, ATHENS_JUNE.blueMorning)
    expectRange(rows[1]!.value, ATHENS_JUNE.goldenMorning)
    expectRange(rows[2]!.value, ATHENS_JUNE.goldenEvening)
    expectRange(rows[3]!.value, ATHENS_JUNE.blueEvening)
  })

  it('the next line is the first window that has not ended: the evening golden hour at noon', () => {
    const next = sunView(athens, ATHENS_JUN_21_NOON).next as string
    expectRange(next.replace(/^Golden hour /, '').replace(' · approx.', ''), ATHENS_JUNE.goldenEvening)
  })

  it('names the position line for the browser zone', () => {
    expect(sunView(athens, ATHENS_JUN_21_NOON).position).toBe("Approx. for Athens (Europe), from your browser's timezone.")
  })

  it('names the position line for a saved Home zone and for a session pick', () => {
    expect(sunView(resolve({ saved: 'Asia/Tokyo', browser: 'Europe/Athens' }), ATHENS_JUN_21_NOON).position).toBe('Approx. for Tokyo (Asia), your home zone.')
    expect(sunView(resolve({ session: 'Europe/Lisbon', saved: 'Asia/Tokyo' }), ATHENS_JUN_21_NOON).position).toBe('Approx. for Lisbon (Europe), picked for this visit.')
  })

  it('before the first window of the day the next line is the morning blue hour, still today', () => {
    const next = sunView(athens, at('2026-06-21T00:00:00Z')).next as string // 03:00 in Athens
    expect(next).toMatch(/^Blue hour \d\d:\d\d–\d\d:\d\d · approx\.$/)
    expect(next).not.toContain('tomorrow')
    expectRange(next.replace(/^Blue hour /, '').replace(' · approx.', ''), ATHENS_JUNE.blueMorning)
  })
})

describe('sunView: exact location drops approx everywhere', () => {
  let exact!: Position
  beforeAll(() => {
    exact = resolve({ exact: { lat: 38, lon: 23.7 }, browser: 'Europe/Athens' })
  })

  it('has approx false and no "approx" in the next line, rows, polar note or position line', () => {
    const view = sunView(exact, ATHENS_JUN_21_NOON)
    expect(view.approx).toBe(false)
    expect(view.next).toMatch(/^Golden hour \d\d:\d\d–\d\d:\d\d$/)
    const everything = JSON.stringify([view.next, view.rows, view.polar, view.position]).toLowerCase()
    expect(everything).not.toContain('approx')
  })

  it('says the location is rounded and not saved, and which zone the times are in', () => {
    expect(sunView(exact, ATHENS_JUN_21_NOON).position).toBe('For your location, rounded to about 10 km. Not saved. Times in Athens (Europe) time.')
  })

  it('computes the times from the exact coordinates, not the zone centre, and renders only the rounded pair', () => {
    const view = sunView(exact, ATHENS_JUN_21_NOON)
    const day = sunDay({ year: 2026, month: 6, day: 21 }, 38, 23.7)
    const [start] = range(view.rows[2]!.value)
    expect(gap(start, hm(day.goldenEvening!.start, 'Europe/Athens'))).toBeLessThanOrEqual(1)
    // Coordinates are never rendered, not even rounded (spec: no coordinates anywhere).
    const text = JSON.stringify([view.next, view.rows, view.polar, view.position])
    expect(text).not.toMatch(/23\.7|38\.0/)
  })
})

describe('sunView: formatted in the position zone, not the device zone or UTC', () => {
  // Athens coordinates labelled with two different zones: the same instants, so the labels differ by exactly the
  // offset difference (Tokyo UTC+9, Athens UTC+3 in June) and the civil date is the same.
  let athensCoords!: NonNullable<ReturnType<typeof zoneCoords>>
  beforeAll(() => {
    athensCoords = zoneCoords('Europe/Athens')!
  })
  const inZone = (zone: string): Position => ({ kind: 'session', zone, label: zone, lat: athensCoords.lat, lon: athensCoords.lon })
  const now = at('2026-06-21T09:00:00Z') // Athens 12:00, Tokyo 18:00: the same civil date in both

  it('the same instant viewed for Asia/Tokyo and Europe/Athens gives different HH:mm, six hours apart', () => {
    const athens = sunView(inZone('Europe/Athens'), now).rows
    const tokyo = sunView(inZone('Asia/Tokyo'), now).rows
    for (const i of [0, 1, 2, 3]) {
      const [a1, a2] = range(athens[i]!.value)
      const [t1, t2] = range(tokyo[i]!.value)
      expect(a1).not.toBe(t1)
      expect((minutes(t1) - minutes(a1) + 1440) % 1440).toBe(360)
      expect((minutes(t2) - minutes(a2) + 1440) % 1440).toBe(360)
    }
  })

  it('the civil date is the date in the position zone: 00:30 on 22 June in Athens is already tomorrow, UTC is not', () => {
    // 21:30Z on 21 June is 00:30 on 22 June in Athens. Today's windows are 22 June's, so the next one is still today.
    const view = sunView(resolve({ browser: 'Europe/Athens' }), at('2026-06-21T21:30:00Z'))
    expect(view.next).toMatch(/^Blue hour \d\d:\d\d–\d\d:\d\d · approx\.$/)
    expect(view.next).not.toContain('tomorrow')
  })
})

describe('sunView: inside a window and day over', () => {
  let athens!: Position
  beforeAll(() => {
    athens = resolve({ browser: 'Europe/Athens' })
  })
  let day!: ReturnType<typeof sunDay>
  beforeAll(() => {
    day = sunDay({ year: 2026, month: 6, day: 21 }, zoneCoords('Europe/Athens')!.lat, zoneCoords('Europe/Athens')!.lon)
  })

  it('inside the evening golden hour: "Golden hour now, until HH:mm · approx."', () => {
    const next = sunView(athens, at('2026-06-21T17:30:00Z')).next as string // 20:30 in Athens
    expect(next).toMatch(/^Golden hour now, until \d\d:\d\d · approx\.$/)
    expect(gap(/until (\d\d:\d\d)/.exec(next)![1]!, ATHENS_JUNE.goldenEvening[1])).toBeLessThanOrEqual(3)
  })

  it('inside the evening blue hour: "Blue hour now, until HH:mm · approx."', () => {
    const next = sunView(athens, at('2026-06-21T18:15:00Z')).next as string // 21:15 in Athens
    expect(next).toMatch(/^Blue hour now, until \d\d:\d\d · approx\.$/)
    expect(gap(/until (\d\d:\d\d)/.exec(next)![1]!, ATHENS_JUNE.blueEvening[1])).toBeLessThanOrEqual(3)
  })

  it('a window starts at its start instant (inclusive) and is not "now" one millisecond before', () => {
    const start = day.goldenEvening!.start.getTime()
    expect(sunView(athens, new Date(start)).next).toMatch(/^Golden hour now, until /)
    expect(sunView(athens, new Date(start - 1)).next).toMatch(/^Golden hour \d\d:\d\d–\d\d:\d\d · approx\.$/)
  })

  it('golden hour hands over to blue hour at the -4 degree instant, and the last window ends exclusive', () => {
    const handover = day.goldenEvening!.end.getTime()
    expect(sunView(athens, new Date(handover)).next).toMatch(/^Blue hour now, until /)
    const end = day.blueEvening!.end.getTime()
    expect(sunView(athens, new Date(end - 1)).next).toMatch(/^Blue hour now, until /)
    expect(sunView(athens, new Date(end)).next).toMatch(/^Blue hour tomorrow /)
  })

  it('after the evening blue hour: "Blue hour tomorrow HH:mm–HH:mm · approx.", while the rows still show today', () => {
    const view = sunView(athens, at('2026-06-21T19:00:00Z')) // 22:00 in Athens
    expect(view.next).toMatch(/^Blue hour tomorrow \d\d:\d\d–\d\d:\d\d · approx\.$/)
    const tomorrow = (view.next as string).replace(/^Blue hour tomorrow /, '').replace(' · approx.', '')
    expectRange(tomorrow, ATHENS_JUNE.blueMorning)
    expectRange(view.rows[3]!.value, ATHENS_JUNE.blueEvening)
    expect(view.rows).toHaveLength(4)
  })

  it('exact location keeps the "now" and "tomorrow" wording without approx', () => {
    const exact = resolve({ exact: { lat: 38, lon: 23.7 }, browser: 'Europe/Athens' })
    expect(sunView(exact, at('2026-06-21T17:30:00Z')).next).toMatch(/^Golden hour now, until \d\d:\d\d$/)
    expect(sunView(exact, at('2026-06-21T19:00:00Z')).next).toMatch(/^Blue hour tomorrow \d\d:\d\d–\d\d:\d\d$/)
  })
})

describe('sunView: unknown zone', () => {
  let view!: ReturnType<typeof sunView>
  beforeAll(() => {
    view = sunView({ kind: 'none' }, ATHENS_JUN_21_NOON)
  })

  it('asks for a timezone, with no rows, no polar note and no position line', () => {
    expect(view.next).toBe("Choose your timezone to see today's golden and blue hour.")
    expect(view.rows).toEqual([])
    expect(view.polar).toBeNull()
    expect(view.position).toBeNull()
  })

  it('a known zone never shows the unknown-zone line', () => {
    expect(sunView(resolve({ browser: 'Europe/Athens' }), ATHENS_JUN_21_NOON).next).not.toContain('Choose your timezone')
  })
})

describe('sunView: polar day and polar night', () => {
  // America/Resolute (74.7 N) is the listed zone nearest the pole with a real timezone. Arctic/Longyearbyen is only an
  // alias for Europe/Berlin in the zone list (the spec's example would not be polar), so it is not used.
  let resolute!: Position
  beforeAll(() => {
    resolute = resolve({ browser: 'America/Resolute' })
  })

  it('polar day (21 June): every row "None today", the sun does not set, and there is no window to name', () => {
    const view = sunView(resolute, at('2026-06-21T18:00:00Z'))
    expect(view.polar).toBe("The sun doesn't set here today.")
    expect(view.rows).toHaveLength(4)
    expect(view.rows.map((r) => r.value)).toEqual(['None today', 'None today', 'None today', 'None today'])
    expect(view.next).toBe('No golden or blue hour here today.')
    expect(view.approx).toBe(true)
  })

  it('polar night (21 December): every row "None today", the sun does not rise', () => {
    const view = sunView(resolute, at('2026-12-21T18:00:00Z'))
    expect(view.polar).toBe("The sun doesn't rise here today.")
    expect(view.rows.map((r) => r.value)).toEqual(['None today', 'None today', 'None today', 'None today'])
    expect(view.next).toBe('No golden or blue hour here today.')
  })

  it('a normal day has no polar note and no "None today" row', () => {
    const view = sunView(resolve({ browser: 'Europe/Athens' }), ATHENS_JUN_21_NOON)
    expect(view.polar).toBeNull()
    expect(view.rows.map((r) => r.value)).not.toContain('None today')
  })

  it('the spec example zone Arctic/Longyearbyen resolves to Europe/Berlin and is not polar in June', () => {
    const p = resolve({ browser: 'Arctic/Longyearbyen' })
    expect(p).toMatchObject({ zone: 'Europe/Berlin' })
    expect(sunView(p, at('2026-06-21T10:00:00Z')).polar).toBeNull()
  })
})

describe('locationNotice, statusFor, alertFor, canSave', () => {
  it('locationNotice: 1 is denied; 2 and 3 are unavailable', () => {
    expect(locationNotice(1)).toBe('denied')
    expect(locationNotice(2)).toBe('unavailable')
    expect(locationNotice(3)).toBe('unavailable')
  })

  it('statusFor: zone change, exact, saved and cleared', () => {
    const lisbon = resolve({ session: 'Europe/Lisbon' })
    expect(statusFor('zone', lisbon)).toBe('Times updated for Lisbon (Europe).')
    expect(statusFor('exact', resolve({ exact: { lat: 38, lon: 23.7 }, browser: 'Europe/Athens' }))).toBe('Times updated for your location.')
    expect(statusFor('saved', resolve({ saved: 'Asia/Tokyo' }))).toBe('Saved. Tokyo (Asia) is your home zone.')
    expect(statusFor('cleared', resolve({ browser: 'Europe/Athens' }))).toBe("Home zone cleared. Times follow your browser's timezone.")
  })

  it("statusFor: cleared with no listed browser zone asks for a timezone instead of promising the browser's", () => {
    expect(statusFor('cleared', { kind: 'none' })).toBe("Home zone cleared. Choose a timezone to see today's times.")
  })

  it('alertFor: error and offline, for save and for clear', () => {
    expect(alertFor('error', 'save')).toBe("Couldn't save your home zone. Try again.")
    expect(alertFor('error', 'clear')).toBe("Couldn't clear your home zone. Try again.")
    expect(alertFor('offline', 'save')).toBe("You're offline, so your home zone wasn't saved. Times still work. Try again when you're connected.")
    expect(alertFor('offline', 'clear')).toBe("You're offline, so your home zone wasn't cleared. Times still work. Try again when you're connected.")
  })

  it('alertFor: a successful save or clear is not an alert', () => {
    expect(alertFor('saved', 'save')).toBeNull()
    expect(alertFor('cleared', 'clear')).toBeNull()
  })

  it('canSave: only a picked zone that differs from the saved Home zone', () => {
    expect(canSave('Asia/Tokyo', 'Asia/Tokyo')).toBe(false)
    expect(canSave('Asia/Tokyo', 'Europe/Athens')).toBe(true)
    expect(canSave('Asia/Tokyo', null)).toBe(true)
    expect(canSave(null, 'Asia/Tokyo')).toBe(false)
    expect(canSave(null, null)).toBe(false)
  })
})

describe('contract pin: the identity zone lookup', () => {
  it('@/domains/identity/client exposes the same zoneCoords function the identity barrel exports', async () => {
    // The barrel imports server modules; server-only is stubbed in vitest, so this import is expected to work.
    const barrel = await import('@/domains/identity')
    const client = await import('@/domains/identity/client')
    expect(client.zoneCoords).toBe(barrel.zoneCoords)
    expect(client.resolveZone).toBe(barrel.resolveZone)
    expect(client.zoneOptions).toBe(barrel.zoneOptions)
  })

  it('resolves a listed zone and rejects an unlisted one (the real zones.generated.json, not a copy)', () => {
    expect(zoneCoords('Europe/Athens')).toMatchObject({ zone: 'Europe/Athens', label: 'Athens (Europe)' })
    expect(zoneCoords('Mars/Base')).toBeNull()
  })
})

describe('golden-hour-model.ts source: pure', () => {
  it('imports only ./sun, ./location or types, and does no I/O', () => {
    const src = readFileSync(join(process.cwd(), 'src/domains/challenges/domain/golden-hour-model.ts'), 'utf8')
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    const imports = [...code.matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s+['"]([^'"]+)['"]/gm)]
    for (const [, typeOnly, from] of imports) {
      expect(typeOnly !== undefined || from!.startsWith('./')).toBe(true)
    }
    for (const banned of [/from\s+['"](next|react|react-dom|@supabase|server-only)/, /\bfetch\b/, /\blocalStorage\b/, /\bsessionStorage\b/, /\bindexedDB\b/, /\bnavigator\b/, /\bdocument\b/, /\bconsole\b/]) {
      expect(code).not.toMatch(banned)
    }
  })
})

describe('sunView: zones more than 12 h from their longitude (Apia UTC+13, Kiritimati UTC+14)', () => {
  const view = (zone: string, iso: string) => sunView(resolve({ session: zone }), at(iso))
  const next = (zone: string, iso: string) => view(zone, iso).next as string

  it('Apia at 06:00 local on the 18th (2026-10-17T17:00Z): Golden hour now, until about 06:27', () => {
    const n = next('Pacific/Apia', '2026-10-17T17:00:00Z')
    const until = /^Golden hour now, until (\d\d:\d\d) · approx\.$/.exec(n)
    expect(n).toMatch(/^Golden hour now, until /)
    expect(gap(until![1]!, '06:27')).toBeLessThanOrEqual(2)
  })
  it('Kiritimati at 06:20 local on the 18th (2026-10-17T16:20Z), shortly after sunrise: Golden hour now', () => {
    expect(next('Pacific/Kiritimati', '2026-10-17T16:20:00Z')).toMatch(/^Golden hour now, until /)
  })
  // At 14:00 local the morning is over, so the next window is this evening's. A day-late solar day (the pre-fix result)
  // puts every window after "now" and names the morning blue hour instead.
  it('Apia at 14:00 local on the 18th: the next window is this evening, not the morning', () => {
    expect(next('Pacific/Apia', '2026-10-18T01:00:00Z')).toMatch(/^Golden hour 1[78]:\d\d–/)
  })
  it('Kiritimati at 14:00 local on the 18th: the next window is this evening, not the morning', () => {
    expect(next('Pacific/Kiritimati', '2026-10-18T00:00:00Z')).toMatch(/^Golden hour 1[78]:\d\d–/)
  })
  it('Apia rows for the 18th: blue hour 05:37-05:45 and golden hour 05:45-06:27 (UTC+13), within 3 min', () => {
    const morning = view('Pacific/Apia', '2026-10-17T17:00:00Z').rows.filter((r) => r.group === 'Morning')
    const [blue, golden] = [range(morning[0]!.value), range(morning[1]!.value)]
    expect(gap(blue[0], '05:37')).toBeLessThanOrEqual(3)
    expect(gap(blue[1], '05:45')).toBeLessThanOrEqual(3)
    expect(gap(golden[0], '05:45')).toBeLessThanOrEqual(3)
    expect(gap(golden[1], '06:27')).toBeLessThanOrEqual(3)
  })
  it('negative: Apia at local noon is not inside any window', () => {
    expect(next('Pacific/Apia', '2026-10-17T23:00:00Z')).not.toMatch(/ now, until /)
  })
})
