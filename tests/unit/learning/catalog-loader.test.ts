import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadCatalog, validateCatalog } from '@/domains/learning'

const FIXTURE = join(process.cwd(), 'tests/fixtures/content')

/** Copies the fixture content tree to a temp dir so a test can break one file. */
function copyFixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'catalog-'))
  cpSync(FIXTURE, root, { recursive: true })
  return root
}
function put(root: string, rel: string, text: string) {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  writeFileSync(join(root, rel), text)
}
const asgText = (over: Record<string, string> = {}, selfCheck = ['a?', 'b?', 'c?']) => {
  const f = { title: 'X', kind: 'drill', covers: '[alpha/first]', device: 'any', shots_required: '3', objective: 'o', constraint: 'c', brief: 'b', ...over }
  const lines = Object.entries(f).filter(([, v]) => v !== '').map(([k, v]) => `${k}: ${v}`)
  return `---\n${lines.join('\n')}\nself_check:\n${selfCheck.map((q) => `  - ${q}`).join('\n')}\n---\n\nBody\n`
}
const load = (dir?: string) => (async () => loadCatalog(dir))()

describe('loadCatalog: fixture content', () => {
  it('loads courses sorted by order, with slugs from the path (NN- prefix stripped)', async () => {
    const c = await load(FIXTURE)
    expect(c.courses.map((x) => x.slug)).toEqual(['beta', 'alpha'])
  })
  it('loads lessons and assignments with path-derived slugs and relative file paths', async () => {
    const c = await load(FIXTURE)
    expect(c.lessons.map((l) => l.slug).sort()).toEqual(['alpha/camera-only', 'alpha/first', 'alpha/phone-only', 'beta/solo'])
    expect(c.lessons.find((l) => l.slug === 'alpha/first')).toMatchObject({ course: 'alpha', file: 'courses/01-alpha/01-first.md', device: 'any', title: 'First' })
    expect(c.assignments.map((a) => a.slug).sort()).toEqual(['alpha/cam-drill', 'alpha/combo', 'alpha/finale', 'alpha/phone-drill', 'alpha/warm-up', 'beta/solo-drill', 'beta/wrap'])
    expect(c.assignments.find((a) => a.slug === 'alpha/warm-up')).toMatchObject({ objective: 'Train one thing.', constraint: 'Follow one rule.', file: 'courses/01-alpha/assignments/warm-up.md' })
  })
  it('sorts lessons within a course by order', async () => {
    const alpha = (await load(FIXTURE)).lessons.filter((l) => l.course === 'alpha')
    expect(alpha.map((l) => l.order)).toEqual([1, 2, 3])
  })
  it('loads gear tips keyed by profile and lesson, and gear profile slugs', async () => {
    const c = await load(FIXTURE)
    expect(c.tips).toEqual([expect.objectContaining({ profile: 'nikon-z30', lesson: 'alpha/camera-only', title: 'Z30 settings', file: 'gear/nikon-z30/tips/alpha/camera-only.md' })])
    expect([...c.profiles].sort()).toEqual(['nikon-z30', 'phone'])
  })
  it('returns a catalog that passes validateCatalog', async () => {
    expect(validateCatalog(await load(FIXTURE))).toEqual([])
  })
  it('keeps body text out of frontmatter fields but exposes it as body', async () => {
    const first = (await load(FIXTURE)).lessons.find((l) => l.slug === 'alpha/first')
    expect(first?.body).toContain('Body of First.')
  })
})

describe('loadCatalog: real content', () => {
  it('loads the real content/ directory (zero courses is valid before Course 0 lands)', async () => {
    const c = await load()
    expect(c.profiles).toEqual(expect.arrayContaining(['nikon-z30', 'phone']))
    expect(validateCatalog(c)).toEqual([])
  })
})

describe('loadCatalog: empty or missing courses', () => {
  it('returns zero courses when content/courses does not exist', async () => {
    const root = mkdtempSync(join(tmpdir(), 'catalog-'))
    cpSync(join(FIXTURE, 'gear'), join(root, 'gear'), { recursive: true })
    rmSync(join(root, 'gear/nikon-z30/tips'), { recursive: true }) // profiles only: a tip with no course is invalid
    const c = await load(root)
    expect([c.courses, c.lessons, c.assignments, c.tips]).toEqual([[], [], [], []])
  })
  it('returns zero courses when content/courses is empty', async () => {
    const root = mkdtempSync(join(tmpdir(), 'catalog-'))
    cpSync(join(FIXTURE, 'gear'), join(root, 'gear'), { recursive: true })
    rmSync(join(root, 'gear/nikon-z30/tips'), { recursive: true }) // profiles only: a tip with no course is invalid
    mkdirSync(join(root, 'courses'))
    expect((await load(root)).courses).toEqual([])
  })
  it('rejects a gear tip when there are no courses at all, naming the tip file (Blueprint L1)', async () => {
    const root = mkdtempSync(join(tmpdir(), 'catalog-'))
    cpSync(join(FIXTURE, 'gear'), join(root, 'gear'), { recursive: true })
    await expect(load(root)).rejects.toThrow('gear/nikon-z30/tips/alpha/camera-only.md')
  })
})

describe('loadCatalog: rejects a broken catalog naming the file', () => {
  it('rejects a covers slug that does not exist, naming the file and the slug (PRD 2)', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/assignments/warm-up.md', asgText({ covers: '[alpha/ghost]' }))
    const err = await load(root).then(() => null, (e: unknown) => e as Error)
    expect(err?.message).toContain('courses/01-alpha/assignments/warm-up.md')
    expect(err?.message).toContain('alpha/ghost')
  })
  it('rejects a duplicate lesson slug (01-first and 09-first both become alpha/first)', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/09-first.md', '---\ntitle: Again\ndevice: any\norder: 9\nassignments: [warm-up]\n---\n\nx\n')
    await expect(load(root)).rejects.toThrow(/alpha\/first/)
  })
  it('rejects wrong covers arity (a drill covering two lessons)', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/assignments/warm-up.md', asgText({ covers: '[alpha/first, alpha/camera-only]' }))
    await expect(load(root)).rejects.toThrow(/warm-up\.md/)
  })
  it('rejects self_check with two questions', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/assignments/warm-up.md', asgText({}, ['a?', 'b?']))
    await expect(load(root)).rejects.toThrow(/warm-up\.md/)
  })
  it.each(['objective', 'constraint'])('rejects a missing %s', async (field) => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/assignments/warm-up.md', asgText({ [field]: '' }))
    await expect(load(root)).rejects.toThrow(/warm-up\.md/)
  })
  it('rejects an unknown device on a lesson', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/01-first.md', '---\ntitle: First\ndevice: hacker\norder: 1\nassignments: [warm-up]\n---\n\nx\n')
    await expect(load(root)).rejects.toThrow(/01-first\.md/)
  })
  it('rejects a tip for an unknown lesson', async () => {
    const root = copyFixture()
    put(root, 'gear/nikon-z30/tips/alpha/ghost.md', '---\ntitle: T\n---\n\nx\n')
    await expect(load(root)).rejects.toThrow(/tips\/alpha\/ghost\.md/)
  })
  it('rejects a tip for an unknown gear profile', async () => {
    const root = copyFixture()
    put(root, 'gear/hacker/tips/alpha/first.md', '---\ntitle: T\n---\n\nx\n')
    await expect(load(root)).rejects.toThrow(/hacker/)
  })
  it('refuses the gray-matter ---js engine, naming the file, and never runs the code', async () => {
    const root = copyFixture()
    const marker = join(root, 'pwned')
    put(root, 'courses/01-alpha/01-first.md', `---js\n{ title: require('fs').writeFileSync(${JSON.stringify(marker)}, 'x') || 'First' }\n---\n\nx\n`)
    await expect(load(root)).rejects.toThrow(/01-first\.md/)
    expect(() => execFileSync('test', ['-e', marker])).toThrow()
  })
})

describe('loadCatalog: slugs and root confinement', () => {
  it('ignores a forged slug key in lesson frontmatter; the slug comes from the path', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/01-first.md', '---\ntitle: First\nslug: hacked/slug\ndevice: any\norder: 1\nassignments: [warm-up]\n---\n\nx\n')
    const slugs = (await load(root)).lessons.map((l) => l.slug)
    expect(slugs).toContain('alpha/first')
    expect(slugs).not.toContain('hacked/slug')
  })
  it('does not read a lesson reached through a symlink that points outside the content root', async () => {
    const root = copyFixture()
    const outside = mkdtempSync(join(tmpdir(), 'outside-'))
    put(outside, 'leak.md', '---\ntitle: Leak\ndevice: any\norder: 9\nassignments: []\n---\n\nsecret\n')
    symlinkSync(join(outside, 'leak.md'), join(root, 'courses/01-alpha/09-leak.md'))
    // Either rejecting the link (naming it) or skipping it is acceptable; loading the outside file is not.
    const c = await load(root).then((x) => x, (e: unknown) => e as Error)
    if (c instanceof Error) expect(c.message).toContain('09-leak.md')
    else expect(c.lessons.map((l) => l.slug)).not.toContain('alpha/leak')
  })
})

describe('content check script', () => {
  const tsx = join(process.cwd(), 'node_modules/.bin/tsx')
  const script = join(process.cwd(), 'scripts/check-content.ts')
  const run = (cwd: string) => {
    try {
      const out = execFileSync(tsx, ['--conditions=react-server', script], { cwd, encoding: 'utf8', stdio: 'pipe' })
      return { code: 0, out }
    } catch (e) {
      const x = e as { status: number; stdout: string; stderr: string }
      return { code: x.status, out: `${x.stdout}${x.stderr}` }
    }
  }
  // The script also checks content/reactions/prompts.md (E5), so every temp root carries the real one.
  const copyContent = (root: string) => {
    cpSync(FIXTURE, join(root, 'content'), { recursive: true })
    mkdirSync(join(root, 'content/reactions'), { recursive: true })
    cpSync(join(process.cwd(), 'content/reactions/prompts.md'), join(root, 'content/reactions/prompts.md'))
  }
  it('exits 0 on a valid catalog', () => {
    const root = mkdtempSync(join(tmpdir(), 'check-'))
    copyContent(root)
    const r = run(root)
    expect(r.code).toBe(0)
    expect(r.out).toContain('2 courses') // the check reports the catalog it validated
  }, 60_000)
  it('exits 0 on the real content/ and reports the catalog (not only gear profiles)', () => {
    const r = run(process.cwd())
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/\d+ courses/)
  }, 60_000)
  describe('figure files wiring (cwd holds content/ and public/)', () => {
    const FIG = (w: number, h: number) =>
      'figures:\n  - src: /lessons/alpha/rails.webp\n    caption: Rails.\n    width: ' + w + '\n    height: ' + h + '\n    credit:\n' +
      '      author: Jane Doe\n      author_url: https://unsplash.com/@janedoe\n      source_url: https://unsplash.com/photos/abc123\n' +
      '      licence: unsplash\n      licence_url: https://unsplash.com/license\n      modified: resized\n      retrieved: 2026-10-17\n'
    const setup = async (w: number, h: number, file?: { w: number; h: number }) => {
      const root = mkdtempSync(join(tmpdir(), 'check-'))
      copyContent(root)
      put(root, 'content/courses/01-alpha/01-first.md',
        `---\ntitle: First\ndevice: any\norder: 1\nassignments: [warm-up]\n${FIG(w, h)}---\n\nText.\n\n![Railway tracks narrowing](/lessons/alpha/rails.webp)\n`)
      if (file) {
        const sharp = (await import('sharp')).default
        mkdirSync(join(root, 'public/lessons/alpha'), { recursive: true })
        writeFileSync(join(root, 'public/lessons/alpha/rails.webp'),
          await sharp({ create: { width: file.w, height: file.h, channels: 3, background: '#888' } }).webp().toBuffer())
      }
      return root
    }
    it('exits 0 when the figure file exists with the declared size', async () => {
      expect(run(await setup(40, 30, { w: 40, h: 30 })).code).toBe(0)
    }, 60_000)
    it('exits non-zero, naming the file, when the figure file is missing', async () => {
      const r = run(await setup(40, 30))
      expect(r.code).not.toBe(0)
      expect(r.out).toContain('/lessons/alpha/rails.webp')
    }, 60_000)
    it('exits non-zero, naming the file, when the declared width does not match the file', async () => {
      const r = run(await setup(50, 30, { w: 40, h: 30 }))
      expect(r.code).not.toBe(0)
      expect(r.out).toContain('/lessons/alpha/rails.webp')
    }, 60_000)
    it('exits non-zero when an unreferenced file sits under public/lessons', async () => {
      const root = await setup(40, 30, { w: 40, h: 30 })
      writeFileSync(join(root, 'public/lessons/alpha/orphan.webp'), 'x')
      const r = run(root)
      expect(r.code).not.toBe(0)
      expect(r.out).toContain('orphan.webp')
    }, 60_000)
  })
  it('exits non-zero, naming content/reactions/prompts.md, when the reaction prompts file is missing', () => {
    const root = mkdtempSync(join(tmpdir(), 'check-'))
    copyContent(root)
    rmSync(join(root, 'content/reactions/prompts.md'))
    const r = run(root)
    expect(r.code).not.toBe(0)
    expect(r.out).toMatch(/reactions[\\/]prompts\.md/)
  }, 60_000)
  it('exits non-zero, naming content/reactions/prompts.md, on a duplicate reaction prompt key', () => {
    const root = mkdtempSync(join(tmpdir(), 'check-'))
    copyContent(root)
    const keys = ['a', 'b', 'c', 'd', 'e', 'a']
    put(root, 'content/reactions/prompts.md', `---\nprompts:\n${keys.map((k) => `  - key: ${k}\n    label: L ${k}\n`).join('')}---\n`)
    const r = run(root)
    expect(r.code).not.toBe(0)
    expect(r.out).toMatch(/reactions[\\/]prompts\.md/)
    expect(r.out).toContain('duplicate prompt key')
  }, 60_000)
  it('exits non-zero on a broken covers slug and names the file and slug', () => {
    const root = mkdtempSync(join(tmpdir(), 'check-'))
    copyContent(root)
    put(root, 'content/courses/01-alpha/assignments/warm-up.md', asgText({ covers: '[alpha/ghost]' }))
    const r = run(root)
    expect(r.code).not.toBe(0)
    expect(r.out).toContain('warm-up.md')
    expect(r.out).toContain('alpha/ghost')
  }, 60_000)
})

describe('loadCatalog: lesson figures and computed reading time', () => {
  const fm = '---\ntitle: First\ndevice: any\norder: 1\nassignments: [warm-up]\n'
  const figYaml =
    'figures:\n  - src: /lessons/alpha/rails.webp\n    caption: The rails pull the eye.\n    width: 1600\n    height: 1067\n    credit:\n' +
    '      author: Jane Doe\n      author_url: https://unsplash.com/@janedoe\n      source_url: https://unsplash.com/photos/abc123\n' +
    '      licence: unsplash\n      licence_url: https://unsplash.com/license\n      modified: resized\n      retrieved: 2026-10-17\n'
  it('names the file and reading_minutes for a lesson that still sets it', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/01-first.md', `${fm}reading_minutes: 6\n---\n\nx\n`)
    await expect(load(root)).rejects.toThrow(/01-first\.md[\s\S]*reading_minutes|reading_minutes[\s\S]*01-first\.md/)
  })
  it('loads a lesson whose figures entry matches its body image', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/01-first.md', `${fm}${figYaml}---\n\nText.\n\n![Railway tracks narrowing to a point](/lessons/alpha/rails.webp)\n`)
    const lesson = (await load(root)).lessons.find((l) => l.slug === 'alpha/first')
    expect(lesson?.figures?.[0]).toMatchObject({ src: '/lessons/alpha/rails.webp', width: 1600, height: 1067 })
  })
  it('rejects, naming the lesson file, a body image with no figures entry', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/01-first.md', `${fm}---\n\n![Tracks](/lessons/alpha/rails.webp)\n`)
    await expect(load(root)).rejects.toThrow(/01-first\.md/)
  })
  it('rejects, naming the file, a body image in an assignment', async () => {
    const root = copyFixture()
    put(root, 'courses/01-alpha/assignments/warm-up.md', asgText().replace('Body\n', 'Body\n\n![Tracks](/lessons/alpha/rails.webp)\n'))
    await expect(load(root)).rejects.toThrow(/warm-up\.md/)
  })
  it('rejects, naming the file, a body image in a gear tip', async () => {
    const root = copyFixture()
    put(root, 'gear/nikon-z30/tips/alpha/first.md', '---\ntitle: T\n---\n\n![Tracks](/lessons/alpha/rails.webp)\n')
    await expect(load(root)).rejects.toThrow(/tips\/alpha\/first\.md/)
  })
})
