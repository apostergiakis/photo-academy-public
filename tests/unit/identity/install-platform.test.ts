import { describe, expect, it } from 'vitest'
import { installPlatform, isIosDevice } from '@/domains/identity/domain/install-platform'

// Red first (N3): src/domains/identity/domain/install-platform.ts does not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.4, design spec N3 section 7, DL-0060).
//   installPlatform({ userAgent, maxTouchPoints, standalone, hasInstallPrompt }): 'installed' | 'promptable' | 'ios' | 'unsupported'
// Precedence: standalone -> installed; iPhone, iPad or iPod (any browser on iOS, so CriOS and FxiOS too) or an iPad that
// reports as a Mac (Macintosh UA and maxTouchPoints > 1) -> ios; a saved beforeinstallprompt -> promptable; else unsupported.
//   isIosDevice({ userAgent, maxTouchPoints }): boolean - true for iPhone, iPod, iPad, an iPad reporting as a Mac (Macintosh UA and
//     maxTouchPoints > 1), and Chrome or Firefox on iOS (CriOS, FxiOS), regardless of standalone. Used for the Blocked wording.
// Pure TypeScript: no window, no navigator.
const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.153 Mobile/15E148 Safari/604.1',
  iphoneFirefox:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15',
  ipadSafariOld:
    'Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
  ipod: 'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1',
  ipadAsMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  windowsFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
}
const call = (over: Partial<Parameters<typeof installPlatform>[0]>) =>
  installPlatform({ userAgent: UA.windowsChrome, maxTouchPoints: 0, standalone: false, hasInstallPrompt: false, ...over })

describe('installPlatform: ios', () => {
  it.each([
    ['iPhone Safari', UA.iphoneSafari, 5],
    ['Chrome on iPhone (CriOS)', UA.iphoneChrome, 5],
    ['Firefox on iPhone (FxiOS)', UA.iphoneFirefox, 5],
    ['an older iPad UA', UA.ipadSafariOld, 5],
    ['an iPod touch', UA.ipod, 5],
    ['an iPad that reports as a Mac (Macintosh UA, 5 touch points)', UA.ipadAsMac, 5],
    ['an iPad as a Mac with exactly 2 touch points', UA.ipadAsMac, 2],
  ])('%s in a browser tab is ios', (_n, userAgent, maxTouchPoints) => {
    expect(call({ userAgent, maxTouchPoints })).toBe('ios')
  })

  it('iOS wins over a (never fired there) install prompt flag', () => {
    expect(call({ userAgent: UA.iphoneSafari, maxTouchPoints: 5, hasInstallPrompt: true })).toBe('ios')
  })
})

describe('installPlatform: promptable', () => {
  it.each([
    ['Android Chrome', UA.androidChrome, 5],
    ['desktop Chrome on Windows', UA.windowsChrome, 0],
    ['desktop Chrome on a Mac (0 touch points)', UA.macChrome, 0],
    ['Chrome on a touch-screen Windows laptop (10 touch points, not iOS)', UA.windowsChrome, 10],
  ])('%s with a saved install prompt is promptable', (_n, userAgent, maxTouchPoints) => {
    expect(call({ userAgent, maxTouchPoints, hasInstallPrompt: true })).toBe('promptable')
  })
})

describe('installPlatform: unsupported', () => {
  it.each([
    ['desktop Firefox with no prompt', UA.windowsFirefox, 0],
    ['desktop Chrome before the prompt event fired', UA.windowsChrome, 0],
    ['Android Chrome without the prompt', UA.androidChrome, 5],
    ['Safari on a Mac with 0 touch points', UA.ipadAsMac, 0],
    ['Safari on a Mac with 1 touch point (not above 1)', UA.ipadAsMac, 1],
    ['a touch-screen Windows laptop with no prompt (touch alone does not mean iOS)', UA.windowsChrome, 10],
    ['an empty user agent', '', 0],
  ])('%s is unsupported', (_n, userAgent, maxTouchPoints) => {
    expect(call({ userAgent, maxTouchPoints })).toBe('unsupported')
  })
})

describe('installPlatform: installed', () => {
  it.each([
    ['iPhone', UA.iphoneSafari, 5, false],
    ['iPad as Mac', UA.ipadAsMac, 5, false],
    ['Android Chrome with a stray prompt', UA.androidChrome, 5, true],
    ['desktop Chrome', UA.windowsChrome, 0, false],
    ['desktop Firefox', UA.windowsFirefox, 0, true],
  ])('standalone on %s is installed, whatever else is true', (_n, userAgent, maxTouchPoints, hasInstallPrompt) => {
    expect(call({ userAgent, maxTouchPoints, hasInstallPrompt, standalone: true })).toBe('installed')
  })
})

describe('isIosDevice', () => {
  const is = (userAgent: string, maxTouchPoints: number) => isIosDevice({ userAgent, maxTouchPoints })

  it.each([
    ['iPhone Safari', UA.iphoneSafari, 5],
    ['Chrome on iPhone (CriOS)', UA.iphoneChrome, 5],
    ['Firefox on iPhone (FxiOS)', UA.iphoneFirefox, 5],
    ['an older iPad UA', UA.ipadSafariOld, 5],
    ['an iPod touch', UA.ipod, 5],
    ['an iPad reporting as a Mac (5 touch points)', UA.ipadAsMac, 5],
    ['an iPad reporting as a Mac (2 touch points)', UA.ipadAsMac, 2],
  ])('is true for %s', (_n, userAgent, maxTouchPoints) => {
    expect(is(userAgent, maxTouchPoints)).toBe(true)
  })

  it.each([
    ['Android Chrome', UA.androidChrome, 5],
    ['desktop Chrome on Windows', UA.windowsChrome, 0],
    ['a touch-screen Windows laptop', UA.windowsChrome, 10],
    ['desktop Chrome on a Mac', UA.macChrome, 0],
    ['Safari on a Mac with 0 touch points', UA.ipadAsMac, 0],
    ['Safari on a Mac with 1 touch point', UA.ipadAsMac, 1],
    ['desktop Firefox', UA.windowsFirefox, 0],
    ['an empty user agent', '', 0],
  ])('is false for %s', (_n, userAgent, maxTouchPoints) => {
    expect(is(userAgent, maxTouchPoints)).toBe(false)
  })

  it('does not look at standalone: the Home Screen app on iOS is still an iOS device, though installPlatform says installed', () => {
    expect(is(UA.iphoneSafari, 5)).toBe(true)
    expect(installPlatform({ userAgent: UA.iphoneSafari, maxTouchPoints: 5, standalone: true, hasInstallPrompt: false })).toBe('installed')
    expect(is(UA.ipadAsMac, 5)).toBe(true)
  })

  it('agrees with installPlatform: every not-installed ios result is an iOS device, and no other result is', () => {
    for (const [ua, touch] of [[UA.iphoneSafari, 5], [UA.ipadAsMac, 5], [UA.androidChrome, 5], [UA.windowsChrome, 0], [UA.macChrome, 0]] as const) {
      const platform = installPlatform({ userAgent: ua, maxTouchPoints: touch, standalone: false, hasInstallPrompt: false })
      expect(is(ua, touch)).toBe(platform === 'ios')
    }
  })
})
