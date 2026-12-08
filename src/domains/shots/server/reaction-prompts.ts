import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import matter from 'gray-matter'
import { z } from 'zod'
import type { ReactionPrompt } from '../domain/reactions'

// The key is also the DB `prompt_key`, which checks the same pattern and length.
const prompt = z.strictObject({ key: z.string().max(50).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/), label: z.string().trim().min(1) })
const schema = z
  .object({ prompts: z.array(prompt).min(6).max(8) })
  .refine((v) => new Set(v.prompts.map((p) => p.key)).size === v.prompts.length, { message: 'duplicate prompt key' })

const DEFAULT_FILE = () => join(process.cwd(), 'content/reactions/prompts.md')

/** Parses the prompts file text (frontmatter `prompts: [{ key, label }]`); throws naming `file`. */
export function parseReactionPrompts(raw: string, file: string): ReactionPrompt[] {
  const parsed = schema.safeParse(matter(raw).data)
  if (!parsed.success) throw new Error(`Invalid reaction prompts ${file}: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`)
  return parsed.data.prompts
}

/** Reads and parses one prompts file (default content/reactions/prompts.md); rejects naming the file. */
export async function loadReactionPrompts(file = DEFAULT_FILE()): Promise<ReactionPrompt[]> {
  let raw: string
  try {
    raw = await readFile(file, 'utf8')
  } catch (cause) {
    throw new Error(`Invalid reaction prompts ${file}: unreadable`, { cause })
  }
  return parseReactionPrompts(raw, file)
}

let cached: Promise<ReactionPrompt[]> | undefined
/** The default file, loaded once per process. */
export function reactionPrompts(): Promise<ReactionPrompt[]> {
  cached ??= loadReactionPrompts().catch((e) => {
    cached = undefined // a failed load is retried, not remembered
    throw e
  })
  return cached
}
