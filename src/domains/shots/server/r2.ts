import 'server-only'
import { AwsV4Signer } from 'aws4fetch'
import { serverEnv } from '@/lib/env'
import { R2_NOT_CONFIGURED } from './r2-failure'
import { UPLOAD_URL_TTL_S } from '../domain/limits'

const PUT_TTL_S = UPLOAD_URL_TTL_S
const GET_TTL_S = 3600
// GET URLs are signed at the start of a 30-minute window, so they live 30–60 min and repeat within a window
// (browser cache hits across page loads).
const GET_WINDOW_MS = 30 * 60 * 1000
const CHECK_TTL_S = 60 // HEAD and DELETE are sent at once

type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string }

/** Reads the four R2 variables; throws naming the missing ones (never values) when any is unset. */
export function r2Config(): R2Config {
  const env = serverEnv()
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = env
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    const names = (['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'] as const).filter((n) => !env[n])
    throw new Error(`${R2_NOT_CONFIGURED} ${names.join(', ')}`)
  }
  return { accountId: R2_ACCOUNT_ID, accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, bucket: R2_BUCKET }
}

// The one place the endpoint is built. An EU-jurisdiction bucket uses `${accountId}.eu.r2.cloudflarestorage.com`.
const objectUrl = (c: R2Config, key: string) => `https://${c.accountId}.r2.cloudflarestorage.com/${c.bucket}/${key}`

const amzDate = (d: Date) => d.toISOString().replace(/[:-]|\.\d{3}/g, '')

async function presign(
  method: 'PUT' | 'GET' | 'HEAD' | 'DELETE',
  key: string,
  expiresS: number,
  opts: { headers?: Record<string, string>; datetime?: string } = {},
): Promise<string> {
  const c = r2Config()
  const url = new URL(objectUrl(c, key))
  url.searchParams.set('X-Amz-Expires', String(expiresS))
  const signer = new AwsV4Signer({
    method,
    url: url.toString(),
    headers: opts.headers,
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secretAccessKey,
    service: 's3',
    region: 'auto',
    signQuery: true,
    allHeaders: true, // aws4fetch skips content-type and content-length otherwise
    datetime: opts.datetime,
  })
  return (await signer.sign()).url.toString()
}

/** Presigned PUT valid 600 s; the client must send exactly this content-type and content-length. */
export function signPut(key: string, contentType: string, bytes: number): Promise<string> {
  return presign('PUT', key, PUT_TTL_S, { headers: { 'content-type': contentType, 'content-length': String(bytes) } })
}

/** Presigned GET valid 3600 s from the start of the current 30-minute window. */
export function signGet(key: string): Promise<string> {
  const windowStart = new Date(Math.floor(Date.now() / GET_WINDOW_MS) * GET_WINDOW_MS)
  return presign('GET', key, GET_TTL_S, { datetime: amzDate(windowStart) })
}

// Errors carry the status only: never the URL (its query holds the signature) or any credential.
async function send(method: 'HEAD' | 'DELETE', key: string): Promise<Response> {
  const url = await presign(method, key, CHECK_TTL_S)
  try {
    return await fetch(new Request(url, { method }))
  } catch {
    throw new Error(`R2 ${method} failed: network`)
  }
}

/** The stored object's content type and size, or null when it does not exist; throws on any other failure. */
export async function head(key: string): Promise<{ contentType: string; bytes: number } | null> {
  const res = await send('HEAD', key)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`R2 HEAD failed: ${res.status}`)
  // Number(null) and Number('') are 0, so check the raw header is a plain digit string first
  const raw = res.headers.get('content-length')
  const bytes = Number(raw)
  if (raw === null || !/^\d+$/.test(raw) || !Number.isSafeInteger(bytes)) throw new Error('R2 HEAD failed: no content-length')
  return { contentType: res.headers.get('content-type') ?? '', bytes }
}

/** Deletes the object; a missing object counts as deleted. */
export async function remove(key: string): Promise<void> {
  const res = await send('DELETE', key)
  if (!res.ok && res.status !== 404) throw new Error(`R2 DELETE failed: ${res.status}`)
}
