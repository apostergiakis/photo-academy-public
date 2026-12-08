import { UserCog } from 'lucide-react'
import Link from 'next/link'
import { ADMIN_USERS_COPY } from '../domain/admin-accounts'
import styles from './admin-users.module.css'

/** Me, admin only: the Manage users row in the Admin box (the route passes it to shots' ReviewReportsLink). */
export function ManageUsersLink() {
  return (
    <div className={styles.meRow}>
      <Link href="/admin/users" className={styles.meLink}>
        <UserCog aria-hidden="true" size={18} strokeWidth={1.75} />
        {ADMIN_USERS_COPY.meLink}
      </Link>
    </div>
  )
}
