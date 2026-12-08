'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { MarkReadState } from '../domain/progress'
import { loadCatalog } from './catalog'

const Input = z.object({ lesson: z.string().max(100) })

/** Marks one lesson as read for the signed-in learner; read is sticky and repeating it is harmless. */
export async function markLessonRead(_prev: MarkReadState, formData: FormData): Promise<MarkReadState> {
  const error = { status: 'error' } as const
  // Server actions are public endpoints: the argument is untrusted until it is a FormData with a short text field.
  if (!(formData instanceof FormData)) return error
  const input = Input.safeParse({ lesson: formData.get('lesson') })
  if (!input.success) return error
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return error
  const catalog = await loadCatalog()
  if (!catalog.lessons.some((l) => l.slug === input.data.lesson)) return error
  const { error: dbError } = await supabase
    .from('lesson_progress')
    .upsert([{ user_id: user.id, lesson_slug: input.data.lesson }], { onConflict: 'user_id,lesson_slug', ignoreDuplicates: true })
  if (dbError) {
    console.error('markLessonRead failed', { code: dbError.code })
    return error
  }
  revalidatePath('/learn', 'layout')
  return { status: 'read' }
}
