import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { NOTIFICATIONS_COPY as C } from '@/domains/identity/domain/notification-settings'

// Red first (N3): the UI modules do not exist yet. Static-markup component tests with react-dom/server (no jsdom), like
// friends-page.test.ts; the file ends .test.ts because vitest only includes tests/unit/**/*.test.ts, so JSX is createElement.
// What a click does is pinned in push-device.test.ts (the controller the handlers call) and push-subscription-actions.test.ts;
// the React wiring itself (effects, useActionState) is not reachable without a DOM and is left to the verifier and N5.
//
// PINNED PROPS
//   src/domains/identity/ui/NotificationsView.tsx  named export NotificationsView(props) - presentational, no hooks of its own
//   for device state; the kind switch rows follow ShareDefaultSwitch (useActionState + useOptimistic) and render statically.
//     state          'checking' | 'ios' | 'unsupported' | 'blocked' | 'on' | 'off'        (pushDeviceState)
//     busy           'on' | 'off' | null           Turning on... / Turning off... (button label and device status)
//     blockedHelp    string                         the lead for Blocked (blockedHelp({ ios }) from the section)
//     iosStepsHidden boolean                        the iOS guide collapsed to one line and "Show steps"
//     kinds          { friends, board_invites, board_shots: boolean } | null     null means the prefs read failed
//     kindsAction    (prev, formData) => Promise<NotificationPrefState>          updateNotificationPref
//     showInstall    boolean                        promptable, saved event, not dismissed
//     status, alert  string | null                  device live regions (the controller picks the text)
//     onTurnOn, onTurnOff, onToggleSteps, onInstall, onNotNow: () => void
//   src/domains/identity/ui/NotificationsSection.tsx named export NotificationsSection({ prefs, action, vapidPublicKey })
//     'use client'; the server render is the Checking state (spec 3.1).
vi.mock('@/domains/identity/server/push-subscription-actions', () => ({
  savePushSubscription: vi.fn(),
  deletePushSubscription: vi.fn(),
}))
vi.mock('@/domains/identity/server/notification-prefs', () => ({
  updateNotificationPref: vi.fn(),
  currentNotificationPrefs: vi.fn(),
}))

const { NotificationsView } = await import('@/domains/identity/ui/NotificationsView')
const { NotificationsSection } = await import('@/domains/identity/ui/NotificationsSection')

type Props = Parameters<typeof NotificationsView>[0]
const noop = () => {}
const base = {
  state: 'off',
  busy: null,
  blockedHelp: C.blockedOther,
  iosStepsHidden: false,
  kinds: { friends: true, board_invites: true, board_shots: true },
  kindsAction: async () => ({ status: 'idle' as const }),
  showInstall: false,
  status: null,
  alert: null,
  onTurnOn: noop,
  onTurnOff: noop,
  onToggleSteps: noop,
  onInstall: noop,
  onNotNow: noop,
} as unknown as Props
const view = (over: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(NotificationsView, { ...base, ...over } as Props))

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)")?(?=\\s|/|$)`, 'i').exec(attrs)
  return m ? decode(m[1] ?? '') : null
}
/** Elements of one tag, with balanced nesting, as { attrs, inner }. */
function elements(html: string, tag: string): { attrs: string; inner: string }[] {
  const out: { attrs: string; inner: string }[] = []
  const open = new RegExp(`<${tag}\\b([^>]*)>`, 'g')
  let m: RegExpExecArray | null
  while ((m = open.exec(html))) {
    let depth = 1
    const scan = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g')
    scan.lastIndex = open.lastIndex
    let s: RegExpExecArray | null
    while ((s = scan.exec(html))) {
      depth += s[1] ? -1 : 1
      if (depth === 0) {
        out.push({ attrs: m[1] ?? '', inner: html.slice(open.lastIndex, s.index) })
        break
      }
    }
  }
  return out
}
const buttons = (html: string) => elements(html, 'button').map((b) => ({ ...b, name: plain(b.inner), type: attr(b.attrs, 'type') }))
const buttonNames = (html: string) => buttons(html).map((b) => b.name)
const group = (html: string) => elements(html, 'div').find((d) => attr(d.attrs, 'role') === 'group')
const regions = (html: string, role: 'status' | 'alert') => elements(html, 'p').filter((p) => attr(p.attrs, 'role') === role)
const text = (html: string) => plain(html)

describe('NotificationsView: structure shared by every state', () => {
  it.each(['checking', 'ios', 'unsupported', 'blocked', 'on', 'off'] as const)('%s renders the region named Notifications with an h2 and id="notifications"', (state) => {
    const html = view({ state })
    const section = elements(html, 'section')[0]
    expect(section, 'a <section>').toBeDefined()
    expect(attr(section?.attrs ?? '', 'id')).toBe('notifications')
    const h2 = elements(html, 'h2')[0]
    expect(plain(h2?.inner ?? '')).toBe('Notifications')
    expect(attr(h2?.attrs ?? '', 'id')).toBeTruthy()
    expect(attr(section?.attrs ?? '', 'aria-labelledby')).toBe(attr(h2?.attrs ?? '', 'id'))
    expect(attr(h2?.attrs ?? '', 'tabindex')).toBe('-1') // focus target when nothing replaces a pressed button
  })

  it.each(['ios', 'unsupported', 'blocked', 'on', 'off'] as const)('%s is not aria-busy', (state) => {
    const section = elements(view({ state }), 'section')[0]
    expect(attr(section?.attrs ?? '', 'aria-busy')).not.toBe('true')
  })

  it.each(['unsupported', 'blocked', 'off', 'ios'] as const)('%s has one always-present, empty status and alert pair', (state) => {
    const html = view({ state })
    expect(regions(html, 'status')).toHaveLength(1)
    expect(regions(html, 'alert')).toHaveLength(1)
    expect(plain(regions(html, 'status')[0]?.inner ?? '')).toBe('')
    expect(plain(regions(html, 'alert')[0]?.inner ?? '')).toBe('')
    for (const r of [...regions(html, 'status'), ...regions(html, 'alert')]) expect(attr(r.attrs, 'aria-atomic')).toBe('true')
  })

  it('shows a device status message in the status region only', () => {
    const html = view({ status: C.turnedOn })
    expect(plain(regions(html, 'status')[0]?.inner ?? '')).toBe(C.turnedOn)
    expect(plain(regions(html, 'alert')[0]?.inner ?? '')).toBe('')
  })

  it('shows a device alert in the alert region with a decorative icon, and the status stays empty', () => {
    const html = view({ alert: C.onError })
    const alert = regions(html, 'alert')[0]
    expect(plain(alert?.inner ?? '')).toBe(C.onError)
    expect(alert?.inner).toMatch(/<svg\b[^>]*aria-hidden="true"/)
    expect(plain(regions(html, 'status')[0]?.inner ?? '')).toBe('')
  })

  it('uses no emoji', () => {
    for (const state of ['ios', 'on', 'off', 'blocked', 'unsupported'] as const) expect(view({ state, showInstall: true })).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('NotificationsView: Checking', () => {
  const html = view({ state: 'checking' })
  it('is aria-busy, has no buttons, links or switches, and states no device fact', () => {
    expect(attr(elements(html, 'section')[0]?.attrs ?? '', 'aria-busy')).toBe('true')
    expect(buttons(html)).toHaveLength(0)
    expect(html).not.toMatch(/<a\b/)
    expect(html).not.toContain('role="switch"')
    for (const line of [C.offLine, C.onLine, C.blockedLine, C.unsupportedLine, C.iosLine]) expect(text(html)).not.toContain(line)
  })
  it('never shows install help, even when one is saved', () => {
    expect(buttonNames(view({ state: 'checking', showInstall: true }))).toEqual([])
  })
})

describe('NotificationsView: Off', () => {
  const html = view({ state: 'off' })
  it('says Off for this device with its lead and one primary button, Turn on notifications', () => {
    expect(text(html)).toContain(C.offLine)
    expect(text(html)).toContain(C.offLead)
    expect(buttonNames(html)).toEqual([C.turnOn])
    expect(buttons(html)[0]?.type).toBe('button')
  })
  it('shows no kind switches and no Turn off', () => {
    expect(group(html)).toBeUndefined()
    expect(html).not.toContain('role="switch"')
    expect(buttonNames(html)).not.toContain(C.turnOff)
  })
  it('Turning on keeps the button in place, aria-disabled (not native disabled), relabelled, with a Turning on status', () => {
    const busy = view({ state: 'off', busy: 'on' })
    const [btn] = buttons(busy)
    expect(btn?.name).toBe(C.turningOn)
    expect(attr(btn?.attrs ?? '', 'aria-disabled')).toBe('true')
    expect(attr(btn?.attrs ?? '', 'disabled')).toBeNull()
    expect(plain(regions(busy, 'status')[0]?.inner ?? '')).toBe(C.turningOn)
    expect(plain(regions(busy, 'alert')[0]?.inner ?? '')).toBe('')
  })
})

describe('NotificationsView: On', () => {
  const html = view({ state: 'on' })
  it('says On for this device with its lead and Turn off on this device, and no Turn on', () => {
    expect(text(html)).toContain(C.onLine)
    expect(text(html)).toContain(C.onLead)
    expect(buttonNames(html)).toContain(C.turnOff)
    expect(buttonNames(html)).not.toContain(C.turnOn)
  })

  it('has a group named Send notifications for with the three switches, named by their visible labels', () => {
    const g = group(html)
    expect(g, 'a role=group').toBeDefined()
    const labelId = attr(g?.attrs ?? '', 'aria-labelledby')
    expect(labelId).toBeTruthy()
    const label = new RegExp(`id="${labelId}"[^>]*>([^<]*)<`).exec(html)?.[1]
    expect(decode(label ?? '')).toBe(C.kindsLabel)
    const switches = buttons(g?.inner ?? '').filter((b) => attr(b.attrs, 'role') === 'switch')
    expect(switches).toHaveLength(3)
    const names = switches.map((s) => {
      const id = attr(s.attrs, 'aria-labelledby')
      return decode(new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(html)?.[1] ?? '')
    })
    expect(names).toEqual([C.friends, C.boardInvites, C.boardShots])
  })

  it('every switch has its subtitle as the description, and the hint sits under the switches', () => {
    for (const sub of [C.friendsSub, C.boardInvitesSub, C.boardShotsSub, C.kindsHint]) expect(text(html)).toContain(sub)
    const g = group(html)
    for (const s of buttons(g?.inner ?? '').filter((b) => attr(b.attrs, 'role') === 'switch')) {
      const id = attr(s.attrs, 'aria-describedby')
      expect(id).toBeTruthy()
      expect(html).toContain(`id="${id}"`)
    }
  })

  it('with no prefs row (all on) every switch is aria-checked true and posts false next', () => {
    const g = group(html)
    const switches = buttons(g?.inner ?? '').filter((b) => attr(b.attrs, 'role') === 'switch')
    expect(switches.map((s) => attr(s.attrs, 'aria-checked'))).toEqual(['true', 'true', 'true'])
    for (const name of ['friends', 'board_invites', 'board_shots']) {
      expect(g?.inner).toMatch(new RegExp(`<input[^>]*name="${name}"[^>]*value="false"|<input[^>]*value="false"[^>]*name="${name}"`))
    }
  })

  it('reflects each kind separately', () => {
    const g = group(view({ state: 'on', kinds: { friends: false, board_invites: true, board_shots: false } }))
    const checked = buttons(g?.inner ?? '').filter((b) => attr(b.attrs, 'role') === 'switch').map((s) => attr(s.attrs, 'aria-checked'))
    expect(checked).toEqual(['false', 'true', 'false'])
  })

  it('has one status and alert pair for the device and one inside the kinds group', () => {
    expect(regions(html, 'status')).toHaveLength(2)
    expect(regions(html, 'alert')).toHaveLength(2)
    expect(regions(group(html)?.inner ?? '', 'status')).toHaveLength(1)
    expect(regions(group(html)?.inner ?? '', 'alert')).toHaveLength(1)
  })

  it('a failed prefs read disables all three switches (native disabled), shows them off, and alerts with the load error', () => {
    const failed = view({ state: 'on', kinds: null })
    const g = group(failed)
    const switches = buttons(g?.inner ?? '').filter((b) => attr(b.attrs, 'role') === 'switch')
    expect(switches).toHaveLength(3)
    for (const s of switches) {
      expect(attr(s.attrs, 'disabled')).not.toBeNull()
      expect(attr(s.attrs, 'aria-checked')).toBe('false')
    }
    expect(regions(g?.inner ?? '', 'alert').map((r) => plain(r.inner))).toContain(C.kindLoadError)
  })

  it('Turning off keeps the button in place, aria-disabled, relabelled, with a Turning off status', () => {
    const busy = view({ state: 'on', busy: 'off' })
    const off = buttons(busy).find((b) => b.name === C.turningOff)
    expect(off).toBeDefined()
    expect(attr(off?.attrs ?? '', 'aria-disabled')).toBe('true')
    expect(attr(off?.attrs ?? '', 'disabled')).toBeNull()
    expect(regions(busy, 'status').map((r) => plain(r.inner))).toContain(C.turningOff)
  })

  it('Turn off on this device comes after the switches (focus order)', () => {
    expect(html.indexOf(C.turnOff)).toBeGreaterThan(html.lastIndexOf('role="switch"'))
  })
})

describe('NotificationsView: Blocked and Unsupported', () => {
  it('Blocked says so, shows the supplied how-to-allow lead, and has no button', () => {
    for (const lead of [C.blockedOther, C.blockedIos]) {
      const html = view({ state: 'blocked', blockedHelp: lead })
      expect(text(html)).toContain(C.blockedLine)
      expect(text(html)).toContain(lead)
      expect(buttons(html)).toHaveLength(0)
      expect(group(html)).toBeUndefined()
    }
  })

  it('Unsupported says so with its lead and a link, See your notifications, to /notifications, and no button', () => {
    const html = view({ state: 'unsupported' })
    expect(text(html)).toContain(C.unsupportedLine)
    expect(text(html)).toContain(C.unsupportedLead)
    expect(buttons(html)).toHaveLength(0)
    const links = elements(html, 'a')
    expect(links).toHaveLength(1)
    expect(plain(links[0]?.inner ?? '')).toBe(C.seeList)
    expect(attr(links[0]?.attrs ?? '', 'href')).toBe('/notifications')
  })
})

describe('NotificationsView: iOS Home Screen guide', () => {
  const html = view({ state: 'ios' })
  it('shows the journey line, the lead, a two-step ordered list and the closing line', () => {
    expect(text(html)).toContain(C.iosLine)
    expect(text(html)).toContain(C.iosLead)
    const items = elements(elements(html, 'ol')[0]?.inner ?? '', 'li')
    expect(items).toHaveLength(2)
    expect(plain(items[0]?.inner ?? '')).toBe(C.iosStep1)
    expect(plain(items[1]?.inner ?? '')).toBe(C.iosStep2)
    expect(text(html)).toContain(C.iosAfter)
  })

  it('draws the Share icon in step 1 only, decorative', () => {
    const items = elements(elements(html, 'ol')[0]?.inner ?? '', 'li')
    expect(items[0]?.inner).toMatch(/<svg\b[^>]*aria-hidden="true"/)
    expect(items[1]?.inner).not.toMatch(/<svg\b/)
  })

  it('has no Turn on button (a browser tab cannot subscribe) and no kind switches; only Hide steps', () => {
    expect(buttonNames(html)).toEqual([C.hideSteps])
    expect(group(html)).toBeUndefined()
  })

  it('hidden collapses to one line and a Show steps button, with no list', () => {
    const hidden = view({ state: 'ios', iosStepsHidden: true })
    expect(text(hidden)).toContain(C.iosHiddenLine)
    expect(elements(hidden, 'ol')).toHaveLength(0)
    expect(buttonNames(hidden)).toEqual([C.showSteps])
    expect(text(hidden)).not.toContain(C.iosStep1)
  })

  it('never shows the separate install help on iOS, even when asked', () => {
    expect(buttonNames(view({ state: 'ios', showInstall: true }))).toEqual([C.hideSteps])
  })
})

describe('NotificationsView: install help', () => {
  it.each(['off', 'on', 'blocked', 'unsupported'] as const)('shows the line, Install app and Not now in %s when a prompt is saved', (state) => {
    const html = view({ state, showInstall: true })
    expect(text(html)).toContain(C.installLine)
    const names = buttonNames(html)
    expect(names).toContain(C.installApp)
    expect(names).toContain(C.notNow)
    expect(names.indexOf(C.installApp)).toBeLessThan(names.indexOf(C.notNow))
  })

  it('comes after the device action in focus order (Turn on notifications, then Install app, then Not now)', () => {
    expect(buttonNames(view({ state: 'off', showInstall: true }))).toEqual([C.turnOn, C.installApp, C.notNow])
  })

  it('shows nothing when no prompt is saved (installed, dismissed or Firefox)', () => {
    const html = view({ state: 'off', showInstall: false })
    expect(text(html)).not.toContain(C.installLine)
    expect(buttonNames(html)).toEqual([C.turnOn])
  })

  it('both install buttons are plain buttons', () => {
    for (const b of buttons(view({ state: 'off', showInstall: true }))) expect(b.type).toBe('button')
  })
})

describe('NotificationsSection (server render)', () => {
  const html = renderToStaticMarkup(
    createElement(NotificationsSection, {
      prefs: { status: 'loaded', friends: true, board_invites: true, board_shots: true },
      action: async () => ({ status: 'idle' as const }),
      vapidPublicKey: 'A'.repeat(87),
    } as never),
  )

  it('is the Checking skeleton: aria-busy region, heading, no buttons, no state claimed, no switches', () => {
    expect(attr(elements(html, 'section')[0]?.attrs ?? '', 'aria-busy')).toBe('true')
    expect(plain(elements(html, 'h2')[0]?.inner ?? '')).toBe('Notifications')
    expect(buttons(html)).toHaveLength(0)
    expect(html).not.toContain('role="switch"')
    for (const line of [C.offLine, C.onLine, C.blockedLine, C.unsupportedLine, C.iosLine]) expect(text(html)).not.toContain(line)
  })

  it('does not render the public key or any secret into the markup', () => {
    expect(html).not.toContain('A'.repeat(87))
  })
})
