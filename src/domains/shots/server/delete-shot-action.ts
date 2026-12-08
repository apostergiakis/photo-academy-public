'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { deleteMessage, type DeleteErrorCode, type DeleteViewState } from '../domain/archive'
import { deleteShot } from './delete-shot'


const input = z.object({ shotId: z.uuid() })
const error = (code: DeleteErrorCode): DeleteViewState => ({ status: 'error', code, message: deleteMessage(code) })

/** Deletes one of the caller's Shots from the lightbox confirm dialog; on success revalidates and redirects to /shots, on failure keeps the row and returns the spec message. */
export async function deleteShotAction(_prev: DeleteViewState, formData: FormData): Promise<DeleteViewState> {
  if (!(formData instanceof FormData)) return error('invalid')
  const parsed = input.safeParse({ shotId: formData.get('shotId') })
  if (!parsed.success) return error('invalid')

  let result: Awaited<ReturnType<typeof deleteShot>>
  try {
    result = await deleteShot(parsed.data.shotId)
  } catch {
    console.error('deleteShotAction failed') // no error text: it may carry database or storage detail
    return error('failed')
  }
  if (!result.ok) {
    if (result.error === 'unauthenticated' || result.error === 'invalid' || result.error === 'not_found') return error(result.error)
    return error('failed')
  }
  // Layout scope: every wall, the archive and the quota in the layout all change.
  revalidatePath('/', 'layout')
  redirect('/shots')
}
