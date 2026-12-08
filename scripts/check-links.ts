// Fails when a relative Markdown link in docs/, content/, README.md or AGENTS.md points at a missing file.
// ponytail: #fragments are not checked against headings, and targets with parentheses or spaces are not parsed;
// add either when a broken link of that shape actually bites.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOTS = ['docs', 'content', 'README.md', 'AGENTS.md']

const markdownFiles = (p: string): string[] =>
  statSync(p).isDirectory() ? readdirSync(p).flatMap((n) => markdownFiles(join(p, n))) : p.endsWith('.md') ? [p] : []

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s // a stray % ("100%.md") is a literal file name, not an encoding
  }
}

/** Relative link targets in `text` (a Markdown file at `file`) whose file does not exist. */
export function brokenLinks(
  file: string,
  text: string,
  exists: (path: string) => boolean = existsSync,
  root = process.cwd(),
): string[] {
  const prose = text.replace(/^[ \t]*(`{3,}|~{3,})[\s\S]*?^[ \t]*\1/gm, '').replace(/`[^`\n]*`/g, '')
  const inline = [...prose.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)]
  const definitions = [...prose.matchAll(/^\s*\[(?!\^)[^\]]+\]:\s*<?([^\s>]+)>?/gm)]
  return [...inline, ...definitions]
    .map((m) => m[1] ?? '')
    .filter((target) => !/^([a-z][a-z0-9+.-]*:|#)/i.test(target)) // scheme (https:, mailto:) or same-page anchor
    .filter((target) => {
      const path = safeDecode(target.replace(/[#?].*/, ''))
      // A root-relative link is a repo path or, failing that, a site-root asset served from public/.
      return !(path.startsWith('/') ? exists(join(root, path)) || exists(join(root, 'public', path)) : exists(resolve(dirname(file), path)))
    })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const broken = ROOTS.filter((r) => existsSync(r))
    .flatMap(markdownFiles)
    .flatMap((f) => brokenLinks(resolve(f), readFileSync(f, 'utf8')).map((t) => `${f}: ${t}`))
  for (const line of broken) console.error(`broken link  ${line}`)
  console.log(`${broken.length} broken relative link(s)`)
  process.exit(broken.length ? 1 : 0)
}
