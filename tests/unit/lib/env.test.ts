import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseServerEnv, serverEnv } from '@/lib/env'

const URL_ = 'http://host.docker.internal:54321'
const PUBLISHABLE = 'publishable-fixture-value-not-real'
const SECRET = 'secret-fixture-value-not-real'
const INVITE = 'invite-fixture-not-real-0000' // 28 chars
const base = { SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE, SUPABASE_SECRET_KEY: SECRET, INVITE_CODE: INVITE }

function messageOf(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
  throw new Error('expected parseServerEnv to throw')
}

describe('parseServerEnv', () => {
  it('parses when every name is present, including INVITE_CODE', () => {
    expect(parseServerEnv(base)).toMatchObject(base)
  })

  it('treats the secret key as optional', () => {
    const env = parseServerEnv({ SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE, INVITE_CODE: INVITE })
    expect(env.SUPABASE_URL).toBe(URL_)
    expect(env.SUPABASE_SECRET_KEY).toBeUndefined()
  })

  it.each(['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'INVITE_CODE'] as const)('throws naming %s when it is missing', (name) => {
    const source: Record<string, string | undefined> = { ...base, [name]: undefined }
    expect(messageOf(() => parseServerEnv(source))).toContain(name)
  })

  it('throws naming SUPABASE_PUBLISHABLE_KEY when it is an empty string', () => {
    expect(messageOf(() => parseServerEnv({ ...base, SUPABASE_PUBLISHABLE_KEY: '' }))).toContain('SUPABASE_PUBLISHABLE_KEY')
  })

  it('rejects an invalid SUPABASE_URL, naming it', () => {
    expect(messageOf(() => parseServerEnv({ ...base, SUPABASE_URL: 'not a url' }))).toContain('SUPABASE_URL')
  })

  it('throws naming INVITE_CODE when it is an empty string', () => {
    expect(messageOf(() => parseServerEnv({ ...base, INVITE_CODE: '' }))).toContain('INVITE_CODE')
  })

  it('rejects an INVITE_CODE shorter than 16 characters, naming it', () => {
    expect(messageOf(() => parseServerEnv({ ...base, INVITE_CODE: 'x'.repeat(15) }))).toContain('INVITE_CODE')
  })

  it('accepts an INVITE_CODE of exactly 16 characters', () => {
    expect(parseServerEnv({ ...base, INVITE_CODE: 'x'.repeat(16) })).toMatchObject({ INVITE_CODE: 'x'.repeat(16) })
  })

  it('does not trim or rewrite the INVITE_CODE', () => {
    expect(parseServerEnv({ ...base, INVITE_CODE: 'Mixed-Case-Code-0123' })).toMatchObject({ INVITE_CODE: 'Mixed-Case-Code-0123' })
  })

  it('never includes the INVITE_CODE value in error messages', () => {
    const short = 'secret-short-1' // 14 chars: invalid, so the error path runs with a real value in the input
    const msgs = [
      messageOf(() => parseServerEnv({ ...base, INVITE_CODE: short })),
      messageOf(() => parseServerEnv({ ...base, SUPABASE_URL: 'not a url' })),
    ]
    for (const m of msgs) {
      expect(m).not.toContain(short)
      expect(m).not.toContain(INVITE)
    }
  })

  it('never includes secret values in error messages', () => {
    const msgs = [
      messageOf(() => parseServerEnv({ ...base, SUPABASE_URL: 'not a url' })),
      messageOf(() => parseServerEnv({ ...base, SUPABASE_URL: undefined })),
      messageOf(() => parseServerEnv({ ...base, SUPABASE_PUBLISHABLE_KEY: undefined })),
    ]
    for (const m of msgs) {
      expect(m).not.toContain(PUBLISHABLE)
      expect(m).not.toContain(SECRET)
    }
  })
})

describe('parseServerEnv CRON_SECRET and renamed keys', () => {
  const CRON = 'cron-fixture-not-real-0000' // 26 chars

  it('treats CRON_SECRET as optional', () => {
    expect(parseServerEnv(base).CRON_SECRET).toBeUndefined()
  })

  it('parses a present CRON_SECRET unchanged', () => {
    expect(parseServerEnv({ ...base, CRON_SECRET: CRON })).toMatchObject({ CRON_SECRET: CRON })
  })

  it('treats an empty CRON_SECRET as unset', () => {
    expect(parseServerEnv({ ...base, CRON_SECRET: '' }).CRON_SECRET).toBeUndefined()
  })

  it('accepts a CRON_SECRET of exactly 16 characters', () => {
    expect(parseServerEnv({ ...base, CRON_SECRET: 'x'.repeat(16) }).CRON_SECRET).toBe('x'.repeat(16))
  })

  it('rejects a CRON_SECRET shorter than 16 characters, naming it without the value', () => {
    const short = 'cron-short-1' // 12 chars
    const msg = messageOf(() => parseServerEnv({ ...base, CRON_SECRET: short }))
    expect(msg).toContain('CRON_SECRET')
    expect(msg).not.toContain(short)
  })

  it('no longer reads the old SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY names', () => {
    const msg = messageOf(() =>
      parseServerEnv({ SUPABASE_URL: URL_, SUPABASE_ANON_KEY: PUBLISHABLE, SUPABASE_SERVICE_ROLE_KEY: SECRET, INVITE_CODE: INVITE }),
    )
    expect(msg).toContain('SUPABASE_PUBLISHABLE_KEY')
  })

  it('does not map the old service role name onto SUPABASE_SECRET_KEY', () => {
    const env = parseServerEnv({ ...base, SUPABASE_SECRET_KEY: undefined, SUPABASE_SERVICE_ROLE_KEY: SECRET })
    expect(env.SUPABASE_SECRET_KEY).toBeUndefined()
  })
})

describe('parseServerEnv VAPID (N2: Web Push sender)', () => {
  // All three unset means dispatch is a no-op (Blueprint 261019b section 4.3); one or two set is a misconfiguration and fails at
  // boot (SA-L3). Errors name variables, never values. NEXT_PUBLIC_VAPID_PUBLIC_KEY is the one public value the app may carry.
  // Key shapes (web-push generateVAPIDKeys): private = 32 bytes, public = 65 bytes, both base64url without padding.
  const PRIV = `priv${'x'.repeat(39)}` // 43 base64url characters
  const PUB = `pub${'y'.repeat(84)}` // 87 base64url characters
  const vapid = { VAPID_PRIVATE_KEY: PRIV, VAPID_SUBJECT: 'mailto:ops@example.test', NEXT_PUBLIC_VAPID_PUBLIC_KEY: PUB }
  type Name = keyof typeof vapid
  const NAMES = Object.keys(vapid) as Name[]
  const only = (names: Name[]) => Object.fromEntries(names.map((n) => [n, vapid[n]]))

  it('treats all three as unset when none is given, or when all are empty strings', () => {
    const env = parseServerEnv(base)
    expect(env.VAPID_PRIVATE_KEY).toBeUndefined()
    expect(env.VAPID_SUBJECT).toBeUndefined()
    expect(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY).toBeUndefined()
    expect(parseServerEnv({ ...base, VAPID_PRIVATE_KEY: '', VAPID_SUBJECT: '', NEXT_PUBLIC_VAPID_PUBLIC_KEY: '' }).VAPID_SUBJECT).toBeUndefined()
  })

  it('parses all three together unchanged', () => {
    expect(parseServerEnv({ ...base, ...vapid })).toMatchObject(vapid)
  })

  it.each([
    [['VAPID_PRIVATE_KEY']],
    [['VAPID_SUBJECT']],
    [['NEXT_PUBLIC_VAPID_PUBLIC_KEY']],
    [['VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']],
    [['VAPID_PRIVATE_KEY', 'NEXT_PUBLIC_VAPID_PUBLIC_KEY']],
    [['VAPID_SUBJECT', 'NEXT_PUBLIC_VAPID_PUBLIC_KEY']],
  ] as [Name[]][])('rejects only %j being set, naming each missing variable and no value', (given) => {
    const msg = messageOf(() => parseServerEnv({ ...base, ...only(given) }))
    for (const missing of NAMES.filter((n) => !given.includes(n))) expect(msg).toContain(missing)
    for (const value of Object.values(vapid)) expect(msg).not.toContain(value)
  })

  it.each(NAMES)('treats an empty %s as missing when the other two are set', (name) => {
    const msg = messageOf(() => parseServerEnv({ ...base, ...vapid, [name]: '' }))
    expect(msg).toContain(name)
  })

  it.each(['mailto:ops@example.test', 'https://photo-academy.example.test', 'https://photo-academy.example.test/contact'])(
    'accepts the subject %s',
    (subject) => {
      expect(parseServerEnv({ ...base, ...vapid, VAPID_SUBJECT: subject }).VAPID_SUBJECT).toBe(subject)
    },
  )

  it.each([
    'ops@example.test',
    'http://photo-academy.example.test',
    'ftp://example.test',
    'javascript:alert(1)',
    'data:text/plain,x',
    'mailto:',
    'https://',
    'not a url',
    ' mailto:ops@example.test',
  ])('rejects the subject %j, naming VAPID_SUBJECT without the value', (subject) => {
    const msg = messageOf(() => parseServerEnv({ ...base, ...vapid, VAPID_SUBJECT: subject }))
    expect(msg).toContain('VAPID_SUBJECT')
    expect(msg).not.toContain(subject.trim())
    expect(msg).not.toContain(PRIV)
    expect(msg).not.toContain(PUB)
  })

  it.each([
    ['VAPID_PRIVATE_KEY', 43, 'p'],
    ['NEXT_PUBLIC_VAPID_PUBLIC_KEY', 87, 'q'],
  ] as const)('%s must be base64url of exactly %i characters', (name, length, ch) => {
    const ok = `${ch}-_${'A'.repeat(length - 3)}` // includes both url-safe characters
    expect(parseServerEnv({ ...base, ...vapid, [name]: ok })[name]).toBe(ok)
    const bad = [
      ch.repeat(length - 1),
      ch.repeat(length + 1),
      `${ch.repeat(length - 1)}+`, // standard base64, not url-safe
      `${ch.repeat(length - 1)}/`,
      `${ch.repeat(length - 1)}=`,
      `${ch.repeat(length - 1)} `,
      `${ch.repeat(length - 1)}é`,
      'short-key-fixture',
    ]
    for (const value of bad) {
      const msg = messageOf(() => parseServerEnv({ ...base, ...vapid, [name]: value }))
      expect(msg).toContain(name)
      expect(msg).not.toContain(value.trim())
      expect(msg).not.toContain(PUB)
      expect(msg).not.toContain(PRIV)
    }
  })
})

describe('serverEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('parses process.env when SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and INVITE_CODE are set', () => {
    vi.stubEnv('SUPABASE_URL', URL_)
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', PUBLISHABLE)
    vi.stubEnv('INVITE_CODE', INVITE)
    expect(serverEnv()).toMatchObject({ SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE, INVITE_CODE: INVITE })
  })

  it('throws naming INVITE_CODE when it is unset in process.env, without leaking the publishable key value', () => {
    vi.stubEnv('SUPABASE_URL', URL_)
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', PUBLISHABLE)
    vi.stubEnv('INVITE_CODE', '')
    const msg = messageOf(() => serverEnv())
    expect(msg).toContain('INVITE_CODE')
    expect(msg).not.toContain(PUBLISHABLE)
  })

  it('throws naming SUPABASE_URL when it is unset, without leaking the publishable key value', () => {
    vi.stubEnv('SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', PUBLISHABLE)
    vi.stubEnv('INVITE_CODE', INVITE)
    const msg = messageOf(() => serverEnv())
    expect(msg).toContain('SUPABASE_URL')
    expect(msg).not.toContain(PUBLISHABLE)
  })

  it('does not read or validate the environment when the module is imported', async () => {
    vi.stubEnv('SUPABASE_URL', '')
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', '')
    vi.resetModules()
    await expect(import('@/lib/env')).resolves.toBeDefined()
  })
})
