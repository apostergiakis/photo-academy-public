import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadReactionPrompts, parseReactionPrompts } from '@/domains/shots/server/reaction-prompts'

// E5 content contract. Implementer exports from src/domains/shots/server/reaction-prompts.ts:
//   parseReactionPrompts(raw: string, file: string): ReactionPrompt[]   raw = the whole Markdown text; frontmatter
//     `prompts:` is a list of { key, label }; throws Error whose message names `file`
//   loadReactionPrompts(file = <cwd>/content/reactions/prompts.md): Promise<ReactionPrompt[]>   rejects naming the file
//   reactionPrompts(): the default file, cached (used by the action and the reads)
// The DB check on reactions.prompt_key is ^[a-z0-9]+(-[a-z0-9]+)*$ and at most 50 characters (tests/db/reactions-rls.test.ts).
const DB_KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/

const entry = (i: number, over: { key?: string; label?: string | null } = {}) => {
  const key = over.key ?? `prompt-${i}`
  const lines = [`  - key: ${key}`]
  if (over.label !== null) lines.push(`    label: ${over.label ?? `Label ${i}`}`)
  return lines.join('\n')
}
const text = (entries: string[]) => `---\nprompts:\n${entries.join('\n')}\n---\n\nBody.\n`
const six = () => [1, 2, 3, 4, 5, 6].map((i) => entry(i))
const fileOf = (raw: string) => {
  const p = join(mkdtempSync(join(tmpdir(), 'reactions-')), 'prompts.md')
  writeFileSync(p, raw)
  return p
}

describe('the real content/reactions/prompts.md', () => {
  it('has 6 to 8 prompts, each with a non-empty label', async () => {
    const prompts = await loadReactionPrompts()
    expect(prompts.length).toBeGreaterThanOrEqual(6)
    expect(prompts.length).toBeLessThanOrEqual(8)
    for (const p of prompts) {
      expect(Object.keys(p).sort()).toEqual(['key', 'label'])
      expect(p.label.trim().length).toBeGreaterThan(0)
    }
  })

  it('every key passes the database prompt_key check (lower-case words with single dashes, at most 50 characters) and keys are unique', async () => {
    const keys = (await loadReactionPrompts()).map((p) => p.key)
    for (const k of keys) {
      expect(k).toMatch(DB_KEY)
      expect(k.length).toBeLessThanOrEqual(50)
    }
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('parseReactionPrompts', () => {
  it('returns { key, label } in file order', () => {
    const raw = text([entry(1, { key: 'zeta', label: 'Zeta' }), ...[2, 3, 4, 5, 6].map((i) => entry(i))])
    const out = parseReactionPrompts(raw, 'f.md')
    expect(out).toHaveLength(6)
    expect(out[0]).toEqual({ key: 'zeta', label: 'Zeta' })
    expect(out[1]).toEqual({ key: 'prompt-2', label: 'Label 2' })
  })

  it('accepts 8 prompts', () => {
    expect(parseReactionPrompts(text([1, 2, 3, 4, 5, 6, 7, 8].map((i) => entry(i))), 'f.md')).toHaveLength(8)
  })

  it.each([
    ['five prompts', text([1, 2, 3, 4, 5].map((i) => entry(i)))],
    ['nine prompts', text([1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => entry(i)))],
    ['a duplicate key', text([...six(), entry(7, { key: 'prompt-1' })])],
    ['a missing label', text([...six().slice(1), entry(1, { label: null })])],
    ['an empty label', text([...six().slice(1), entry(1, { label: "''" })])],
    ['an upper-case key', text([...six().slice(1), entry(1, { key: 'Bad-Key' })])],
    ['a key with a space', text([...six().slice(1), entry(1, { key: "'bad key'" })])],
    ['a key with a double dash', text([...six().slice(1), entry(1, { key: 'bad--key' })])],
    ['a key over 50 characters', text([...six().slice(1), entry(1, { key: 'a'.repeat(51) })])],
    ['no prompts list', '---\ntitle: x\n---\n'],
    ['a prompts value that is not a list', '---\nprompts: nope\n---\n'],
  ])('rejects %s, naming the file', (_name, raw) => {
    expect(() => parseReactionPrompts(raw, 'content/reactions/prompts.md')).toThrow(/content[\\/]reactions[\\/]prompts\.md/)
  })
})

describe('loadReactionPrompts with a fixture file', () => {
  it('loads a valid file', async () => {
    expect(await loadReactionPrompts(fileOf(text(six())))).toHaveLength(6)
  })

  it('rejects a duplicate key, naming the file', async () => {
    const f = fileOf(text([...six(), entry(7, { key: 'prompt-2' })]))
    await expect(loadReactionPrompts(f)).rejects.toThrow(f)
  })

  it('rejects a missing label, naming the file', async () => {
    const f = fileOf(text([...six().slice(1), entry(1, { label: null })]))
    await expect(loadReactionPrompts(f)).rejects.toThrow(f)
  })

  it('rejects a file that does not exist, naming it', async () => {
    const f = join(tmpdir(), 'reactions-missing', 'prompts.md')
    await expect(loadReactionPrompts(f)).rejects.toThrow(f)
  })
})
