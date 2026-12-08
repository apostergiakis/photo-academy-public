import { requestUploads } from '@/domains/shots'
import { handleUploadPost } from './respond'

/** Signs PUT URLs for a batch of Shot uploads (ADR 0020). */
export function POST(request: Request): Promise<Response> {
  return handleUploadPost(request, requestUploads)
}
