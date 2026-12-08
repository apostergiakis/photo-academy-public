import 'server-only'
import { revalidatePath } from 'next/cache'
import type { TablesUpdate } from '@/lib/database.types'
import { parseNotificationPref, type NotificationPrefState } from '../domain/notification-settings'
import { verifiedUser } from './verified-user'

export type CurrentNotificationPrefs =
  | { status: 'loaded'; friends: boolean; board_invites: boolean; board_shots: boolean }
  | { status: 'error' }

/** The signed-in user's notification switches (getUser, then an RLS-scoped read). No row means every kind is on (G4); signed out or a failed read is error. */
export async function currentNotificationPrefs(): Promise<CurrentNotificationPrefs> {
  const { supabase, user } = await verifiedUser()
  if (!user) return { status: 'error' }
  const { data, error } = await supabase
    .from('notification_prefs')
    .select('friends, board_invites, board_shots')
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) {
    console.error('currentNotificationPrefs failed', { code: error.code })
    return { status: 'error' }
  }
  const row = Array.isArray(data) ? data[0] : data
  return {
    status: 'loaded',
    friends: row?.friends ?? true,
    board_invites: row?.board_invites ?? true,
    board_shots: row?.board_shots ?? true,
  }
}

/**
 * Saves one notification switch for the caller. The form posts exactly one kind field ("true" or "false"); the write is
 * the caller's own row (id from getUser) and that one column, so the other two keep their value (or default to on on a first save).
 */
export async function updateNotificationPref(_prev: NotificationPrefState, formData: FormData): Promise<NotificationPrefState> {
  'use server'
  const choice = parseNotificationPref(formData)
  if (!choice) return { status: 'error' }
  const { supabase, user } = await verifiedUser()
  if (!user) return { status: 'error' }

  // update-then-insert: the caller has UPDATE on the three switches only, so an upsert (which also sets user_id) is refused.
  const patch: TablesUpdate<'notification_prefs'> = { [choice.kind]: choice.on }
  const update = async () => {
    const { data, error } = await supabase.from('notification_prefs').update(patch).eq('user_id', user.id).select('user_id')
    return { error, found: (data?.length ?? 0) > 0 }
  }
  let result = await update()
  if (!result.error && !result.found) {
    const { error } = await supabase.from('notification_prefs').insert({ user_id: user.id, ...patch })
    if (error?.code === '23505') result = await update() // a concurrent first save created the row; retry once
    else result = { error, found: true }
  }
  if (result.error) {
    console.error('updateNotificationPref failed', { code: result.error.code })
    return { status: 'error' }
  }
  revalidatePath('/me')
  return { status: 'saved', kind: choice.kind, on: choice.on }
}
