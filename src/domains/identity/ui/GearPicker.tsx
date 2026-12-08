'use client'
import { AlertCircle, Camera, Check, LayoutGrid, Smartphone } from 'lucide-react'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useOptimistic, useState, useSyncExternalStore } from 'react'
import type { GearPickerState, GearProfile } from '../domain/gear'
import styles from './GearPicker.module.css'

type PickerState = GearPickerState | { status: 'offline' } // offline is client-only (spec 4.4 §3)
type GearAction = (prev: GearPickerState, formData: FormData) => Promise<GearPickerState>
type Props = { profiles: GearProfile[]; saved: string | null; loadError: boolean; action: GearAction }

const COPY = {
  hintShowAll: 'All lessons show, with no gear tips. Pick your gear to get tips for it.',
  hintChosen: 'We use this to tailor lessons and tips. Show all lessons turns gear tips off.',
  saving: 'Saving…',
  savedShowAll: 'Saved. Showing all lessons, with no gear tips.',
  saveError: "Couldn't save your gear. Try again.",
  offline: "You're offline, so your gear wasn't saved. Try again when you're connected.",
  loadError: "Couldn't load your saved gear. Reload the page to try again.",
} as const

const IDLE: GearPickerState = { status: 'idle' }
const noSubscribe = () => () => {}

/** The Gear section on Me: one submit button per Gear profile; a tap saves it. `saved` is the stored slug or null. */
export function GearPicker({ profiles, saved, loadError, action }: Props) {
  // Until hydration the form posts to the server action itself, so it works without JavaScript (as LoginForm).
  const [serverState, serverFormAction] = useActionState(action, IDLE)
  const [shown, setShown] = useOptimistic(saved)
  const [state, formAction, pending] = useActionState(async (prev: PickerState, formData: FormData): Promise<PickerState> => {
    const slug = formData.get('gear_profile')
    if (typeof slug === 'string') setShown(slug === 'none' ? null : slug)
    try {
      // The action revalidates /me, so `saved` arrives updated with its result; on error `shown` reverts to it.
      return await action(prev.status === 'offline' ? IDLE : prev, formData)
    } catch (error) {
      unstable_rethrow(error)
      return { status: 'offline' }
    }
  }, serverState)
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [offline, setOffline] = useState(false)

  const chosen = profiles.find((p) => p.slug === shown) // a stored slug no longer in content reads as Show all
  const showAllPressed = !chosen && !loadError // on load error the saved value is unknown, so nothing is pressed
  const savedName = state.status === 'saved' && state.slug ? profiles.find((p) => p.slug === state.slug)?.name : undefined

  let status: string | null = null
  let alert: string | null = null
  if (pending) status = COPY.saving
  else if (offline || state.status === 'offline') alert = COPY.offline
  else if (state.status === 'error') alert = COPY.saveError
  else if (state.status === 'saved' && state.slug === null) status = COPY.savedShowAll
  else if (savedName) status = `Saved. Your gear is ${savedName}.`
  else if (loadError && state.status === 'idle') alert = COPY.loadError

  return (
    <section aria-labelledby="gear-heading" className={styles.section}>
      <h2 id="gear-heading" className={styles.heading}>
        Gear
      </h2>
      <form
        action={hydrated ? formAction : serverFormAction}
        onSubmit={(event) => {
          // preventDefault without a transition stops React from running the action.
          if (pending) return event.preventDefault()
          if (!navigator.onLine) {
            setOffline(true)
            return event.preventDefault()
          }
          setOffline(false)
        }}
      >
        <div role="group" aria-labelledby="gear-heading" aria-describedby="gear-hint" className={styles.options}>
          {profiles.map((p) => {
            const Icon = p.device === 'camera' ? Camera : Smartphone
            const pressed = p.slug === chosen?.slug
            return (
              <button
                key={p.slug}
                type="submit"
                name="gear_profile"
                value={p.slug}
                aria-pressed={pressed}
                aria-disabled={pending || undefined}
                className={styles.option}
              >
                <Icon aria-hidden="true" size={20} strokeWidth={1.75} />
                <span className={styles.name}>{p.name}</span>
                {pressed && <Check aria-hidden="true" size={18} strokeWidth={1.75} className={styles.check} />}
              </button>
            )
          })}
          <button
            type="submit"
            name="gear_profile"
            value="none"
            aria-pressed={showAllPressed}
            aria-disabled={pending || undefined}
            className={`${styles.option} ${styles.showAll}`}
          >
            <LayoutGrid aria-hidden="true" size={20} strokeWidth={1.75} />
            <span className={styles.name}>Show all lessons</span>
            {showAllPressed && <Check aria-hidden="true" size={18} strokeWidth={1.75} className={styles.check} />}
          </button>
        </div>
      </form>
      <p id="gear-hint" className={styles.hint}>
        {chosen || loadError ? COPY.hintChosen : COPY.hintShowAll}
      </p>
      <p role="status" aria-atomic="true" className={styles.message}>
        {status}
      </p>
      <p role="alert" aria-atomic="true" className={`${styles.message} ${styles.error}`}>
        {alert && (
          <>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {alert}
          </>
        )}
      </p>
    </section>
  )
}
