// Shared fakes for the L4 shots unit tests (not a test file). Supabase is a chainable recorder; the r2 module is a
// set of vi.fn()s. Nothing here reaches a network.
import { vi } from 'vitest'

export const USER_ID = '00000000-0000-4000-8000-000000000001'
export const OTHER_ID = '00000000-0000-4000-8000-000000000002'
export const SHOT_A = '11111111-1111-4111-8111-111111111111'
export const SHOT_B = '22222222-2222-4222-8222-222222222222'
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

type DbError = { code?: string; message: string } | null
/** Canned result for `<table>.<op>`; op is select | count (select with head:true) | insert | update | delete | rpc.<fn>. */
export type Res = { rows?: unknown[]; error?: DbError; count?: number | null }
export type Call = { table: string; op?: string; payload?: unknown; chain: [string, ...unknown[]][] }

export const db = {
  user: null as { id: string } | null,
  results: {} as Record<string, Res>,
  /** Per-call results for `<table>.<op>`: each call shifts the next one off (the last is kept); falls back to `results`. For a table read twice in one request. */
  sequences: {} as Record<string, Res[]>,
  calls: [] as Call[],
  rpcs: [] as { fn: string; args: unknown }[],
  /** Cross-module ordering log: r2.remove and the shots delete push here. */
  order: [] as string[],
  reset(user: { id: string } | null = { id: USER_ID }) {
    db.user = user
    db.results = {}
    db.sequences = {}
    db.calls = []
    db.rpcs = []
    db.order = []
  },
  of: (table: string, op: string) => db.calls.filter((c) => c.table === table && c.op === op),
  client() {
    return {
      auth: {
        getUser: async () => ({ data: { user: db.user }, error: db.user ? null : { message: 'no session' } }),
        getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
      },
      rpc: async (fn: string, args: unknown) => {
        db.rpcs.push({ fn, args })
        const r = db.results[`rpc.${fn}`] ?? {}
        return { data: null, error: r.error ?? null }
      },
      from(table: string) {
        const call: Call = { table, chain: [] }
        db.calls.push(call)
        const b: Record<string, unknown> = {}
        const done = (single: boolean) => {
          const key = `${table}.${call.op}`
          const queued = db.sequences[key]
          const r = (queued && queued.length > 0 ? (queued.length > 1 ? queued.shift() : queued[0]) : db.results[key]) ?? {}
          if (call.op === 'delete') db.order.push('db.delete')
          const rows = r.rows ?? []
          return { data: single ? (rows[0] ?? null) : rows, error: r.error ?? null, count: r.count ?? null }
        }
        const rec = (m: string) => (...args: unknown[]) => {
          call.chain.push([m, ...args])
          if (['insert', 'update', 'delete', 'upsert'].includes(m)) {
            call.op = m
            call.payload = args[0]
          } else if (m === 'select' && !call.op) {
            call.op = (args[1] as { head?: boolean } | undefined)?.head ? 'count' : 'select'
          }
          return b
        }
        for (const m of ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'neq', 'in', 'or', 'contains', 'match', 'order', 'limit', 'like', 'gte', 'gt', 'lte', 'lt', 'is', 'not']) b[m] = rec(m)
        b.single = async () => done(true)
        b.maybeSingle = async () => done(true)
        b.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(done(false)).then(ok, ko)
        return b
      },
    }
  },
}

/** The mocked r2 module. Defaults: configured, URLs derived from the key, both objects present, remove succeeds. */
export const r2 = {
  r2Config: vi.fn(),
  signPut: vi.fn(),
  signGet: vi.fn(),
  head: vi.fn(),
  remove: vi.fn(),
}
export function resetR2() {
  r2.r2Config.mockReset().mockReturnValue({})
  r2.signPut.mockReset().mockImplementation(async (key: string) => `https://r2.test/put/${key}?sig=x`)
  r2.signGet.mockReset().mockImplementation(async (key: string) => `https://r2.test/get/${key}?sig=x`)
  r2.head.mockReset().mockResolvedValue({ contentType: 'image/jpeg', bytes: 1000 })
  r2.remove.mockReset().mockImplementation(async (key: string) => void db.order.push(`r2.remove:${key}`))
}
