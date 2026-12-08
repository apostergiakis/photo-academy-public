'use client'

import { AlertCircle, Check } from 'lucide-react'
import Link from 'next/link'
import { useActionState, useId, useState } from 'react'
import { REACTION_COPY, reactionMessage, type ReactionPrompt, type ReactionState } from '../domain/reactions'
import styles from './shots-ui.module.css'

export type ReactionAction = (prev: ReactionState, formData: FormData) => Promise<ReactionState>
export type ReactionChipsProps = { shotId: string; prompts: ReactionPrompt[]; pressed: string[]; action: ReactionAction; backHref: string }
type Outcome = ReactionState | { status: 'offline' }

function Chip({ shotId, prompt, serverPressed, action, onOutcome }: { shotId: string; prompt: ReactionPrompt; serverPressed: boolean; action: ReactionAction; onOutcome: (o: Outcome) => void }) {
  const [state, formAction, pending] = useActionState(async (prev: ReactionState, formData: FormData) => {
    const next = await action(prev, formData)
    onOutcome(next)
    return next
  }, { status: 'idle' } satisfies ReactionState)
  // The server's last answer wins; before any answer the page's own read does. No optimistic flip.
  const pressed = state.status === 'on' ? true : state.status === 'off' ? false : serverPressed
  return (
    <li>
      <form
        action={formAction}
        onSubmit={(e) => {
          if (!navigator.onLine) {
            e.preventDefault()
            onOutcome({ status: 'offline' })
          } else onOutcome({ status: 'idle' })
        }}
      >
        <input type="hidden" name="shotId" value={shotId} />
        <input type="hidden" name="promptKey" value={prompt.key} />
        <input type="hidden" name="on" value={pressed ? '0' : '1'} />
        <button type="submit" className={styles.chip} aria-pressed={pressed} aria-busy={pending} disabled={pending}>
          {pressed && <Check aria-hidden="true" size={16} strokeWidth={1.75} />}
          {prompt.label}
        </button>
      </form>
    </li>
  )
}

/** The other viewer's "Leave feedback" chips: one toggle form per prompt, never a count. `backHref` is where "Back to Everyone" goes. */
export function ReactionChips({ shotId, prompts, pressed, action, backHref }: ReactionChipsProps) {
  const headingId = useId()
  const helpId = useId()
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const message = outcome && reactionMessage(outcome)
  return (
    <section aria-labelledby={headingId} aria-describedby={helpId} className={styles.reactions}>
      <h2 id={headingId} className={styles.h2}>
        {REACTION_COPY.heading}
      </h2>
      <p id={helpId} className={styles.reactionHelp}>
        {REACTION_COPY.help}
      </p>
      <ul role="list" className={styles.chips}>
        {prompts.map((p) => (
          <Chip key={p.key} shotId={shotId} prompt={p} serverPressed={pressed.includes(p.key)} action={action} onOutcome={setOutcome} />
        ))}
      </ul>
      {message && (
        <div role="alert" className={styles.chipMessage}>
          <p>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {message.text}
          </p>
          {message.link === 'signIn' && <Link href="/login">{REACTION_COPY.signIn}</Link>}
          {message.link === 'backToEveryone' && <Link href={backHref}>{REACTION_COPY.backToEveryone}</Link>}
        </div>
      )}
    </section>
  )
}
