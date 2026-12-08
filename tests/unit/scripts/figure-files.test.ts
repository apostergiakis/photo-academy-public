import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { beforeEach, describe, expect, it } from 'vitest'
import { checkFigureFiles } from '../../../scripts/figure-files'

type Lessons = Parameters<typeof checkFigureFiles>[0]

let publicDir: string
beforeEach(() => {
  publicDir = mkdtempSync(join(tmpdir(), 'figure-files-'))
})

async function webp(rel: string, width: number, height: number) {
  const file = join(publicDir, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, await sharp({ create: { width, height, channels: 3, background: '#888' } }).webp().toBuffer())
}
const lessonWith = (src: string, width: number, height: number, file = 'courses/01-alpha/01-first.md') =>
  ({ file, course: 'alpha', slug: 'alpha/first', figures: [{ src, caption: 'c', width, height }] }) as unknown as Lessons[number]

describe('checkFigureFiles', () => {
  it('reports nothing when the file exists with the declared width and height', async () => {
    await webp('lessons/alpha/rails.webp', 40, 30)
    expect(await checkFigureFiles([lessonWith('/lessons/alpha/rails.webp', 40, 30)], publicDir)).toEqual([])
  })
  it('reports nothing for lessons without figures and an empty public dir', async () => {
    expect(await checkFigureFiles([{ file: 'x.md', course: 'alpha', slug: 'alpha/x' } as unknown as Lessons[number]], publicDir)).toEqual([])
  })
  it('reports a missing file, naming the lesson file and the src', async () => {
    const out = (await checkFigureFiles([lessonWith('/lessons/alpha/rails.webp', 40, 30)], publicDir)).join('\n')
    expect(out).toContain('courses/01-alpha/01-first.md')
    expect(out).toContain('/lessons/alpha/rails.webp')
  })
  it('reports a width that does not match the real file', async () => {
    await webp('lessons/alpha/rails.webp', 40, 30)
    const out = await checkFigureFiles([lessonWith('/lessons/alpha/rails.webp', 41, 30)], publicDir)
    expect(out).toHaveLength(1)
    expect(out[0]).toContain('/lessons/alpha/rails.webp')
  })
  it('reports a height that does not match the real file', async () => {
    await webp('lessons/alpha/rails.webp', 40, 30)
    expect(await checkFigureFiles([lessonWith('/lessons/alpha/rails.webp', 40, 31)], publicDir)).toHaveLength(1)
  })
  it('reports a file under public/lessons that no lesson references', async () => {
    await webp('lessons/alpha/rails.webp', 40, 30)
    await webp('lessons/alpha/orphan.webp', 40, 30)
    const out = await checkFigureFiles([lessonWith('/lessons/alpha/rails.webp', 40, 30)], publicDir)
    expect(out).toHaveLength(1)
    expect(out[0]).toContain('lessons/alpha/orphan.webp')
  })
  it('reports an orphan in a course folder no lesson uses, and an orphan .svg', async () => {
    await webp('lessons/ghost/x.webp', 10, 10)
    writeFileSync(join(publicDir, 'lessons/ghost/d.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>')
    const out = (await checkFigureFiles([], publicDir)).join('\n')
    expect(out).toContain('lessons/ghost/x.webp')
    expect(out).toContain('lessons/ghost/d.svg')
  })
  it('does not report files outside public/lessons', async () => {
    mkdirSync(join(publicDir, 'icons'), { recursive: true })
    writeFileSync(join(publicDir, 'icons/a.png'), 'x')
    expect(await checkFigureFiles([], publicDir)).toEqual([])
  })
})
