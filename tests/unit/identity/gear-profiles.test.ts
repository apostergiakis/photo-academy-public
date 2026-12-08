import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadGearProfiles, parseGearProfile } from '@/domains/identity'

// Run sync or async loaders the same way; errors surface as rejections.
const load = (dir?: string) => (async () => loadGearProfiles(dir))()

/** Builds a temp gear dir: { slug: frontmatter-lines }. */
function gearDir(files: Record<string, string[]>): string {
  const root = mkdtempSync(join(tmpdir(), 'gear-'))
  for (const [slug, lines] of Object.entries(files)) {
    mkdirSync(join(root, slug))
    writeFileSync(join(root, slug, 'profile.md'), `---\n${lines.join('\n')}\n---\n\nBody.\n`)
  }
  return root
}

const ok = (slug: string, device = 'camera') => [`slug: ${slug}`, `name: ${slug} name`, `device: ${device}`]

describe('parseGearProfile', () => {
  it('accepts a Gear profile with camera or phone device', () => {
    expect(parseGearProfile({ slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' }).device).toBe('camera')
    expect(parseGearProfile({ slug: 'phone', name: 'Phone', device: 'phone' }).device).toBe('phone')
  })

  it.each([
    ['missing device', { slug: 'x', name: 'X' }],
    ['forged device value', { slug: 'x', name: 'X', device: 'hacker' }],
    ['wrong type for device', { slug: 'x', name: 'X', device: 1 }],
    ['missing slug', { name: 'X', device: 'phone' }],
    ['empty name', { slug: 'x', name: '', device: 'phone' }],
  ])('rejects %s', (_label, input) => {
    expect(() => parseGearProfile(input)).toThrow()
  })
})

describe('loadGearProfiles', () => {
  it('loads the real content: nikon-z30 (camera) and phone (phone), sorted by slug', async () => {
    const profiles = await load()
    expect(profiles.map((p) => p.slug)).toEqual(['nikon-z30', 'phone'])
    expect(profiles[0]).toMatchObject({ name: 'Nikon Z30', device: 'camera' })
    expect(profiles[1]).toMatchObject({ name: 'Phone', device: 'phone' })
  })

  it('sorts by slug regardless of directory creation order', async () => {
    const dir = gearDir({ zeta: ok('zeta'), alpha: ok('alpha', 'phone') })
    expect((await load(dir)).map((p) => p.slug)).toEqual(['alpha', 'zeta'])
  })

  it('throws naming the file when device is missing', async () => {
    const dir = gearDir({ good: ok('good'), 'no-device': ['slug: no-device', 'name: No device'] })
    await expect(load(dir)).rejects.toThrow(/no-device[\\/]profile\.md/)
  })

  it('throws naming the file when device is not camera or phone', async () => {
    const dir = gearDir({ good: ok('good'), 'bad-device': ok('bad-device', 'hacker') })
    await expect(load(dir)).rejects.toThrow(/bad-device[\\/]profile\.md/)
  })

  it('does not name a valid file in the error for an invalid sibling', async () => {
    const dir = gearDir({ good: ok('good'), 'bad-device': ok('bad-device', 'hacker') })
    await expect(load(dir)).rejects.not.toThrow(/good[\\/]profile\.md/)
  })
})
