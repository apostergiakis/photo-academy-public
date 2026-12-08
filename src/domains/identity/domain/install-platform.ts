export type InstallPlatform = 'installed' | 'promptable' | 'ios' | 'unsupported'

type Device = { userAgent: string; maxTouchPoints: number }

/** True for iPhone, iPod, iPad (any browser on iOS) and an iPad that reports as a Mac (Macintosh UA with more than one touch point); ignores standalone. */
export function isIosDevice({ userAgent, maxTouchPoints }: Device): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
}

/** Which install path this browser has: the Home Screen app (installed), a saved install prompt (promptable), the iOS Share steps (ios) or none. */
export function installPlatform(input: Device & { standalone: boolean; hasInstallPrompt: boolean }): InstallPlatform {
  if (input.standalone) return 'installed'
  if (isIosDevice(input)) return 'ios'
  return input.hasInstallPrompt ? 'promptable' : 'unsupported'
}
