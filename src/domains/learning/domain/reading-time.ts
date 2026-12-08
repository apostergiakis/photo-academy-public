import { embedSources, parseEmbed } from './embeds'

const WORDS_PER_MINUTE = 200
const MINUTES_PER_IMAGE = 0.2
const MINUTES_PER_EMBED = { diagram: 0.2, demo: 0.5 }

const EMBED_BLOCK = /^```embed[^\n]*\n[\s\S]*?^```[ \t]*$/gm
const IMAGE = /!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/g
const LINK = /\[([^\]]*)\]\([^)]*\)/g
const DEFINITION = /^[ \t]*\[[^\]]+\]:[ \t]*\S.*$/gm

/** Whole minutes to read a lesson body: words, plus time for each image and embed block; never below 1. */
export function readingMinutes(body: string): number {
  // A block that is not a registered embed counts as a demo; it fails the content check anyway.
  const embedMinutes = embedSources(body).reduce((sum, src) => {
    const r = parseEmbed(src)
    return sum + MINUTES_PER_EMBED[r.ok ? r.kind : 'demo']
  }, 0)
  const noEmbeds = body.replace(EMBED_BLOCK, ' ')
  const images = noEmbeds.match(IMAGE)?.length ?? 0
  const prose = noEmbeds.replace(IMAGE, ' ').replace(DEFINITION, ' ').replace(LINK, '$1')
  const words = prose.split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE + images * MINUTES_PER_IMAGE + embedMinutes))
}
