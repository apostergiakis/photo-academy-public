'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { ResolveState } from '../domain/admin-review'

const input = z.object({ shotId: z.uuid(), action: z.enum(['restored', 'removed']) })

/** Restores a reported Shot or removes it from Everyone and closes its Reports, through the admin-only RPC (the RPC and RLS are the gate, not the page). Answers a status, never database text. */
export async function resolveShotReports(_prev: ResolveState, formData: FormData): Promise<ResolveState> {
  if (!(formData instanceof FormData)) return { status: 'invalid' }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { status: 'not_admin' }
  const parsed = input.safeParse({ shotId: formData.get('shotId'), action: formData.get('action') })
  if (!parsed.success) return { status: 'invalid' }
  try {
    const { error } = await supabase.rpc('resolve_shot_reports', { p_shot_id: parsed.data.shotId, p_action: parsed.data.action })
    if (error) {
      if (error.code === '42501') return { status: 'not_admin' }
      if (error.code === 'P0002') return { status: 'gone' }
      if (error.code === '22023') return { status: 'invalid' }
      console.error('resolveShotReports failed', { code: error.code }) // code only: DB messages can carry row data
      return { status: 'error' }
    }
  } catch {
    console.error('resolveShotReports failed')
    return { status: 'error' }
  }
  revalidatePath('/admin/reports')
  return { status: 'ok' }
}
