'use client'
import { AlertCircle, Ban, Check, CircleCheck, KeyRound, PenLine, Trash2 } from 'lucide-react'
import { unstable_rethrow } from 'next/navigation'
import { startTransition, useActionState, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  ADMIN_USERS_COPY as COPY,
  accountDateLabel,
  accountStatus,
  adminErrorField,
  adminFieldCheck,
  sortAccounts,
  successLine,
  type AdminAccount,
  type AdminActionState,
  type DeleteAccountState,
} from '../domain/admin-accounts'
import { parseUsername } from '../domain/username'
import { DeleteAccountDialog } from './DeleteAccountDialog'
import { PasswordField } from './PasswordField'
import { UsernameField } from './UsernameField'
import styles from './admin-users.module.css'

type Panel = 'reset' | 'rename' | 'disable'
type Kind = Panel | 'enable'
type RowAction = (prev: AdminActionState, formData: FormData) => Promise<AdminActionState>
type Row = AdminAccount & { shotCount: number }
/** The last action's outcome. `typed` is the username that was submitted (never a password), so a rename field keeps it. */
type Result = { userId: string; rowUsername: string | null; state: AdminActionState; typed?: string; kind?: Kind }
type Payload =
  | { kind: Kind; userId: string; rowUsername: string | null; formData: FormData }
  | { kind: 'deleted'; userId: string; rowUsername: string }
  | { kind: 'clear' }

type Props = {
  accounts: Row[]
  /** ISO render time: Disabled means `bannedUntil` is set and later than this. */
  now: string
  actions: { resetPassword: RowAction; renameAccount: RowAction; disableAccount: RowAction; enableAccount: RowAction }
  /** The route's delete action and Boards count; without both, rows offer no Delete. */
  deleteAction?: (prev: DeleteAccountState, formData: FormData) => Promise<DeleteAccountState>
  boardsCountAction?: (userId: string) => Promise<{ status: 'loaded'; count: number } | { status: 'error' }>
  /** TEST SEAM only (production never passes it): render with a panel open, a submit in flight, a result already in state and/or the delete dialog of one row. */
  initial?: { open?: { userId: string; panel: Panel }; pending?: { userId: string; panel: Kind }; result?: Result; deleteOpen?: string }
}

const IDLE: AdminActionState = { status: 'idle' }
const ACTION_KEY = { reset: 'resetPassword', rename: 'renameAccount', disable: 'disableAccount', enable: 'enableAccount' } as const
const AFTER_DONE = { reset: 'reset', rename: 'rename', disable: 'enable', enable: 'disable' } as const // the button focus returns to

/** The Accounts section and the page status line. The open panel, in-flight submit and last result live here, not per row: a renamed row moves, and its result must follow it. */
export function AccountList({ accounts, now, actions, deleteAction, boardsCountAction, initial }: Props) {
  const [open, setOpen] = useState(initial?.open ?? null)
  const [deleteOpen, setDeleteOpen] = useState(initial?.deleteOpen ?? null)
  const [inflight, setInflight] = useState(initial?.pending ?? null)
  const [focus, setFocus] = useState<{ id: string } | null>(null)
  const focused = useRef<object | null>(null)

  const [result, dispatch] = useActionState(async (_prev: Result | null, p: Payload): Promise<Result | null> => {
    if (p.kind === 'clear') return null
    if (p.kind === 'deleted') return { userId: p.userId, rowUsername: p.rowUsername, state: { status: 'done', action: 'deleted' } }
    const { kind, userId, rowUsername, formData } = p
    const id = `account-${userId}`
    const fail = (state: AdminActionState, typed?: string): Result => {
      const field = adminErrorField(state)
      setFocus({ id: field ? `${id}-${field === 'password' ? 'password' : 'username'}` : `${id}-${kind === 'enable' ? 'row-alert' : 'alert'}` })
      return { userId, rowUsername, state, typed, kind }
    }
    const username = formData.get('username')
    const typed = kind === 'rename' && typeof username === 'string' ? username : undefined
    // The same checks the server makes, so the common mistakes cost no round trip. Nothing is sent when one fails.
    if (kind === 'reset') {
      const problem = adminFieldCheck('password', formData.get('password'))
      if (problem) return fail(problem)
    }
    if (kind === 'rename') {
      const problem = adminFieldCheck('username', typed)
      if (problem) return fail(problem, typed)
      if (parseUsername(typed) === rowUsername) return fail({ status: 'error', code: 'invalid', message: COPY.sameUsername }, typed)
    }
    if (!navigator.onLine) return fail({ status: 'error', code: 'server_error', message: COPY.offline }, typed)
    setInflight({ userId, panel: kind })
    try {
      const state = await actions[ACTION_KEY[kind]](IDLE, formData)
      if (state.status === 'done') {
        setFocus({ id: `${id}-${AFTER_DONE[kind]}` })
        startTransition(() => setOpen(null))
        return { userId, rowUsername, state, typed, kind }
      }
      return fail(state, typed)
    } catch (error) {
      unstable_rethrow(error)
      return fail({ status: 'error', code: 'server_error', message: COPY.offline }, typed)
    } finally {
      startTransition(() => setInflight(null))
    }
  }, initial?.result ?? null)

  // Focus moves once the new list has rendered, found by its stable id; each request is honoured once.
  useEffect(() => {
    if (!focus || focused.current === focus) return
    const el = document.getElementById(focus.id)
    if (!el) return
    focused.current = focus
    el.focus()
  }, [focus, accounts, result, open, deleteOpen])

  const busy = inflight !== null
  const clearErrors = () => {
    if (result?.state.status === 'error') startTransition(() => dispatch({ kind: 'clear' }))
  }
  const toggle = (userId: string, panel: Panel) => {
    if (busy) return
    clearErrors()
    if (open?.userId === userId && open.panel === panel) return setOpen(null) // focus is already on the toggle
    setOpen({ userId, panel })
    setFocus({ id: `account-${userId}-${panel === 'disable' ? 'cancel' : panel === 'reset' ? 'password' : 'username'}` })
  }
  const cancel = (userId: string, panel: Panel) => {
    if (busy) return
    clearErrors()
    setOpen(null)
    setFocus({ id: `account-${userId}-${panel}` })
  }
  const openDelete = (userId: string) => {
    if (busy) return
    setOpen(null) // one thing open at a time
    if (result) startTransition(() => dispatch({ kind: 'clear' }))
    setDeleteOpen(userId)
  }
  const submit = (kind: Kind, account: Row) => (formData: FormData) => dispatch({ kind, userId: account.userId, rowUsername: account.username, formData })

  const rows = sortAccounts(accounts)
  const deleting = deleteOpen === null ? undefined : rows.find((row) => row.userId === deleteOpen)
  const canDelete = deleteAction !== undefined && boardsCountAction !== undefined
  const nowDate = new Date(now)
  const line = !busy && result ? successLine(result.state, result.rowUsername) : ''
  return (
    <>
      <p id="admin-users-status" role="status" aria-atomic="true" className={styles.status}>
        {line && (
          <>
            <Check aria-hidden="true" size={16} strokeWidth={1.75} />
            {line}
          </>
        )}
      </p>
      <section aria-labelledby="admin-accounts-heading" className={styles.section}>
        <h2 id="admin-accounts-heading" tabIndex={-1} className={styles.heading}>
          {COPY.accountsHeading}
        </h2>
        {rows.length === 0 ? (
          <div className={styles.empty}>
            <p>{COPY.empty}</p>
            <p>{COPY.emptyNext}</p>
          </div>
        ) : (
          <>
            <div className={styles.header} aria-hidden="true">
              <span>{COPY.columns.username}</span>
              <span>{COPY.columns.status}</span>
              <span>{COPY.columns.joined}</span>
              <span>{COPY.columns.lastSignIn}</span>
              <span>{COPY.columns.shots}</span>
              <span />
            </div>
            <ul aria-labelledby="admin-accounts-heading" className={styles.list}>
              {rows.map((account) => {
                const id = `account-${account.userId}`
                const label = account.username ?? COPY.thisAccount
                const disabled = accountStatus(account, nowDate) === 'disabled'
                const panel = open?.userId === account.userId ? open.panel : null
                const own = result?.userId === account.userId ? result : null
                const enabling = inflight?.userId === account.userId && inflight.panel === 'enable'
                const toggleButton = (p: Panel, text: string, name: string, icon: ReactNode) => (
                  <button
                    type="button"
                    id={`${id}-${p}`}
                    className={styles.ghost}
                    aria-expanded={panel === p}
                    aria-controls={`${id}-panel`}
                    aria-label={name}
                    aria-disabled={busy || undefined}
                    onClick={() => toggle(account.userId, p)}
                  >
                    {icon}
                    {text}
                  </button>
                )
                return (
                  <li key={account.userId} aria-labelledby={`${id}-name`} className={styles.row}>
                    <h3 id={`${id}-name`} className={styles.name}>
                      {account.username ?? <span className={styles.unknown}>{COPY.unknownUsername}</span>}
                      {account.isAdmin && (
                        <>
                          <span className={styles.badge} aria-hidden="true">
                            {COPY.adminBadge}
                          </span>
                          <span className={styles.srOnly}>, admin</span>
                        </>
                      )}
                    </h3>
                    <dl className={styles.data}>
                      <div className={styles.cell}>
                        <dt className={styles.srOnly}>{COPY.columns.status}</dt>
                        <dd className={styles.statusValue}>
                          {disabled ? (
                            <span className={styles.disabled}>
                              <Ban aria-hidden="true" size={16} strokeWidth={1.75} />
                              {COPY.disabled}
                            </span>
                          ) : (
                            COPY.active
                          )}
                        </dd>
                      </div>
                      <div className={`${styles.cell} ${styles.later}`}>
                        <dt>{COPY.columns.joined}</dt>
                        <dd>{accountDateLabel(account.createdAt)}</dd>
                      </div>
                      <div className={`${styles.cell} ${styles.later}`}>
                        <dt>{COPY.columns.lastSignIn}</dt>
                        {account.lastSignInAt ? <dd>{accountDateLabel(account.lastSignInAt)}</dd> : <dd className={styles.never}>{COPY.never}</dd>}
                      </div>
                      <div className={`${styles.cell} ${styles.shots}`}>
                        <dt>{COPY.columns.shots}</dt>
                        <dd>{account.shotCount}</dd>
                      </div>
                    </dl>
                    <div className={styles.actions}>
                      {toggleButton('reset', COPY.reset, `${COPY.reset} for ${label}`, <KeyRound aria-hidden="true" size={18} strokeWidth={1.75} />)}
                      {toggleButton('rename', COPY.rename, `${COPY.rename} ${label}`, <PenLine aria-hidden="true" size={18} strokeWidth={1.75} />)}
                      {account.isAdmin ? (
                        <p className={styles.note}>{COPY.adminNote}</p>
                      ) : disabled ? (
                        <form
                          action={submit('enable', account)}
                          onSubmit={(event) => busy && event.preventDefault()}
                        >
                          <input type="hidden" name="userId" value={account.userId} />
                          <button
                            type="submit"
                            id={`${id}-enable`}
                            className={styles.ghost}
                            aria-label={enabling ? COPY.enabling : `${COPY.enable} ${label}`}
                            aria-disabled={busy || undefined}
                          >
                            <CircleCheck aria-hidden="true" size={18} strokeWidth={1.75} />
                            {enabling ? COPY.enabling : COPY.enable}
                          </button>
                        </form>
                      ) : (
                        toggleButton('disable', COPY.disable, `${COPY.disable} ${label}`, <Ban aria-hidden="true" size={18} strokeWidth={1.75} />)
                      )}
                      {canDelete && !account.isAdmin && account.username === null && <p className={styles.note}>{COPY.noUsernameNote}</p>}
                      {canDelete && !account.isAdmin && account.username !== null && (
                        <button
                          type="button"
                          id={`${id}-delete`}
                          className={`${styles.ghost} ${styles.deleteButton}`}
                          aria-haspopup="dialog"
                          aria-label={`${COPY.delete} ${account.username}`}
                          aria-disabled={busy || undefined}
                          onClick={() => openDelete(account.userId)}
                        >
                          <Trash2 aria-hidden="true" size={18} strokeWidth={1.75} />
                          {COPY.delete}
                        </button>
                      )}
                    </div>
                    {panel && (
                      <ActionPanel
                        account={account}
                        panel={panel}
                        pending={inflight?.userId === account.userId && inflight.panel === panel}
                        busy={busy}
                        error={own?.state.status === 'error' && own.kind !== 'enable' ? own.state : null}
                        typed={own?.typed}
                        onSubmit={submit(panel, account)}
                        onCancel={() => cancel(account.userId, panel)}
                      />
                    )}
                    {own?.state.status === 'error' && (own.kind === 'enable' || !panel) && (
                      <p id={`${id}-row-alert`} role="alert" tabIndex={-1} className={`${styles.alert} ${styles.rowAlert}`}>
                        <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
                        {own.state.message}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
        {deleteAction && boardsCountAction && deleting && deleting.username !== null && (
          <DeleteAccountDialog
            key={deleting.userId}
            account={{ userId: deleting.userId, username: deleting.username }}
            shotCount={deleting.shotCount}
            action={deleteAction}
            boardsCountAction={boardsCountAction}
            onClose={() => {
              setDeleteOpen(null)
              setFocus({ id: `account-${deleting.userId}-delete` })
            }}
            onDone={(username) => {
              // The opener is gone and the next row is someone else's: focus the heading the status line sits above.
              setDeleteOpen(null)
              setFocus({ id: 'admin-accounts-heading' })
              startTransition(() => dispatch({ kind: 'deleted', userId: deleting.userId, rowUsername: username }))
            }}
          />
        )}
      </section>
    </>
  )
}

type PanelProps = {
  account: Row
  panel: Panel
  pending: boolean
  busy: boolean
  error: Extract<AdminActionState, { status: 'error' }> | null
  typed: string | undefined
  onSubmit: (formData: FormData) => void
  onCancel: () => void
}

/** One row's inline form: Reset password, Rename or the Disable confirm. */
function ActionPanel({ account, panel, pending, busy, error, typed, onSubmit, onCancel }: PanelProps) {
  const [shown, setShown] = useState(false)
  const id = `account-${account.userId}`
  const label = account.username ?? COPY.thisAccount
  const field = error ? adminErrorField(error) : null
  const fieldError = error && ((field === 'password' && panel === 'reset') || (field === 'username' && panel === 'rename')) ? error.message : undefined
  const alert = error && !fieldError ? error.message : ''
  const title = panel === 'reset' ? `${COPY.reset} for ${label}` : panel === 'rename' ? `${COPY.rename} ${label}` : `${COPY.disable} ${label}?`
  const confirmText = {
    reset: pending ? COPY.setting : COPY.setPassword,
    rename: pending ? COPY.saving : COPY.saveUsername,
    disable: pending ? COPY.disabling : COPY.disableConfirm,
  }[panel]
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape' && !busy) onCancel()
  }
  return (
    <form
      id={`${id}-panel`}
      aria-labelledby={`${id}-title`}
      aria-busy={pending || undefined}
      noValidate
      className={styles.panel}
      action={onSubmit}
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        if (busy) return event.preventDefault() // without a transition React does not run the action
        setShown(false)
      }}
    >
      <input type="hidden" name="userId" value={account.userId} />
      <p id={`${id}-title`} className={styles.panelTitle}>
        {title}
      </p>
      {panel === 'reset' && (
        <PasswordField
          errorIcon
          id={`${id}-password`}
          label={COPY.newPassword}
          create
          error={fieldError}
          autoFocus={false}
          readOnly={pending}
          shown={shown}
          onToggle={() => setShown((value) => !value)}
        />
      )}
      {panel === 'rename' && (
        <UsernameField
          id={`${id}-username`}
          label={COPY.newUsername}
          hint={COPY.renameHint}
          error={fieldError}
          readOnly={pending}
          value={typed ?? account.username ?? ''}
          select
        />
      )}
      {panel === 'disable' && (
        <p id={`${id}-body`} className={styles.panelBody}>
          {COPY.disableBody}
        </p>
      )}
      <p id={`${id}-alert`} role="alert" tabIndex={-1} className={styles.alert}>
        {alert && (
          <>
            <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />
            {alert}
          </>
        )}
      </p>
      <div className={styles.buttons}>
        <button type="submit" className={styles.confirm} aria-disabled={busy || undefined} aria-describedby={panel === 'disable' ? `${id}-body` : undefined}>
          {confirmText}
        </button>
        <button type="button" id={`${id}-cancel`} className={styles.ghost} aria-disabled={busy || undefined} onClick={onCancel}>
          {COPY.cancel}
        </button>
      </div>
    </form>
  )
}
