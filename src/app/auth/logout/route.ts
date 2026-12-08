import { signOut } from '@/domains/identity'
import { isSameOrigin } from '@/lib/same-origin'

// POST only (Next answers other methods with 405); route handlers get no built-in CSRF check (secure-coding S3).
// Relative Location: request.url carries the server's own origin, not the one the browser used.
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 })
  await signOut()
  return new Response(null, { status: 303, headers: { Location: '/login' } })
}
