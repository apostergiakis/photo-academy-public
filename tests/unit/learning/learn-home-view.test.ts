import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { learnHomeModel, type Catalog } from '@/domains/learning'
import { LearnHomeView } from '@/domains/learning/ui/views'

// N1: the Learn home gear line renders the model's second link only when the model returns it (spec 4.4 §2, §9).
const empty = { profiles: [], courses: [], lessons: [], assignments: [], tips: [] } as unknown as Catalog
const render = (gear: Parameters<typeof learnHomeModel>[1]) =>
  renderToStaticMarkup(createElement(LearnHomeView, { model: learnHomeModel(empty, gear) })).replace(/&#x27;/g, "'")
const links = (html: string) => [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[2], m[1]])

describe('LearnHomeView gear line', () => {
  it('with gear set, links Change gear and Show all, both to /me', () => {
    const l = links(render({ status: 'set', slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' }))
    expect(l).toContainEqual(['Change gear', '/me'])
    expect(l).toContainEqual(['Show all', '/me'])
  })

  it('with no gear, says Showing all lessons. and has no Show all link', () => {
    const html = render({ status: 'none' })
    expect(html).toContain('Showing all lessons.')
    expect(links(html)).toContainEqual(['Pick your gear on Me', '/me'])
    expect(links(html).map(([name]) => name)).not.toContain('Show all')
  })

  it('on a gear error, has no Show all link', () => {
    expect(links(render({ status: 'error' })).map(([name]) => name)).not.toContain('Show all')
  })
})
