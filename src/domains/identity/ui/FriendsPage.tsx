import { groupFriends, FRIENDS_PAGE_COPY as COPY, type FriendsSectionKey } from '../domain/friends-page-model'
import type { Friend } from '../domain/friends'
import { removeFriendAction, respondFriendRequestAction, sendFriendRequestAction, undoDeclineAction } from '../server/friend-actions'
import { AddFriendForm } from './AddFriendForm'
import { FriendRows } from './FriendRows'
import { FriendsLive } from './FriendsLive'
import styles from './friends.module.css'

const SECTIONS: Record<FriendsSectionKey, { id: string; heading: string }> = {
  requests: { id: 'friends-requests-heading', heading: COPY.requestsHeading },
  declined: { id: 'friends-declined-heading', heading: COPY.declinedHeading },
  friends: { id: 'friends-list-heading', heading: COPY.friendsHeading },
  requested: { id: 'friends-requested-heading', heading: COPY.requestedHeading },
}
const actions = { respond: respondFriendRequestAction, undo: undoDeclineAction, remove: removeFriendAction }

/** The /friends page: the Add a friend form, the status line, then Requests, Declined, Friends and Requested when they have rows. */
export function FriendsPage({ rows }: { rows: Friend[] }) {
  const { sections, empty } = groupFriends(rows)
  return (
    <div className={styles.page}>
      <h1 id="friends-title" tabIndex={-1} className={styles.title}>
        {COPY.heading}
      </h1>
      {empty && <p className={styles.lead}>{COPY.empty}</p>}
      <FriendsLive>
        <AddFriendForm action={sendFriendRequestAction} />
        {sections.map(({ key, rows }) => (
          <section key={key} aria-labelledby={SECTIONS[key].id} className={styles.section}>
            <h2 id={SECTIONS[key].id} className={styles.heading}>
              {SECTIONS[key].heading}
            </h2>
            {key === 'declined' && (
              <p id="friends-declined-help" className={styles.help}>
                {COPY.declinedHelp}
              </p>
            )}
            <FriendRows rows={rows.map(({ username, displayName, state }) => ({ username, displayName, state }))} headingId={SECTIONS[key].id} actions={actions} />
          </section>
        ))}
      </FriendsLive>
    </div>
  )
}
