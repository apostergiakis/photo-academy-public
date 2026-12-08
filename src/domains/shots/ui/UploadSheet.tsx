'use client'

import { AlertCircle, Check, ImagePlus, Info, Plus, Repeat, Users, WifiOff, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { idbSpinStore, pendingSpins, SPIN_QUEUE_EVENT, syncSpins, type QueuedSpin } from '@/domains/challenges/client'
import { flushSoon, RATE_LIMIT_HOLD_MS, startFlushing, type FlushResult } from '../client/flush'
import { enqueueAll, discard, idbStore, pending, QUEUE_EVENT, retry, type QueueItem } from '../client/queue'
import {
  addTileShown, bannerFor, boardOptions, canPost, cellFromSearch, chosenFor, destinationFromPath, destinationPlaceholder, earliestSpinWake, linksFor, linkTitle, parseReshoot, picksToDrop, queueInputs, queuedSpinIdSet, shareAfterPost, sheetMode, sheetShareValue, SHEET_SHARE_DEFAULT, holdActive, KIND_LABEL, postedIds, postedRows, postLabel, refreshServerAfter, rememberShotIds, rowStatus, sheetCloseUrl, sheetOpenUrl, spinOptions, spinsLeft, spinWhenLabel, techniqueChips, UPLOAD_COPY as COPY, validatePick, withQueuedSpins,
  type BoardDestination, type Destination, type PostDestination, type SpinDestination, type PostedRow, type ReshootRead,
} from '../domain/upload-sheet-model'
import { MAX_TECHNIQUES_PER_LINK } from '../domain/limits'
import { quotaLineFor } from '../domain/quota'
import { SHARING_COPY } from '../domain/sharing'
import { reshootSource } from '../server/reshoot-source'
import { PostedNoteLink } from './PostedNoteLink'
import share from './share.module.css'
import styles from './upload-sheet.module.css'

const noSubscribe = () => () => {}
const clock = () => Date.now() // outside the component: the purity lint rejects a bare Date.now() in render-scope code
type Prepared = { key: string; name: string; thumbUrl?: string; full?: Blob; thumb?: Blob; exif?: QueueItem['exif'] }

// Lazy chunks, started when the sheet mounts (online) so a first pick made offline does not need the network.
let clientModules: Promise<[typeof import('../client/read-exif'), typeof import('../client/resize')]> | undefined
const loadClientModules = () => {
  clientModules ??= Promise.all([import('../client/read-exif'), import('../client/resize')])
  clientModules.catch(() => {
    clientModules = undefined // a failed load (offline) is retried on the next call
  })
  return clientModules
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/**
 * The upload sheet, open while the URL has `?post`. Mounted once in the app layout so preparing and flushing go on
 * after it closes. Photos are read (EXIF) and resized when picked; only the processed blobs are queued, never the
 * original File. Everything runs in the browser. `used` is the owner's Shot count from the layout (null when
 * unknown); from 80% of the quota the sheet shows a calm line above Post.
 */
export function UploadSheet({
  destinations: serverDestinations,
  owner,
  used = null,
  shareByDefault = SHEET_SHARE_DEFAULT,
}: {
  destinations: PostDestination[]
  owner: string
  used?: number | null
  shareByDefault?: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const open = params.has('post')
  const reshootId = parseReshoot(params)
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)

  const [picked, setPicked] = useState<Prepared[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [chosen, setChosen] = useState<{ slug: string; pathname: string } | null>(null)
  const [techniques, setTechniques] = useState<string[]>([])
  const [shareChoice, setShareChoice] = useState<boolean | null>(null) // null: untouched, the switch shows the Me default
  const [queue, setQueue] = useState<{ item: QueueItem; url: string }[]>([])
  const [posted, setPosted] = useState<PostedRow[]>([])
  const [running, setRunning] = useState(false)
  const [stopped, setStopped] = useState<FlushResult>('idle')
  const [live, setLive] = useState('')
  // Spins saved on this device that the server does not have yet (S7): listed as destinations, marked "Not synced yet".
  const [queuedSpins, setQueuedSpins] = useState<QueuedSpin[]>([])
  const queuedIds = useRef<ReadonlySet<string>>(new Set())
  const spinReads = useRef(0)
  const queuedSet = useMemo(() => queuedSpinIdSet(queuedSpins), [queuedSpins])
  const destinations = useMemo(() => withQueuedSpins(serverDestinations, queuedSpins), [serverDestinations, queuedSpins])
  const [reshootRead, setReshootRead] = useState<{ id: string; read: Exclude<ReshootRead, { status: 'finding' }> } | null>(null)

  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const queueRef = useRef<QueueItem[]>([])
  const urls = useRef(new Map<string, string>())
  const destinationsRef = useRef(destinations)
  const discarded = useRef(new Set<string>())
  const boardDropped = useRef(new Set<string>()) // queue item ids that posted without their closed Board (G9)
  const shotIds = useRef(new Map<string, string>())
  const holdUntil = useRef(0)
  const work = useRef(Promise.resolve())
  const afterRender = useRef<(() => HTMLElement | null | undefined) | null>(null)

  // Option dates use the device zone once hydrated; the server paints UTC so the two renders agree (as SpinWhen does).
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  // Reshoot (P4): what the one owner-only read of the old shot found; offline it is not asked, and the server decides on confirm.
  const read: ReshootRead = reshootId === null ? { status: 'finding' } : reshootRead?.id === reshootId ? reshootRead.read : online ? { status: 'finding' } : { status: 'unavailable' }
  const mode = sheetMode(reshootId, read)
  // Reshoot takes one photo: when it turns on, drop what the normal sheet picked so none of it is silently skipped or marked posted (adjusting state while rendering, not in an effect).
  const [wasReshoot, setWasReshoot] = useState(false)
  if (mode.reshoot !== wasReshoot) {
    setWasReshoot(mode.reshoot)
    const drop = new Set(picksToDrop(wasReshoot, mode.reshoot, picked))
    for (const x of picked) if (drop.has(x.key) && x.thumbUrl) URL.revokeObjectURL(x.thumbUrl)
    if (drop.size > 0) setPicked(picked.filter((x) => !drop.has(x.key)))
  }
  const finding = mode.reshoot && read.status === 'finding'
  const search = params.toString()
  const chosenSlug = finding ? null : chosenFor(pathname, chosen, destinations, read.status === 'ready' ? read.slug : null, search)
  const dest = destinations.find((d) => d.slug === chosenSlug) ?? null
  const isShared = sheetShareValue(shareChoice, shareByDefault, dest)
  const chips = dest ? techniqueChips(dest) : []
  // The Bingo cell travels while the selected Board is the one the URL names (the sheet shows no row for it).
  const cellId = dest?.kind === 'board' && destinationFromPath('', destinations, search) === dest.slug ? cellFromSearch(search) : null
  const ready = picked.filter((p) => p.thumbUrl)
  const preparing = picked.length > ready.length

  // Native replaceState online too, not router.replace: Next syncs useSearchParams from it with no server round trip,
  // so the sheet closes at once. Only the sheet's params go; the page's stay, matching the server render on screen.
  const close = useCallback(() => window.history.replaceState(null, '', sheetCloseUrl(window.location.href)), [])

  // Open the same way: every opener is a plain link to `?post…` (many of them server components), so one capture-phase
  // listener pushes the href natively before next/link's handler runs, which skips a click that is already prevented.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a') : null
      const url = sheetOpenUrl(e, a instanceof HTMLAnchorElement ? { href: a.href, target: a.target, download: a.hasAttribute('download') } : null, window.location.href)
      if (url === null) return
      e.preventDefault()
      window.history.pushState(null, '', url)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  // The spin queue is read on mount and on every change; a spin that left it (synced, or refused) makes the server
  // destinations stale, so the layout re-reads them.
  const refreshSpins = useCallback(async () => {
    const seq = ++spinReads.current
    let items: QueuedSpin[]
    try {
      items = await pendingSpins(idbSpinStore(), owner)
    } catch {
      return // IndexedDB unavailable: keep what the list shows
    }
    if (seq !== spinReads.current) return // a newer read was started; its answer is the fresher one
    const now = queuedSpinIdSet(items)
    const left = spinsLeft(queuedIds.current, now)
    queuedIds.current = now
    setQueuedSpins(items)
    if (left) router.refresh()
  }, [owner, router])

  // The queue is the source of truth for the Posting list; a row that leaves it without Discard was posted.
  const refresh = useCallback(async () => {
    let items: QueueItem[]
    try {
      items = await pending(idbStore(), owner)
    } catch {
      return // IndexedDB unavailable: keep what the list shows
    }
    for (const i of items) if (!urls.current.has(i.id)) urls.current.set(i.id, URL.createObjectURL(i.thumb))
    shotIds.current = rememberShotIds(shotIds.current, items) // before `gone`: a cross-tab flush fires no QUEUE_EVENT, so the old snapshot may lack the id
    const afterIds = items.map((i) => i.id)
    const postedSet = new Set(postedIds(queueRef.current.map((i) => i.id), afterIds, discarded.current))
    const gone = queueRef.current.filter((i) => postedSet.has(i.id))
    for (const id of discarded.current) if (!afterIds.includes(id)) discarded.current.delete(id)
    const failedBefore = new Set(queueRef.current.filter((i) => i.state === 'failed').map((i) => i.id))
    const newlyFailed = items.some((i) => i.state === 'failed' && !failedBefore.has(i.id))
    if (gone.length > 0) {
      // Read the URLs before deleting them: a state updater runs later and would find the map empty.
      const rows = postedRows(gone, (id) => urls.current.get(id), destinationsRef.current, shotIds.current).map((r) => (boardDropped.current.has(r.id) ? { ...r, boardClosed: true } : r))
      setPosted((p) => [...p, ...rows])
      for (const i of gone) urls.current.delete(i.id) // the Posted row keeps the URL until the sheet closes
    }
    const kept = new Set([...afterIds, ...gone.map((i) => i.id)])
    for (const id of shotIds.current.keys()) if (!kept.has(id)) shotIds.current.delete(id)
    if (gone.length > 0) setLive(gone.some((i) => boardDropped.current.has(i.id)) ? COPY.boardClosedSaved : COPY.livePosted)
    else if (newlyFailed) setLive(COPY.liveFailed)
    queueRef.current = items
    setQueue(items.map((item) => ({ item, url: urls.current.get(item.id) ?? '' })))
    if (refreshServerAfter(gone.length)) router.refresh()
  }, [owner, router])

  useEffect(() => {
    destinationsRef.current = destinations
  }, [destinations])

  useEffect(() => {
    loadClientModules().catch(() => {}) // best effort; onPick retries and reports on failure
  }, [])

  useEffect(() => {
    const onSpins = () => void refreshSpins()
    window.addEventListener(SPIN_QUEUE_EVENT, onSpins)
    onSpins()
    return () => window.removeEventListener(SPIN_QUEUE_EVENT, onSpins)
  }, [refreshSpins])

  useEffect(() => {
    const onChange = () => void refresh()
    window.addEventListener(QUEUE_EVENT, onChange)
    let wake: ReturnType<typeof setTimeout> | undefined
    const spins = {
      // Spins go first so a Shot never confirms before its spin is saved. A backoff or hold on a spin has no Shot row to
      // wake the flusher, so the earliest one is scheduled here.
      syncSpins: async (signal: AbortSignal) => {
        const store = idbSpinStore()
        await syncSpins({ store, owner, fetch: (u, i) => fetch(u, { ...i, signal }), now: Date.now })
        clearTimeout(wake)
        const at = earliestSpinWake(await pendingSpins(store, owner), Date.now())
        if (at !== null) wake = setTimeout(flushSoon, at - Date.now())
      },
      queuedSpinIds: async (): Promise<ReadonlySet<string>> => queuedSpinIdSet(await pendingSpins(idbSpinStore(), owner)),
    }
    const stop = startFlushing(owner, (e) => {
      if (e.type === 'start') setRunning(true)
      else {
        setRunning(false)
        if (e.boardDropped) {
          // The Posted row may already exist (the queue event can beat this one): mark it, and remember the ids for rows still to come.
          const ids = new Set(e.boardDropped)
          for (const id of ids) boardDropped.current.add(id)
          setPosted((rows) => rows.map((r) => (ids.has(r.id) ? { ...r, boardClosed: true } : r)))
          setLive(COPY.boardClosedSaved)
        }
        if (e.result === 'stopped:rate_limited') holdUntil.current = Date.now() + RATE_LIMIT_HOLD_MS
        // An idle flush inside the hold only means nothing was due: the banner stays.
        setStopped(holdActive(e.result, holdUntil.current, Date.now()) ? 'stopped:rate_limited' : e.result)
      }
    }, spins)
    onChange()
    return () => {
      window.removeEventListener(QUEUE_EVENT, onChange)
      clearTimeout(wake)
      stop()
    }
  }, [owner, refresh])

  useEffect(() => {
    if (!open || reshootId === null || !online) return
    let current = true
    reshootSource(reshootId)
      .catch((): Exclude<ReshootRead, { status: 'finding' }> => ({ status: 'unavailable' }))
      .then((result) => {
        if (!current) return
        setReshootRead({ id: reshootId, read: result })
        setLive(sheetMode(reshootId, result).context ?? '') // the one polite announcement of Finding becoming Ready (spec §6)
      })
    return () => {
      current = false
    }
  }, [open, reshootId, online])

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      input.current?.focus() // spec: focus starts on Choose photos
    } else if (!open && d.open) {
      d.close()
      setPosted((rows) => {
        for (const r of rows) URL.revokeObjectURL(r.url)
        return []
      })
    }
  }, [open])

  useEffect(() => {
    const el = afterRender.current?.()
    afterRender.current = null
    el?.focus()
  })

  useEffect(() => {
    const held = urls.current
    return () => {
      for (const u of held.values()) URL.revokeObjectURL(u)
      held.clear()
    }
  }, [])

  const addError = (message: string) => setErrors((e) => [...e, message])
  const pickKeys = useRef(0)

  function onPick(files: FileList | null) {
    const list = Array.from(files ?? [])
    if (input.current) input.current.value = ''
    const { accepted, errors: rejected } = validatePick(list)
    setErrors(rejected.map((e) => e.message))
    const batch = accepted.flatMap((i) => (list[i] ? [{ key: `p${++pickKeys.current}`, file: list[i] }] : []))
    setPicked((p) => [...p, ...batch.map(({ key, file }) => ({ key, name: file.name }))])
    if (batch.length > 0) setLive(rejected.length > 0 ? COPY.liveErrors(rejected.length) : COPY.liveAdded(batch.length))
    // One photo at a time: decoding two 12 MP photos at once is how a phone tab gets killed.
    for (const { key, file } of batch) {
      work.current = work.current.then(async () => {
        const drop = (message: string) => {
          setPicked((p) => p.filter((x) => x.key !== key))
          addError(message)
        }
        try {
          const [{ readExif }, { resizeImage }] = await loadClientModules()
          const exif = await readExif(file)
          const r = await resizeImage(file)
          if (!r.ok) return drop(r.error === 'unreadable' ? COPY.unreadable(file.name) : COPY.encodeFailed(file.name))
          const thumbUrl = URL.createObjectURL(r.thumb)
          setPicked((p) => p.map((x) => (x.key === key ? { ...x, thumbUrl, full: r.full, thumb: r.thumb, exif } : x)))
        } catch {
          drop(COPY.encodeFailed(file.name))
        }
      })
    }
  }

  function remove(index: number) {
    const gone = ready[index]
    if (gone?.thumbUrl) URL.revokeObjectURL(gone.thumbUrl)
    setPicked((p) => p.filter((x) => x.key !== gone?.key))
    afterRender.current = () => dialog.current?.querySelectorAll<HTMLElement>('[data-remove]')[index] ?? input.current
  }

  async function post() {
    if (!dest || !canPost(ready.length, dest)) return
    const links = linksFor(dest, techniques, cellId)
    // Unprepared tiles are skipped, not saved: they stay in the strip.
    const ok = queueInputs(ready, { owner, links, isShared, pairWith: mode.pairWith })
    let result: Awaited<ReturnType<typeof enqueueAll>>
    try {
      result = await enqueueAll(idbStore(), ok.map((o) => o.input), clock())
    } catch {
      result = { saved: [], failed: true }
    }
    const savedKeys = new Set(result.saved.flatMap((i) => (ok[i] ? [ok[i].key] : [])))
    // Drop only the tiles that saved, so a retry cannot queue them twice.
    for (const p of ready) if (savedKeys.has(p.key) && p.thumbUrl) URL.revokeObjectURL(p.thumbUrl)
    setShareChoice(shareAfterPost(shareChoice, result.failed)) // a failed save keeps the choice for the retry
    setPicked((all) => all.filter((x) => !savedKeys.has(x.key)))
    if (result.failed) {
      setErrors((e) => (e.includes(COPY.saveFailed) ? e : [...e, COPY.saveFailed]))
      setLive(COPY.saveFailed)
      if (savedKeys.size > 0) flushSoon()
      return
    }
    setLive(COPY.liveQueued(savedKeys.size))
    setChosen({ slug: dest.slug, pathname })
    setTechniques([])
    afterRender.current = () => heading.current
    flushSoon()
  }

  async function discardItem(index: number) {
    const item = queue[index]?.item
    if (!item) return
    const url = urls.current.get(item.id)
    if (url) URL.revokeObjectURL(url)
    urls.current.delete(item.id)
    discarded.current.add(item.id) // so refresh() does not count it as posted
    try {
      await discard(idbStore(), item.id)
    } catch {
      discarded.current.delete(item.id)
      return
    }
    afterRender.current = () => dialog.current?.querySelectorAll<HTMLElement>('[data-row]')[index]?.querySelector('button') ?? heading.current ?? input.current
    void refresh()
  }

  async function retryItem(id: string) {
    afterRender.current = () => dialog.current?.querySelector<HTMLElement>(`[data-row="${id}"]`)
    try {
      await retry(idbStore(), id)
    } catch {
      return
    }
    flushSoon()
  }

  const helper =
    destinations.length === 0 ? COPY.helperNoAssignments
    : picked.length === 0 ? COPY.helperEmpty
    : preparing ? COPY.helperPreparing
    : !dest ? COPY.helperNoDestination
    : null
  const banner = bannerFor(stopped)
  const quotaLine = quotaLineFor(used, stopped === 'stopped:quota')
  const current = running ? queue.find(({ item: i }) => i.state !== 'failed' && (stopped !== 'stopped:rate_limited' || i.nextAttemptAt === undefined))?.item.id : undefined
  const assignments = destinations.filter((d): d is Destination => d.kind !== 'spin' && d.kind !== 'board')
  const boards = boardOptions(destinations.filter((d): d is BoardDestination => d.kind === 'board'))
  const groups = [...new Set(assignments.map((d) => d.courseTitle))]
  const now = new Date(clock())
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'
  const spins = spinOptions(destinations.filter((d): d is SpinDestination => d.kind === 'spin'), {
    pathname,
    now,
    whenLabel: (at) =>
      hydrated ? spinWhenLabel(new Date(at), now, zone) : new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(at)),
  })

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby="upload-sheet-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className={styles.body}>
        <div className={styles.header}>
          <h2 id="upload-sheet-title">
            {mode.reshoot ? mode.title : (
              <>
                Post <em>shots</em>
              </>
            )}
          </h2>
          <button type="button" className={styles.close} aria-label={COPY.close} onClick={close}>
            <X aria-hidden="true" size={20} strokeWidth={1.75} />
          </button>
        </div>

        {mode.context && (
          <p id="upload-reshoot-context" className={styles.context}>
            {mode.reshoot ? <Repeat aria-hidden="true" size={16} strokeWidth={1.75} /> : <Info aria-hidden="true" size={16} strokeWidth={1.75} />}
            <span>{mode.context}</span>
          </p>
        )}

        {banner && (
          <div role="alert" className={styles.banner}>
            <p>{banner.text}</p>
            {banner.action === 'retry' ? (
              <button type="button" className={styles.bannerAction} onClick={flushSoon}>
                {COPY.tryNow}
              </button>
            ) : banner.action ? (
              <Link href={banner.action.href} className={styles.bannerAction}>
                {banner.action.label}
              </Link>
            ) : null}
          </div>
        )}

        <div className={styles.strip}>
          {picked.length > 0 && (
            <ul aria-label={COPY.picked} className={styles.tiles}>
              {picked.map((p) => {
                const n = ready.indexOf(p)
                return (
                  <li key={p.key} className={styles.tile}>
                    {p.thumbUrl ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL of the stripped thumb */}
                        <img src={p.thumbUrl} alt={COPY.photoAlt(n + 1)} />
                        <button type="button" data-remove className={styles.remove} aria-label={COPY.remove(n + 1)} onClick={() => remove(n)}>
                          <X aria-hidden="true" size={14} strokeWidth={2} />
                        </button>
                      </>
                    ) : (
                      <span className={styles.srOnly}>{COPY.preparing}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {(picked.length === 0 || addTileShown(picked.length, mode.multiple)) && (
          <label className={picked.length > 0 ? styles.addTile : styles.chooseTile}>
            <input ref={input} type="file" accept="image/*" multiple={mode.multiple} aria-describedby={mode.context ? 'upload-reshoot-context' : undefined} className={styles.srOnly} onChange={(e) => onPick(e.target.files)} />
            {picked.length > 0 ? (
              <>
                <Plus aria-hidden="true" size={20} strokeWidth={1.75} />
                <span className={styles.srOnly}>{COPY.addMore}</span>
              </>
            ) : (
              <>
                <ImagePlus aria-hidden="true" size={24} strokeWidth={1.75} />
                <span>{mode.choose}</span>
                <span className={styles.hint}>{COPY.chooseHint}</span>
              </>
            )}
          </label>
          )}
        </div>

        {errors.length > 0 && (
          <ul aria-label={COPY.errorsLabel} className={styles.errors}>
            {errors.map((m, i) => (
              <li key={`${i}-${m}`}>
                <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
                <span>{m}</span>
              </li>
            ))}
          </ul>
        )}

        <label htmlFor="upload-destination" className={styles.label}>
          {COPY.destination}
        </label>
        <select
          id="upload-destination"
          className={styles.select}
          disabled={destinations.length === 0 || finding}
          value={dest?.slug ?? ''}
          aria-describedby={[dest?.kind === 'board' ? 'upload-board-members' : null, helper ? 'upload-helper' : null].filter(Boolean).join(' ') || undefined}
          onChange={(e) => {
            setChosen({ slug: e.target.value, pathname })
            setTechniques([])
          }}
        >
          <option value="">{destinationPlaceholder(destinations)}</option>
          {boards.length > 0 && (
            <optgroup label={COPY.boards}>
              {boards.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.text}
                </option>
              ))}
            </optgroup>
          )}
          {spins.length > 0 && (
            <optgroup label={COPY.spins}>
              {spins.map((o) => (
                <option key={o.slug} value={o.slug}>
                  {o.text}
                </option>
              ))}
            </optgroup>
          )}
          {groups.map((course) => (
            <optgroup key={course} label={course}>
              {assignments.filter((d) => d.courseTitle === course).map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.title} · {KIND_LABEL[d.kind]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        {dest?.kind === 'board' && (
          <p id="upload-board-members" className={styles.members}>
            <Users aria-hidden="true" size={16} strokeWidth={1.75} />
            <span>{COPY.boardMembers}</span>
          </p>
        )}

        {chips.length > 0 && (
          <fieldset className={styles.chips}>
            <legend>{COPY.chipsLegend}</legend>
            {chips.map((c) => {
              const on = techniques.includes(c.slug)
              return (
                <label key={c.slug} className={on ? styles.chipOn : styles.chip}>
                  <input
                    type="checkbox"
                    className={styles.srOnly}
                    checked={on}
                    disabled={!on && techniques.length >= MAX_TECHNIQUES_PER_LINK}
                    onChange={() => setTechniques((t) => (on ? t.filter((s) => s !== c.slug) : [...t, c.slug]))}
                  />
                  {on && <Check aria-hidden="true" size={14} strokeWidth={2} />}
                  {c.title}
                </label>
              )
            })}
            {techniques.length >= MAX_TECHNIQUES_PER_LINK && <p className={styles.hint}>{COPY.chipsLimit}</p>}
          </fieldset>
        )}

        <div className={share.sheetRow}>
          <div className={share.shareHead}>
            <label htmlFor="upload-share" className={share.sheetLabel}>
              {SHARING_COPY.switchLabel}
            </label>
            <span className={share.switchWrap}>
              <input
                id="upload-share"
                type="checkbox"
                role="switch"
                className={share.switchInput}
                checked={isShared}
                aria-describedby="upload-share-help"
                onChange={(e) => setShareChoice(e.target.checked)}
              />
              <span className={share.track} aria-hidden="true">
                <span className={share.knob} />
              </span>
            </span>
          </div>
          <p id="upload-share-help" className={share.help}>
            {SHARING_COPY.sheetSubtitle}
          </p>
        </div>

        {helper && (
          <p id="upload-helper" className={styles.helper}>
            {helper}
          </p>
        )}
        {quotaLine && (
          <p className={styles.quotaLine}>
            <Info aria-hidden="true" size={16} strokeWidth={1.75} />
            <span>
              {quotaLine} <Link href="/shots">{COPY.goToShots}</Link>
            </span>
          </p>
        )}
        <button type="button" className={styles.post} disabled={preparing || finding || !canPost(ready.length, dest)} onClick={() => void post()}>
          {postLabel(ready.length, mode.reshoot)}
        </button>
        <p className={styles.note}>
          {!online && <WifiOff aria-hidden="true" size={14} strokeWidth={1.75} />}
          {online ? COPY.noteOnline : COPY.noteOffline}
        </p>

        {(queue.length > 0 || posted.length > 0) && (
          <section aria-labelledby="upload-posting" className={styles.posting}>
            <h3 id="upload-posting" ref={heading} tabIndex={-1}>
              {COPY.posting}
            </h3>
            <ol>
              {posted.map((r, n) => (
                <li key={r.id} className={styles.row}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL of the stripped thumb */}
                  <img src={r.url} alt="" />
                  <div className={styles.rowMain}>
                    <div>
                      <p className={styles.rowTitle}>{r.title}</p>
                      <p className={styles.status}>
                        {r.boardClosed ? <Info aria-hidden="true" size={16} strokeWidth={1.75} /> : <Check aria-hidden="true" size={16} strokeWidth={1.75} />}
                        {r.boardClosed ? COPY.boardClosedSaved : COPY.posted}
                      </p>
                    </div>
                    <div className={styles.actions}>
                      <PostedNoteLink shotId={r.shotId} pathname={pathname} position={n + 1} />
                    </div>
                  </div>
                </li>
              ))}
              {queue.map(({ item: i, url }, n) => (
                <li key={i.id} data-row={i.id} tabIndex={-1} className={styles.row}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL of the stripped thumb */}
                  <img src={url} alt="" />
                  <div className={styles.rowMain}>
                    <div>
                      <p className={styles.rowTitle}>{linkTitle(i.links[0], destinations)}</p>
                      <p className={styles.status}>
                        {i.state === 'failed' && <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />}
                        {rowStatus(i, stopped, { online, uploading: i.id === current, spinQueued: i.links.some((l) => 'spinId' in l && queuedSet.has(l.spinId)) })}
                      </p>
                    </div>
                    {i.state === 'failed' && (
                      <div className={styles.actions}>
                        <button type="button" aria-label={COPY.retryName(n + 1)} onClick={() => void retryItem(i.id)}>
                          {COPY.retry}
                        </button>
                        <button type="button" aria-label={COPY.discardName(n + 1)} onClick={() => void discardItem(n)}>
                          {COPY.discard}
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
        <p role="status" className={styles.srOnly}>
          {live}
        </p>
      </div>
    </dialog>
  )
}
