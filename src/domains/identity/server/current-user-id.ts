import 'server-only'
import { cache } from 'react'
import { verifiedUser } from './verified-user'

/** The signed-in user's id, verified with Supabase (getUser); null when signed out. Memoised per request. */
export const currentUserId = cache(async (): Promise<string | null> => {
  const { user } = await verifiedUser()
  return user?.id ?? null
})
