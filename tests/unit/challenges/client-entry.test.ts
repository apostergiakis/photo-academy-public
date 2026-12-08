import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Red first: src/domains/challenges/client.ts does not exist yet (S7, new DL-0051 amending DL-0034). It is the
// browser-only public entry that UploadSheet and the layout component import: it re-exports the spin queue and the
// deck cache (and clearOnSignOut). Everything it reaches must stay free of server/, ui/, next/*, server-only, react and
// supabase; idb-keyval and zod are allowed.
const root = process.cwd()
const SRC = join(root, 'src')
const CLIENT = join(SRC, 'domains/challenges/client.ts')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const specifiers = (src: string) => [...src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!)
const FORBIDDEN = [/(^|\/)server(\/|$)/, /(^|\/)ui(\/|$)/, /server-only/, /^next(\/|$)/, /supabase/, /^react(-dom)?(\/|$)/]

/** Every local file reachable from `entry` by relative or `@/` imports. */
function reach(entry: string, seen = new Set<string>()): Set<string> {
  if (seen.has(entry)) return seen
  seen.add(entry)
  for (const s of specifiers(strip(readFileSync(entry, 'utf8')))) {
    const base = s.startsWith('@/') ? join(SRC, s.slice(2)) : s.startsWith('.') ? resolve(dirname(entry), s) : null
    const file = base && [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(existsSync)
    if (file) reach(file, seen)
  }
  return seen
}

describe('challenges client entry', () => {
  it('exists as src/domains/challenges/client.ts', () => expect(existsSync(CLIENT)).toBe(true))

  it('re-exports the spin queue and the deck cache from ./client/*', () => {
    const src = strip(readFileSync(CLIENT, 'utf8'))
    expect(specifiers(src)).toEqual(expect.arrayContaining(['./client/spin-queue', './client/deck-cache']))
  })

  it('exports the queue and cache API at runtime', async () => {
    const api = await import('@/domains/challenges/client')
    for (const name of [
      'enqueueSpin', 'pendingSpins', 'syncSpins', 'idbSpinStore', 'SPIN_QUEUE_EVENT',
      'cacheOwnDecks', 'readOwnDecks', 'clearDecks', 'forgetOthers', 'rememberOwner', 'lastOwner', 'forgetOwner', 'idbDeckStore', 'clearOnSignOut',
    ]) expect(api, name).toHaveProperty(name)
  })

  it('imports nothing from server/, ui/, next, server-only, react or supabase, in any file it reaches', () => {
    for (const file of reach(CLIENT)) {
      const bad = specifiers(strip(readFileSync(file, 'utf8'))).filter((s) => FORBIDDEN.some((re) => re.test(s)))
      expect(bad, file.replace(root, '')).toEqual([])
    }
  })

  it('reaches only client/ and domain/ files of its own context (plus its own entry)', () => {
    for (const file of reach(CLIENT)) {
      expect(file.replace(SRC, ''), file).toMatch(/^\/domains\/challenges\/(client\.ts|client\/|domain\/)/)
    }
  })

  it('the barrel (index.ts) does not leak the browser-only modules to server code', () => {
    expect(strip(readFileSync(join(SRC, 'domains/challenges/index.ts'), 'utf8'))).not.toMatch(/\.\/client\//)
  })
})
