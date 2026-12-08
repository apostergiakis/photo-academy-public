'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { pairMessage, PAIRS_COPY, type PairErrorCode, type PairViewState } from '../domain/pairs'
import { DELETE_COPY } from '../domain/archive'
import { createPair, deletePair } from './pairs'

const pairInput = z.object({ source: z.uuid(), target: z.uuid() })
const unpairInput = z.object({ pairId: z.uuid() })
const pairError = (code: PairErrorCode): PairViewState => ({ status: 'error', code, message: pairMessage(code) })
const unpairError = (code: PairErrorCode): PairViewState => ({ status: 'error', code, message: code === 'unauthenticated' ? DELETE_COPY.signedOut : PAIRS_COPY.unpairError })

/** Pick-mode form action: reads `source` and `target`, pairs them, then redirects to /shots/<source>#pairs; failures return the spec message. */
export async function createPairAction(_prev: PairViewState, formData: FormData): Promise<PairViewState> {
  if (!(formData instanceof FormData)) return pairError('invalid')
  const parsed = pairInput.safeParse({ source: formData.get('source'), target: formData.get('target') })
  if (!parsed.success) return pairError('invalid')
  let result: Awaited<ReturnType<typeof createPair>>
  try {
    result = await createPair(parsed.data.source, parsed.data.target)
  } catch {
    console.error('createPairAction failed') // no error text: it may carry database detail
    return pairError('failed')
  }
  if (!result.ok) return pairError(result.error)
  redirect(`/shots/${parsed.data.source}#pairs`)
}

/** Unpair form action: reads `pairId`; success returns `done` and the revalidated route drops the row. */
export async function deletePairAction(_prev: PairViewState, formData: FormData): Promise<PairViewState> {
  if (!(formData instanceof FormData)) return unpairError('invalid')
  const parsed = unpairInput.safeParse({ pairId: formData.get('pairId') })
  if (!parsed.success) return unpairError('invalid')
  let result: Awaited<ReturnType<typeof deletePair>>
  try {
    result = await deletePair(parsed.data.pairId)
  } catch {
    console.error('deletePairAction failed')
    return unpairError('failed')
  }
  return result.ok ? { status: 'done' } : unpairError(result.error)
}
