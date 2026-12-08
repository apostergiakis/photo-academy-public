import { Info } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { MAX_SHOTS_PER_USER } from '../domain/limits'
import { QUOTA_COPY, quotaDisplay } from '../domain/quota'
import { sharedCountLine } from '../domain/sharing'
import { UPLOAD_COPY } from '../domain/upload-sheet-model'
import styles from './archive.module.css'

/**
 * Me: the Sharing section (the share switch slot, the shared count line, the fixed Location line) and the Storage count with a meter.
 * `used` and `sharedCount` are null when their count failed; the warning shows from 80%. The route composes `shareSwitch` (identity's), so this context never imports it.
 */
export function StorageSection({ used, sharedCount, shareSwitch }: { used: number | null; sharedCount: number | null; shareSwitch: ReactNode }) {
  const q = used === null ? null : quotaDisplay(used)
  const line = sharedCountLine(sharedCount)
  return (
    <div className={styles.box}>
      <section aria-labelledby="me-sharing">
        <h2 id="me-sharing" className={styles.heading}>Sharing</h2>
        {shareSwitch}
        <p className={styles.sharedLine}>
          {line.text}
          {line.link && (
            <>
              {' '}
              <span aria-hidden="true">·</span> <Link href={line.link.href}>{line.link.label}</Link>
            </>
          )}
        </p>
        <div className={`${styles.row} ${styles.ruled}`}>
          <div>
            <p>Location</p>
            <p className={styles.sub}>Always removed from every shot.</p>
          </div>
          <span>Removed</span>
        </div>
      </section>
      <section aria-labelledby="me-storage">
        <h2 id="me-storage" className={styles.storageHeading}>Storage</h2>
        {used === null || q === null ? (
          <p className={styles.used}>{QUOTA_COPY.countFailed}</p>
        ) : (
          <>
            <p className={styles.used}>{q.label}</p>
            <div aria-hidden="true" className={styles.meter}>
              <div style={{ width: `${Math.min(100, (used / MAX_SHOTS_PER_USER) * 100)}%` }} />
            </div>
            {q.warn && (
              <p className={styles.warning}>
                <Info aria-hidden="true" size={16} strokeWidth={1.75} />
                <span>
                  {q.full ? QUOTA_COPY.full : QUOTA_COPY.warn} <Link href="/shots">{UPLOAD_COPY.goToShots}</Link>
                </span>
              </p>
            )}
          </>
        )}
      </section>
    </div>
  )
}
