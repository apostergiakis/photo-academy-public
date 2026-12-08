'use server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { signInErrorMessage } from '../domain/auth-errors'
import { passwordProblem } from '../domain/credentials'
import { safeNext } from '../domain/login-next'
import { LOGIN_COPY, type LoginState } from '../domain/login-state'
import { parseUsername, toAuthEmail } from '../domain/username'

// A missing or non-text value (a File, say) reads as empty and gets the "Enter your …" error.
const SignInInput = z.object({ username: z.string().catch(''), password: z.string().catch('') })

/** Signs in with username and password and redirects to /learn (or a valid join path in `next`); every credential failure gets one generic notice. */
export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!(formData instanceof FormData)) return { username: '', fields: {}, notice: LOGIN_COPY.server }
  const input = SignInInput.parse({ username: formData.get('username'), password: formData.get('password') })

  const fields: LoginState['fields'] = {}
  if (input.username.trim() === '') fields.username = LOGIN_COPY.usernameEmpty
  if (input.password === '') fields.password = LOGIN_COPY.passwordEmpty
  if (Object.keys(fields).length > 0) return { username: input.username, fields, notice: null }

  const failed = (notice: string): LoginState => ({ username: input.username, fields: {}, notice })
  const username = parseUsername(input.username)
  // A malformed username, or a password no account can have, fails like a wrong password and never reaches Supabase.
  if (!username || passwordProblem(input.password) === 'too_long') return failed(LOGIN_COPY.signInFailed)

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email: toAuthEmail(username), password: input.password })
  if (error) {
    const notice = signInErrorMessage(error)
    if (notice === LOGIN_COPY.server) console.error('signIn failed', { status: error.status, code: error.code }) // never the username
    return failed(notice)
  }
  redirect(safeNext(formData.get('next')) ?? '/learn') // allowlisted join path or /learn, never free input (secure-coding A4)
}
