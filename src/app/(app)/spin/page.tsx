import type { Metadata } from 'next'
import { redirect, unstable_rethrow } from 'next/navigation'
import { activeSpin, ActiveSpinCard, decksForDevice, GoldenHourCard, leadFor, loadBuiltinDecks, OwnDeckCache, ownDecks, PastSpins, recentSpins, SPIN_COPY, SpinView } from '@/domains/challenges'
import { clearHomeZone, currentGearProfile, currentUserId, homeZone, loadGearProfiles, saveHomeZone } from '@/domains/identity'
import { loadCatalog, resolveGear, visibleLessons } from '@/domains/learning'
import { spinThumbs } from '@/domains/shots'
import styles from '../page.module.css'

export const metadata: Metadata = { title: SPIN_COPY.title }

export default async function Page() {
  const [catalog, current, profiles, userId, home, spins, own] = await Promise.all([
    loadCatalog(),
    currentGearProfile(),
    loadGearProfiles(),
    currentUserId(),
    homeZone(),
    recentSpins().catch((e: unknown) => {
      unstable_rethrow(e) // Next's own bail-outs (dynamic rendering, redirects) are not read failures
      console.error('spin page: recent spins failed', { message: e instanceof Error ? e.message : 'unknown' })
      return null // the list shows its failed line; the spinner still works
    }),
    ownDecks().catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('spin page: own decks failed', { name: e instanceof Error ? e.name : 'unknown' })
      return null // the picker says so and offers the built-in decks only
    }),
  ])
  if (!userId) redirect('/login') // the layout checks too; this page does not rely on it
  const gear = resolveGear(current, profiles)
  const shown = visibleLessons(catalog.lessons, gear.status === 'set' ? gear.device : null).lessons
  const builtinDecks = decksForDevice(await loadBuiltinDecks(catalog.lessons), gear.status === 'set' ? gear.device : null, new Set(shown.map((l) => l.slug)))
  const decks = [...builtinDecks, ...(own ?? [])]
  const thumbs = spins && (await spinThumbs(spins.map((s) => s.id)).catch((e: unknown) => {
    unstable_rethrow(e)
    console.error('spin page: thumbs failed', { message: e instanceof Error ? e.message : 'unknown' })
    return null // rows show no strip and no count
  }))
  const now = new Date()
  const active = spins && activeSpin(spins, now)

  return (
    <>
      <h1>
        Spin a <em>challenge</em>
      </h1>
      <p className={styles.lead}>{leadFor(spins?.length ?? 0)}</p>
      {active?.timer_ends_at && <ActiveSpinCard spin={{ ...active, timer_ends_at: active.timer_ends_at }} nowIso={now.toISOString()} />}
      {/* Not rendered when the own-deck read failed: an empty list would wipe the offline cache. */}
      {own && <OwnDeckCache owner={userId} decks={own} />}
      <SpinView owner={userId} decks={decks} lessonTitles={Object.fromEntries(shown.map((l) => [l.slug, l.title]))} ownDecksFailed={own === null}>
        <GoldenHourCard homeZone={home} saveHomeZone={saveHomeZone} clearHomeZone={clearHomeZone} />
        <PastSpins spins={spins} thumbs={thumbs} />
      </SpinView>
    </>
  )
}
