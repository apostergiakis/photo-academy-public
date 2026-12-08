import type { Figure } from './content'
import { embedImages } from './embeds'

type BodyImage = { alt: string; src: string; alone: boolean }

/** The only image paths a lesson may use: one folder per course, no subfolders, webp or svg. */
export const FIGURE_SRC = /^\/lessons\/[a-z0-9-]+\/[a-z0-9-]+\.(webp|svg)$/

const INLINE = /!\[([^\]]*)\]\(\s*<?([^\s)>]*)>?[^)]*\)/g
const REFERENCE = /!\[([^\]]*)\]\[([^\]]*)\]/g
const DEFINITION = /^[ \t]{0,3}\[([^\]]+)\]:[ \t]*<?(\S+?)>?(?:[ \t].*)?$/

/** Blanks fenced and inline code so an example image in a code sample is not read as an image. */
function withoutCode(body: string): string[] {
  let fence: string | null = null
  return body.split('\n').map((line) => {
    const marker = /^\s*(```|~~~)/.exec(line)?.[1]
    if (fence) {
      if (marker === fence) fence = null
      return ''
    }
    if (marker) {
      fence = marker
      return ''
    }
    return line.replace(/`[^`]*`/g, ' ')
  })
}

/** Every image in a Markdown body (inline and reference style), with whether it sits alone in its paragraph. */
function bodyImages(body: string): BodyImage[] {
  const lines = withoutCode(body)
  const defs = new Map<string, string>()
  for (const line of lines) {
    const m = DEFINITION.exec(line)
    if (m?.[1] && m[2]) defs.set(m[1].toLowerCase(), m[2])
  }
  const blank = (i: number) => (lines[i] ?? '').trim() === ''
  return lines.flatMap((line, i) => {
    const found = [
      ...[...line.matchAll(INLINE)].map((m) => ({ text: m[0], alt: m[1] ?? '', src: m[2] ?? '' })),
      ...[...line.matchAll(REFERENCE)].map((m) => ({ text: m[0], alt: m[1] ?? '', src: defs.get((m[2] || m[1] || '').toLowerCase()) ?? '' })),
    ]
    const alone = blank(i - 1) && blank(i + 1)
    return found.map((f) => ({ alt: f.alt, src: f.src, alone: alone && line.trim() === f.text }))
  })
}

/** Problems with the images in one lesson body and its `figures` entries; each names the file. */
export function lessonFigureProblems(lesson: { file: string; course: string; body: string; figures?: Figure[] }): string[] {
  const out: string[] = []
  const figures = lesson.figures ?? []
  const allowed = (src: string) => src.startsWith(`/lessons/${lesson.course}/`) && FIGURE_SRC.test(src)
  const declared = new Set<string>()
  for (const f of figures) {
    if (declared.has(f.src)) out.push(`${lesson.file}: duplicate figures entry "${f.src}"`)
    declared.add(f.src)
  }
  const used = new Set<string>(embedImages(lesson.body))
  for (const img of bodyImages(lesson.body)) {
    used.add(img.src)
    if (img.alt.trim() === '') out.push(`${lesson.file}: image "${img.src}" has no alt text`)
    if (!allowed(img.src)) out.push(`${lesson.file}: image "${img.src}" must be /lessons/${lesson.course}/<name>.webp or .svg`)
    else if (!declared.has(img.src)) out.push(`${lesson.file}: image "${img.src}" has no figures entry`)
    if (!img.alone) out.push(`${lesson.file}: image "${img.src}" must sit on its own line, between blank lines`)
  }
  for (const f of figures) {
    if (!used.has(f.src)) out.push(`${lesson.file}: figures entry "${f.src}" is not used in the body`)
  }
  return out
}

/** Assignments and gear tips take no images (lessons only for now); one problem per image found. */
export function bodyImageProblems(file: string, body = ''): string[] {
  return bodyImages(body).map((img) => `${file}: images are only allowed in lessons ("${img.src}")`)
}
