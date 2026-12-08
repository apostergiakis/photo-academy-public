import { cache } from 'react'
import { currentGearProfile, loadGearProfiles } from '@/domains/identity'
import { ContinueCard as ContinueCardView, loadCatalog, loadProgress, nextUp, resolveGear, UpNextCard, type NextUp, type Thumb } from '@/domains/learning'
import { assignmentWall, fillSlots, myRhythm, Rhythm } from '@/domains/shots'

type UpNextData = { next: NextUp; slots: Thumb[]; posted: number }

/** The next assignment with the learner's shots in its slots; null when nothing is next or anything fails (the cards then render nothing). */
const loadUpNext = cache(async (): Promise<UpNextData | null> => {
  try {
    const [catalog, current, profiles, progress] = await Promise.all([loadCatalog(), currentGearProfile(), loadGearProfiles(), loadProgress()])
    const next = nextUp(catalog, resolveGear(current, profiles), progress)
    if (!next) return null
    const shots = await assignmentWall(next.assignment.slug)
    const { slots } = fillSlots(shots, next.assignment.shotsRequired)
    return { next, slots: slots.map((s) => (s ? { src: s.thumbUrl } : null)), posted: shots.length }
  } catch (e) {
    console.error('loadUpNext failed', { name: e instanceof Error ? e.name : 'unknown' })
    return null
  }
})

/** Sidebar Up next card (laptop only, the sidebar is hidden below 1024 px). */
export async function UpNext() {
  const data = await loadUpNext()
  return data && <UpNextCard {...data} />
}

/** Learn home Continue card. */
export async function ContinueCard() {
  const data = await loadUpNext()
  return data && <ContinueCardView {...data} />
}

/** P5 rhythm line; a failed read renders nothing. The zero link reuses the cached Up next, so it adds no query. */
export async function RhythmLine({ href }: { href?: string }) {
  const result = await myRhythm().catch((e: unknown) => {
    console.error('myRhythm failed', { name: e instanceof Error ? e.name : 'unknown' })
    return null
  })
  if (!result) return null
  const data = result.count === 0 ? await loadUpNext() : null
  const next = data && { href: data.next.assignment.href, title: data.next.assignment.title }
  return <Rhythm {...result} href={href} next={next} />
}
