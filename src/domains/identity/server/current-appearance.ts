import 'server-only'
import { cache } from 'react'
import { verifiedUser } from './verified-user'
import { themeAttributes, type Accent, type Scheme } from '../domain/theme'

export type CurrentAppearance = { status: 'loaded'; accent: Accent; scheme: Scheme } | { status: 'error' } | null

/**
 * The signed-in user's saved accent and scheme (getUser, then an RLS-scoped read); null when signed out.
 * No redirect: the root layout calls it for public pages too (/login, /offline). Memoised per request.
 */
export const currentAppearance = cache(async (): Promise<CurrentAppearance> => {
  const { supabase, user } = await verifiedUser()
  if (!user) return null

  const { data, error } = await supabase.from('profiles').select('theme_accent, theme_scheme').eq('id', user.id).single()
  if (error) {
    console.error('currentAppearance failed', { code: error.code })
    return { status: 'error' }
  }
  const attrs = themeAttributes(data) // allowlist: only known values ever reach <html>
  return { status: 'loaded', accent: attrs['data-accent'], scheme: attrs['data-scheme'] }
})
