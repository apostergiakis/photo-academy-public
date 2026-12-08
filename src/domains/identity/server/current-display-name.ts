import 'server-only'
import { cache } from 'react'
import { verifiedUser } from './verified-user'

export type CurrentDisplayName = { status: 'loaded'; name: string | null } | { status: 'error' }

/** The signed-in user's "Name on boards" (getUser, then an RLS-scoped read); signed out or a failed read is error. */
export const currentDisplayName = cache(async (): Promise<CurrentDisplayName> => {
  const { supabase, user } = await verifiedUser()
  if (!user) return { status: 'error' }
  const { data, error } = await supabase.from('profiles').select('display_name').eq('id', user.id).single()
  if (error) {
    console.error('currentDisplayName failed', { code: error.code })
    return { status: 'error' }
  }
  return { status: 'loaded', name: data.display_name }
})
