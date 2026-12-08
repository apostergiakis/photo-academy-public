import 'server-only'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { notificationRows, type NotificationRowModel } from '../domain/notification-list'
import { verifiedUser } from './verified-user'

export type NotificationList = { status: 'loaded'; rows: NotificationRowModel[] } | { status: 'error' }
export type MarkAllState = { status: 'idle' } | { status: 'done' } | { status: 'error' }

/** The signed-in user's Notifications, newest first, as list rows (my_notifications under the session). Signed out or a failed read is error. */
export async function myNotifications(): Promise<NotificationList> {
  try {
    const { supabase, user } = await verifiedUser()
    if (!user) return { status: 'error' }
    const { data, error } = await supabase.rpc('my_notifications')
    if (error) {
      console.error('myNotifications failed', { code: error.code })
      return { status: 'error' }
    }
    return { status: 'loaded', rows: notificationRows(data) }
  } catch {
    console.error('myNotifications failed') // no message: it can carry row data
    return { status: 'error' }
  }
}

/** True when the signed-in user has an unread Notification (signed out: false). A failed read throws, so the layout can hide the dot. */
export async function hasUnreadNotifications(): Promise<boolean> {
  const { supabase, user } = await verifiedUser()
  if (!user) return false
  // One row is enough, and this avoids pulling (and mapping) the whole list on every navigation.
  const { data, error } = await supabase.from('notifications').select('id').is('read_at', null).limit(1)
  if (error) {
    console.error('hasUnreadNotifications failed', { code: error.code })
    throw new Error('hasUnreadNotifications failed')
  }
  return data.length > 0
}

/** Marks every Notification of the caller read. The form carries nothing: no id, no user. */
export async function markAllNotificationsReadAction(_prev: MarkAllState, _formData: FormData): Promise<MarkAllState> {
  'use server'
  const { supabase, user } = await verifiedUser()
  if (!user) return { status: 'error' }
  const { error } = await supabase.rpc('mark_notifications_read')
  if (error) {
    console.error('markAllNotificationsRead failed', { code: error.code })
    return { status: 'error' }
  }
  revalidatePath('/', 'layout') // the nav dot
  return { status: 'done' }
}

// The database's own target_path, allowed only as one of the three places a Notification opens.
const TARGET = /^\/(?:friends|boards|boards\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

export type OpenResult = { status: 'signed_out' } | { status: 'gone' } | { status: 'opened'; path: string }

/**
 * For the open route: finds the caller's own row (my_notifications, so another member's id matches nothing), marks it read, and
 * returns the allowlisted database target. A failed mark still opens the target: reading is what matters.
 */
export async function openNotification(rawId: unknown): Promise<OpenResult> {
  const id = z.uuid().safeParse(rawId)
  if (!id.success) return { status: 'gone' }
  const { supabase, user } = await verifiedUser()
  if (!user) return { status: 'signed_out' }
  const { data, error } = await supabase.rpc('my_notifications')
  if (error) {
    console.error('openNotification read failed', { code: error.code })
    return { status: 'gone' }
  }
  const row = data.find((r) => r.id.toLowerCase() === id.data.toLowerCase())
  if (!row) return { status: 'gone' }
  const marked = await supabase.rpc('mark_notifications_read', { p_id: row.id })
  if (marked.error) console.error('openNotification mark failed', { code: marked.error.code })
  else revalidatePath('/', 'layout')
  return { status: 'opened', path: TARGET.test(row.target_path) ? row.target_path : '/notifications' }
}
