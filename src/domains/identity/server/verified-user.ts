import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

/**
 * The request's user-scoped Supabase client and its verified user (getUser, never getSession); user is null when
 * signed out. Memoised per request so the layout, viewport and page readers share one Auth round trip.
 */
export const verifiedUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
})
