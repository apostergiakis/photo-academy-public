import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import { Lightbox } from '@/domains/shots/ui/Lightbox'

// L8 design spec §2, §4, §6: the Delete shot control and its confirm dialog as the Lightbox renders them (the server
// markup, dialog closed). Opening, focus, Escape, pending and the failure messages are interactive: the verifier
// checks them by hand (they need showModal() and a real browser). The action's messages are in delete-shot-action.test.ts.
const A = '11111111-1111-4111-8111-111111111111'
const WALL = '/learn/composition/assignments/follow-me'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&')

const shot: LightboxShot & { fullUrl: string | null } = {
  id: A, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera',
  aperture: 2.8, shutter: '1/320', iso: 100, focal_mm: 50, lens: 'Nikkor 50', fullUrl: 'https://r2.test/full',
}
const drill: ShotWallRef = { href: WALL, title: 'Follow me', selfCheck: ['Is it level?', 'Is it sharp?', 'Is the subject clear?'] }
const lesson: ShotWallRef = { href: '/learn/composition/leading-lines', title: 'Leading lines', selfCheck: null }
const render = (from: string | null = WALL) =>
  renderToStaticMarkup(createElement(Lightbox, { shot, model: lightboxModel(shot, [drill, lesson], from), wallTitle: 'Follow me' }))

/** The markup of the first <dialog>…</dialog>, and everything outside it. */
const split = (html: string) => {
  const m = /<dialog\b[^>]*>[\s\S]*?<\/dialog>/.exec(html)
  return { dialog: m?.[0] ?? '', outside: m ? html.replace(m[0], '') : html }
}
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1] ?? '', label: text((m[2] ?? '').replace(/<[^>]*>/g, '')).trim() }))

describe('Lightbox: Delete shot', () => {
  it('renders a "Delete shot" button outside the dialog (type=button, so it opens the dialog instead of submitting)', () => {
    const { outside } = split(render())
    const trigger = buttons(outside).filter((b) => b.label === 'Delete shot')
    expect(trigger).toHaveLength(1)
    expect(trigger[0]!.attrs).toContain('type="button"')
  })

  it('puts the Delete shot control last in the details column, after "Also on"', () => {
    const html = render()
    const { outside } = split(html)
    expect(outside.indexOf('Also on:')).toBeGreaterThan(-1)
    expect(outside.lastIndexOf('Delete shot')).toBeGreaterThan(outside.indexOf('Also on:'))
    expect(outside.indexOf('Delete shot')).toBeGreaterThan(outside.indexOf('Is the subject clear?'))
  })

  it('draws the trash icon aria-hidden, so the button is named by its words', () => {
    const { outside } = split(render())
    expect(/<button\b[^>]*>[^]*?<svg\b[^>]*aria-hidden="true"[^]*?Delete shot/.exec(outside)).not.toBeNull()
  })

  it('shows the control whichever wall the lightbox was opened from, including the /shots fallback', () => {
    expect(buttons(split(render('https://evil.example')).outside).some((b) => b.label === 'Delete shot')).toBe(true)
    expect(buttons(split(render(null)).outside).some((b) => b.label === 'Delete shot')).toBe(true)
  })
})

describe('Lightbox: delete confirm dialog (markup)', () => {
  it('is a native <dialog> named by its h2 "Delete this shot?" and described by the body text', () => {
    const { dialog } = split(render())
    expect(dialog).toMatch(/^<dialog\b/)
    const labelId = /aria-labelledby="([^"]+)"/.exec(dialog)?.[1]
    const descId = /aria-describedby="([^"]+)"/.exec(dialog)?.[1]
    expect(labelId).toBeTruthy()
    expect(descId).toBeTruthy()
    expect(dialog).toMatch(new RegExp(`<h2[^>]*id="${labelId}"[^>]*>Delete this shot\\?</h2>`))
    const body = new RegExp(`id="${descId}"[^>]*>([^<]*)<`).exec(dialog)?.[1]
    expect(text(body ?? '')).toBe("It leaves My shots and every wall. Completed assignments stay completed. This can't be undone.")
  })

  it('is closed on first render (no open attribute), so nothing is announced until Delete shot is pressed', () => {
    const { dialog } = split(render())
    expect(dialog).toMatch(/^<dialog\b/)
    expect(dialog).not.toMatch(/^<dialog\b[^>]*\bopen\b/)
  })

  it('has Cancel then Delete shot as buttons, Cancel first, Cancel a plain button and the confirm a submit', () => {
    const bs = buttons(split(render()).dialog)
    expect(bs.map((b) => b.label)).toEqual(['Cancel', 'Delete shot'])
    expect(bs[0]!.attrs).toContain('type="button"')
    expect(bs[1]!.attrs).toContain('type="submit"')
  })

  it('autofocuses Cancel (the safe default), not the destructive button', () => {
    const bs = buttons(split(render()).dialog)
    expect(bs[0]!.attrs).toMatch(/autofocus/i)
    expect(bs[1]!.attrs).not.toMatch(/autofocus/i)
  })

  it('posts a form with a hidden shotId set to this Shot, and no other hidden field (owner and keys are never sent)', () => {
    const { dialog } = split(render())
    expect(dialog).toMatch(/<form\b/)
    const inputs = [...dialog.matchAll(/<input\b[^>]*>/g)].map((m) => m[0])
    expect(inputs).toHaveLength(1)
    expect(inputs[0]).toContain('type="hidden"')
    expect(inputs[0]).toContain('name="shotId"')
    expect(inputs[0]).toContain(`value="${A}"`)
  })

  it('renders no error message while idle: the alert region appears only after a failed attempt', () => {
    expect(split(render()).dialog).toMatch(/^<dialog\b/)
    expect(split(render()).dialog).not.toContain('role="alert"')
    expect(text(render())).not.toContain("Couldn't delete this shot")
  })

  it('has exactly one dialog and one Delete shot trigger on the page', () => {
    const html = render()
    expect(html.match(/<dialog\b/g)).toHaveLength(1)
    expect(buttons(html).filter((b) => b.label === 'Delete shot')).toHaveLength(2) // trigger + confirm
  })
})
