import 'server-only'
import { cache } from 'react'
import { verifiedUser } from './verified-user'

export type CurrentShareByDefault = { status: 'loaded'; on: boolean } | { status: 'error' }

/** The signed-in user's share-by-default setting (getUser, then an RLS-scoped read); signed out or a failed read is error. Memoised per request so Me and the layout share one read. */
export const currentShareByDefault = cache(async (): Promise<CurrentShareByDefault> => {
  const { supabase, user } = await verifiedUser()
  if (!user) return { status: 'error' }

  const { data, error } = await supabase.from('profiles').select('share_by_default').eq('id', user.id).single()
  if (error) {
    console.error('currentShareByDefault failed', { code: error.code })
    return { status: 'error' }
  }
  return { status: 'loaded', on: data.share_by_default }
})
