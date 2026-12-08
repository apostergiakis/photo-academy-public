import { ChevronRight, UserPlus } from 'lucide-react'
import Link from 'next/link'
import { FRIENDS_PAGE_COPY as COPY } from '../domain/friends-page-model'
import styles from './friends.module.css'

/** The Friends row on Me. `badge` is the request count pill, passed in because identity does not import the shell. */
export function FriendsLink({ badge }: { badge: React.ReactNode }) {
  return (
    <Link href="/friends" className={styles.meRow}>
      <UserPlus aria-hidden="true" size={18} strokeWidth={1.75} />
      {COPY.heading}
      {badge}
      <ChevronRight aria-hidden="true" size={18} strokeWidth={1.75} className={styles.chevron} />
    </Link>
  )
}
