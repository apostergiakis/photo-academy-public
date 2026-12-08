import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { BookmarkRow } from '../domain/bookmarks'

/** The signed-in learner's Bookmarks (RLS: own rows only); signed out gives empty, a DB error throws. */
export const loadBookmarks = cache(async (): Promise<BookmarkRow[]> => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('lesson_bookmarks').select('lesson_slug, created_at').eq('user_id', user.id)
  if (error) {
    console.error('loadBookmarks failed', { code: error.code })
    throw new Error('loadBookmarks failed')
  }
  return data
})
