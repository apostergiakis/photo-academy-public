'use server'

import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { ReshootRead } from '../domain/upload-sheet-model'
import { shotDate } from '../domain/walls'

/** The upload sheet's one read of a reshoot's old shot: its date label and first assignment link. Owner-filtered on top of RLS; `gone` when it is not the caller's or deleted, `unavailable` for a bad id, signed out or a failed read. */
export async function reshootSource(shotId: unknown): Promise<Exclude<ReshootRead, { status: 'finding' }>> {
  const parsed = z.uuid().safeParse(shotId)
  if (!parsed.success) return { status: 'unavailable' }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { status: 'unavailable' }
  const { data, error } = await supabase
    .from('shots')
    .select('created_at, taken_at, shot_links(assignment_slug)')
    .eq('id', parsed.data)
    .eq('owner_id', user.id)
    .order('assignment_slug', { referencedTable: 'shot_links' }) // "first" link: a stable order
    .maybeSingle()
  if (error) {
    console.error('reshootSource failed', { code: error.code })
    return { status: 'unavailable' }
  }
  if (!data) return { status: 'gone' }
  return { status: 'ready', date: shotDate({ takenAt: data.taken_at, createdAt: data.created_at }), slug: data.shot_links[0]?.assignment_slug ?? null }
}
