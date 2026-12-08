import 'server-only'
import { sendNotification } from 'web-push'
import { serverEnv } from '@/lib/env'
import { createAdminClient } from '@/lib/supabase/admin'
import { notificationPayload, type NotificationKind } from '../domain/notification-text'

// The only module that may use the service role for push (ADR 0041). It performs exactly four operations and nothing else:
// claim `notifications` rows, read `push_subscriptions`, `notification_prefs` and `notification_board_mutes`, read the
// actor's `profiles.display_name`, `boards.name` and `actor_username()`, and delete a dead `push_subscriptions` row.
// Called only from `after()` with the id from getUser(). Logs carry a status or error code, never an endpoint, key,
// payload, name or error message.

const CLAIM_WINDOW_MS = 5 * 60_000 // a direct shot_links insert leaves its row unclaimed; it must not push hours later (DL-0059)

const PREF_COLUMN = {
  friend_request: 'friends',
  friend_accepted: 'friends',
  board_invite: 'board_invites',
  board_shot: 'board_shots',
} as const satisfies Record<NotificationKind, string>

type Claimed = { id: string; user_id: string; kind: NotificationKind; board_id: string | null }
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string }

const isKind = (k: unknown): k is NotificationKind => typeof k === 'string' && k in PREF_COLUMN

const statusOf = (e: unknown): number | null =>
  typeof e === 'object' && e !== null && 'statusCode' in e && typeof e.statusCode === 'number' ? e.statusCode : null

/**
 * Claims the caller's recent, push-due Notifications and pushes each to the recipient's devices. Best effort and never
 * throws: a failure loses the push, not the event. Does nothing unless the three VAPID values and the admin client exist.
 */
export async function dispatchNotifications(actorId: string): Promise<void> {
  try {
    await dispatch(actorId)
  } catch {
    console.error('dispatchNotifications failed') // no message: it can carry an endpoint
  }
}

async function dispatch(actorId: string): Promise<void> {
  const { VAPID_SUBJECT, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = serverEnv()
  if (!VAPID_SUBJECT || !NEXT_PUBLIC_VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return
  const admin = createAdminClient()
  if (!admin) return

  // 1. Claim: the update is the lock, so a second call finds nothing and cannot push twice.
  const now = Date.now()
  const claim = await admin
    .from('notifications')
    .update({ pushed_at: new Date(now).toISOString() })
    .eq('actor_id', actorId)
    .eq('push_due', true)
    .is('pushed_at', null)
    .gt('created_at', new Date(now - CLAIM_WINDOW_MS).toISOString())
    .select('id, user_id, kind, board_id')
  if (claim.error) return void console.error('dispatch claim failed', { code: claim.error.code })
  const rows: Claimed[] = (claim.data ?? []).filter((r: { kind: unknown }) => isKind(r.kind))
  if (rows.length === 0) return

  // 2. Recipients' devices and settings. A failed read sends nothing: a missing prefs read must not override an "off".
  const recipients = [...new Set(rows.map((r) => r.user_id))]
  const [subsRes, prefsRes, mutesRes] = await Promise.all([
    admin.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', recipients),
    admin.from('notification_prefs').select('user_id, friends, board_invites, board_shots').in('user_id', recipients),
    admin.from('notification_board_mutes').select('user_id, board_id').in('user_id', recipients),
  ])
  const failed = [subsRes, prefsRes, mutesRes].find((r) => r.error)
  if (failed?.error) return void console.error('dispatch read failed', { code: failed.error.code })
  const subs: Sub[] = subsRes.data ?? []
  const prefs: Record<string, unknown>[] = prefsRes.data ?? []
  const mutes: { user_id: string; board_id: string }[] = mutesRes.data ?? []

  const wanted = rows.filter((r) => {
    if (!subs.some((s) => s.user_id === r.user_id)) return false
    const column = PREF_COLUMN[r.kind]
    if (prefs.some((p) => p.user_id === r.user_id && p[column] === false)) return false // no prefs row means all on
    return !(r.kind === 'board_shot' && mutes.some((m) => m.user_id === r.user_id && m.board_id === r.board_id))
  })
  if (wanted.length === 0) return

  // 3. Names for the payload: Display name, then Username, then "A member" (ADR 0041 name rule).
  const profile = await admin.from('profiles').select('display_name').eq('id', actorId).maybeSingle()
  let actorName: string | null = typeof profile.data?.display_name === 'string' ? profile.data.display_name.trim() || null : null
  if (!actorName) {
    const username = await admin.rpc('actor_username', { p_user_id: actorId })
    actorName = !username.error && typeof username.data === 'string' && username.data ? username.data : null
  }
  const boardIds = [...new Set(wanted.flatMap((r) => (r.board_id ? [r.board_id] : [])))]
  const boards = boardIds.length ? await admin.from('boards').select('id, name').in('id', boardIds) : null
  if (boards?.error) console.error('dispatch boards read failed', { code: boards.error.code })
  const boardName = (id: string | null): string | null => {
    const name: unknown = boards?.error ? null : (boards?.data ?? []).find((b: { id: string }) => b.id === id)?.name
    return typeof name === 'string' && name ? name : null
  }

  // 4. Send. One dead or failing device never stops the next.
  const vapidDetails = { subject: VAPID_SUBJECT, publicKey: NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY }
  const gone = new Set<string>()
  for (const row of wanted) {
    const title = boardName(row.board_id)
    if (title === null && (row.kind === 'board_invite' || row.kind === 'board_shot')) continue // no Board title, no push; the row stays claimed
    const payload = JSON.stringify(
      notificationPayload({ id: row.id, kind: row.kind, actorName: actorName ?? 'A member', boardName: title }),
    )
    for (const sub of subs.filter((s) => s.user_id === row.user_id && !gone.has(s.id))) {
      try {
        await sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { vapidDetails, timeout: 10_000, TTL: 86_400, urgency: 'normal' })
      } catch (e) {
        const status = statusOf(e)
        console.error('push failed', { status })
        if (status === 404 || status === 410) {
          gone.add(sub.id)
          const del = await admin.from('push_subscriptions').delete().eq('id', sub.id)
          if (del.error) console.error('push subscription delete failed', { code: del.error.code })
        }
      }
    }
  }
}
