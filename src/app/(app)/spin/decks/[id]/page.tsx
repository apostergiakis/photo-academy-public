import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { DECK_COPY, DeckEditor, ownDeck } from '@/domains/challenges'
import { currentUserId } from '@/domains/identity'
import { Breadcrumbs } from '@/domains/learning'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const deck = await ownDeck((await params).id).catch(() => null)
  return { title: deck ? DECK_COPY.editorTitle(deck.name) : DECK_COPY.listTitle }
}

export default async function Page({ params }: Props) {
  const { id } = await params
  if (!(await currentUserId())) redirect('/login')
  const deck = await ownDeck(id) // null for a bad uuid, an absent deck or another user's (RLS)
  if (!deck) notFound()
  return (
    <>
      <Breadcrumbs
        crumbs={[
          { label: DECK_COPY.crumbSpin, href: '/spin' },
          { label: DECK_COPY.crumbDecks, href: '/spin/decks' },
          { label: deck.name, href: null },
        ]}
      />
      <DeckEditor deck={deck} />
    </>
  )
}
