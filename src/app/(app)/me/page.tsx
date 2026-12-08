import type { Metadata } from 'next'
import { unstable_rethrow } from 'next/navigation'
import {
  AppearancePicker,
  currentAppearance,
  currentDisplayName,
  currentGearProfile,
  currentNotificationPrefs,
  currentShareByDefault,
  currentUsername,
  failSoftPrefs,
  DisplayNameField,
  FriendsLink,
  GearPicker,
  incomingFriendRequestCount,
  isAdmin,
  NotificationsSection,
  ShareDefaultSwitch,
  loadGearProfiles,
  ManageUsersLink,
  updateAppearance,
  updateDisplayNameForm,
  updateGearProfile,
  updateNotificationPref,
  updateShareByDefault,
} from '@/domains/identity'
import { openReportCount, ReviewReportsLink, sharedShotCount, shotCount, StorageSection } from '@/domains/shots'
import { CountBadge } from '../_components/CountBadge'
import styles from '../page.module.css'
import { SignOutForm } from './_components/SignOutForm'

export const metadata: Metadata = { title: 'Me · Photo Academy' }

export default async function MePage() {
  // adminCount: undefined for a non-admin (or a failed check: fail closed), null when the count failed, else the Shots awaiting review.
  const [username, displayName, gear, profiles, appearance, shareDefault, notificationPrefs, used, sharedCount, adminCount, friendRequests] = await Promise.all([
    currentUsername(),
    currentDisplayName(),
    currentGearProfile(),
    loadGearProfiles(),
    currentAppearance(),
    currentShareByDefault(),
    failSoftPrefs(currentNotificationPrefs()),
    shotCount(),
    sharedShotCount(),
    isAdmin()
      .catch(() => false)
      .then((admin) => (admin ? openReportCount().catch(() => null) : undefined)),
    incomingFriendRequestCount().catch((e: unknown) => {
      unstable_rethrow(e)
      return null // fail-soft: no badge
    }),
  ])
  return (
    <>
      <h1>{username}</h1>
      <FriendsLink badge={<CountBadge count={friendRequests} one="request" other="requests" />} />
      <div className={styles.grid}>
        <div className={styles.col}>
        <DisplayNameField
          saved={displayName.status === 'loaded' ? displayName.name : null}
          loadError={displayName.status === 'error'}
          action={updateDisplayNameForm}
        />
        <GearPicker
          profiles={profiles}
          saved={gear.status === 'loaded' ? gear.slug : null}
          loadError={gear.status === 'error'}
          action={updateGearProfile}
        />
        <AppearancePicker
          saved={appearance?.status === 'loaded' ? { accent: appearance.accent, scheme: appearance.scheme } : null}
          loadError={appearance?.status === 'error'}
          action={updateAppearance}
        />
        </div>
        <div className={styles.col}>
          <StorageSection
            used={used}
            sharedCount={sharedCount}
            shareSwitch={
              <ShareDefaultSwitch
                saved={shareDefault.status === 'loaded' ? shareDefault.on : null}
                loadError={shareDefault.status === 'error'}
                action={updateShareByDefault}
              />
            }
          />
          <NotificationsSection
            prefs={notificationPrefs}
            action={updateNotificationPref}
            vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null} // the one public value (ADR 0041); the browser needs it to subscribe
          />
          {adminCount !== undefined && (
            <ReviewReportsLink count={adminCount}>
              <ManageUsersLink />
            </ReviewReportsLink>
          )}
          <SignOutForm />
        </div>
      </div>
    </>
  )
}
