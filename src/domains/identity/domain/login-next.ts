const JOIN_PATH = /^\/boards\/join\/[0-9a-f]{20}$/

/**
 * The post-login destination when `value` is a Board join path, else null (D6, secure-coding A4). A whole-string
 * allowlist: no other path, query, hash or encoding is ever a redirect target.
 */
export function safeNext(value: unknown): string | null {
  return typeof value === 'string' && JOIN_PATH.test(value) ? value : null
}
