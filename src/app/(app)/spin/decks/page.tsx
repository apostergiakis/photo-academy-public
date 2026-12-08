import type { Metadata } from 'next'
import { redirect, unstable_rethrow } from 'next/navigation'
import { DECK_COPY, DeckList, loadBuiltinDecks, ownDecks } from '@/domains/challenges'
import { currentUserId } from '@/domains/identity'
import { Breadcrumbs, loadCatalog } from '@/domains/learning'
import styles from '../../page.module.css'

export const metadata: Metadata = { title: DECK_COPY.listTitle }

type Props = { searchParams: Promise<{ deleted?: string }> }

export default async function Page({ searchParams }: Props) {
  const [{ deleted }, userId, catalog, own] = await Promise.all([
    searchParams,
    currentUserId(),
    loadCatalog(),
    ownDecks().catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('decks page: own decks failed', { message: e instanceof Error ? e.message : 'unknown' })
      return null // the list shows its failed line; built-ins and Copy still work
    }),
  ])
  if (!userId) redirect('/login')
  const builtins = await loadBuiltinDecks(catalog.lessons)
  return (
    <>
      <Breadcrumbs crumbs={[{ label: DECK_COPY.crumbSpin, href: '/spin' }, { label: DECK_COPY.crumbDecks, href: null }]} />
      <h1>
        {DECK_COPY.listHeadingLead}
        <em>{DECK_COPY.listHeadingAccent}</em>
      </h1>
      <p className={styles.lead}>{DECK_COPY.listLead}</p>
      <DeckList own={own} builtins={builtins} deleted={deleted === '1'} />
    </>
  )
}
