/** localStorage key shared by the install help's Not now and the iOS guide's Hide steps (one choice per device). */
export const INSTALL_HELP_KEY = 'pa-install-help-dismissed'

type GetStorage = () => Pick<Storage, 'getItem' | 'setItem'>

/** True only for a stored "1". Storage that throws (blocked, private mode) reads as not dismissed. */
export function readInstallHelpDismissed(getStorage: GetStorage): boolean {
  try {
    return getStorage().getItem(INSTALL_HELP_KEY) === '1'
  } catch {
    return false
  }
}

/** Stores the dismissal; storage that throws makes this a no-op (the help then shows again next visit). */
export function writeInstallHelpDismissed(getStorage: GetStorage): void {
  try {
    getStorage().setItem(INSTALL_HELP_KEY, '1')
  } catch {
    // blocked storage: the choice lasts this visit only
  }
}

type InstallPromptEvent = { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

/** Shows the browser's install dialog once and returns the learner's choice; any failure is 'error', never a throw. */
export async function runInstallPrompt(event: InstallPromptEvent): Promise<'accepted' | 'dismissed' | 'error'> {
  try {
    await event.prompt()
    return (await event.userChoice).outcome
  } catch {
    return 'error'
  }
}
