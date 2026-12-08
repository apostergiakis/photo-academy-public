// Owner-only R2 smoke test (`./run r2:smoke`), never CI: proves the real bucket honours what shots/server/r2.ts signs.
// Prints PASS/FAIL with HTTP statuses only: never a URL (its query is the signature) or an env value (a host at most).
// Run with --conditions=react-server so r2.ts's `server-only` import resolves outside Next.js.
import { randomUUID } from 'node:crypto'

// r2.ts reads R2_* through serverEnv(), which also validates the Supabase names; this script never talks to Supabase.
process.env.SUPABASE_URL ||= 'http://supabase.invalid'
process.env.SUPABASE_PUBLISHABLE_KEY ||= 'unused-by-r2-smoke'
process.env.INVITE_CODE ||= 'unused-by-r2-smoke-0000'

const { shotKeys } = await import('../src/domains/shots/domain/keys')
const { signPut, signGet, remove } = await import('../src/domains/shots/server/r2')

const SMOKE_OWNER = '00000000-0000-4000-8000-000000000000' // smoke namespace, never a real user
const keys = shotKeys(SMOKE_OWNER, randomUUID())
// 1x1 lossy WebP
const WEBP = Uint8Array.from(Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64'))

let failed = false
const report = (name: string, pass: boolean, detail: string) => {
  if (!pass) failed = true
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}: ${detail}`)
}
const put = (url: string, type: string, body: Uint8Array<ArrayBuffer>) =>
  fetch(url, { method: 'PUT', headers: { 'content-type': type }, body })
const check = async (name: string, run: () => Promise<void>) => {
  try {
    await run()
  } catch (e) {
    // r2.ts messages ("R2 …") carry statuses or variable names only; any other message may carry a URL.
    report(name, false, e instanceof Error && e.message.startsWith('R2 ') ? e.message : 'unexpected error')
  }
}

try {
  await check('a signed PUT, matching type and length', async () => {
    const res = await put(await signPut(keys.full, 'image/webp', WEBP.length), 'image/webp', WEBP)
    report('a signed PUT, matching type and length', res.ok, `status ${res.status}`)
  })
  // R2's S3 endpoint refuses anonymous requests even on a public bucket, so this proves the signature is required
  // there, not that the bucket is private; public reads go through r2.dev or a custom domain (checked below).
  await check('b S3 endpoint refuses an unsigned GET', async () => {
    const res = await fetch((await signGet(keys.full)).split('?')[0] ?? '')
    report('b S3 endpoint refuses an unsigned GET', [400, 401, 403].includes(res.status), `status ${res.status}`)
  })
  // Optional, not one of the four R2 secrets: the bucket's r2.dev URL, set only if it was ever enabled.
  const publicDevUrl = process.env.R2_PUBLIC_DEV_URL
  if (publicDevUrl) {
    await check('b2 public dev URL refuses the object', async () => {
      let base: URL
      try {
        base = new URL(publicDevUrl)
      } catch {
        report('b2 public dev URL refuses the object', false, 'R2_PUBLIC_DEV_URL is not a URL')
        return
      }
      const res = await fetch(new URL(keys.full, `${base.origin}/`), { redirect: 'manual' })
      report('b2 public dev URL refuses the object', !res.ok, `host ${base.host}, status ${res.status}`)
    })
  } else {
    console.log(
      'NOTE  b2 public dev URL not checked: in the Cloudflare dashboard confirm the bucket\'s "Public Development URL" is disabled and no custom domain is connected',
    )
  }
  await check('c signed GET', async () => {
    const res = await fetch(await signGet(keys.full))
    const type = res.headers.get('content-type')
    await res.arrayBuffer()
    report('c signed GET', res.status === 200 && type === 'image/webp', `status ${res.status}, content-type ${type}`)
  })
  await check('d signed PUT, mismatched content-type', async () => {
    const res = await put(await signPut(keys.thumb, 'image/webp', WEBP.length), 'image/jpeg', WEBP)
    report('d signed PUT, mismatched content-type', res.status === 403, `status ${res.status}`)
  })
  // A PUT URL stays valid 600 s after confirm, so an unenforced length lets a confirmed Shot's object be overwritten
  // with an oversized body.
  await check('e signed PUT, body longer than the signed length', async () => {
    const res = await put(await signPut(keys.thumb, 'image/webp', WEBP.length), 'image/webp', Uint8Array.from([...WEBP, 0]))
    report(
      'e signed PUT, body longer than the signed length',
      !res.ok,
      res.ok
        ? `status ${res.status}: R2 does NOT enforce the signed content-length; L5 must not start until a different control is chosen and recorded in ADR 0020`
        : `status ${res.status}`,
    )
  })
} finally {
  await check('f remove test objects', async () => {
    await Promise.all([remove(keys.full), remove(keys.thumb)])
    report('f remove test objects', true, '2xx or 404')
  })
}

process.exit(failed ? 1 : 0)
