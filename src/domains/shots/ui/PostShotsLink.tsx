'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { idbStore, pending, QUEUE_EVENT } from '../client/queue'
import { UPLOAD_COPY } from '../domain/upload-sheet-model'
import styles from './upload-sheet.module.css'

/** The trigger for the upload sheet: a link to `?post`, with a count badge when this owner has Shots waiting. */
export function PostShotsLink({ owner, className, children }: { owner: string; className?: string; children: React.ReactNode }) {
  const [waiting, setWaiting] = useState(0)
  useEffect(() => {
    const read = () => void pending(idbStore(), owner).then((items) => setWaiting(items.length), () => setWaiting(0))
    read()
    window.addEventListener(QUEUE_EVENT, read)
    return () => window.removeEventListener(QUEUE_EVENT, read)
  }, [owner])
  return (
    <Link
      href="?post"
      scroll={false}
      aria-label={UPLOAD_COPY.cameraName(waiting)}
      className={className}
    >
      {children}
      {waiting > 0 && (
        <span className={styles.badge} aria-hidden="true">
          {waiting}
        </span>
      )}
    </Link>
  )
}
