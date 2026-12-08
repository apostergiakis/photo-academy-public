'use server'
import { headers } from 'next/headers'
import { z } from 'zod'
import type { Database } from '@/lib/database.types'
import { createClient } from '@/lib/supabase/server'

export type PushActionError = 'unauthenticated' | 'invalid' | 'unsupported' | 'server_error'
type Result = { ok: true } | { ok: false; error: PushActionError }

// https only, no whitespace or backslash; the database allowlists the host (DL-0065) and re-checks everything.
const endpoint = z.string().max(2048).regex(/^https:\/\/[^\s\\]+$/)
const base64url = (max: number) => z.string().min(1).max(max).regex(/^[A-Za-z0-9_-]+$/)
const subscriptionSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: base64url(200), auth: base64url(100) }),
})
const endpointSchema = z.object({ endpoint })

type Args = Database['public']['Functions']['register_push_subscription']['Args']

/**
 * Registers this device's PushSubscription.toJSON() for the signed-in user through register_push_subscription (the user's
 * session, never the admin client). The caller comes from getUser(); extra input fields are dropped.
 */
export async function savePushSubscription(raw: unknown): Promise<Result> {
  const parsed = subscriptionSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthenticated' }

  const userAgent = (await headers()).get('user-agent')?.slice(0, 500) || null // the column's CHECK
  // The generated Args mark p_user_agent non-null; the SQL function takes null for an absent header.
  const args = {
    p_endpoint: parsed.data.endpoint,
    p_p256dh: parsed.data.keys.p256dh,
    p_auth: parsed.data.keys.auth,
    p_user_agent: userAgent,
  } as Args
  const { error } = await supabase.rpc('register_push_subscription', args)
  if (error) {
    console.error('savePushSubscription failed', { code: error.code }) // code only: the message can carry the endpoint
    return { ok: false, error: error.code === '23514' ? 'unsupported' : 'server_error' }
  }
  return { ok: true }
}

/** Deletes the signed-in user's push subscription for this endpoint (RLS decides ownership); a row already gone is still ok. */
export async function deletePushSubscription(raw: unknown): Promise<Result> {
  const parsed = endpointSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'unauthenticated' }

  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', parsed.data.endpoint)
  if (error) {
    console.error('deletePushSubscription failed', { code: error.code })
    return { ok: false, error: 'server_error' }
  }
  return { ok: true }
}
