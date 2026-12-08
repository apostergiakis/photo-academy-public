import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { shotKeys } from '../domain/keys'
import { signGet } from './r2'

/** Signed GET URLs for the given Shots the caller may read; an id RLS does not return is simply absent. */
export async function shotImageUrls(shotIds: string[]): Promise<Map<string, { full: string; thumb: string }>> {
  if (shotIds.length === 0) return new Map()
  const supabase = await createClient()
  // Re-select through RLS: only keys of rows the caller can read are ever signed (ADR 0009).
  const { data, error } = await supabase.from('shots').select('id, owner_id').in('id', shotIds)
  if (error) {
    console.error('shotImageUrls failed', { code: error.code })
    throw new Error('shotImageUrls failed')
  }
  const entries = await Promise.all(
    data.map(async (row) => {
      const keys = shotKeys(row.owner_id, row.id)
      const [full, thumb] = await Promise.all([signGet(keys.full), signGet(keys.thumb)])
      return [row.id, { full, thumb }] as const
    }),
  )
  return new Map(entries)
}
