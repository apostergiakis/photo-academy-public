'use client'
import { AlertCircle, Check, Monitor, Moon, Sun } from 'lucide-react'
import { unstable_rethrow } from 'next/navigation'
import { useActionState, useOptimistic, useState, useSyncExternalStore } from 'react'
import type { Accent, AppearanceState, Scheme } from '../domain/theme'
import styles from './AppearancePicker.module.css'

type PickerState = AppearanceState | { status: 'offline' } // offline is client-only (spec 4.5 §3)
type AppearanceAction = (prev: AppearanceState, formData: FormData) => Promise<AppearanceState>
type Saved = { accent: Accent; scheme: Scheme }
type Props = { saved: Saved | null; loadError: boolean; action: AppearanceAction }
type Shown = { accent?: string; scheme?: string }

const MODES: { value: Scheme; label: string; Icon: typeof Sun }[] = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
]
const SWATCHES: { value: Accent; label: string }[] = [
  { value: 'ink', label: 'Ink' },
  { value: 'vermilion', label: 'Vermilion' },
  { value: 'cobalt', label: 'Cobalt' },
]

const COPY = {
  hint: 'System follows your device. Your choice is saved to your account, so all your devices match.',
  saving: 'Saving…',
  savedScheme: {
    system: 'Saved. Appearance follows your device.',
    light: 'Saved. Light mode is on.',
    dark: 'Saved. Dark mode is on.',
  } satisfies Record<Scheme, string>,
  saveError: "Couldn't save your appearance. Try again.",
  offline: "You're offline, so your appearance wasn't saved. Try again when you're connected.",
  loadError: "Couldn't load your saved appearance. Reload the page to try again.",
} as const

const IDLE: AppearanceState = { status: 'idle' }
const noSubscribe = () => () => {}

/** The Appearance section on Me: one submit button per scheme and accent; a tap applies it at once and saves it. */
export function AppearancePicker({ saved, loadError, action }: Props) {
  // Until hydration the form posts to the server action itself, so it works without JavaScript (as GearPicker).
  const [serverState, serverFormAction] = useActionState(action, IDLE)
  const [shown, setShown] = useOptimistic<Shown, Shown>(saved ?? {}, (current, patch) => ({ ...current, ...patch }))
  const [state, formAction, pending] = useActionState(async (prev: PickerState, formData: FormData): Promise<PickerState> => {
    const scheme = formData.get('theme_scheme')
    const accent = formData.get('theme_accent')
    const field = typeof scheme === 'string' ? 'scheme' : 'accent'
    const value = typeof scheme === 'string' ? scheme : accent
    // React renders <html> from the server, so it would not undo an optimistic attribute whose prop did not change.
    const root = document.documentElement.dataset
    const before = root[field]
    if (typeof value === 'string') {
      setShown({ [field]: value })
      root[field] = value
    }
    let result: PickerState
    try {
      // The action revalidates the layout, so `saved` and <html> arrive updated with its result.
      result = await action(prev.status === 'offline' ? IDLE : prev, formData)
    } catch (error) {
      unstable_rethrow(error)
      result = { status: 'offline' }
    }
    if (result.status !== 'saved') {
      if (before === undefined) delete root[field]
      else root[field] = before
    }
    return result
  }, serverState)
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [offline, setOffline] = useState(false)

  let status: string | null = null
  let alert: string | null = null
  if (pending) status = COPY.saving
  else if (offline || state.status === 'offline') alert = COPY.offline
  else if (state.status === 'error') alert = COPY.saveError
  else if (state.status === 'saved' && state.field === 'scheme') status = COPY.savedScheme[state.value]
  else if (state.status === 'saved') status = `Saved. Your accent is ${SWATCHES.find((s) => s.value === state.value)?.label}.`
  else if (loadError) alert = COPY.loadError

  return (
    <section aria-labelledby="appearance-heading" className={styles.section}>
      <h2 id="appearance-heading" className={styles.heading}>
        Appearance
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
        <div role="group" aria-label="Light or dark" aria-describedby="appearance-hint" className={styles.modes}>
          {MODES.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="submit"
              name="theme_scheme"
              value={value}
              aria-pressed={shown.scheme === value}
              aria-disabled={pending || undefined}
              className={styles.mode}
            >
              <Icon aria-hidden="true" size={16} strokeWidth={1.75} className={styles.modeIcon} />
              {label}
            </button>
          ))}
        </div>
        <p id="accent-label" className={styles.label}>
          Accent
        </p>
        <div role="group" aria-labelledby="accent-label" className={styles.swatches}>
          {SWATCHES.map(({ value, label }) => {
            const pressed = shown.accent === value
            return (
              <button
                key={value}
                type="submit"
                name="theme_accent"
                value={value}
                aria-pressed={pressed}
                aria-disabled={pending || undefined}
                className={styles.swatch}
              >
                <span aria-hidden="true" className={`${styles.circle} ${styles[value]}`}>
                  {pressed && <Check size={16} strokeWidth={1.75} />}
                </span>
                {label}
              </button>
            )
          })}
        </div>
      </form>
      <p id="appearance-hint" className={styles.hint}>
        {COPY.hint}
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
