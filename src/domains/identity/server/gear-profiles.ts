import 'server-only'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import matter from 'gray-matter'
import { parseGearProfile, type GearProfile } from '../domain/gear'

/** Loads every Gear profile under content/gear, sorted by slug; rejects naming the first invalid file. */
export async function loadGearProfiles(dir = join(process.cwd(), 'content/gear')): Promise<GearProfile[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const profiles: GearProfile[] = []
  for (const entry of entries.filter((e) => e.isDirectory())) {
    const file = join(entry.name, 'profile.md')
    try {
      profiles.push(parseGearProfile(matter(await readFile(join(dir, file), 'utf8')).data))
    } catch (cause) {
      throw new Error(`Invalid gear profile ${file}: ${cause instanceof Error ? cause.message : 'unreadable'}`, { cause })
    }
  }
  return profiles.sort((a, b) => a.slug.localeCompare(b.slug))
}
