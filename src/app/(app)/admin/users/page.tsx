import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import {
  ADMIN_USERS_COPY,
  AccountList,
  CreateAccountForm,
  createAccount,
  disableAccount,
  enableAccount,
  isAdmin,
  listAccounts,
  renameAccount,
  resetPassword,
} from '@/domains/identity'
import { Breadcrumbs } from '@/domains/learning'
import { adminShotCounts } from '@/domains/shots'
import styles from '../../page.module.css'
import { boardsCreatedAction, deleteAccountAction } from './delete-action'

export const metadata: Metadata = { title: `${ADMIN_USERS_COPY.title} · Photo Academy` }

export default async function UsersPage() {
  // The page only decides what to show; the RPCs' own is_admin checks and each action's check are the gate.
  if (!(await isAdmin())) notFound()
  const [list, shots] = await Promise.all([listAccounts(), adminShotCounts()])
  // A failed read throws: error.tsx shows instead of an empty list or zero counts standing in for unknown ones.
  if (list.status === 'error' || shots.status === 'error') throw new Error('admin users read failed')
  return (
    <>
      <Breadcrumbs crumbs={[{ label: 'Me', href: '/me' }, { label: ADMIN_USERS_COPY.title, href: null }]} />
      <h1>{ADMIN_USERS_COPY.title}</h1>
      <p className={styles.lead}>{ADMIN_USERS_COPY.lead}</p>
      <AccountList
        accounts={list.accounts.map((account) => ({ ...account, shotCount: shots.counts[account.userId] ?? 0 }))}
        now={new Date().toISOString()}
        actions={{ resetPassword, renameAccount, disableAccount, enableAccount }}
        deleteAction={deleteAccountAction}
        boardsCountAction={boardsCreatedAction}
      />
      <CreateAccountForm action={createAccount} />
    </>
  )
}
