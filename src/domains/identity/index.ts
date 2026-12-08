export { parseGearChoice, parseGearProfile, type GearPickerState, type GearProfile } from './domain/gear'
export {
  ACCENTS,
  parseThemeChoice,
  SCHEMES,
  themeAttributes,
  type Accent,
  type AppearanceState,
  type Scheme,
  type ThemeChoice,
} from './domain/theme'
export {
  resolveZone,
  zoneCoords,
  zoneOptions,
  ZONE_NAME_MAX,
  ZONE_NAME_PATTERN,
  type HomeZoneState,
  type ZoneInfo,
} from './domain/zones'
export {
  parseShareDefaultChoice,
  SHARE_DEFAULT_COPY,
  shareDefaultMessage,
  shareDefaultSubtitle,
  type ShareDefaultState,
} from './domain/share-default'
export { isPublicPath } from './domain/public-paths'
export { safeNext } from './domain/login-next'
export { DISPLAY_NAME_COPY, parseDisplayName, type DisplayNameState } from './domain/display-name'
export { parseUsername, toAuthEmail, usernameFromAuthEmail } from './domain/username'
export {
  FRIENDS_COPY,
  friendOutcomeMessage,
  parseFriendOutcome,
  type Friend,
  type FriendError,
  type FriendRequestOutcome,
  type FriendState,
} from './domain/friends'
export { passwordProblem, type PasswordProblem } from './domain/credentials'
export { signInErrorMessage, signUpErrorMessage, type AuthErrorLike, type SignUpFailure } from './domain/auth-errors'
export { loadGearProfiles } from './server/gear-profiles'
export { currentUsername } from './server/current-username'
export { currentUserId } from './server/current-user-id'
export { isAdmin } from './server/is-admin'
export { currentGearProfile, type CurrentGearProfile } from './server/current-gear-profile'
export { updateGearProfile } from './server/update-gear-profile'
export { currentDisplayName, type CurrentDisplayName } from './server/current-display-name'
export { updateDisplayNameAction, updateDisplayNameForm } from './server/display-name'
export { currentShareByDefault, type CurrentShareByDefault } from './server/current-share-by-default'
export { updateShareByDefault } from './server/update-share-by-default'
export { currentAppearance, type CurrentAppearance } from './server/current-appearance'
export { updateAppearance } from './server/update-appearance'
export { homeZone } from './server/current-home-zone'
export { clearHomeZone, saveHomeZone } from './server/home-zone'
export {
  incomingFriendRequestCount,
  myFriends,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
  undoDecline,
} from './server/friends'
export { dispatchNotifications } from './server/dispatch'
export { currentNotificationPrefs, updateNotificationPref } from './server/notification-prefs'
export { failSoftPrefs } from './server/fail-soft-prefs'
export { boardMuted, setBoardMuted } from './server/board-mute'
export { hasUnreadNotifications, markAllNotificationsReadAction, myNotifications, openNotification } from './server/notifications'
export { signIn } from './server/sign-in'
export { signUp } from './server/sign-up'
export {
  ADMIN_ACCOUNT_COPY,
  ADMIN_USERS_COPY,
  DISABLE_BAN_DURATION,
  type AdminAccount,
  type AdminAccountList,
  type AdminAction,
  type AdminActionCode,
  type AdminActionState,
  DELETE_ACCOUNT_COPY,
  type DeleteAccountCode,
  type DeleteAccountState,
} from './domain/admin-accounts'
export { accountUsername, deleteAuthUser, isAdminTarget } from './server/admin-delete'
export {
  createAccount,
  disableAccount,
  enableAccount,
  renameAccount,
  resetPassword,
} from './server/admin-accounts'
export { listAccounts } from './server/admin-list'
export { signOut } from './server/sign-out'
export { BOARD_MUTE_COPY } from './domain/board-mute'
export { NOTIFICATION_LIST_COPY } from './domain/notification-list'
export { AppearancePicker } from './ui/AppearancePicker'
export { BoardMuteSwitch } from './ui/BoardMuteSwitch'
export { NotificationList } from './ui/NotificationList'
export { DisplayNameField } from './ui/DisplayNameField'
export { GearPicker } from './ui/GearPicker'
export { NotificationsSection } from './ui/NotificationsSection'
export { ShareDefaultSwitch } from './ui/ShareDefaultSwitch'
export { LoginForm } from './ui/LoginForm'
export { AccountList } from './ui/AccountList'
export { CreateAccountForm } from './ui/CreateAccountForm'
export { ManageUsersLink } from './ui/ManageUsersLink'
// Friends page (F2)
export {
  FRIENDS_PAGE_COPY,
  groupFriends,
  removeConfirmText,
  requestCountName,
  rowButtonName,
  rowName,
  rowResultMessage,
  sendOutcomeMessage,
  type PageMessage,
  type RowAction,
  type RowResult,
  type SendFriendState,
  type SendResult,
} from './domain/friends-page-model'
export {
  removeFriendAction,
  respondFriendRequestAction,
  sendFriendRequestAction,
  undoDeclineAction,
} from './server/friend-actions'
export { FriendsPage } from './ui/FriendsPage'
export { FriendsLink } from './ui/FriendsLink'
