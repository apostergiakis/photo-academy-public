import Link from 'next/link'
import styles from './learn.module.css'

/** What friends shot per assignment slug: the link target and how many Shots it holds. The route builds it, so learning never imports shots. */
export type Friends = Record<string, { href: string; count: number }>

/** "See what friends shot (N)" for one assignment; nothing when there is no count (a link to an empty tab is a dead end). */
export function FriendsLink({ friends, slug, small }: { friends?: Friends; slug: string; small?: boolean }) {
  const f = friends?.[slug]
  if (!f || f.count < 1) return null
  return (
    <Link href={f.href} className={small ? `${styles.friendsLink} ${styles.friendsLinkSmall}` : styles.friendsLink}>
      {`See what friends shot (${f.count})`}
    </Link>
  )
}
