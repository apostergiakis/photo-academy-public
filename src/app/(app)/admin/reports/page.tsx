import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isAdmin } from '@/domains/identity'
import { Breadcrumbs } from '@/domains/learning'
import { ADMIN_REVIEW_COPY, reportQueue, ReportQueue, resolveShotReports, shotsToReview } from '@/domains/shots'
import styles from '../../page.module.css'

export const metadata: Metadata = { title: 'Review reports · Photo Academy' }

export default async function ReportsPage() {
  // The page only decides what to show; RLS on reports and the RPC's own check are the gate.
  if (!(await isAdmin())) notFound()
  // A failed read is left to throw: error.tsx shows instead of an empty or partial queue.
  const items = await reportQueue()
  return (
    <>
      <Breadcrumbs crumbs={[{ label: 'Me', href: '/me' }, { label: ADMIN_REVIEW_COPY.title, href: null }]} />
      <h1>{ADMIN_REVIEW_COPY.title}</h1>
      <p className={styles.lead}>{ADMIN_REVIEW_COPY.lead}</p>
      {items.length > 0 && <p className={styles.count}>{shotsToReview(items.length)}</p>}
      <ReportQueue items={items} action={resolveShotReports} />
    </>
  )
}
