import { redirect, unstable_rethrow } from 'next/navigation'
import { Suspense } from 'react'
import { OfflineOwner, openBoards, pendingBoardInviteCount, recentSpins } from '@/domains/challenges'
import { currentShareByDefault, currentUserId, currentUsername, hasUnreadNotifications, incomingFriendRequestCount } from '@/domains/identity'
import { assignmentOptions, loadCatalog } from '@/domains/learning'
import { shotCount, toBoardDestination, toSpinDestination, UploadSheet } from '@/domains/shots'
import { Sidebar, TabBar, TopBar } from './_components/nav'
import styles from './_components/shell.module.css'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [username, userId, catalog, used, spins, boards, shareDefault, friendRequests, boardInvites, unreadNotifications] = await Promise.all([
    currentUsername(),
    currentUserId(),
    loadCatalog(),
    shotCount(),
    // The same 20 newest spins /spin lists; a failed read only leaves them out of the sheet.
    recentSpins().catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('layout: recent spins failed', { message: e instanceof Error ? e.message : 'unknown' })
      return []
    }),
    // Open Boards the learner belongs to; a failed read only leaves them out of the sheet.
    openBoards().catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('layout: open boards failed', { message: e instanceof Error ? e.message : 'unknown' })
      return []
    }),
    currentShareByDefault(),
    // Incoming Friend requests for the nav badge; a failed read only hides the badge.
    incomingFriendRequestCount().catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('layout: friend request count failed', { message: e instanceof Error ? e.message : 'unknown' })
      return null
    }),
    // Pending Board invites for the Boards badge; a failed read only hides the badge.
    pendingBoardInviteCount().catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('layout: board invite count failed', { message: e instanceof Error ? e.message : 'unknown' })
      return null
    }),
    // Any unread Notification for the nav dot; a failed read only hides the dot.
    hasUnreadNotifications().catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('layout: unread notifications failed') // no message: it can carry row data
      return null
    }),
  ])
  if (!username || !userId) redirect('/login') // proxy already redirects signed-out requests; this is the real check
  return (
    <div className={styles.shell}>
      <OfflineOwner userId={userId} />
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <Sidebar username={username} userId={userId} friendRequests={friendRequests} boardInvites={boardInvites} unreadNotifications={unreadNotifications} />
      <TopBar username={username} friendRequests={friendRequests} unreadNotifications={unreadNotifications} />
      <main id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
      <TabBar userId={userId} boardInvites={boardInvites} />
      <Suspense fallback={null}>
        <UploadSheet
          destinations={[...boards.map(toBoardDestination), ...spins.map(toSpinDestination), ...assignmentOptions(catalog)]}
          owner={userId}
          used={used}
          shareByDefault={shareDefault.status === 'loaded' && shareDefault.on}
        />
      </Suspense>
    </div>
  )
}
