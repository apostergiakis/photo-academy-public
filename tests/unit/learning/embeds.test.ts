import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validateCatalog } from '@/domains/learning'
import { EMBEDS, bodyEmbedProblems, embedSources, lessonEmbedProblems, parseEmbed } from '@/domains/learning/domain/embeds'

describe('EMBEDS registry', () => {
  it('registers aperture-dof as a demo and aperture-openings as a diagram', () => {
    expect(EMBEDS['aperture-dof'].kind).toBe('demo')
    expect(EMBEDS['aperture-openings'].kind).toBe('diagram')
  })
})

describe('parseEmbed: valid embeds', () => {
  it('aperture-dof with no start is valid and start defaults to 5.6', () => {
    expect(parseEmbed('name: aperture-dof')).toEqual({ ok: true, name: 'aperture-dof', kind: 'demo', params: { start: 5.6 } })
  })
  it.each([3.5, 4, 5.6, 8, 11, 16, 22])('aperture-dof start %s is valid', (start) => {
    expect(parseEmbed(`name: aperture-dof\nstart: ${start}`)).toMatchObject({ ok: true, params: { start } })
  })
  it('aperture-openings with no other key is a valid diagram with no params', () => {
    expect(parseEmbed('name: aperture-openings')).toEqual({ ok: true, name: 'aperture-openings', kind: 'diagram', params: {} })
  })
  it('accepts surrounding whitespace and a trailing newline', () => {
    expect(parseEmbed('\nname: aperture-dof\nstart: 8\n\n')).toMatchObject({ ok: true, params: { start: 8 } })
  })
})

describe('parseEmbed: rejected embeds', () => {
  it.each([
    ['unknown name', 'name: nope'],
    ['unknown name that looks like a path', 'name: ../../etc/passwd'],
    ['name with a different case', 'name: Aperture-DOF'],
    ['name is not a string', 'name: 5'],
    ['name is a list', 'name: [aperture-dof]'],
    ['missing name', 'start: 8'],
    ['empty source', ''],
    ['start not a stop (6.3)', 'name: aperture-dof\nstart: 6.3'],
    ['start a string ("5.6")', 'name: aperture-dof\nstart: "5.6"'],
    ['start a stop of another lens (2.8)', 'name: aperture-dof\nstart: 2.8'],
    ['start out of range (0)', 'name: aperture-dof\nstart: 0'],
    ['start negative', 'name: aperture-dof\nstart: -8'],
    ['start huge', 'name: aperture-dof\nstart: 1e9'],
    ['start NaN', 'name: aperture-dof\nstart: .nan'],
    ['start null', 'name: aperture-dof\nstart: null'],
    ['start a list', 'name: aperture-dof\nstart: [8]'],
    ['start carrying markup', 'name: aperture-dof\nstart: "<b>x</b>"'],
    ['start carrying a script', 'name: aperture-dof\nstart: "<script>alert(1)</script>"'],
    ['start carrying a URL', 'name: aperture-dof\nstart: https://x'],
    ['start carrying a javascript: URL', 'name: aperture-dof\nstart: "javascript:alert(1)"'],
    ['start carrying an SVG attribute break', 'name: aperture-dof\nstart: "8\\" onload=\\"x"'],
    ['extra key on aperture-dof', 'name: aperture-dof\ncaption: x'],
    ['extra key next to a valid start', 'name: aperture-dof\nstart: 8\nstyle: color:red'],
    ['forged __proto__ key', 'name: aperture-dof\n__proto__: {start: 8}'],
    ['any key on aperture-openings', 'name: aperture-openings\nstart: 8'],
    ['a markup-valued key on aperture-openings', 'name: aperture-openings\ncaption: "<b>x</b>"'],
    ['a URL-valued key on aperture-openings', 'name: aperture-openings\nhref: https://x'],
    ['YAML that does not parse', 'name: [unclosed'],
    ['YAML with a tab-indented mess', 'name: aperture-dof\n\tstart: 8\n  : :'],
    ['YAML that is a list, not a mapping', '- aperture-dof\n- 8'],
    ['YAML that is a bare scalar', 'aperture-dof'],
    ['YAML that is a number', '42'],
    ['YAML null', 'null'],
    ['duplicate name keys', 'name: aperture-dof\nname: aperture-openings'],
    ['js-yaml !!js/function tag', 'name: aperture-dof\nstart: !!js/function "function(){ return 8 }"'],
    ['js-yaml !!js/regexp tag', 'name: !!js/regexp /aperture-dof/'],
    ['js-yaml !!js/undefined tag', 'name: aperture-dof\nstart: !!js/undefined ""'],
    ['a binary tag', 'name: !!binary aGk='],
    ['a "---" document separator after the name', 'name: aperture-dof\n---\nstart: 8'],
    ['a "---" separator hiding a forbidden key on aperture-openings', 'name: aperture-openings\n---\nstart: 8\nhref: https://x'],
    ['a leading "---js" line', '---js\nname: aperture-dof'],
    ['a "---" line after a CRLF', 'name: aperture-dof\r\n---\r\nstart: 8'],
    ['prototype name constructor', 'name: constructor'],
    ['prototype name toString', 'name: toString'],
    ['prototype name hasOwnProperty', 'name: hasOwnProperty'],
    ['prototype name __proto__', 'name: __proto__'],
  ])('%s', (_label, source) => {
    const r = parseEmbed(source)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toEqual(expect.any(String))
  })

  it('never throws on hostile input', () => {
    for (const s of ['{', '&a [*a]', '? [', '!!js/function', 'a: &x\n  b: *x', '\u0000', 'name: "\\xZZ"', 'name: constructor', 'name: toString', 'name: hasOwnProperty', 'name: __proto__', 'name: aperture-dof\n---\nstart: 8']) {
      expect(() => parseEmbed(s)).not.toThrow()
    }
  })
  it('does not execute !!js/function content (no side effect on globalThis)', () => {
    const g = globalThis as Record<string, unknown>
    g.__embedPwned = false
    parseEmbed('name: aperture-dof\nstart: !!js/function "function(){ globalThis.__embedPwned = true }"')
    expect(g.__embedPwned).toBe(false)
    delete g.__embedPwned
  })
})

const embed = (src: string) => '```embed\n' + src + '\n```'

// Shapes a renderer drops: every list or quote marker the check must recognise, and a fence indented 4+ columns (or a tab) in a list item.
const NESTED_SHAPES: [string, string][] = [
  ['a "* " list item', '* ```embed\n  name: aperture-dof\n  ```'],
  ['a "+ " list item', '+ ```embed\n  name: aperture-dof\n  ```'],
  ['a "1. " ordered item', '1. ```embed\n   name: aperture-dof\n   ```'],
  ['a "1) " ordered item', '1) ```embed\n   name: aperture-dof\n   ```'],
  ['a blockquote with a ~~~ fence', '> ~~~embed\n> name: aperture-dof\n> ~~~'],
  ['a doubly nested blockquote', '>> ```embed\n>> name: aperture-dof\n>> ```'],
  ['an ordered item with a fence indented 4 spaces', '1. item\n\n    ```embed\n    name: aperture-dof\n    ```'],
  ['a bullet item with a fence indented 4 spaces', '- item\n\n    ```embed\n    name: aperture-dof\n    ```'],
  ['a bullet item with a tab-indented fence', '- item\n\n\t```embed\n\tname: aperture-dof\n\t```'],
]

describe('lessonEmbedProblems: lessons may hold registered embeds', () => {
  const file = 'courses/01-alpha/01-one.md'
  it('reports a "---" separator that would hide parameters from the schema', () => {
    const out = lessonEmbedProblems({ file, body: embed('name: aperture-openings\n---\nstart: 8\nhref: https://x') })
    expect(out).toHaveLength(1)
    expect(out[0]).toContain(file)
  })
  it.each(['constructor', 'toString', 'hasOwnProperty'])('reports the prototype name %s as an unknown embed', (n) => {
    expect(lessonEmbedProblems({ file, body: embed(`name: ${n}`) })).toHaveLength(1)
  })
  it.each([
    ['a blockquote', '> ```embed\n> name: aperture-dof\n> ```'],
    ['a list item', '- ```embed\n  name: aperture-dof\n  ```'],
    ['an indented continuation of a list item', '- item\n\n  ```embed\n  name: aperture-dof\n  ```'],
    ...NESTED_SHAPES,
  ])('reports an embed nested in %s as not at the top level', (_l, body) => {
    const out = lessonEmbedProblems({ file, body })
    expect(out).toHaveLength(1)
    expect(out[0]).toContain(file)
    expect(out[0]).toContain('top level')
  })
  it('reports nothing for a body with no embed', () => {
    expect(lessonEmbedProblems({ file, body: 'Just text.\n\n```ts\nconst a = 1\n```' })).toEqual([])
  })
  it('reports nothing for valid demo and diagram embeds among text', () => {
    const body = `Before.\n\n${embed('name: aperture-openings')}\n\nMiddle.\n\n${embed('name: aperture-dof\nstart: 3.5')}\n\nAfter.`
    expect(lessonEmbedProblems({ file, body })).toEqual([])
  })
  it('names the lesson file and the unknown name', () => {
    const out = lessonEmbedProblems({ file, body: embed('name: nope') })
    expect(out).toHaveLength(1)
    expect(out[0]).toContain(file)
    expect(out[0]).toContain('nope')
  })
  it('names the lesson file for a bad parameter', () => {
    const out = lessonEmbedProblems({ file, body: embed('name: aperture-dof\nstart: 6.3') })
    expect(out).toHaveLength(1)
    expect(out[0]).toContain(file)
  })
  it('reports one problem per bad embed, valid ones in the same body are not reported', () => {
    const body = [embed('name: aperture-dof'), embed('name: nope'), embed('name: aperture-openings\nstart: 8')].join('\n\n')
    expect(lessonEmbedProblems({ file, body })).toHaveLength(2)
  })
  it('reports an embed with YAML that does not parse', () => {
    expect(lessonEmbedProblems({ file, body: embed('name: [unclosed') }).join('\n')).toContain(file)
  })
  it('reports a !!js/function embed', () => {
    expect(lessonEmbedProblems({ file, body: embed('name: aperture-dof\nstart: !!js/function "function(){}"') })).toHaveLength(1)
  })
  it('does not read an embed example inside a longer fence of another language as an embed', () => {
    const body = '````md\n```embed\nname: nope\n```\n````'
    expect(lessonEmbedProblems({ file, body })).toEqual([])
  })
})

describe('bodyEmbedProblems: assignments and gear tips take no embeds', () => {
  const file = 'courses/01-alpha/assignments/drill.md'
  it('reports nothing for ordinary code', () => {
    expect(bodyEmbedProblems(file, '```ts\nconst a = 1\n```')).toEqual([])
    expect(bodyEmbedProblems(file)).toEqual([])
  })
  it('reports a valid embed, naming the file', () => {
    const out = bodyEmbedProblems(file, embed('name: aperture-dof'))
    expect(out).toHaveLength(1)
    expect(out[0]).toContain(file)
  })
  it.each([
    ['a blockquote', '> ```embed\n> name: aperture-dof\n> ```'],
    ['a list item', '- ```embed\n  name: aperture-dof\n  ```'],
    ['an indented continuation of a list item', '- item\n\n  ```embed\n  name: aperture-dof\n  ```'],
    ...NESTED_SHAPES,
  ])('reports an embed nested in %s, naming the file', (_l, body) => {
    const out = bodyEmbedProblems(file, body)
    expect(out).toHaveLength(1)
    expect(out[0]).toContain(file)
  })
  it('reports one problem per embed block', () => {
    expect(bodyEmbedProblems(file, `${embed('name: aperture-dof')}\n\n${embed('name: aperture-openings')}`)).toHaveLength(2)
  })
})

describe('embedSources: fence variants', () => {
  it('finds a ~~~embed block', () => {
    expect(embedSources('~~~embed\nname: aperture-dof\n~~~')).toEqual(['name: aperture-dof'])
  })
  it('runs an unclosed ```embed block to the end of the body and finds it', () => {
    expect(embedSources('Text.\n\n```embed\nname: aperture-dof\nstart: 8')).toEqual(['name: aperture-dof\nstart: 8'])
  })
  it('finds a fence indented by 3 spaces', () => {
    expect(embedSources('   ```embed\nname: aperture-dof\n   ```')).toEqual(['name: aperture-dof'])
  })
  it('does not treat a 4-space indented fence as a fence', () => {
    expect(embedSources('    ```embed\n    name: aperture-dof\n    ```')).toEqual([])
  })
  it('keeps a ``` block open when a ~~~ line appears, so the embed is never closed by it', () => {
    expect(embedSources('```embed\nname: aperture-dof\n~~~\nstart: 8\n```')).toEqual(['name: aperture-dof\n~~~\nstart: 8'])
  })
  it('needs an equal-or-longer close for a longer opening fence', () => {
    expect(embedSources('````embed\nname: aperture-dof\n```\nstart: 8\n````')).toEqual(['name: aperture-dof\n```\nstart: 8'])
  })
  it('does not read ```embedded as an embed', () => {
    expect(embedSources('```embedded\nname: aperture-dof\n```')).toEqual([])
  })
})

describe('validateCatalog: embeds', () => {
  const les = (over: Record<string, unknown> = {}) => ({ slug: 'alpha/one', course: 'alpha', file: 'courses/01-alpha/01-one.md', title: 'one', device: 'any', order: 1, assignments: ['drill'], body: 'Body.', ...over })
  const asg = (over: Record<string, unknown> = {}) => ({
    slug: 'alpha/drill', course: 'alpha', file: 'courses/01-alpha/assignments/drill.md', title: 'd', kind: 'drill', covers: ['alpha/one'], device: 'any',
    shots_required: 3, objective: 'o', constraint: 'c', brief: 'b', body: 'Body.', self_check: ['a?', 'b?', 'c?'], ...over,
  })
  const tip = (body = 'Body.') => ({ file: 'gear/nikon-z30/tips/alpha/one.md', profile: 'nikon-z30', lesson: 'alpha/one', title: 't', body })
  const cat = (o: { lesson?: string; assignment?: string; tip?: string } = {}) =>
    ({
      courses: [{ slug: 'alpha', file: 'courses/01-alpha/course.md', title: 'Alpha', order: 1, summary: 's' }],
      lessons: [les(o.lesson ? { body: o.lesson } : {})],
      assignments: [asg(o.assignment ? { body: o.assignment } : {})],
      tips: [tip(o.tip)],
      profiles: ['nikon-z30', 'phone'],
    }) as unknown as Parameters<typeof validateCatalog>[0]
  const errors = (c: Parameters<typeof validateCatalog>[0]) => validateCatalog(c).join('\n')

  it('accepts valid embeds in a lesson', () => {
    expect(validateCatalog(cat({ lesson: `${embed('name: aperture-openings')}\n\n${embed('name: aperture-dof\nstart: 8')}` }))).toEqual([])
  })
  it('fails an unknown embed name in a lesson, naming the lesson file', () => {
    expect(errors(cat({ lesson: embed('name: nope') }))).toContain('courses/01-alpha/01-one.md')
  })
  it('fails a bad embed parameter in a lesson, naming the lesson file', () => {
    expect(errors(cat({ lesson: embed('name: aperture-dof\nstart: 6.3') }))).toContain('courses/01-alpha/01-one.md')
  })
  it('fails an embed in an assignment, naming the assignment file', () => {
    expect(errors(cat({ assignment: embed('name: aperture-dof') }))).toContain('courses/01-alpha/assignments/drill.md')
  })
  it('fails an unclosed embed fence in an assignment, naming the assignment file', () => {
    expect(errors(cat({ assignment: 'Text.\n\n```embed\nname: aperture-dof' }))).toContain('courses/01-alpha/assignments/drill.md')
  })
  it('fails an embed nested in a blockquote in a lesson, saying it must sit at the top level', () => {
    const out = errors(cat({ lesson: '> ```embed\n> name: aperture-dof\n> ```' }))
    expect(out).toContain('courses/01-alpha/01-one.md')
    expect(out).toContain('top level')
  })
  it('fails an embed in a gear tip, naming the tip file', () => {
    expect(errors(cat({ tip: embed('name: aperture-openings') }))).toContain('gear/nikon-z30/tips/alpha/one.md')
  })
})

describe('the aperture lesson content (retrofit)', () => {
  const body = readFileSync(join(process.cwd(), 'content/courses/04-exposure-camera/02-aperture-and-dof.md'), 'utf8')
  it('holds an aperture-dof demo and an aperture-openings diagram', () => {
    expect(body).toMatch(/^```embed\s*\n\s*name:\s*aperture-dof\b/m)
    expect(body).toMatch(/^```embed\s*\n\s*name:\s*aperture-openings\b/m)
  })
})
