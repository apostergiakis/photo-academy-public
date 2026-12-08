import type { Metadata } from 'next'
import { FRIENDS_PAGE_COPY, FriendsPage, myFriends } from '@/domains/identity'

export const metadata: Metadata = { title: FRIENDS_PAGE_COPY.title }

export default async function Page() {
  return <FriendsPage rows={await myFriends()} /> // a failed read throws: friends/error.tsx
}
