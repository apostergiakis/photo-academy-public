import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// S7 `/offline` (spec §2, §3, §9; contract ruling 2 and 6). The repo has no DOM or React test setup (vitest env is
// node, no testing-library), so the page is pinned by source scan: the pure pieces (offlineLead, shootPlan, saveQueued)
// are in spin-model-queued.test.ts; rendering, hydration, the region/heading hooks and the service worker are
// verifier-manual (spec §9 "Manual verifier checks").
const root = process.cwd()
const OFFLINE_DIR = join(root, 'src/app/offline')
const PAGE = join(OFFLINE_DIR, 'page.tsx')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const specifiers = (src: string) => [...src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!)
const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name)) : /\.(tsx?|ts)$/.test(e.name) ? [join(dir, e.name)] : []))
const offlineSrc = () => filesUnder(OFFLINE_DIR).map((f) => strip(readFileSync(f, 'utf8'))).join('\n')

describe('/offline page reads no session (characterisation: passes today, guards the change)', () => {
  const FORBIDDEN = [/identity/, /supabase/, /^next\/headers$/, /^next\/link$/, /server-only/]
  it('no file under src/app/offline imports identity, supabase, next/headers, next/link or server-only', () => {
    for (const f of filesUnder(OFFLINE_DIR)) {
      const bad = specifiers(strip(readFileSync(f, 'utf8'))).filter((s) => FORBIDDEN.some((re) => re.test(s)))
      expect(bad, f).toEqual([])
    }
  })

  it('never calls cookies(), headers() or getUser()', () => {
    expect(offlineSrc()).not.toMatch(/\bcookies\s*\(|\bheaders\s*\(|getUser\s*\(|getSession\s*\(/)
  })

  it('keeps the 4.6 message: h1, lead and a plain Try again anchor', () => {
    const src = readFileSync(PAGE, 'utf8')
    expect(src).toContain("You&apos;re offline")
    expect(src).toContain('This page needs a connection. Check your signal, then try again.')
    expect(src).toMatch(/<a href=""[^>]*>\s*Try again\s*<\/a>/)
  })
})

describe('/offline page hosts the spinner (red: nothing of it exists yet)', () => {
  it('has an h2 "Spin a <em>challenge</em>" in a section labelled by it', () => {
    const src = offlineSrc() + '\n' + (existsSync(join(root, 'src/domains/challenges/ui')) ? filesUnder(join(root, 'src/domains/challenges/ui')).filter((f) => /Offline/i.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n') : '')
    expect(src).toMatch(/<section[^>]*aria-labelledby/)
    expect(src).toMatch(/<h2[^>]*>\s*Spin a\s*<em[^>]*>challenge<\/em>/)
  })

  it('renders SpinView in offline mode (a prop), built-in decks only, from the public challenges entry', () => {
    const src = offlineSrc()
    expect(src).toMatch(/SpinView/)
    expect(src).toMatch(/offline/i)
    expect(src).toMatch(/decksForDevice\s*\(/)
    expect(src).not.toMatch(/recentSpins|activeSpin|spinDetail/) // no Recent spins, no active spin card offline
  })
})
