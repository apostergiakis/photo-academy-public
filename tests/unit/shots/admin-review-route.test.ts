import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// E4 design spec §2.1, §2.2, §3.1, §3.2: the glue in the two routes. Contract:
//   src/app/(app)/admin/reports/page.tsx: async server component, no props. isAdmin() false (or it throws) -> notFound(), and
//     reportQueue() is never read. Admin -> breadcrumbs "Me › Review reports", h1 "Review reports", the lead, a count line
//     ("n shot(s) to review", none when empty) and <ReportQueue items={reportQueue()} action={resolveShotReports} />. reportQueue
//     throwing is NOT caught: the rejection reaches error.tsx. Exports metadata.title "Review reports · Photo Academy".
//   src/app/(app)/me/page.tsx: renders <ReviewReportsLink count> in the right column after the Sharing/Storage box and before Log out,
//     only when isAdmin() is true. count = openReportCount(), or null when it throws. Non-admin (or isAdmin failing) renders nothing,
//     and openReportCount is not even called.
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const mocks = vi.hoisted(() => ({ isAdmin: vi.fn(), reportQueue: vi.fn(), openReportCount: vi.fn(), resolveShotReports: vi.fn() }))

vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, unstable_rethrow: () => {} }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  isAdmin: mocks.isAdmin,
  currentUsername: async () => 'tester',
  currentGearProfile: async () => ({ status: 'loaded', slug: 'phone' }),
  loadGearProfiles: async () => [],
  currentAppearance: async () => ({ status: 'loaded', accent: 'ink', scheme: 'light' }),
  currentShareByDefault: async () => ({ status: 'loaded', on: true }),
  currentDisplayName: async () => ({ status: 'loaded', name: null }),
}))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  reportQueue: mocks.reportQueue,
  openReportCount: mocks.openReportCount,
  resolveShotReports: mocks.resolveShotReports,
  shotCount: async () => 3,
  sharedShotCount: async () => 1,
}))

const { default: ReportsPage, metadata } = await import('@/app/(app)/admin/reports/page')
const { default: MePage } = await import('@/app/(app)/me/page')

const strip = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const row = (shotId: string, firstReportedAt: string) => ({ shotId, thumbUrl: `https://r2.test/${shotId}`, reasons: [{ reason: 'offensive', count: 2 }], reportCount: 2, firstReportedAt })

/** Depth-first walk of an unrendered element tree: every element whose function-component name matches. */
function named(node: ReactNode, name: string, out: ReactElement<Record<string, unknown>>[] = []): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) node.forEach((n) => named(n, name, out))
  else if (isValidElement<Record<string, unknown>>(node)) {
    if (typeof node.type === 'function' && node.type.name === name) out.push(node)
    named(node.props.children as ReactNode, name, out)
  }
  return out
}
/** The type names of an element's direct children (function name, or the tag for host elements). */
const labels = (node: ReactNode): string[] => {
  const kids = isValidElement<{ children?: ReactNode }>(node) ? ([] as ReactNode[]).concat(node.props.children ?? []) : []
  return kids.map((k) => (isValidElement(k) ? (typeof k.type === 'function' ? k.type.name : String(k.type)) : ''))
}

beforeEach(() => {
  mocks.isAdmin.mockReset().mockResolvedValue(true)
  mocks.reportQueue.mockReset().mockResolvedValue([row(A, '2026-10-16T12:00:00Z'), row(B, '2026-10-17T12:00:00Z')])
  mocks.openReportCount.mockReset().mockResolvedValue(2)
})

describe('/admin/reports page', () => {
  const render = async () => renderToStaticMarkup((await ReportsPage()) as ReactElement)

  it('gives a non-admin the 404 and never reads the queue', async () => {
    mocks.isAdmin.mockResolvedValue(false)
    await expect(ReportsPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(mocks.reportQueue).not.toHaveBeenCalled()
  })

  it('fails closed when isAdmin itself fails: no queue is read or rendered', async () => {
    mocks.isAdmin.mockRejectedValue(new Error('boom'))
    await expect(ReportsPage()).rejects.toThrow()
    expect(mocks.reportQueue).not.toHaveBeenCalled()
  })

  it('titles the page "Review reports · Photo Academy"', () => {
    expect((metadata as { title?: unknown } | undefined)?.title).toBe('Review reports · Photo Academy')
  })

  it('shows, for an admin, the h1, the lead, the "Me › Review reports" breadcrumbs with Me linking to /me, and the count line', async () => {
    const html = await render()
    expect(html).toMatch(/<h1\b[^>]*>Review reports<\/h1>/)
    const s = strip(html)
    expect(s).toContain('Reported shots are hidden from Everyone until you decide. You see the reasons, never who reported.')
    expect(s).toContain('2 shots to review')
    const nav = /<nav\b[^>]*aria-label="Breadcrumb"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? ''
    expect(/<a\b[^>]*href="\/me"[^>]*>Me<\/a>/.exec(nav)).not.toBeNull()
    expect(strip(nav)).toContain('Review reports')
  })

  it('says "1 shot to review" for one row', async () => {
    mocks.reportQueue.mockResolvedValue([row(A, '2026-10-16T12:00:00Z')])
    expect(strip(await render())).toContain('1 shot to review')
  })

  it('renders one row per queued Shot, with its thumb, report count and first-reported date', async () => {
    const html = await render()
    expect(html).toMatch(/aria-label="Reported shots"/)
    expect(html).toContain(`https://r2.test/${A}`)
    expect(html).toContain(`https://r2.test/${B}`)
    expect(html.match(/<h2\b[^>]*>2 reports<\/h2>/g)).toHaveLength(2)
    expect(strip(html)).toContain('First reported 16 October 2026')
  })

  it('hands the queue the rows from reportQueue() and resolveShotReports as its action', async () => {
    const [queue] = named((await ReportsPage()) as ReactElement, 'ReportQueue')
    expect(queue).toBeDefined()
    expect(queue!.props.items).toEqual([row(A, '2026-10-16T12:00:00Z'), row(B, '2026-10-17T12:00:00Z')])
    expect(queue!.props.action).toBe(mocks.resolveShotReports)
  })

  it('with no open reports shows the empty copy and a Back to Me link, and no count line', async () => {
    mocks.reportQueue.mockResolvedValue([])
    const html = await render()
    const s = strip(html)
    expect(s).toContain('No open reports.')
    expect(s).toContain('When a member reports a shot, it shows here.')
    expect(/<a\b[^>]*href="\/me"[^>]*>\s*Back to Me\s*<\/a>/.exec(html)).not.toBeNull()
    expect(s).not.toMatch(/shots? to review/)
    expect(html).not.toMatch(/aria-label="Reported shots"/)
  })

  it('lets a failing reportQueue reject, so the route error boundary (error.tsx) shows instead of an empty or partial queue', async () => {
    mocks.reportQueue.mockRejectedValue(new Error('boom'))
    await expect(ReportsPage()).rejects.toThrow('boom')
  })
})

describe('/me page: Admin box', () => {
  const tree = async () => (await MePage()) as ReactElement
  const link = async () => named(await tree(), 'ReviewReportsLink')

  it('shows an admin the Review reports box with the open-report count', async () => {
    mocks.openReportCount.mockResolvedValue(2)
    const found = await link()
    expect(found).toHaveLength(1)
    expect(found[0]!.props.count).toBe(2)
    expect(renderToStaticMarkup(found[0]!)).toContain('Review reports (2)')
  })

  it('passes 0 through (the box shows "No open reports"), not null', async () => {
    mocks.openReportCount.mockResolvedValue(0)
    expect((await link())[0]!.props.count).toBe(0)
  })

  it('still shows the link, without a count (null), when the count query throws', async () => {
    mocks.openReportCount.mockRejectedValue(new Error('boom'))
    const found = await link()
    expect(found).toHaveLength(1)
    expect(found[0]!.props.count).toBeNull()
    expect(strip(renderToStaticMarkup(found[0]!))).not.toMatch(/No open reports|\(\d+\)/)
  })

  it('shows a non-admin nothing: no box, no link, and the count is not even read', async () => {
    mocks.isAdmin.mockResolvedValue(false)
    expect(await link()).toHaveLength(0)
    expect(mocks.openReportCount).not.toHaveBeenCalled()
  })

  it('treats a failing isAdmin as not admin (fail closed): no box', async () => {
    mocks.isAdmin.mockRejectedValue(new Error('boom'))
    expect(await link()).toHaveLength(0)
  })

  it('places the box after the Sharing/Storage box and before Log out in the right column', async () => {
    const col = (function find(node: ReactNode): ReactElement | null {
      if (Array.isArray(node)) return node.map(find).find(Boolean) ?? null
      if (!isValidElement<{ children?: ReactNode }>(node)) return null
      return labels(node).includes('ReviewReportsLink') ? node : find(node.props.children)
    })(await tree())
    expect(col).not.toBeNull()
    const order = labels(col)
    expect(order.indexOf('StorageSection')).toBeGreaterThan(-1)
    expect(order.indexOf('ReviewReportsLink')).toBeGreaterThan(order.indexOf('StorageSection'))
    expect(order.indexOf('SignOutForm')).toBeGreaterThan(order.indexOf('ReviewReportsLink'))
  })
})
