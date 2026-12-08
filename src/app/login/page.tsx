import type { Metadata } from 'next'
import { z } from 'zod'
import { LoginForm, safeNext, signIn, signUp } from '@/domains/identity'
import styles from './page.module.css'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

// Only ?mode=create switches mode; ?next= is kept only when it is an allowlisted join path (secure-coding A4).
async function modeOf(searchParams: Props['searchParams']) {
  const { mode } = await searchParams
  return z.literal('create').safeParse(mode).success ? 'create' : 'signin'
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const create = (await modeOf(searchParams)) === 'create'
  return { title: create ? 'Create account · Photo Academy' : 'Sign in · Photo Academy' }
}

export default async function LoginPage({ searchParams }: Props) {
  const mode = await modeOf(searchParams)
  const next = safeNext((await searchParams).next)
  return (
    <div className={styles.page}>
      <header>
        <p className={styles.wordmark}>Photo Academy</p>
      </header>
      <main className={styles.column}>
        <LoginForm mode={mode} action={mode === 'create' ? signUp : signIn} next={next} />
      </main>
    </div>
  )
}
