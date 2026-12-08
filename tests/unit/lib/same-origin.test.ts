import { describe, expect, it } from 'vitest'
import { isSameOrigin } from '@/lib/same-origin'

const req = (headers: Record<string, string>) =>
  new Request('http://localhost:3000/auth/logout', { method: 'POST', headers })

describe('isSameOrigin', () => {
  it('accepts an Origin whose host equals the Host header', () => {
    expect(isSameOrigin(req({ host: 'localhost:3000', origin: 'http://localhost:3000' }))).toBe(true)
  })

  it('rejects a foreign Origin', () => {
    expect(isSameOrigin(req({ host: 'localhost:3000', origin: 'https://evil.test' }))).toBe(false)
  })

  it('rejects the same hostname on a different port', () => {
    expect(isSameOrigin(req({ host: 'localhost:3000', origin: 'http://localhost:3001' }))).toBe(false)
  })

  it('rejects a host that merely starts with the Host value', () => {
    expect(isSameOrigin(req({ host: 'localhost:3000', origin: 'http://localhost:3000.evil.test' }))).toBe(false)
  })

  it('rejects a missing Origin', () => {
    expect(isSameOrigin(req({ host: 'localhost:3000' }))).toBe(false)
  })

  it('rejects an Origin of "null"', () => {
    expect(isSameOrigin(req({ host: 'localhost:3000', origin: 'null' }))).toBe(false)
  })

  it('rejects a malformed Origin without throwing', () => {
    expect(isSameOrigin(req({ host: 'localhost:3000', origin: 'not a url' }))).toBe(false)
  })
})
