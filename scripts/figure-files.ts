import { readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import sharp from 'sharp'
import type { Lesson } from '../src/domains/learning/domain/catalog'

/** Filesystem half of the figure rules: each declared file exists with its declared size, and nothing under public/lessons is unreferenced. */
export async function checkFigureFiles(lessons: Pick<Lesson, 'file' | 'figures'>[], publicDir: string): Promise<string[]> {
  const out: string[] = []
  const referenced = new Set<string>()
  for (const lesson of lessons) {
    for (const f of lesson.figures ?? []) {
      referenced.add(f.src.slice(1))
      try {
        const { width, height } = await sharp(join(publicDir, f.src)).metadata()
        if (width !== f.width || height !== f.height) {
          out.push(`${lesson.file}: ${f.src} is ${width}x${height}, but figures says ${f.width}x${f.height}`)
        }
      } catch {
        out.push(`${lesson.file}: ${f.src} is missing or not a readable image under public/`)
      }
    }
  }
  const found = await readdir(join(publicDir, 'lessons'), { recursive: true, withFileTypes: true }).catch(() => [])
  for (const e of found) {
    if (!e.isFile()) continue
    const rel = relative(publicDir, join(e.parentPath, e.name)).split(sep).join('/')
    if (!referenced.has(rel)) out.push(`public/${rel}: no lesson references this file`)
  }
  return out
}
