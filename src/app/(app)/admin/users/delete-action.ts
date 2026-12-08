'use server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { adminBoardsCreated } from '@/domains/challenges'
import {
  accountUsername,
  DELETE_ACCOUNT_COPY,
  deleteAuthUser,
  disableAccount,
  isAdmin,
  isAdminTarget,
  type DeleteAccountCode,
  type DeleteAccountState,
} from '@/domains/identity'
import { adminLastGrantAt, purgeOwnerObjects, RECENT_UPLOAD_MARGIN_S, UPLOAD_URL_TTL_S } from '@/domains/shots'
import { createClient } from '@/lib/supabase/server'

// DL-0057 / ADR 0042: the route composes identity and shots, so neither context imports the other. Every refusal
// comes before the purge, and the purge strictly before the Auth delete: an R2 failure leaves the account to retry.

const Input = z.object({ userId: z.uuid().transform((id) => id.toLowerCase()), confirm: z.string() })

const fail = (code: DeleteAccountCode): DeleteAccountState => ({ status: 'error', code, message: DELETE_ACCOUNT_COPY[code] })
// Once the account is disabled, a server error must say so: the admin sees a still-listed but now banned account.
const failDisabled = (code: DeleteAccountCode): DeleteAccountState =>
  code === 'server_error' ? { status: 'error', code, message: DELETE_ACCOUNT_COPY.server_error_disabled } : fail(code)

async function callerIsAdmin(): Promise<boolean> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user !== null && (await isAdmin())
}

/** Deletes an account after the typed username matches exactly: its R2 objects first, then the Auth user. Admin only. */
export async function deleteAccountAction(_prev: DeleteAccountState, formData: FormData): Promise<DeleteAccountState> {
  if (!(formData instanceof FormData)) return fail('invalid')
  if (!(await callerIsAdmin())) return fail('not_admin')
  const parsed = Input.safeParse({ userId: formData.get('userId'), confirm: formData.get('confirm') })
  if (!parsed.success) return fail('invalid')
  const { userId, confirm } = parsed.data

  const [target, account] = await Promise.all([isAdminTarget(userId), accountUsername(userId)])
  if (target.status === 'error') return fail('server_error')
  if (target.isAdmin) return fail('admin_target')
  if (account.status === 'not_found') return fail('not_found')
  if (account.status === 'error') return fail('server_error')
  if (account.username === null) return fail('invalid') // nothing to type; the row offers Rename instead
  if (confirm !== account.username) return fail('mismatch') // exact, from the server's row, never the form

  // Disable first: a banned account cannot get new upload grants, so no object can appear after the purge reads them.
  const ban = new FormData()
  ban.set('userId', userId)
  const disabled = await disableAccount({ status: 'idle' }, ban)
  if (disabled.status !== 'done') return fail('server_error')
  // A PUT URL issued just before the ban stays valid for its lifetime; wait it out so its object is not orphaned (DL-0062).
  const last = await adminLastGrantAt(userId)
  if (last.status === 'error') return failDisabled('server_error')
  if (last.at !== null && Date.now() - Date.parse(last.at) <= (UPLOAD_URL_TTL_S + RECENT_UPLOAD_MARGIN_S) * 1000) return fail('recent_upload')

  const purge = await purgeOwnerObjects(userId)
  if (purge.status === 'error') return failDisabled(purge.code)
  const deleted = await deleteAuthUser(userId)
  if (deleted.status === 'error') return failDisabled(deleted.code)
  revalidatePath('/admin/users')
  return { status: 'done', username: account.username }
}

/** The number of Boards an account created, for the delete dialog. Admin only. */
export async function boardsCreatedAction(userId: unknown): Promise<{ status: 'loaded'; count: number } | { status: 'error' }> {
  if (!(await callerIsAdmin())) return { status: 'error' }
  const id = z.uuid().safeParse(userId)
  if (!id.success) return { status: 'error' }
  return adminBoardsCreated(id.data.toLowerCase())
}
