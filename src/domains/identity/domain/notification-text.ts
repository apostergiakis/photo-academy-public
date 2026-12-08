export type NotificationKind = 'friend_request' | 'friend_accepted' | 'board_invite' | 'board_shot'

export type NotificationPayload = { title: string; body: string; url: string }

/** The one sentence for a Notification, shared by the push and the list so the lock screen and the list cannot drift. */
export function notificationBody(input: { kind: NotificationKind; actorName: string; boardName: string | null }): string {
  const { kind, actorName, boardName } = input
  return {
    friend_request: `${actorName} sent you a friend request`,
    friend_accepted: `${actorName} accepted your friend request`,
    board_invite: `${actorName} invited you to ${boardName}`,
    board_shot: `${actorName} posted a shot to ${boardName}`,
  }[kind]
}

/** The lock-screen text for one Notification: names the actor and, for Board kinds, the Board title (G6); no ids or images. */
export function notificationPayload(input: {
  id: string
  kind: NotificationKind
  actorName: string
  boardName: string | null
}): NotificationPayload {
  return { title: 'Photo Academy', body: notificationBody(input), url: `/notifications/open/${input.id}` }
}
