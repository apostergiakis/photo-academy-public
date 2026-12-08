import type { Metadata } from 'next'
import { BOARD_COPY, BoardForm, createBoardAction, decksForDevice, loadBuiltinDecks } from '@/domains/challenges'
import { Breadcrumbs, loadCatalog } from '@/domains/learning'

export const metadata: Metadata = { title: BOARD_COPY.form.title }

export default async function Page() {
  const { lessons } = await loadCatalog()
  // One text per Prompt, the same the server stores: no device-specific wording on a shared Board (D1).
  const decks = decksForDevice(await loadBuiltinDecks(lessons), null, new Set(lessons.map((l) => l.slug))).filter((d) => d.kind === 'prompt')
  return (
    <>
      <Breadcrumbs crumbs={[{ label: 'Boards', href: '/boards' }, { label: BOARD_COPY.form.heading, href: null }]} />
      <h1 id="board-form-title">
        New <em>board</em>
      </h1>
      <BoardForm decks={decks} nowIso={new Date().toISOString()} create={createBoardAction} />
    </>
  )
}
