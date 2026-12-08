import { redirect } from 'next/navigation'
import { openNotification } from '@/domains/identity'

/**
 * Opens one Notification: marks the caller's own row read and redirects to the database's target path (/friends, /boards or one
 * Board). The query string is never read. A row that is not the caller's, or is gone, lands on the list. Rows link here with a
 * plain anchor, never a prefetched link, because this GET marks the row read. redirect() throws, so nothing is returned.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params
  const result = await openNotification(id)
  if (result.status === 'signed_out') redirect('/login')
  redirect(result.status === 'opened' ? result.path : '/notifications')
}
