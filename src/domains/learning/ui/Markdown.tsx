import ReactMarkdown from 'react-markdown'
import type { Parent, Root } from 'mdast'
import remarkGfm from 'remark-gfm'
import { parseEmbed } from '../domain/embeds'
import { FIGURE_SRC } from '../domain/figures'
import type { Figure } from '../domain/content'
import { EmbedView } from './embeds'
import { LessonFigure } from './LessonFigure'

// An embed is a top-level block only; the content check rejects nested ones, and this keeps them from rendering regardless.
function dropNestedEmbeds() {
  return (tree: Root) => {
    const walk = (node: Parent) => {
      node.children = node.children.filter((c) => !(c.type === 'code' && c.lang === 'embed'))
      node.children.forEach((c) => 'children' in c && walk(c))
    }
    tree.children.forEach((c) => 'children' in c && walk(c))
  }
}

/**
 * Renders repo Markdown as React elements; no rehype-raw, so raw HTML is not parsed into elements, and the default urlTransform drops unsafe URLs.
 * A fenced `embed` block renders its registered component only when `embeds` is on (lessons) and it parses; otherwise nothing. Other code blocks are unchanged.
 * An image renders only as a lone-paragraph figure whose src is an allowed lesson path with a `figures` entry and alt text; any other image renders nothing.
 */
export function Markdown({ source, figures = [], embeds = false }: { source: string; figures?: Figure[]; embeds?: boolean }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, dropNestedEmbeds]}
      components={{
        img: () => null,
        pre({ node, children }) {
          const code = node?.children[0]
          if (code?.type === 'element' && code.tagName === 'code') {
            const { className } = code.properties
            if (Array.isArray(className) && className.includes('language-embed')) {
              const embed = embeds ? parseEmbed(code.children.map((c) => (c.type === 'text' ? c.value : '')).join('')) : null
              return embed?.ok ? <EmbedView embed={embed} figures={figures} /> : null
            }
          }
          return <pre>{children}</pre>
        },
        p({ node, children }) {
          const kids = node?.children ?? []
          const isImg = (k: (typeof kids)[number]) => k.type === 'element' && k.tagName === 'img'
          const first = kids[0]
          if (kids.length === 1 && first && isImg(first) && first.type === 'element') {
            const { src, alt } = first.properties
            const figure = typeof src === 'string' && FIGURE_SRC.test(src) ? figures.find((f) => f.src === src) : undefined
            return figure && typeof alt === 'string' && alt.trim() !== '' ? <LessonFigure figure={figure} alt={alt} /> : null
          }
          // Only images (and the whitespace between them) were in this paragraph: they are dropped, so drop the <p> too.
          if (kids.every((k) => isImg(k) || (k.type === 'text' && k.value.trim() === ''))) return null
          return <p>{children}</p>
        },
      }}
    >
      {source}
    </ReactMarkdown>
  )
}
