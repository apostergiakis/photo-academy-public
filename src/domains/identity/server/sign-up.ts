'use server'
import 'server-only'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { serverEnv } from '@/lib/env'
import { safeEqual } from '@/lib/safe-equal'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { signUpErrorMessage } from '../domain/auth-errors'
import { PASSWORD_ERRORS, passwordProblem } from '../domain/credentials'
import { safeNext } from '../domain/login-next'
import { LOGIN_COPY, type LoginState } from '../domain/login-state'
import { parseUsername, toAuthEmail } from '../domain/username'

const SignUpInput = z.object({
  username: z.string().catch(''),
  password: z.string().catch(''),
  inviteCode: z.string().catch(''),
})

/**
 * Creates an account for an invite holder and redirects to /learn. Checks run in a fixed order — field rules,
 * then the invite code, then account creation — so only someone with the code can learn that a username is taken.
 */
export async function signUp(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!(formData instanceof FormData)) return { username: '', fields: {}, notice: LOGIN_COPY.server }
  const input = SignUpInput.parse({
    username: formData.get('username'),
    password: formData.get('password'),
    inviteCode: formData.get('inviteCode'),
  })
  const result = (fields: LoginState['fields'], notice: string | null = null): LoginState => ({
    username: input.username,
    fields,
    notice,
  })

  const username = parseUsername(input.username)
  const problem = passwordProblem(input.password)
  const fields: LoginState['fields'] = {}
  if (!username) fields.username = input.username.trim() === '' ? LOGIN_COPY.usernameEmpty : LOGIN_COPY.usernameInvalid
  if (problem) fields.password = PASSWORD_ERRORS[problem]
  if (input.inviteCode === '') fields.inviteCode = LOGIN_COPY.inviteCodeEmpty
  if (!username || Object.keys(fields).length > 0) return result(fields)

  if (!safeEqual(input.inviteCode, serverEnv().INVITE_CODE)) return result({ inviteCode: LOGIN_COPY.inviteCodeWrong })

  // Public sign-up is off (ADR 0019): the account is created with the service role, only past the invite check.
  const admin = createAdminClient()
  if (!admin) {
    console.error('signUp: SUPABASE_SECRET_KEY is not set')
    return result({}, LOGIN_COPY.server)
  }
  const email = toAuthEmail(username)
  const { error } = await admin.auth.admin.createUser({ email, password: input.password, email_confirm: true })
  if (error) {
    const failure = signUpErrorMessage(error)
    if (failure.target === 'username') return result({ username: failure.message })
    if (failure.message === LOGIN_COPY.server) console.error('signUp failed', { status: error.status, code: error.code }) // never the username
    return result({}, failure.message)
  }

  const supabase = await createClient()
  const signedIn = await supabase.auth.signInWithPassword({ email, password: input.password })
  // Fail closed: the account exists, but without a session the user signs in themselves.
  if (signedIn.error) {
    console.error('signUp: sign-in after create failed', { status: signedIn.error.status, code: signedIn.error.code })
    return result({}, LOGIN_COPY.server)
  }
  redirect(safeNext(formData.get('next')) ?? '/learn') // allowlisted join path or /learn, never free input (secure-coding A4)
}
