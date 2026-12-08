import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ZONE_NAME_MAX, ZONE_NAME_PATTERN } from '../src/domains/identity/domain/zones'

// Builds src/domains/identity/data/zones.generated.json from the vendored tzdb files (vendor/tzdb).
// Run: tsx scripts/generate-zones.ts. A unit test fails when the committed JSON drifts from the vendored data.

export type ZoneRow = { zone: string; lat: number; lon: number; label: string }
export type ZoneList = { version: string; zones: ZoneRow[]; aliases: Record<string, string> }

const COORDS = /^([+-])(\d{2})(\d{2})(\d{2})?([+-])(\d{3})(\d{2})(\d{2})?$/
const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const dp4 = (n: number) => Math.round(n * 1e4) / 1e4

function parseCoords(iso: string): { lat: number; lon: number } {
  const m = COORDS.exec(iso)
  if (!m) throw new Error(`bad ISO 6709 coordinates: ${iso}`)
  const part = (sign: string, d: string, min: string, sec?: string) =>
    (sign === '-' ? -1 : 1) * (Number(d) + Number(min) / 60 + Number(sec ?? 0) / 3600)
  return { lat: dp4(part(m[1]!, m[2]!, m[3]!, m[4])), lon: dp4(part(m[5]!, m[6]!, m[7]!, m[8])) }
}

function label(zone: string): string {
  const parts = zone.split('/')
  const city = parts.pop()!.replaceAll('_', ' ')
  return `${city} (${parts.join('/')})`
}

/** Parses tzdb zone1970.tab and backward into the zone list and the legacy-name alias map. */
export function buildZoneList(zone1970Tab: string, backward: string, version: string): ZoneList {
  const zones: ZoneRow[] = zone1970Tab
    .split('\n')
    .filter((l) => l.trim() !== '' && !l.startsWith('#'))
    .map((l) => {
      const [, coords, zone] = l.split('\t')
      if (!coords || !zone) throw new Error(`bad zone1970.tab line: ${l}`)
      return { zone, ...parseCoords(coords), label: label(zone) }
    })
    .sort((a, b) => byCode(a.zone, b.zone))
  const listed = new Set(zones.map((z) => z.zone))

  const links = new Map<string, string>()
  for (const line of backward.split('\n')) {
    const [kind, target, name] = line.replace(/#.*/, '').trim().split(/\s+/)
    if (kind === 'Link' && target && name) links.set(name, target)
  }
  const aliases: Record<string, string> = {}
  for (const name of [...links.keys()].sort(byCode)) {
    let target = links.get(name)!
    for (let hops = 0; !listed.has(target) && links.has(target) && hops < 10; hops++) target = links.get(target)!
    // A name the DB CHECK and resolveZone reject can never resolve, so it would only bloat the JSON.
    const reachable = name.length <= ZONE_NAME_MAX && ZONE_NAME_PATTERN.test(name)
    if (reachable && listed.has(target) && !listed.has(name)) aliases[name] = target
  }
  return { version, zones, aliases }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url))
  const read = (f: string) => readFileSync(root(`vendor/tzdb/${f}`), 'utf8')
  const list = buildZoneList(read('zone1970.tab'), read('backward'), read('VERSION').trim())
  writeFileSync(root('src/domains/identity/data/zones.generated.json'), JSON.stringify(list, null, 2) + '\n')
  console.log(`zones: ${list.zones.length} zones, ${Object.keys(list.aliases).length} aliases (tzdata ${list.version})`)
}
