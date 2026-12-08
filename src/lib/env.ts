import 'server-only'
import { z } from 'zod'

const serverEnvSchema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  INVITE_CODE: z.string().min(16), // sign-up secret (ADR 0018); compared in constant time, never logged
  // bearer secret for /api/cron/keepalive; unset means the route always answers 401
  CRON_SECRET: z.string().min(16).optional(),
  // Cloudflare R2 (ADR 0005); optional so the app boots without them, shots/server/r2.ts answers 503 instead
  R2_ACCOUNT_ID: z.string().min(1).optional(),
  R2_ACCESS_KEY_ID: z.string().min(1).optional(),
  R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  R2_BUCKET: z.string().min(1).optional(),
  // Web Push (ADR 0041); all three unset means dispatchNotifications does nothing. The public key is the one public value the
  // browser needs to subscribe. VAPID_SUBJECT is a contact URL the push service may show to the operator.
  VAPID_PRIVATE_KEY: z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional(), // 32 bytes, base64url
  VAPID_SUBJECT: z
    .string()
    .regex(/^(mailto:\S+|https:\/\/[^\s/]\S*)$/)
    .optional(),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().regex(/^[A-Za-z0-9_-]{87}$/).optional(), // 65 bytes, base64url
}).superRefine((env, ctx) => {
  // All or none: a half-set trio would silently disable push.
  const names = ['VAPID_PRIVATE_KEY', 'VAPID_SUBJECT', 'NEXT_PUBLIC_VAPID_PUBLIC_KEY'] as const
  if (names.some((n) => env[n]) && !names.every((n) => env[n])) {
    for (const n of names) if (!env[n]) ctx.addIssue({ code: 'custom', path: [n], message: 'required with the other VAPID variables' })
  }
})

export type ServerEnv = z.infer<typeof serverEnvSchema>

/** Validates server env; the error names offending variables, never their values. */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse({
    SUPABASE_URL: source.SUPABASE_URL || undefined,
    SUPABASE_PUBLISHABLE_KEY: source.SUPABASE_PUBLISHABLE_KEY || undefined,
    SUPABASE_SECRET_KEY: source.SUPABASE_SECRET_KEY || undefined,
    INVITE_CODE: source.INVITE_CODE || undefined,
    CRON_SECRET: source.CRON_SECRET || undefined,
    R2_ACCOUNT_ID: source.R2_ACCOUNT_ID || undefined,
    R2_ACCESS_KEY_ID: source.R2_ACCESS_KEY_ID || undefined,
    R2_SECRET_ACCESS_KEY: source.R2_SECRET_ACCESS_KEY || undefined,
    R2_BUCKET: source.R2_BUCKET || undefined,
    VAPID_PRIVATE_KEY: source.VAPID_PRIVATE_KEY || undefined,
    VAPID_SUBJECT: source.VAPID_SUBJECT || undefined,
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: source.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined,
  })
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((i) => i.path.join('.')))]
    throw new Error(`Missing or invalid environment variables: ${names.join(', ')}`)
  }
  return result.data
}

/** Parses process.env on first call, so importing this module never reads the environment. */
export function serverEnv(): ServerEnv {
  return parseServerEnv(process.env)
}
