import type { Metadata } from 'next'
import { markAllNotificationsReadAction, myNotifications, NOTIFICATION_LIST_COPY, NotificationList } from '@/domains/identity'

export const metadata: Metadata = { title: NOTIFICATION_LIST_COPY.title }

export default async function Page() {
  const result = await myNotifications()
  if (result.status === 'error') throw new Error('notifications read failed') // notifications/error.tsx
  return <NotificationList rows={result.rows} now={new Date()} action={markAllNotificationsReadAction} />
}
