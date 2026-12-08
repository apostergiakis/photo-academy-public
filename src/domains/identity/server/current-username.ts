import 'server-only'
import { cache } from 'react'
import { verifiedUser } from './verified-user'
import { usernameFromAuthEmail } from '../domain/username'

/** The signed-in user's username, verified with Supabase (getUser); null when signed out. Memoised per request. */
export const currentUsername = cache(async (): Promise<string | null> => {
  const { user } = await verifiedUser()
  return usernameFromAuthEmail(user?.email)
})
