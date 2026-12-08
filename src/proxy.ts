import { NextResponse, type NextRequest } from 'next/server'
import { isPublicPath, safeNext } from '@/domains/identity'
import { updateSession } from '@/lib/supabase/proxy'

/** Refreshes the session and sends logged-out visitors to /login. Not the authorisation check (secure-coding A2). */
export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request)
  if (user || isPublicPath(request.nextUrl.pathname)) return response

  const url = request.nextUrl.clone()
  url.pathname = '/login'
  // Only an allowlisted join path survives, as the sole query; anything else is dropped (secure-coding A4).
  const next = safeNext(request.nextUrl.pathname)
  url.search = next ? `?next=${encodeURIComponent(next)}` : ''
  const redirect = NextResponse.redirect(url)
  // Without this, a refresh that cleared a dead session would be lost on the redirect.
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
  return redirect
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
