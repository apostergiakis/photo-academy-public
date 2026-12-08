'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { promptParts, promptSize } from '../domain/spin-model'
import type { Reel } from '../domain/spin-model'
import styles from './spin.module.css'

const SPIN_MS = 1200

/** The decoys scroll past, then the strip rests on the landed text; `onSettled` fires when the strip stops. */
function Strip({ items, delay, onSettled }: { items: readonly string[]; delay: number; onSettled?: () => void }) {
  const [go, setGo] = useState(false)
  useEffect(() => {
    const start = requestAnimationFrame(() => setGo(true))
    // A timer, not transitionend: the end fires even when a reduced-motion rule shortens the transition.
    const done = onSettled && setTimeout(onSettled, delay + SPIN_MS + 50)
    return () => {
      cancelAnimationFrame(start)
      if (done) clearTimeout(done)
    }
  }, [delay, onSettled])
  const last = items.length - 1
  return (
    <div className={styles.viewport} aria-hidden="true">
      <div
        className={styles.strip}
        style={{ transform: go ? `translateY(-${(last / items.length) * 100}%)` : undefined, transitionDelay: `${delay}ms` }}
      >
        {items.map((text, i) => (
          <p key={i} className={`${styles.item} ${i === last ? '' : styles.decoy} ${styles[`size_${promptSize(text)}`]}`}>
            {text}
          </p>
        ))}
      </div>
    </div>
  )
}

/** One reel: caption, then idle text, the spinning strip or the landed text (a fade with reduced motion). */
export function Wheel({
  label,
  kind,
  caption,
  idleText,
  reel,
  decoys,
  emphasis,
  delay = 0,
  onSettled,
  children,
}: {
  label: string
  kind: 'prompt' | 'twist'
  caption: string
  idleText: string
  reel: Reel
  decoys: readonly string[]
  emphasis?: string
  delay?: number
  onSettled?: () => void
  children?: ReactNode
}) {
  const text = reel.drawn?.text ?? ''
  return (
    <div role="group" aria-label={label} className={`${styles.reel} ${kind === 'prompt' ? styles.promptReel : styles.twistReel}`}>
      <span className={styles.caption}>{caption}</span>
      <span className={styles.rail} aria-hidden="true" />
      <span className={`${styles.mask} ${styles.maskTop}`} aria-hidden="true" />
      <span className={`${styles.mask} ${styles.maskBottom}`} aria-hidden="true" />
      {reel.phase === 'idle' && <p className={styles.idleText}>{idleText}</p>}
      {reel.phase === 'spinning' && <Strip items={[...decoys, text]} delay={delay} onSettled={onSettled} />}
      {reel.phase === 'landed' && (
        <p className={`${styles.landed} ${styles[`size_${promptSize(text)}`]} ${reel.motion === 'fade' ? styles.fade : ''}`}>
          {promptParts(text, emphasis).map((part, i) => (part.em ? <em key={i}>{part.text}</em> : part.text))}
        </p>
      )}
      {children}
    </div>
  )
}
