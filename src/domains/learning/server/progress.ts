import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { Progress } from '../domain/progress'

/** The signed-in learner's read lessons (latest first) and completed assignments (RLS: own rows only); signed out gives empty, a DB error throws. */
export const loadProgress = cache(async (): Promise<Progress> => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { readLessons: new Set(), completedAssignments: new Set(), readOrder: [] }
  const [lessons, assignments] = await Promise.all([
    supabase.from('lesson_progress').select('lesson_slug, read_at').eq('user_id', user.id).order('read_at', { ascending: false }).order('lesson_slug', { ascending: true }),
    supabase.from('assignment_progress').select('assignment_slug').eq('user_id', user.id),
  ])
  if (lessons.error || assignments.error) {
    console.error('loadProgress failed', { code: (lessons.error ?? assignments.error)?.code })
    throw new Error('loadProgress failed')
  }
  return {
    readLessons: new Set(lessons.data.map((r) => r.lesson_slug)),
    completedAssignments: new Set(assignments.data.map((r) => r.assignment_slug)),
    readOrder: lessons.data.map((r) => r.lesson_slug),
  }
})
