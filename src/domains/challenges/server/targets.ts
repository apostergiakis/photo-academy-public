'use server'
import 'server-only'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { TargetResult } from '../domain/member-targets-model'
import { MAX_PROMPT_REF_LENGTH } from '../domain/limits'
import { drawTarget, setTarget, startSwap } from './target-draw'

export type { TargetResult }

// Public endpoints: each checks getUser() first, parses its input with Zod, and leaves every rule to set_member_target /
// start_swap (RLS and the RPCs decide who may). The text of a target always comes from the server's built-in decks.
const ids = z.object({ boardId: z.uuid(), memberId: z.uuid() })
const withRef = ids.extend({ ref: z.string().min(1).max(MAX_PROMPT_REF_LENGTH) })
const boardOnly = z.object({ boardId: z.uuid() })

async function signedIn() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user ? { supabase, userId: user.id } : null
}
const NOT_ALLOWED: TargetResult = { ok: false, error: 'not_allowed' }
const INVALID: TargetResult = { ok: false, error: 'invalid' }

/** Spin, self or swap: draws a target for the member on the server, from the Board's built-in decks, avoiding repeats. */
export async function drawTargetAction(input: { boardId: string; memberId: string }): Promise<TargetResult> {
  const auth = await signedIn()
  if (!auth) return NOT_ALLOWED
  const parsed = ids.safeParse(input)
  return parsed.success ? drawTarget(auth.supabase, parsed.data.boardId, parsed.data.memberId, auth.userId) : INVALID
}

/** Creator mode: the creator sets a member's target to a Prompt of the Board's decks; the ref is all that is sent. */
export async function setTargetAction(input: { boardId: string; memberId: string; ref: string }): Promise<TargetResult> {
  const auth = await signedIn()
  if (!auth) return NOT_ALLOWED
  const parsed = withRef.safeParse(input)
  return parsed.success ? setTarget(auth.supabase, parsed.data.boardId, parsed.data.memberId, parsed.data.ref) : INVALID
}

/** The creator starts the Blind Swap: the server pairs the members and joining closes. */
export async function startSwapAction(input: { boardId: string }): Promise<TargetResult> {
  const auth = await signedIn()
  if (!auth) return NOT_ALLOWED
  const parsed = boardOnly.safeParse(input)
  return parsed.success ? startSwap(auth.supabase, parsed.data.boardId) : INVALID
}
