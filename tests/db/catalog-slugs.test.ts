import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadCatalog } from '@/domains/learning'
import { MAX_TECHNIQUES_PER_LINK } from '@/domains/shots/domain/limits'
import { makeUser, type TestUser } from './helpers'
import { ownShot } from './shots-fixtures'

// DL-0018, the L3 slug bug: shot_links tests used hand-typed slugs while the catalog's real `<course>/<stem>` slugs
// were rejected. These insert real catalog slugs as the owner through the anon-key client; admin() is not used.

let a: TestUser
let capstone: { slug: string; covers: string[] }
let longestAssignment: string
let longestLesson: string

const longest = (xs: string[]) => xs.reduce((m, s) => (s.length > m.length ? s : m))

beforeAll(async () => {
  a = await makeUser()
  const c = await loadCatalog(join(process.cwd(), 'content'))
  expect(c.lessons.length).toBeGreaterThan(0)
  const cap = c.assignments.filter((x) => x.kind === 'capstone').sort((x, y) => y.covers.length - x.covers.length)[0]
  if (!cap) throw new Error('the catalog has no capstone')
  capstone = { slug: cap.slug, covers: cap.covers }
  longestAssignment = longest(c.assignments.map((x) => x.slug))
  longestLesson = longest(c.lessons.map((l) => l.slug))
}, 30_000)

async function linkAndReadBack(assignment_slug: string, techniques: string[]) {
  const shot_id = await ownShot(a)
  const ins = await a.client.from('shot_links').insert({ shot_id, assignment_slug, techniques })
  expect(ins.error).toBeNull()
  const { data, error } = await a.client.from('shot_links').select('assignment_slug, techniques').eq('shot_id', shot_id)
  expect(error).toBeNull()
  expect(data).toEqual([{ assignment_slug, techniques }])
}

describe('shot_links accept real catalog slugs', () => {
  // A link holds at most MAX_TECHNIQUES_PER_LINK Techniques, so a capstone covering more is linked with the first five.
  it('a capstone Assignment with its covered lessons as Techniques', () =>
    linkAndReadBack(capstone.slug, capstone.covers.slice(0, MAX_TECHNIQUES_PER_LINK)))

  it('the longest Assignment slug in the catalog', () => linkAndReadBack(longestAssignment, []))

  it('a Technique that is the longest lesson slug in the catalog', () => linkAndReadBack(capstone.slug, [longestLesson]))
})

describe('lesson_bookmarks accept real catalog slugs', () => {
  it('the longest lesson slug in the catalog bookmarks as the owner and reads back', async () => {
    const ins = await a.client.from('lesson_bookmarks').insert({ user_id: a.id, lesson_slug: longestLesson })
    expect(ins.error).toBeNull()
    const { data, error } = await a.client.from('lesson_bookmarks').select('lesson_slug').eq('lesson_slug', longestLesson)
    expect(error).toBeNull()
    expect(data).toEqual([{ lesson_slug: longestLesson }])
  })
})
