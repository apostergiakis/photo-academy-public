import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Red first: src/domains/identity/client.ts does not exist yet (S9, DL-0034). It is the client-safe public entry that a
// 'use client' component imports instead of the identity barrel, which re-exports server-only modules. It re-exports
// ONLY the pure zone functions from ./domain/zones. The domain/zones.ts half of these tests is characterisation: it
// passes today by design, and keeps passing only while zones.ts stays free of server, UI and framework imports.
const root = process.cwd()
const CLIENT = join(root, 'src/domains/identity/client.ts')
const ZONES = join(root, 'src/domains/identity/domain/zones.ts')
const code = (path: string) => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const specifiers = (src: string) => [...src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!)

const FORBIDDEN = [/(^|\/)server(\/|$)/, /(^|\/)ui(\/|$)/, /server-only/, /^next(\/|$)/, /supabase/, /^react(-dom)?(\/|$)/]

describe('identity client entry', () => {
  it('exists as src/domains/identity/client.ts', () => {
    expect(existsSync(CLIENT)).toBe(true)
  })

  it('exports exactly resolveZone, zoneCoords and zoneOptions at runtime (ZoneInfo is a type)', async () => {
    const client = await import('@/domains/identity/client')
    expect(Object.keys(client).sort()).toEqual(['resolveZone', 'zoneCoords', 'zoneOptions'])
  })

  it('re-exports the type ZoneInfo, and everything only from ./domain/zones', () => {
    const src = code(CLIENT)
    expect(src).toMatch(/\btype\s+ZoneInfo\b/)
    expect(specifiers(src)).toEqual(['./domain/zones'])
    expect(src).not.toMatch(/^\s*import\s/m)
  })

  it('imports nothing from server/, ui/, server-only, next, react or supabase', () => {
    const found = specifiers(code(CLIENT))
    for (const spec of found) for (const banned of FORBIDDEN) expect(spec).not.toMatch(banned)
  })

  it('works in a client bundle: the functions run without a server runtime and resolve a legacy name', async () => {
    const { resolveZone, zoneCoords, zoneOptions } = await import('@/domains/identity/client')
    expect(resolveZone('Asia/Calcutta')).toBe('Asia/Kolkata')
    expect(zoneCoords('Europe/Athens')).toMatchObject({ zone: 'Europe/Athens', label: 'Athens (Europe)' })
    expect(zoneOptions().length).toBeGreaterThan(100)
  })

  it('leaves the identity barrel untouched: index.ts does not re-export from ./client', () => {
    expect(code(join(root, 'src/domains/identity/index.ts'))).not.toMatch(/['"]\.\/client['"]/)
  })
})

describe('identity domain/zones.ts stays client-safe (characterisation)', () => {
  it('imports nothing from server/, ui/, server-only, next, react or supabase; only its own JSON data', () => {
    const found = specifiers(code(ZONES))
    expect(found).toEqual(['../data/zones.generated.json'])
    for (const spec of found) for (const banned of FORBIDDEN) expect(spec).not.toMatch(banned)
  })
})
