import 'server-only'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseDocument } from 'yaml'
import { buildLessonDeck, parseDeckFile, PROMPT_KEY, type Deck } from '../domain/decks'

/** Loads and validates content/decks/*.yml; rejects naming the file. Lessons are passed in to keep contexts decoupled. */
export async function loadBuiltinDecks(
  lessons: readonly { slug: string; title: string }[],
  root: string = join(process.cwd(), 'content'),
): Promise<Deck[]> {
  let entries
  try {
    entries = await readdir(join(root, 'decks'), { withFileTypes: true })
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return []
    throw e
  }
  const decks: Deck[] = []
  for (const entry of entries) {
    // Symlinks are skipped so nothing outside the root is read.
    if (entry.isSymbolicLink()) continue
    const file = `decks/${entry.name}`
    try {
      const slug = entry.name.slice(0, -'.yml'.length)
      if (!entry.isFile() || !entry.name.endsWith('.yml') || !PROMPT_KEY.test(slug)) {
        throw new Error('must be a .yml file named with lowercase words and hyphens')
      }
      // Core schema: no custom tags; toJS refuses every alias (maxAliasCount 0, no alias bombs); duplicate map keys are errors.
      const doc = parseDocument(await readFile(join(root, file), 'utf8'), { schema: 'core', uniqueKeys: true })
      const problem = doc.errors[0] ?? doc.warnings[0]
      if (problem) throw problem
      const parsed = parseDeckFile(doc.toJS({ maxAliasCount: 0 }))
      decks.push('source' in parsed ? buildLessonDeck(slug, parsed, lessons) : { slug, ...parsed })
    } catch (cause) {
      throw new Error(`Invalid deck ${file}: ${cause instanceof Error ? cause.message : 'unreadable'}`, { cause })
    }
  }
  return decks.sort((a, b) => a.slug.localeCompare(b.slug))
}
