import { recordAssignmentProgress } from '@/domains/learning'
import { confirmUpload, ownLinkCounts } from '@/domains/shots'
import { handleUploadPost } from '../respond'

/** Verifies the uploaded objects, creates the Shot (ADR 0020), then records any assignment its links completed. */
export function POST(request: Request): Promise<Response> {
  return handleUploadPost(request, async (body) => {
    const r = await confirmUpload(body)
    if (!r.ok) return r
    // Composed here because shots and learning never import each other. confirmUpload is idempotent, so a failure
    // here answers 500 and the client's retry re-runs this step; the write ignores duplicates.
    try {
      const p = await recordAssignmentProgress(await ownLinkCounts(r.shotId))
      return p.ok ? r : p
    } catch {
      return { ok: false, error: 'server_error' }
    }
  })
}
