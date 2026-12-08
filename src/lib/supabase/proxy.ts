import { createServerClient } from '@supabase/ssr'
import type { User } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { serverEnv } from '@/lib/env'
import { AUTH_COOKIE_OPTIONS } from './server'

/** Refreshes the Supabase session for a proxied request; returns the pass-through response and the verified user. */
export async function updateSession(request: NextRequest): Promise<{ response: NextResponse; user: User | null }> {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = serverEnv()
  let response = NextResponse.next({ request })
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet, headers) {
        // Refreshed tokens go on the request (for this render) and on the response (for the browser).
        toSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value))
      },
    },
  })
  // getUser() verifies the token with Supabase; getSession() would trust the cookie unverified.
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { response, user }
}
