import 'server-only'
import { readdir, readFile } from 'node:fs/promises'
import { basename, join, relative, sep } from 'node:path'
import { cache } from 'react'
import matter from 'gray-matter'
import { validateCatalog, type Catalog } from '../domain/catalog'
import { parseAssignment, parseCourse, parseGearTip, parseLesson } from '../domain/content'

const refuseJs = () => {
  throw new Error('JavaScript frontmatter is not allowed')
}
// gray-matter evaluates `---js` frontmatter by default; both aliases are refused so content can never run code.
const options = { engines: { js: refuseJs, javascript: refuseJs } }

const stripOrder = (name: string) => name.replace(/^\d+-/, '')
const stem = (file: string) => stripOrder(basename(file, '.md'))

/** Markdown files under `dir` (relative to root). Symlinks are skipped so nothing outside the root is read. */
async function markdownFiles(root: string, dir: string): Promise<string[]> {
  let entries
  try {
    entries = await readdir(join(root, dir), { recursive: true, withFileTypes: true })
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return []
    throw e
  }
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => relative(root, join(e.parentPath, e.name)))
    .sort()
}

async function read<T>(root: string, file: string, parse: (data: unknown) => T): Promise<T & { file: string; body: string }> {
  try {
    const { data, content } = matter(await readFile(join(root, file), 'utf8'), options)
    return { ...parse(data), file, body: content.trim() }
  } catch (cause) {
    throw new Error(`Invalid content ${file}: ${cause instanceof Error ? cause.message : 'unreadable'}`, { cause })
  }
}

async function load(root: string): Promise<Catalog> {
  const catalog: Catalog = { courses: [], lessons: [], assignments: [], tips: [], profiles: [] }

  const courseFiles = await markdownFiles(root, 'courses')
  const gearFiles = await markdownFiles(root, 'gear')
  catalog.profiles = gearFiles.map((f) => f.split(sep)).filter((p) => p[2] === 'profile.md').map((p) => p[1] ?? '')

  for (const file of courseFiles) {
    const [, courseDir = '', ...rest] = file.split(sep)
    const course = stripOrder(courseDir)
    if (rest.length === 1 && rest[0] === 'course.md') {
      const { title, order, summary } = await read(root, file, parseCourse)
      catalog.courses.push({ title, order, summary, file, slug: course })
    } else if (rest.length === 1) {
      catalog.lessons.push({ ...(await read(root, file, parseLesson)), slug: `${course}/${stem(file)}`, course })
    } else if (rest[0] === 'assignments') {
      catalog.assignments.push({ ...(await read(root, file, parseAssignment)), slug: `${course}/${stem(file)}`, course })
    }
  }

  for (const file of gearFiles) {
    // gear/<profile>/profile.md names a profile; gear/<profile>/tips/<course>/<lesson>.md is a tip. A profile is
    // read from its path, not through identity's loader, which tsx cannot load from an arbitrary cwd (check script).
    const [, profile = '', dir, course = '', name = ''] = file.split(sep)
    if (dir !== 'tips' || !name) continue
    catalog.tips.push({ ...(await read(root, file, parseGearTip)), profile, lesson: `${stripOrder(course)}/${stem(name)}` })
  }

  const byOrder = (a: { order: number; slug: string }, b: { order: number; slug: string }) =>
    a.order - b.order || a.slug.localeCompare(b.slug)
  catalog.courses.sort(byOrder)
  catalog.lessons.sort(byOrder)

  const problems = validateCatalog(catalog)
  if (problems.length > 0) throw new Error(`Invalid content catalog:\n${problems.join('\n')}`)
  return catalog
}

// content/ only changes with a deploy, so production reads it once per server process instead of on every request
// (271 files, read one by one, on every (app) navigation). Dev keeps the per-request memo so content edits show up.
let processCatalog: Promise<Catalog> | undefined
const loadOnce = () => {
  processCatalog ??= load(join(process.cwd(), 'content')).catch((e: unknown) => {
    processCatalog = undefined // a failed read is retried on the next request, not cached
    throw e
  })
  return processCatalog
}
const loadDefault = process.env.NODE_ENV === 'production' ? loadOnce : cache(() => load(join(process.cwd(), 'content')))

/** Loads and validates courses, lessons, assignments and gear tips; rejects naming the file and slug. */
export function loadCatalog(root?: string): Promise<Catalog> {
  // Only the default root is memoised; an explicit root (tests, scripts) always reads fresh.
  return root === undefined ? loadDefault() : load(root)
}
