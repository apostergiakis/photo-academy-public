'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { BookmarkState } from '../domain/bookmarks'
import { loadCatalog } from './catalog'

// `bookmarked` is the desired state, so repeating a request (double tap, retry) is idempotent.
const Input = z.object({ lesson: z.string().max(100), bookmarked: z.enum(['true', 'false']) })

/** Bookmarks or un-bookmarks one lesson for the signed-in learner; the desired state is in the form, so repeats are harmless. */
export async function toggleBookmark(_prev: BookmarkState, formData: FormData): Promise<BookmarkState> {
  const error = { status: 'error' } as const
  // Server actions are public endpoints: the argument is untrusted until it is a FormData with two short text fields.
  if (!(formData instanceof FormData)) return error
  const input = Input.safeParse({ lesson: formData.get('lesson'), bookmarked: formData.get('bookmarked') })
  if (!input.success) return error
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return error
  const catalog = await loadCatalog()
  if (!catalog.lessons.some((l) => l.slug === input.data.lesson)) return error
  const save = input.data.bookmarked === 'true'
  const table = supabase.from('lesson_bookmarks')
  const { error: dbError } = save
    ? await table.upsert([{ user_id: user.id, lesson_slug: input.data.lesson }], { onConflict: 'user_id,lesson_slug', ignoreDuplicates: true })
    : await table.delete().eq('user_id', user.id).eq('lesson_slug', input.data.lesson)
  if (dbError) {
    console.error('toggleBookmark failed', { code: dbError.code })
    return error
  }
  revalidatePath('/learn', 'layout')
  return { status: save ? 'saved' : 'removed' }
}
