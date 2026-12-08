import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadCatalog } from '@/domains/learning'
import { LINK_SLUG, MAX_LINK_SLUG_LENGTH } from '@/domains/shots/domain/limits'

// DL-0018, the L3 slug bug: the database CHECKs and the confirm Zod once agreed with each other (hand-typed bare
// stems) while both rejected the catalog's real `<course>/<stem>` slugs. These seam tests compare the three
// copies (catalog, shared constant, migrations) directly so the next drift fails here.

const fits = (s: string) => LINK_SLUG.test(s) && s.length <= MAX_LINK_SLUG_LENGTH

describe('catalog slugs against the shared link-slug rule', () => {
  it('every lesson slug, assignment slug and covers entry matches LINK_SLUG within the length cap', async () => {
    const c = await loadCatalog(join(process.cwd(), 'content'))
    expect(c.lessons.length).toBeGreaterThan(0)
    expect(c.assignments.length).toBeGreaterThan(0)
    const slugs = [...c.lessons.map((l) => l.slug), ...c.assignments.flatMap((a) => [a.slug, ...a.covers])]
    expect(slugs.filter((s) => !fits(s))).toEqual([])
  }, 30_000) // loads the whole catalog; slow under a loaded machine
})

// Rules are keyed by `table.column`; the latest migration defining one wins, so an earlier one (the L3 bare-stem
// pattern) is superseded. The cap is read from the same CHECK expression as the regex.
type Rule = { file: string; regex: string; cap: number }
const dir = join(process.cwd(), 'supabase/migrations')
const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => ({ f, text: readFileSync(join(dir, f), 'utf8') }))
const normal = (regex: string) => regex.replaceAll('\\/', '/')
const capIn = (expr: string, col: string) => Number(expr.match(new RegExp(`char_length\\(${col}\\)\\s*<=\\s*(\\d+)`))?.[1] ?? NaN)
const tableAt = (text: string, i: number) =>
  [...text.slice(0, i).matchAll(/(?:create|alter) table (?:if not exists )?public\.(\w+)/g)].at(-1)?.[1] ?? '?'

/** The `check ( ... )` expression that contains position `i`, by balanced parentheses. */
function checkAt(text: string, i: number): string {
  const open = text.lastIndexOf('check (', i) + 'check '.length
  let depth = 0
  for (let j = open; j < text.length; j++) {
    if (text[j] === '(') depth++
    else if (text[j] === ')' && --depth === 0) return text.slice(open, j + 1)
  }
  return ''
}

function columnRules() {
  const out = new Map<string, Rule>()
  for (const { f, text } of sql) {
    for (const m of text.matchAll(/\b(\w+_slug)\s*(?:~|operator\(pg_catalog\.~\))\s*'([^']*)'/g)) {
      const [, col = '', regex = ''] = m
      out.set(`${tableAt(text, m.index)}.${col}`, { file: f, regex: normal(regex), cap: capIn(checkAt(text, m.index), col) })
    }
  }
  return out
}

/** Every `*_slug` column any migration declares, as `table.column`. */
function slugColumns() {
  const out = new Set<string>()
  for (const { text } of sql) {
    for (const m of text.matchAll(/^\s*(?:add column (?:if not exists )?)?(\w+_slug)\s+text\b/gim)) {
      out.add(`${tableAt(text, m.index)}.${m[1] ?? ''}`)
    }
  }
  return out
}

function techniquesRule(): Rule | undefined {
  let found: Rule | undefined
  for (const { f, text } of sql) {
    const body = text.match(/function private\.valid_techniques[\s\S]*?\$\$;/)?.[0]
    if (!body) continue
    const regex = body.match(/operator\(pg_catalog\.~\)\s*'([^']*)'/)?.[1] ?? ''
    found = { file: f, regex: normal(regex), cap: capIn(body, 't') }
  }
  return found
}

describe('migrations against the shared link-slug rule', () => {
  const want = { regex: normal(LINK_SLUG.source), cap: MAX_LINK_SLUG_LENGTH }

  it('finds shot_links.assignment_slug (the scan is not vacuous)', () => {
    expect(columnRules().has('shot_links.assignment_slug')).toBe(true)
  })

  it('finds lesson_bookmarks.lesson_slug (N3: the drift checks below cover it)', () => {
    expect(columnRules().has('lesson_bookmarks.lesson_slug')).toBe(true)
  })

  it('every *_slug column a migration declares has a slug CHECK the scan can read', () => {
    const rules = columnRules()
    expect([...slugColumns()].filter((c) => !rules.has(c))).toEqual([])
  })

  it('every *_slug column CHECK equals LINK_SLUG and MAX_LINK_SLUG_LENGTH in its latest migration', () => {
    const drift = [...columnRules()].filter(([, r]) => r.regex !== want.regex || r.cap !== want.cap)
    expect(drift).toEqual([])
  })

  it('private.valid_techniques equals LINK_SLUG and MAX_LINK_SLUG_LENGTH in its latest migration', () => {
    const t = techniquesRule()
    expect(t).toBeDefined()
    expect({ regex: t?.regex, cap: t?.cap }).toEqual(want)
  })
})
