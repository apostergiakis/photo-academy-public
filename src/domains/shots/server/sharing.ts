'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

export type SetShotSharedState =
  | { status: 'idle' }
  | { status: 'ok'; shotId: string; shared: boolean }
  | { status: 'not_found' | 'unauthenticated' | 'invalid' | 'server_error' }

// `shared` is the exact string "true" or "false": a form field is text, and anything else is refused.
const input = z.object({ shotId: z.uuid(), shared: z.enum(['true', 'false']) })

/** Shares or unshares one of the caller's Shots (`is_shared` only); never answers with database text, revalidates only on success. */
export async function setShotShared(_prev: SetShotSharedState, formData: FormData): Promise<SetShotSharedState> {
  if (!(formData instanceof FormData)) return { status: 'invalid' }
  const parsed = input.safeParse({ shotId: formData.get('shotId'), shared: formData.get('shared') })
  if (!parsed.success) return { status: 'invalid' }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { status: 'unauthenticated' }

  const { shotId } = parsed.data
  const shared = parsed.data.shared === 'true'
  // RLS and the column grant are the gate; the owner filter is belt and braces, and .select() exposes a no-op as zero rows.
  const { data, error } = await supabase.from('shots').update({ is_shared: shared }).eq('id', shotId).eq('owner_id', user.id).select('id')
  if (error) {
    console.error('setShotShared failed', { code: error.code }) // code only: DB messages can carry row data
    return { status: 'server_error' }
  }
  if (!data || data.length === 0) return { status: 'not_found' }
  revalidatePath('/', 'layout') // every wall and My shots show the badge
  return { status: 'ok', shotId, shared }
}
