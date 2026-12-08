import Link from 'next/link'
import { ArrowRight, Camera, ChevronLeft, ImageOff, Smartphone } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import type { ShotPair } from '../domain/pairs'
import type { ReactionPrompt } from '../domain/reactions'
import { exifRows, type LightboxModel, type LightboxShot } from '../domain/lightbox-model'
import { deleteShotAction } from '../server/delete-shot-action'
import { deletePairAction } from '../server/pairs-actions'
import { toggleReaction } from '../server/reactions'
import { reportShot } from '../server/reports'
import { saveSelfCritique } from '../server/self-critique'
import { setShotShared } from '../server/sharing'
import { DeleteShot } from './DeleteShot'
import { EscapeTo } from './EscapeTo'
import { OwnerReactions } from './OwnerReactions'
import { ReactionChips } from './ReactionChips'
import { ReportControl } from './ReportControl'
import { SelfCritique } from './SelfCritique'
import { ShareSwitch } from './ShareSwitch'
import { ShotPairs } from './ShotPairs'
import styles from './shots-ui.module.css'

// The toast names this assignment's Everyone tab only when Back points at an assignment wall.
const ASSIGNMENT_WALL = /^\/learn\/[^/]+\/assignments\//

export type LightboxProps = { shot: LightboxShot & { fullUrl: string | null }; model: LightboxModel; wallTitle: string; isOwner?: boolean; note?: string | null; pairs?: ShotPair[]; /** All prompts, for the other viewer's chips. */ prompts?: ReactionPrompt[]; /** The viewer's own keys; null or absent = unreadable, no chips. */ myReactions?: string[] | null; /** The owner's feedback labels, or 'error'. */ feedback?: ReactionPrompt[] | 'error'; /** B6: the owner's member name for "Shot by <name>" (other viewer, from a board wall); null or absent = "a member". */ memberName?: string | null; /** B8: rendered right after the EXIF slot; the page passes the Guess section (shots never imports challenges). */ guessSlot?: ReactNode; /** B8: render neither the EXIF list nor its "No camera settings" line (the Guess is open). */ hideExif?: boolean }

/** The lightbox page body: back link, photo, date, device, EXIF, then for the owner self-check, share switch, feedback received, self-critique, Before and after pairs, "Also on" links and Delete shot; for another viewer "Shot by a member", the feedback chips (on Everyone), a try link and Report. */
export function Lightbox({ shot, model, wallTitle, isOwner = false, note = null, pairs = [], prompts, myReactions, feedback, memberName = null, guessSlot, hideExif = false }: LightboxProps) {
  const selfCheckId = useId()
  const rows = exifRows(shot)
  const byName = memberName ?? 'a member'
  const other = model.viewer === 'other'
  const backHref = `${model.back}#${model.fromCard ? 'card' : 'shot'}-${shot.id}`
  const DeviceIcon = shot.device_type === 'phone' ? Smartphone : Camera
  return (
    <div className={styles.lightbox}>
      <EscapeTo href={backHref} />
      <div className={styles.photoCol}>
        <Link href={backHref} className={styles.back}>
          <ChevronLeft aria-hidden="true" size={20} strokeWidth={1.75} />
          {`Back to ${wallTitle}`}
        </Link>
        <figure className={styles.figure}>
          {shot.fullUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image; lazy also stops React hoisting a preload link
            <img src={shot.fullUrl} alt={`${other ? `Shot by ${byName}` : 'Your shot'}${model.back === '/shots' || model.back === '/learn' ? '' : ` for ${wallTitle}`}, ${model.dateLabel}`} loading="lazy" decoding="async" />
          ) : (
            <div className={styles.broken}>
              <ImageOff aria-hidden="true" size={32} strokeWidth={1.75} />
              <p>This image couldn&apos;t load. Try again in a moment.</p>
              <a href="" className={styles.reload}>
                Reload
              </a>
            </div>
          )}
        </figure>
      </div>
      <div className={styles.details}>
        <h1>{model.dateLabel}</h1>
        {other && <p className={styles.memberLine}>{`Shot by ${byName}`}</p>}
        <p className={styles.device}>
          <DeviceIcon aria-hidden="true" size={16} strokeWidth={1.75} />
          {model.deviceLabel}
        </p>
        {hideExif ? null : rows.length > 0 ? (
          <dl className={styles.exif}>
            {rows.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd>{r.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className={styles.empty}>No camera settings were saved with this shot.</p>
        )}
        {guessSlot}
        {model.selfCheck && (
          <>
            <h2 id={selfCheckId} className={styles.h2}>
              Self-check
            </h2>
            <ol aria-labelledby={selfCheckId} className={styles.selfCheck}>
              {model.selfCheck.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ol>
          </>
        )}
        {!other && <ShareSwitch shotId={shot.id} shared={shot.is_shared ?? false} hidden={shot.is_hidden ?? false} context={ASSIGNMENT_WALL.test(model.back) ? 'assignment' : 'other'} action={setShotShared} />}
        {!other && feedback && <OwnerReactions feedback={feedback} />}
        {isOwner && <SelfCritique shotId={shot.id} note={note} action={saveSelfCritique} />}
        {isOwner && <ShotPairs shotId={shot.id} pairs={pairs} action={deletePairAction} />}
        {other && shot.is_shared && !shot.is_hidden && prompts && myReactions && (
          <ReactionChips shotId={shot.id} prompts={prompts} pressed={myReactions} action={toggleReaction} backHref={model.back} />
        )}
        {other && model.tryHref && (
          <Link href={model.tryHref} className={styles.tryLink}>
            {model.tryLabel}
            <ArrowRight aria-hidden="true" size={20} strokeWidth={1.75} />
          </Link>
        )}
        {/* A private board Shot is not reportable; a flag that is absent reads as shared, as every other-viewer Shot was before boards. */}
        {other && shot.is_shared !== false && !shot.is_hidden && <ReportControl shotId={shot.id} action={reportShot} backHref={model.back} />}
        {model.alsoOn.length > 0 && (
          <p className={styles.alsoOn}>
            Also on:{' '}
            {model.alsoOn.map((w, i) => (
              <span key={w.href}>
                {i > 0 && ', '}
                <Link href={`${w.href}#shot-${shot.id}`}>{w.title}</Link>
              </span>
            ))}
          </p>
        )}
        {!other && <DeleteShot shotId={shot.id} shared={shot.is_shared ?? false} action={deleteShotAction} />}
      </div>
    </div>
  )
}
