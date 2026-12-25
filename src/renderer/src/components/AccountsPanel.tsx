import { Plus } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import {
  ACCOUNT_NAME_MAX_CHARS,
  type AccountHealth,
  type AccountKind,
  type AppState,
  DEFAULT_LOGIN_VENDORS,
  defaultLimitId
} from '../../../shared/types'
import type { GlyphState } from '../glyphs'
import {
  type AccountLogin,
  accountLoginBusy,
  dismissAccountLogin,
  loginNoticeKey,
  run,
  startAccountLogin,
  useMoly
} from '../store'
import { useNow } from '../hooks'
import { isUnmeteredGrok, needsAccountSignIn } from '../account-health'
import { cadenceText, lastReadText } from '../account-limits'
import { clockTime, errorMessage } from '../format'
import { t, type StringKey } from '../strings/t'
import { AccountSection } from './AccountSection'
import { UsageRing } from './UsageRing'
import { ringPercent, snapshotOf, withoutElapsed } from '../limits'
import { startsWindow } from '../../../shared/limit-windows'
import { AutoStartStatus, LimitRows, MonoText, ReadFailure } from './AccountLimits'
import { StatusGlyph } from './StatusGlyph'
import { CliInstallThen } from './CliInstallControl'
import { HiggsfieldAccounts } from './HiggsfieldAccounts'
import { LimitHistoryChart } from './LimitHistoryChart'
import { LimitsTable } from './LimitsTable'

// Accounts added by pasting credentials that Moly checks, instead of a sign-in.
type KeyedKind = 'linear' | 'jira'
type PanelKind = AccountKind | KeyedKind

interface AccountRow {
  id: string
  title: string
  email: string | null
  folder: string
  startWindow?: boolean
}

interface KeyField {
  name: string
  label: StringKey
  type: 'url' | 'email' | 'password'
}

interface KeyedConfig {
  title: StringKey
  removeConfirm: StringKey
  fields: KeyField[]
  rows: (state: AppState) => AccountRow[]
  add: (values: Record<string, string>) => Promise<AppState>
  remove: (id: string) => Promise<AppState>
}

const KEYED: Record<KeyedKind, KeyedConfig> = {
  linear: {
    title: 'linear.title',
    removeConfirm: 'linear.accounts.removeConfirm',
    fields: [{ name: 'key', label: 'linear.key.label', type: 'password' }],
    rows: (state) =>
      state.linearAccounts.map(({ id, label, email }) => ({ id, title: label, email, folder: '' })),
    add: ({ key }) => window.moly.addLinearAccount(key),
    remove: (id) => window.moly.removeLinearAccount(id)
  },
  jira: {
    title: 'jira.title',
    removeConfirm: 'jira.accounts.removeConfirm',
    fields: [
      { name: 'site', label: 'jira.accounts.site', type: 'url' },
      { name: 'email', label: 'jira.accounts.email', type: 'email' },
      { name: 'token', label: 'jira.accounts.token', type: 'password' }
    ],
    rows: (state) =>
      state.jiraAccounts.map(({ id, label, email }) => ({ id, title: label, email, folder: '' })),
    add: ({ site, email, token }) => window.moly.addJiraAccount(site, email, token),
    remove: (id) => window.moly.removeJiraAccount(id)
  }
}

function isKeyed(kind: PanelKind): kind is KeyedKind {
  return kind === 'linear' || kind === 'jira'
}

interface HealthView {
  glyph: GlyphState
  label: string
}

const KINDS: PanelKind[] = ['claude', 'codex', 'grok', 'github', 'linear', 'jira']

function healthView(state: AccountHealth['state']): HealthView {
  switch (state) {
    case 'ok':
      return { glyph: 'done', label: t('accounts.signedIn') }
    case 'signed-out':
      return { glyph: 'error', label: t('accounts.signedOut') }
    case 'folder-missing':
      return { glyph: 'error', label: t('accounts.folderMissing') }
    case 'unknown':
      return { glyph: 'idle', label: t('accounts.unknown') }
  }
}

function rowsOf(state: AppState, kind: PanelKind): AccountRow[] {
  if (isKeyed(kind)) return KEYED[kind].rows(state)
  if (kind === 'github') {
    return state.githubAccounts.map(({ id, login, ghConfigDir }) => ({
      id,
      title: login,
      email: null,
      folder: ghConfigDir
    }))
  }
  return state.aiAccounts
    .filter(({ vendor }) => vendor === kind)
    .map(({ id, label, email, configDir, startWindow }) => ({
      startWindow,
      id,
      title: label,
      email: email !== label ? email : null,
      folder: configDir
    }))
}

function kindTitle(kind: PanelKind): string {
  if (isKeyed(kind)) return t(KEYED[kind].title)
  return kind === 'github' ? t('accounts.github') : t(`vendor.${kind}`)
}

function AccountItem({
  kind,
  row,
  busy,
  focusedAccountId
}: {
  kind: PanelKind
  row: AccountRow
  focusedAccountId: string | null
  busy: boolean
}): React.JSX.Element {
  const snapshot = useMoly((store) => snapshotOf(store.limits, row.id))
  const now = useNow()
  const measured = withoutElapsed(snapshot, now)
  const health = useMoly((store) => store.accountHealth[row.id])
  const signingIn = useMoly((store) => busy && store.accountLoginAccountId === row.id)
  const removeReason = signingIn ? t('errors.accountSigningIn') : undefined
  const [confirming, setConfirming] = useState(false)
  const [name, setName] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const keyed = isKeyed(kind)
  const vendor = kind === 'github' || keyed ? null : kind
  const removeLabel = t(kind === 'github' ? 'accounts.disconnect' : 'accounts.remove')
  const removeConfirm = keyed
    ? KEYED[kind].removeConfirm
    : kind === 'github'
      ? 'accounts.disconnectConfirm'
      : 'accounts.removeConfirm'
  const rename = async (): Promise<void> => {
    if (name === null || vendor === null) return
    setSaving(true)
    setError(null)
    try {
      await window.moly.renameAccount(vendor, row.id, name)
      setName(null)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSaving(false)
    }
  }
  const view: HealthView = signingIn
    ? { glyph: 'running', label: t('accounts.signingIn') }
    : health
      ? healthView(health.state)
      : { glyph: 'idle', label: t('accounts.checking') }
  const needsSignIn = !keyed && needsAccountSignIn(health)
  const metered = kind === 'claude' || kind === 'codex'
  const lastRead =
    metered && !signingIn && health?.state === 'ok' ? lastReadText(snapshot, now) : null
  const highlighted = focusedAccountId === row.id
  return (
    <li
      data-account-id={row.id}
      tabIndex={-1}
      className={`grid min-h-9 grid-cols-[minmax(0,1fr)_7rem_10.5rem] items-start gap-x-3 border-t border-line py-2 text-[13px] font-normal ${highlighted ? 'bg-fill outline outline-2 outline-[var(--focus)]' : ''}`}
    >
      <div className="min-w-0">
        <p className="flex min-h-6 items-center gap-2">
          {vendor && (
            <UsageRing
              vendor={vendor}
              fiveHour={ringPercent(measured?.fiveHour?.usedPct)}
              weekly={measured?.weekly?.usedPct}
              unmetered={isUnmeteredGrok(vendor, health)}
              className="compact"
            />
          )}
          {name !== null ? (
            <span className="session-name-edit max-w-[220px] font-medium">
              <input
                className="session-name-input pr-0"
                maxLength={ACCOUNT_NAME_MAX_CHARS}
                aria-label={t('accounts.nameField')}
                autoFocus
                readOnly={saving}
                value={name}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (saving) return
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    void rename()
                  }
                  if (event.key === 'Escape') {
                    setName(null)
                    setError(null)
                  }
                }}
              />
            </span>
          ) : vendor === null ? (
            <span className="truncate font-medium">{row.title}</span>
          ) : (
            <button
              type="button"
              className="session-name truncate font-medium"
              title={t('accounts.rename')}
              onClick={() => setName(row.title)}
            >
              {row.title}
            </button>
          )}
          {row.email && <span className="truncate text-xs text-muted">{row.email}</span>}
        </p>
        {metered && <LimitRows snapshot={snapshot} vendor={kind} signedOut={needsSignIn} />}
        {metered && !needsSignIn && (
          <ReadFailure kind={kind} accountId={row.id} snapshot={snapshot} busy={busy} />
        )}
        {metered && needsSignIn && (
          <p className="ml-6 mt-1 text-xs text-muted">{t('accounts.usageNotRead')}</p>
        )}
        {metered && (
          <LimitHistoryChart accountId={row.id} account={row.title} readAt={snapshot?.fetchedAt} />
        )}
        {metered && startsWindow(kind) && (
          <div className="ml-6 mt-1 flex items-start gap-2 text-xs">
            <button
              type="button"
              role="switch"
              className="toggle shrink-0 disabled:opacity-40"
              aria-label={t('limits.startWindow')}
              disabled={needsSignIn}
              aria-checked={row.startWindow ?? false}
              onClick={() => run(window.moly.setAccountWindowStart(row.id, !row.startWindow))}
            />
            <p className="min-w-0">
              <span className={row.startWindow && !needsSignIn ? undefined : 'text-muted'}>
                {t('limits.startWindow')}
              </span>
              {row.startWindow && !needsSignIn && <AutoStartStatus snapshot={snapshot} />}
            </p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-xs text-st-error">
            {error}
          </p>
        )}
        {confirming && (
          <div className="mt-1 grid gap-0.5 text-xs text-muted">
            <p>{t(removeConfirm)}</p>
            <p className="num truncate text-[11px]" title={row.folder}>
              {row.folder}
            </p>
          </div>
        )}
      </div>
      {keyed ? (
        <span />
      ) : (
        <StatusCell view={view} detail={signingIn ? null : (health?.detail ?? null)}>
          {lastRead && <span className="text-[11px]">{lastRead}</span>}
          {metered && needsSignIn && health?.signedOutSince && (
            <span className="text-[11px]">
              <MonoText
                text={t('accounts.signedOutSince', { time: clockTime(health.signedOutSince) })}
              />
            </span>
          )}
        </StatusCell>
      )}
      {confirming ? (
        <div role="group" aria-label={removeLabel} className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => setConfirming(false)}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={signingIn}
            title={removeReason}
            onClick={() =>
              run(
                isKeyed(kind) ? KEYED[kind].remove(row.id) : window.moly.removeAccount(kind, row.id)
              )
            }
          >
            {removeLabel}
          </button>
        </div>
      ) : (
        <div className="flex justify-end gap-2">
          {needsSignIn && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => startAccountLogin(kind, { accountId: row.id })}
            >
              {t('accounts.signInAgain')}
            </button>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            disabled={signingIn}
            title={removeReason}
            onClick={() => setConfirming(true)}
          >
            {removeLabel}
          </button>
        </div>
      )}
    </li>
  )
}

export function LoginNotice({
  login,
  kind
}: {
  login: AccountLogin
  kind: AccountKind
}): React.JSX.Element | null {
  const [fallback, setFallback] = useState(false)
  const [code, setCode] = useState('')
  if (login.status === 'cli-missing') return <CliMissingNotice login={login} />
  if (login.status === 'starting' || login.status === 'waiting') {
    const prompt = login.status === 'waiting' ? login.prompt : undefined
    const cancel = login.status === 'waiting' && (
      <button
        type="button"
        className="btn"
        onClick={() => run(window.moly.cancelAccountLogin(login.loginId))}
      >
        {t('common.cancel')}
      </button>
    )
    return (
      <div role="status" className="flex items-start gap-2 text-xs text-muted">
        <span className="flex h-6 items-center">
          <StatusGlyph state="running" />
        </span>
        <div className="grid min-w-0 gap-2">
          <div className="flex min-h-6 items-center gap-2">
            <span>
              {t(
                !prompt
                  ? 'accounts.starting'
                  : prompt.code
                    ? 'accounts.codeCopied'
                    : 'accounts.waiting'
              )}
            </span>
            {!prompt && cancel}
          </div>
          {login.status === 'waiting' && prompt && (
            <>
              {prompt.code ? (
                <div className="flex items-center gap-2">
                  <span className="num text-[13px] font-medium text-fg">{prompt.code}</span>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => run(navigator.clipboard.writeText(prompt.code ?? ''))}
                  >
                    {t('accounts.copyCode')}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => run(window.moly.openAccountLoginPage(login.loginId))}
                  >
                    {t('accounts.openGithub')}
                  </button>
                  {cancel}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="link justify-self-start"
                    onClick={() => {
                      setFallback(true)
                      run(window.moly.openAccountLoginPage(login.loginId))
                    }}
                  >
                    {t('accounts.browserDidNotOpen')}
                  </button>
                  {cancel}
                </div>
              )}
              {prompt.pasteCode && fallback && (
                <form
                  className="flex items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    const submitted = code
                    setCode('')
                    run(window.moly.submitAccountLoginCode(login.loginId, submitted))
                  }}
                >
                  <input
                    className="input h-6 max-w-[220px]"
                    type="password"
                    autoComplete="off"
                    aria-label={t('accounts.pastedCode')}
                    placeholder={t('accounts.pastedCode')}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                  />
                  <button type="submit" className="btn" disabled={!code.trim()}>
                    {t('accounts.continue')}
                  </button>
                </form>
              )}
            </>
          )}
          {login.status === 'waiting' && login.message && (
            <p className="text-fg-2 [overflow-wrap:anywhere]">{login.message}</p>
          )}
        </div>
      </div>
    )
  }
  if (!login.message) return null
  const failed = login.status === 'failed'
  return (
    <div role={failed ? 'alert' : 'status'} className="flex items-center gap-2 text-xs text-fg-2">
      {failed && <StatusGlyph state="error" />}
      <div className="min-w-0">
        <p className="[overflow-wrap:anywhere]">
          {login.message}{' '}
          {failed && login.existingAccountId && (
            <button
              type="button"
              className="link"
              onClick={() => startAccountLogin(kind, { accountId: login.existingAccountId })}
            >
              {t('accounts.signInAgain')}
            </button>
          )}{' '}
          <button type="button" className="link" onClick={dismissAccountLogin}>
            {t('common.dismiss')}
          </button>
        </p>
        {login.detail && (
          <p className="num truncate text-[11px] text-muted" title={login.detail}>
            {login.detail}
          </p>
        )}
      </div>
    </div>
  )
}

function CliMissingNotice({
  login
}: {
  login: Extract<AccountLogin, { status: 'cli-missing' }>
}): React.JSX.Element {
  return (
    <div className="grid gap-1.5">
      <div role="alert" className="flex items-center gap-2 text-xs text-fg-2">
        <StatusGlyph state="error" />
        <p className="min-w-0 [overflow-wrap:anywhere]">
          {login.message}{' '}
          <button type="button" className="link" onClick={dismissAccountLogin}>
            {t('common.dismiss')}
          </button>
        </p>
      </div>
      <CliInstallThen
        agent={login.agent}
        label={t('cliInstall.signIn')}
        onFound={() => startAccountLogin(login.agent, login.retry)}
      />
    </div>
  )
}

function AccountGroup({
  kind,
  state,
  busy,
  login,
  focusedAccountId
}: {
  kind: PanelKind
  state: AppState
  busy: boolean
  login: AccountLogin | null
  focusedAccountId: string | null
}): React.JSX.Element {
  const [label, setLabel] = useState('')
  const rows = rowsOf(state, kind)
  const defaultLogin = DEFAULT_LOGIN_VENDORS.find((vendor) => vendor === kind) ?? null
  return (
    <AccountSection service={kind} title={kindTitle(kind)}>
      {rows.length === 0 && defaultLogin === null ? (
        <p className="text-xs text-muted">{t('accounts.none')}</p>
      ) : (
        <ul>
          {defaultLogin && (
            <DefaultLoginItem vendor={defaultLogin} focusedAccountId={focusedAccountId} />
          )}
          {rows.map((row) => (
            <AccountItem
              focusedAccountId={focusedAccountId}
              key={row.id}
              kind={kind}
              row={row}
              busy={busy}
            />
          ))}
        </ul>
      )}
      {kind === 'github' && (
        <GhLoginOffers added={rows.map(({ title }) => title).join()} busy={busy} />
      )}
      {isKeyed(kind) ? (
        <KeyedAccountForm kind={kind} busy={busy} />
      ) : (
        <div className="flex items-center gap-2">
          {kind !== 'github' && (
            <input
              className="input h-6 max-w-[220px]"
              type="text"
              maxLength={ACCOUNT_NAME_MAX_CHARS}
              aria-label={t('accounts.labelPlaceholder')}
              placeholder={t('accounts.labelPlaceholder')}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
          )}
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              startAccountLogin(kind, { label: label.trim() || undefined })
              setLabel('')
            }}
          >
            <Plus />
            {t('accounts.add')}
          </button>
        </div>
      )}
      {login && !isKeyed(kind) && (
        <LoginNotice key={loginNoticeKey(login)} login={login} kind={kind} />
      )}
    </AccountSection>
  )
}

function GhLoginOffers({
  added,
  busy
}: {
  added: string
  busy: boolean
}): React.JSX.Element | null {
  const [logins, setLogins] = useState<string[]>([])
  const [rechecks, setRechecks] = useState(0)
  // The user may have signed in or out in a terminal meanwhile.
  useEffect(() => {
    const recheck = (): void => setRechecks((count) => count + 1)
    window.addEventListener('focus', recheck)
    return () => window.removeEventListener('focus', recheck)
  }, [])
  useEffect(() => {
    let active = true
    window.moly.availableGhLogins().then(
      (found) => {
        if (active) setLogins(found)
      },
      // Only a shortcut: Add account reports a missing or broken gh itself.
      () => {
        if (active) setLogins([])
      }
    )
    return () => {
      active = false
    }
  }, [added, busy, rechecks])
  if (logins.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      {logins.map((login) => (
        <button
          key={login}
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => startAccountLogin('github', { ghLogin: login })}
        >
          {t('accounts.ghConnect', { login })}
        </button>
      ))}
      <span className="text-xs text-muted">{t('accounts.ghConnectHint')}</span>
    </div>
  )
}

// Secrets are cleared once sent, whatever Moly answers; the other fields stay for a retry.
function KeyedAccountForm({ kind, busy }: { kind: KeyedKind; busy: boolean }): React.JSX.Element {
  const { fields, add: send } = KEYED[kind]
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map(({ name }) => [name, '']))
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const add = async (): Promise<void> => {
    setSaving(true)
    setError(null)
    const sent = values
    setValues(
      Object.fromEntries(
        fields.map(({ name, type }) => [name, type === 'password' ? '' : sent[name]])
      )
    )
    try {
      await send(sent)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {fields.map((field) => (
          <input
            key={field.label}
            className="input h-6 max-w-[220px]"
            type={field.type}
            autoComplete={field.type === 'password' ? 'new-password' : 'off'}
            maxLength={1024}
            aria-label={t(field.label)}
            placeholder={t(field.label)}
            value={values[field.name]}
            onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
          />
        ))}
        <button
          type="button"
          className="btn"
          disabled={busy || saving || Object.values(values).some((value) => !value.trim())}
          onClick={() => void add()}
        >
          <Plus />
          {t('accounts.add')}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-st-error">
          {error}
        </p>
      )}
    </>
  )
}

function StatusCell({
  view,
  detail,
  children
}: {
  view: HealthView
  detail: string | null
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <span
      className="flex min-h-6 items-start gap-1.5 text-xs text-muted"
      title={detail ?? undefined}
    >
      <span className="flex h-6 items-center">
        <StatusGlyph state={view.glyph} />
      </span>
      <span className="grid min-w-0 pt-[3px]">
        {view.label}
        {children}
      </span>
    </span>
  )
}

// Not a title attribute: its delay hides the text from a brief hover, and keyboard focus never shows it.
function DefaultLoginUse({ vendor }: { vendor: string }): React.JSX.Element {
  const id = useId()
  return (
    <p className="ml-6 text-xs text-muted">
      <span className="group relative">
        <span
          tabIndex={0}
          aria-describedby={id}
          className="cursor-help underline decoration-dotted underline-offset-2 focus-visible:outline-none"
        >
          {t('accounts.defaultLoginUse', { vendor })}
        </span>
        <span
          id={id}
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full z-50 mt-1 hidden w-80 rounded border border-line bg-bg-side p-2 text-fg group-focus-within:block group-hover:block"
        >
          {t('accounts.defaultLoginDetail', { vendor })}
        </span>
      </span>
    </p>
  )
}

function DefaultLoginItem({
  vendor,
  focusedAccountId
}: {
  vendor: (typeof DEFAULT_LOGIN_VENDORS)[number]
  focusedAccountId: string | null
}): React.JSX.Element {
  const id = defaultLimitId(vendor)
  const highlighted = focusedAccountId === id
  const snapshot = useMoly((store) => snapshotOf(store.limits, id))
  const health = useMoly((store) => store.accountHealth[id])
  const now = useNow()
  const measured = withoutElapsed(snapshot, now)
  const signedOut = needsAccountSignIn(health)
  const name = t(`vendor.${vendor}`)
  const view: HealthView = health
    ? healthView(health.state)
    : { glyph: 'idle', label: t('accounts.checking') }
  const lastRead = health?.state === 'ok' ? lastReadText(snapshot, now) : null
  return (
    <li
      data-default-login={vendor}
      data-account-id={id}
      tabIndex={-1}
      className={`grid min-h-9 grid-cols-[minmax(0,1fr)_7rem_10.5rem] items-start gap-x-3 border-t border-line py-2 text-[13px] font-normal ${highlighted ? 'bg-fill outline outline-2 outline-[var(--focus)]' : ''}`}
    >
      <div className="min-w-0">
        <p className="flex min-h-6 items-center gap-2">
          <UsageRing
            vendor={vendor}
            fiveHour={ringPercent(measured?.fiveHour?.usedPct)}
            weekly={measured?.weekly?.usedPct}
            className="compact"
          />
          <span className="truncate font-medium">{t('accounts.defaultLogin')}</span>
          {health?.email && <span className="truncate text-xs text-muted">{health.email}</span>}
        </p>
        <DefaultLoginUse vendor={name} />
        {snapshot && <LimitRows snapshot={snapshot} vendor={vendor} signedOut={signedOut} />}
        {signedOut && (
          <p className="ml-6 mt-1 text-xs text-muted">
            {t('accounts.defaultSignedOut', { vendor: name })}
          </p>
        )}
      </div>
      <StatusCell view={view} detail={health?.detail ?? null}>
        {lastRead && <span className="text-[11px]">{lastRead}</span>}
      </StatusCell>
    </li>
  )
}

export function AccountsPanel({ state }: { state: AppState }): React.JSX.Element {
  const panelRef = useRef<HTMLDivElement>(null)
  const settingsFocus = useMoly((store) => store.settingsFocus)
  useEffect(() => {
    const target =
      typeof settingsFocus === 'object' && settingsFocus
        ? [...(panelRef.current?.querySelectorAll<HTMLElement>('[data-account-id]') ?? [])].find(
            (element) => element.dataset.accountId === settingsFocus.accountId
          )
        : null
    target?.scrollIntoView({ block: 'start' })
    target?.focus({ preventScroll: true })
  }, [settingsFocus])
  const login = useMoly((store) => store.accountLogin)
  const loginKind = useMoly((store) => store.accountLoginKind)
  return (
    <div ref={panelRef} className="grid w-full gap-4">
      <p className="text-xs text-muted">{t('accounts.lead')}</p>
      <LimitsTable state={state} />
      <section className="card grid gap-1.5 p-4 text-xs">
        <div className="flex items-start justify-between gap-4">
          <div className="grid gap-0.5">
            <h3 className="text-[13px] font-medium text-fg">{t('limits.startWindow')}</h3>
            <p className="text-muted">{t('limits.autoStartSummary')}</p>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-muted">
            {t('limits.startWindowForNewAccounts')}
            <button
              type="button"
              role="switch"
              className="toggle"
              aria-label={t('limits.startWindowForNewAccounts')}
              aria-checked={state.settings.startWindowForNewAccounts}
              onClick={() =>
                run(
                  window.moly.updateSettings({
                    startWindowForNewAccounts: !state.settings.startWindowForNewAccounts
                  })
                )
              }
            />
          </label>
        </div>
        <p className="text-balance text-muted">{cadenceText()}</p>
      </section>
      {KINDS.map((kind) => (
        <AccountGroup
          key={kind}
          focusedAccountId={
            typeof settingsFocus === 'object' ? (settingsFocus?.accountId ?? null) : null
          }
          kind={kind}
          state={state}
          busy={accountLoginBusy(login)}
          login={loginKind === kind ? login : null}
        />
      ))}
      <HiggsfieldAccounts accounts={state.higgsfieldAccounts} />
    </div>
  )
}
