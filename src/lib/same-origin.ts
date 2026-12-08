/** True when the request's Origin header names the same host as its Host header; missing or opaque Origin is false. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (!origin || !host) return false
  try {
    return new URL(origin).host === host
  } catch {
    return false // "null" and malformed Origins
  }
}
