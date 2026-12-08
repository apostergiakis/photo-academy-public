import { expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Markdown } from '@/domains/learning'

type Props = Parameters<typeof Markdown>[0]

export const block = (src: string) => '```embed\n' + src + '\n```'
/** Renders a lesson body (embeds on) to static markup, as the server does before hydration. */
export const lesson = (source: string, figures: unknown[] = []) => renderToStaticMarkup(createElement(Markdown, { source, embeds: true, figures } as Props))
export const off = (source: string) => renderToStaticMarkup(createElement(Markdown, { source } as Props))

export const tags = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => m[0])
export const attr = (t: string, a: string) => new RegExp(`\\s${a}="([^"]*)"`).exec(t)?.[1]
export const isDisabled = (t: string) => /\sdisabled(=""|\s|\/?>)/.test(t)
export const isChecked = (t: string) => /\schecked(=""|\s|\/?>)/.test(t)
export const ranges = (html: string) => tags(html, 'input').filter((t) => attr(t, 'type') === 'range')
export const radios = (html: string) => tags(html, 'input').filter((t) => attr(t, 'type') === 'radio')
export const labels = (html: string) => [...html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)].map((m) => m[1] ?? '')
/** Inner HTML of the first aria-live="polite" element. */
export const live = (html: string) => {
  const open = /<(\w+)\b[^>]*aria-live="polite"[^>]*>/.exec(html)
  if (!open) return ''
  const rest = html.slice(open.index + open[0].length)
  return rest.slice(0, rest.indexOf(`</${open[1]}>`))
}
export const NOTHING = (html: string) => {
  expect(html).not.toContain('data-embed')
  expect(html).not.toContain('<pre')
  expect(html).not.toContain('<figure')
  expect(html).not.toContain('<svg')
}
export const CLEAN = (html: string) => {
  expect(html).toContain('data-embed=')
  expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b/)
  expect(html).not.toMatch(/\bstyle=/)
  expect(html).not.toMatch(/rgb\(|hsl\(/i)
  expect(html).not.toContain('<script')
  expect(html).not.toMatch(/\son[a-z]+=/i)
  expect(html).not.toContain('dangerouslySetInnerHTML')
}
