import 'server-only'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { BoardMuteState } from '../domain/board-mute'
import { verifiedUser } from './verified-user'

const inputSchema = z.object({ board_id: z.uuid(), muted: z.enum(['true', 'false']) })

/** Whether the signed-in user muted this Board (their own row, under RLS). A failed read throws so the page can show the load-error state. */
export async function boardMuted(boardId: string): Promise<boolean> {
  const { supabase, user } = await verifiedUser()
  if (!user) return false
  const { data, error } = await supabase.from('notification_board_mutes').select('board_id').eq('user_id', user.id).eq('board_id', boardId).maybeSingle()
  if (error) {
    console.error('boardMuted failed', { code: error.code })
    throw new Error('boardMuted failed')
  }
  return Array.isArray(data) ? data.length > 0 : data !== null
}

/**
 * Mutes or unmutes a Board's new-shot notifications for the caller. Mute inserts the caller's row (RLS requires membership;
 * there is no update grant, so never an upsert); unmute deletes it. Both are idempotent.
 */
export async function setBoardMuted(_prev: BoardMuteState, formData: FormData): Promise<BoardMuteState> {
  'use server'
  const parsed = formData instanceof FormData ? inputSchema.safeParse({ board_id: formData.get('board_id'), muted: formData.get('muted') }) : null
  if (!parsed?.success) return { status: 'error' }
  const { supabase, user } = await verifiedUser()
  if (!user) return { status: 'error' }

  const { board_id } = parsed.data
  const muted = parsed.data.muted === 'true'
  const { error } = muted
    ? await supabase.from('notification_board_mutes').insert({ user_id: user.id, board_id })
    : await supabase.from('notification_board_mutes').delete().eq('user_id', user.id).eq('board_id', board_id)
  // 23505: the row already exists, so the Board is already muted.
  if (error && !(muted && error.code === '23505')) {
    console.error('setBoardMuted failed', { code: error.code })
    return { status: 'error' }
  }
  revalidatePath(`/boards/${board_id}`)
  return { status: 'saved', muted }
}
