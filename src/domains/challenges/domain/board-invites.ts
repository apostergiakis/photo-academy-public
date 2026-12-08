/** An invite the signed-in user received, as `my_board_invites` returns it (no user ids). */
export type BoardInvite = { boardId: string; boardName: string; inviterUsername: string; inviterDisplayName: string | null; createdAt: string }

/** An accepted Friend the Board's owner can invite, as `board_invitable_friends` returns it (no user ids). */
export type InvitableFriend = { username: string; displayName: string | null; state: 'invitable' | 'invited' }
