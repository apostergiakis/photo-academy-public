import { Suspense } from 'react'
import { Bell, BookOpen, Camera, Dices, Image as ImageIcon, UserPlus, Users } from 'lucide-react'
import { PostShotsLink } from '@/domains/shots'
import { ActiveLink } from './ActiveLink'
import { CountBadge } from './CountBadge'
import { UnreadDot } from './UnreadDot'
import { UpNext } from './up-next'
import styles from './shell.module.css'

const ITEMS = [
  { href: '/learn', label: 'Learn', Icon: BookOpen },
  { href: '/spin', label: 'Spin', Icon: Dices },
  { href: '/boards', label: 'Boards', Icon: Users },
  { href: '/shots', label: 'My shots', Icon: ImageIcon },
] as const

const icon = { 'aria-hidden': true, strokeWidth: 1.75 } as const

/** Laptop (>= 1024 px): wordmark, Primary nav, Me link. */
export function Sidebar({ username, userId, friendRequests, boardInvites = null, unreadNotifications = null }: { username: string; userId: string; friendRequests: number | null; boardInvites?: number | null; unreadNotifications?: boolean | null }) {
  // Friends and Notifications are sidebar-only (no fifth or sixth tab), so they sit right after Boards here instead of in ITEMS.
  const item = ({ href, label, Icon }: (typeof ITEMS)[number]) => (
    <li key={href}>
      <ActiveLink href={href} className={styles.item} activeClassName={styles.active}>
        <Icon {...icon} size={18} />
        {label}
        {href === '/boards' && <CountBadge count={boardInvites} one="invite" other="invites" />}
      </ActiveLink>
    </li>
  )
  return (
    <header className={styles.sidebar}>
      <p className={styles.wordmark}>
        Photo <em>Academy</em>
      </p>
      <nav aria-label="Primary" className={styles.sidebarNav}>
        <ul>
          {ITEMS.flatMap((it) =>
            it.href === '/boards'
              ? [
                  item(it),
                  <li key="/friends">
                    <ActiveLink href="/friends" className={styles.item} activeClassName={styles.active}>
                      <UserPlus {...icon} size={18} />
                      Friends
                      <CountBadge count={friendRequests} one="request" other="requests" />
                    </ActiveLink>
                  </li>,
                  <li key="/notifications">
                    <ActiveLink href="/notifications" className={styles.item} activeClassName={styles.active}>
                      <Bell {...icon} size={18} />
                      Notifications
                      <UnreadDot unread={unreadNotifications} />
                    </ActiveLink>
                  </li>,
                ]
              : [item(it)],
          )}
        </ul>
        <PostShotsLink owner={userId} className={styles.postLink}>
          <Camera {...icon} size={18} />
          Post shots
        </PostShotsLink>
        <Suspense fallback={null}>
          <UpNext />
        </Suspense>
        <ActiveLink href="/me" label={`Me, ${username}`} className={styles.item} activeClassName={styles.active}>
          <span className={`${styles.monogram} ${styles.monogramSmall}`} aria-hidden="true">
            {username[0]?.toUpperCase()}
          </span>
          <span className={styles.username}>{username}</span>
        </ActiveLink>
      </nav>
    </header>
  )
}

/** Phone and tablet (< 1024 px): top bar with the Friends, Notifications (icon only) and Me links. */
export function TopBar({ username, friendRequests, unreadNotifications = null }: { username: string; friendRequests: number | null; unreadNotifications?: boolean | null }) {
  return (
    <header className={styles.topbar}>
      <ActiveLink href="/friends" className={styles.friendsLink} activeClassName={styles.active}>
        <UserPlus {...icon} size={20} />
        Friends
        <CountBadge count={friendRequests} one="request" other="requests" />
      </ActiveLink>
      <ActiveLink href="/notifications" className={styles.bellLink} activeClassName={styles.bellActive}>
        <Bell {...icon} size={20} />
        <span className={styles.visuallyHidden}>Notifications</span>
        <UnreadDot unread={unreadNotifications} />
      </ActiveLink>
      <ActiveLink href="/me" label={`Me, ${username}`} className={styles.meLink} activeClassName={styles.meActive}>
        <span className={styles.monogram} aria-hidden="true">
          {username[0]?.toUpperCase()}
        </span>
      </ActiveLink>
    </header>
  )
}

/** Phone and tablet (< 1024 px): bottom tab bar, camera link to the upload sheet in the centre. */
export function TabBar({ userId, boardInvites = null }: { userId: string; boardInvites?: number | null }) {
  const tab = ({ href, label, Icon }: (typeof ITEMS)[number]) => (
    <li key={href}>
      <ActiveLink href={href} className={styles.tab} activeClassName={styles.active}>
        <Icon {...icon} size={20} />
        {label}
        {href === '/boards' && <CountBadge count={boardInvites} one="invite" other="invites" />}
      </ActiveLink>
    </li>
  )
  return (
    <nav aria-label="Primary" className={styles.tabbar}>
      <ul>
        {ITEMS.slice(0, 2).map(tab)}
        <li className={styles.cameraCell}>
          <PostShotsLink owner={userId} className={styles.camera}>
            <Camera {...icon} size={22} />
          </PostShotsLink>
        </li>
        {ITEMS.slice(2).map(tab)}
      </ul>
    </nav>
  )
}
