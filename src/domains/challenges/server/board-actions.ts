'use server'
import 'server-only'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { closeBoard, removeBoardMember, type BoardError } from './boards'

// Board page actions (design spec B6 §7). Public endpoints: each authenticates and validates through the boards.ts
// wrappers, which Zod-parse the ids, call the B2 RPCs and map errcodes. The database re-checks every rule.
type Result = { ok: true } | { ok: false; error: BoardError }

const removeInput = z.object({ boardId: z.uuid(), userId: z.uuid() })

/** The creator closes the Board. */
export async function closeBoardAction(boardId: unknown): Promise<Result> {
  return closeBoard(boardId)
}

/** A member leaves: the server passes the signed-in user's own id, never one from the client. */
export async function leaveBoardAction(boardId: unknown): Promise<Result> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthenticated' }
  const left = await removeBoardMember(boardId, user.id)
  if (left.ok) revalidatePath('/', 'layout') // the left Board must leave the upload sheet's destinations
  return left
}

/** The creator removes a member (the RPC also rotates the Board code). */
export async function removeMemberAction(input: unknown): Promise<Result> {
  const parsed = removeInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  return removeBoardMember(parsed.data.boardId, parsed.data.userId)
}
