import { createSpin } from '@/domains/challenges'
import { handleUploadPost } from '../uploads/respond'

/** Saves one Spin (Shoot this). Shares the upload routes' same-origin, JSON and status handling. */
export function POST(request: Request): Promise<Response> {
  return handleUploadPost(request, createSpin)
}
