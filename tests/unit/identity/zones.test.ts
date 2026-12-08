import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildZoneList } from '../../../scripts/generate-zones'

// Contract (S8): scripts/generate-zones.ts exports buildZoneList(zone1970Tab, backward, version): ZoneList; the CLI part
// writes src/domains/identity/data/zones.generated.json. src/domains/identity/domain/zones.ts is pure and exported from
// @/domains/identity. Red first: the script, the JSON and the domain module do not exist.
// Direct domain import (like the builtin-decks test): the identity barrel pulls in server and UI modules.
const root = process.cwd()
const readVendored = (f: string) => readFileSync(join(root, 'vendor/tzdb', f), 'utf8')

const TAB = [
  '# comment line',
  '',
  'US\t+404251-0740023\tAmerica/New_York\tEastern (most areas)',
  'AD\t+4230+00131\tEurope/Andorra',
  '#IN\t+0000+00000\tAsia/Ignored',
  'IN,LK\t+2232+08822\tAsia/Kolkata\tIndia',
  'AR\t-3436-05827\tAmerica/Argentina/Buenos_Aires\tBuenos Aires (BA, CF)',
  '',
].join('\n')
const BACKWARD = [
  '# comment',
  'Link\tAsia/Kolkata\t\tAsia/Calcutta',
  'Link\tEurope/Chain1\t\tEurope/Chain2',
  'Link\tEurope/Andorra\t\tEurope/Chain1',
  'Link\tMars/Olympus\t\tMars/Alias',
  'Link\tAsia/Kolkata\t\tAsia/Spaced\t#= trailing comment',
  '',
].join('\n')

describe('buildZoneList: zone1970.tab parsing', () => {
  const list = buildZoneList(TAB, BACKWARD, 'test1')

  it('carries the version through', () => {
    expect(list.version).toBe('test1')
  })

  it('emits one row per data line, skipping comments and blank lines, sorted by zone', () => {
    expect(list.zones.map((z) => z.zone)).toEqual([
      'America/Argentina/Buenos_Aires',
      'America/New_York',
      'Asia/Kolkata',
      'Europe/Andorra',
    ])
  })

  it('reads ISO 6709 degrees and minutes, rounded to 4 decimals', () => {
    const kolkata = list.zones.find((z) => z.zone === 'Asia/Kolkata')
    expect(kolkata).toMatchObject({ lat: 22.5333, lon: 88.3667 })
    expect(list.zones.find((z) => z.zone === 'Europe/Andorra')).toMatchObject({ lat: 42.5, lon: 1.5167 })
  })

  it('reads negative coordinates', () => {
    expect(list.zones.find((z) => z.zone === 'America/Argentina/Buenos_Aires')).toMatchObject({ lat: -34.6, lon: -58.45 })
  })

  it('reads the degrees, minutes and seconds form, including a negative longitude', () => {
    expect(list.zones.find((z) => z.zone === 'America/New_York')).toMatchObject({ lat: 40.7142, lon: -74.0064 })
  })

  it('builds the label from the last segment (underscores to spaces) and the remaining prefix', () => {
    const label = (zone: string) => list.zones.find((z) => z.zone === zone)?.label
    expect(label('Asia/Kolkata')).toBe('Kolkata (Asia)')
    expect(label('America/New_York')).toBe('New York (America)')
    expect(label('America/Argentina/Buenos_Aires')).toBe('Buenos Aires (America/Argentina)')
  })

  it('emits exactly the contract fields per row', () => {
    for (const row of list.zones) expect(Object.keys(row).sort()).toEqual(['label', 'lat', 'lon', 'zone'])
  })
})

describe('buildZoneList: backward aliases', () => {
  const list = buildZoneList(TAB, BACKWARD, 'test1')

  it('maps a link name to its target zone', () => {
    expect(list.aliases['Asia/Calcutta']).toBe('Asia/Kolkata')
  })

  it('follows a chain when the target is itself an alias, whatever the line order', () => {
    expect(list.aliases['Europe/Chain1']).toBe('Europe/Andorra')
    expect(list.aliases['Europe/Chain2']).toBe('Europe/Andorra')
  })

  it('drops an alias whose target is not a listed zone', () => {
    expect(list.aliases).not.toHaveProperty('Mars/Alias')
  })

  it('ignores trailing comments on Link lines', () => {
    expect(list.aliases['Asia/Spaced']).toBe('Asia/Kolkata')
  })

  it('keeps alias keys sorted', () => {
    const keys = Object.keys(list.aliases)
    expect(keys).toEqual([...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
  })

  it('never lists a zone as its own alias', () => {
    for (const z of list.zones) expect(list.aliases).not.toHaveProperty(z.zone)
  })
})

describe('buildZoneList: unreachable aliases', () => {
  const list = buildZoneList(
    TAB,
    ['Link\tEurope/Andorra\t\tGB', 'Link\tEurope/Andorra\t\tEurope/Belfast', 'Link\tAsia/Kolkata\t\tCET', 'Link\tAsia/Kolkata\t\tAsia/' + 'x'.repeat(70)].join('\n'),
    'test1',
  )

  it('drops an alias name the zone name pattern rejects (GB can never resolve) and keeps Europe/Belfast', () => {
    expect(list.aliases).not.toHaveProperty('GB')
    expect(list.aliases).not.toHaveProperty('CET')
    expect(list.aliases['Europe/Belfast']).toBe('Europe/Andorra')
  })

  it('drops an alias name longer than 64 characters', () => {
    expect(Object.keys(list.aliases)).toEqual(['Europe/Belfast'])
  })
})

describe('zones.generated.json drift', () => {
  it('equals what buildZoneList produces from the vendored tzdb files (run tsx scripts/generate-zones.ts)', () => {
    const committed: unknown = JSON.parse(
      readFileSync(join(root, 'src/domains/identity/data/zones.generated.json'), 'utf8'),
    )
    const fresh = buildZoneList(readVendored('zone1970.tab'), readVendored('backward'), readVendored('VERSION').trim())
    expect(committed).toEqual(fresh)
  })
})

const { ZONE_NAME_PATTERN, ZONE_NAME_MAX, resolveZone, zoneCoords, zoneOptions } = await import(
  '../../../src/domains/identity/domain/zones'
)

describe('resolveZone', () => {
  it('returns a listed zone unchanged', () => {
    expect(resolveZone('Europe/Athens')).toBe('Europe/Athens')
  })

  it.each([
    ['Asia/Calcutta', 'Asia/Kolkata'],
    ['Europe/Kiev', 'Europe/Kyiv'],
  ])('resolves the legacy name %s to the canonical %s', (legacy, canonical) => {
    expect(resolveZone(legacy)).toBe(canonical)
  })

  it.each([
    ['UTC', 'UTC'],
    ['Etc/UTC', 'Etc/UTC'],
    ['an unlisted well-formed name', 'Mars/Olympus'],
    ['an empty string', ''],
    ['a wrong-case name', 'europe/athens'],
    ['a padded name', ' Europe/Athens'],
    ['an overlong name', 'Europe/' + 'x'.repeat(100)],
    ['__proto__', '__proto__'],
    ['constructor', 'constructor'],
    ['toString', 'toString'],
    ['hasOwnProperty', 'hasOwnProperty'],
  ])('returns null for %s', (_label, name) => {
    expect(resolveZone(name)).toBeNull()
  })

  it.each([null, undefined, 42, {}, [], ['Europe/Athens'], true, Symbol('x')])('returns null for the non-string %s', (v) => {
    expect(resolveZone(v)).toBeNull()
  })
})

describe('zoneCoords', () => {
  it('returns the coordinates of Athens', () => {
    const athens = zoneCoords('Europe/Athens')
    expect(athens?.zone).toBe('Europe/Athens')
    expect(athens?.lat).toBeCloseTo(37.97, 1)
    expect(athens?.lon).toBeCloseTo(23.72, 1)
    expect(athens?.label).toBe('Athens (Europe)')
  })

  it('resolves an alias and reports the canonical zone', () => {
    const kolkata = zoneCoords('Asia/Calcutta')
    expect(kolkata?.zone).toBe('Asia/Kolkata')
    expect(kolkata).toEqual(zoneCoords('Asia/Kolkata'))
  })

  it.each(['UTC', 'Etc/UTC', 'Mars/Olympus', '', null, undefined, 42, '__proto__'])(
    'returns null (the UI shows the picker) for %j',
    (v) => {
      expect(zoneCoords(v)).toBeNull()
    },
  )
})

describe('zoneOptions', () => {
  const options = zoneOptions()

  it('lists every zone once, between 250 and 400 entries', () => {
    expect(options.length).toBeGreaterThanOrEqual(250)
    expect(options.length).toBeLessThanOrEqual(400)
    expect(new Set(options.map((o) => o.zone)).size).toBe(options.length)
  })

  it('is sorted by label (en)', () => {
    const labels = options.map((o) => o.label)
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'en')))
  })

  it('offers only zones that resolve to themselves', () => {
    for (const o of options) expect(resolveZone(o.zone)).toBe(o.zone)
  })

  it('includes Athens and Kolkata', () => {
    expect(options).toContainEqual({ zone: 'Europe/Athens', label: 'Athens (Europe)' })
    expect(options).toContainEqual({ zone: 'Asia/Kolkata', label: 'Kolkata (Asia)' })
  })
})

describe('zone name pattern (layer shared with the database CHECK)', () => {
  it('has the pinned shape and cap', () => {
    expect(ZONE_NAME_PATTERN.source).toBe('^[A-Za-z_]+(\\/[A-Za-z0-9_+-]+){1,2}$')
    expect(ZONE_NAME_MAX).toBe(64)
  })

  it('accepts every listed zone and every alias key that resolves, within 64 characters', () => {
    for (const o of zoneOptions()) {
      expect(o.zone).toMatch(ZONE_NAME_PATTERN)
      expect(o.zone.length).toBeLessThanOrEqual(ZONE_NAME_MAX)
    }
    const committed = JSON.parse(
      readFileSync(join(root, 'src/domains/identity/data/zones.generated.json'), 'utf8'),
    ) as { aliases: Record<string, string> }
    for (const key of Object.keys(committed.aliases)) {
      expect(key, key).toMatch(ZONE_NAME_PATTERN)
      expect(key.length, key).toBeLessThanOrEqual(ZONE_NAME_MAX)
    }
  })
})

describe('identity public API', () => {
  it('exports zoneCoords and homeZone from the identity index', async () => {
    const api = await import('@/domains/identity')
    expect(api.zoneCoords).toBeTypeOf('function')
    expect(api.homeZone).toBeTypeOf('function')
  })
})
