import { isSameOrigin } from '@/lib/same-origin'

type Result = ({ ok: true } & object) | { ok: false; error: string }

const STATUS: Record<string, number> = {
  unauthenticated: 401,
  invalid: 400,
  forbidden: 403,
  unknown_prompt: 400,
  invalid_object: 400,
  not_found: 404,
  quota_exceeded: 409,
  rate_limited: 429,
  r2_error: 502,
  r2_unavailable: 503,
  spin_pending: 503,
  cell_invalid: 422,
  board_closed: 422, // permanent, and not 401/403/409, so the flush can re-post without the Board (G9)
  server_error: 500,
}

/** Shared POST shape for the upload routes: same-origin check, JSON body, then the result mapped to a status. */
export async function handleUploadPost(request: Request, run: (body: unknown) => Promise<Result>): Promise<Response> {
  // Cookie-authenticated state change: refuse cross-origin before any parsing or database work (secure-coding S3).
  if (!isSameOrigin(request)) return Response.json({ error: 'forbidden' }, { status: 403 })
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'invalid' }, { status: 400 })
  }
  const result = await run(body)
  if (!result.ok) return Response.json({ error: result.error }, { status: STATUS[result.error] ?? 500 })
  return Response.json({ ...result, ok: undefined }) // undefined drops `ok` from the JSON body
}
