'use server'

import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { REPORT_REASONS, type ReportState } from '../domain/report-reasons'

const input = z.object({ shotId: z.uuid(), reason: z.literal(REPORT_REASONS.map((r) => r.value)) })

/** Reports another member's Shot (inserts `shot_id` and `reason` only; the reporter is the column default). The first report hides it from Everyone, so RLS answers a repeat with 42501 (`gone`). */
export async function reportShot(_prev: ReportState, formData: FormData): Promise<ReportState> {
  if (!(formData instanceof FormData)) return { status: 'invalid' }
  const parsed = input.safeParse({ shotId: formData.get('shotId'), reason: formData.get('reason') })
  if (!parsed.success) return { status: 'invalid' }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { status: 'unauthenticated' }
  // No .select(): the reporter holds no read grant on reports, so a returning insert would fail.
  const { error } = await supabase.from('reports').insert({ shot_id: parsed.data.shotId, reason: parsed.data.reason })
  if (error) {
    if (error.code === '23505') return { status: 'already' }
    if (error.code === '42501') return { status: 'gone' }
    console.error('reportShot failed', { code: error.code }) // code only: DB messages can carry row data
    return { status: 'error' }
  }
  // No revalidatePath: the report hides the Shot, so a re-render would replace the open lightbox
  // with ShotGone before the reporter reads the confirmation. Back is a Link and refetches the wall.
  return { status: 'reported' }
}
