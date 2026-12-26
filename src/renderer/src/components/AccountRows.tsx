import { LoaderCircle, LogIn } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { weekUsage } from '../../../shared/grok-usage'
import {
  LIMIT_WINDOWS,
  type AppState,
  type LimitSnapshot,
  type LimitWindow,
  type UsageFailureKind
} from '../../../shared/types'
import { needsAccountSignIn } from '../account-health'
import { clockTime, resetTime } from '../format'
import { useNow } from '../hooks'
import {
  boardAccounts,
  reachedText,
  resetPassed,
  ringPercent,
  tightestWindow,
  windowPace,
  withoutElapsed,
  type BoardAccount
} from '../limits'
import { run, startAccountLogin, useMoly } from '../store'
import { plural, t } from '../strings/t'
import { UsageBar } from '../UsageBar'
import { AgentLogo } from './AgentLogo'

export const ACCOUNT_COLUMNS = 'grid-cols-[14px_minmax(0,1fr)_210px_210px]'

export function AccountRows({
  state,
  busy,
  children
}: {
  state: AppState
  busy: boolean
  children?: ReactNode
}): React.JSX.Element {
  const snapshots = useMoly((store) => store.limits)
  return (
    <>
      <div
        className={`grid ${ACCOUNT_COLUMNS} mb-0.5 gap-x-2.5 border-b border-line pb-1.5 text-[11px] text-muted`}
      >
        <span />
        <span>{t('accountsPage.account')}</span>
        <span>{t('accountsPage.fiveHour')}</span>
        <span>{t('accountsPage.week')}</span>
      </div>
      <ul>
        {boardAccounts(state, snapshots).map((row) => (
          <AccountRow
            key={row.id}
            row={row}
            state={state}
            busy={busy}
            signsIn={state.aiAccounts.some(({ id }) => id === row.id)}
          />
        ))}
        {children}
      </ul>
    </>
  )
}

function AccountRow({
  row,
  state,
  busy,
  signsIn
}: {
  row: BoardAccount
  state: AppState
  busy: boolean
  signsIn: boolean
}): React.JSX.Element {
  const health = useMoly((store) => store.accountHealth[row.id])
  const now = useNow()
  return (
    <li
      className={`row -mx-2 grid ${ACCOUNT_COLUMNS} min-h-[46px] items-center gap-x-2.5 rounded-md px-2`}
    >
      <AgentLogo agent={row.vendor} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{row.label}</span>
        <span className="block truncate text-[11px] text-muted">
          {row.spaces.length
            ? row.spaces.map(({ name }) => name).join(', ')
            : t('accountsPage.noSpaces')}
          {row.snapshot?.stale && (
            <>
              {' · '}
              <TimedText id="limits.asOf" time={clockTime(row.snapshot.fetchedAt)} />
            </>
          )}
        </span>
      </span>
      {needsAccountSignIn(health) ? (
        <span className="col-span-2 flex items-center gap-2 text-xs">
          <span className="text-st-error">{t('accounts.signedOut')}</span>
          {signsIn && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => startAccountLogin(row.vendor, { accountId: row.id })}
            >
              <LogIn />
              {t('accounts.signInAgain')}
            </button>
          )}
        </span>
      ) : tightestWindow(row.snapshot) ? (
        LIMIT_WINDOWS.map((key) => (
          <Meter key={key} window={key} snapshot={row.snapshot} now={now} />
        ))
      ) : row.vendor === 'grok' ? (
        <span className="col-span-2 text-xs text-muted">
          {plural(
            'accountsPage.grokTurns',
            weekUsage(state.grokUsage, row.id, now.getTime()).turns
          )}
        </span>
      ) : (
        <Unavailable accountId={row.id} />
      )}
    </li>
  )
}

function Unavailable({ accountId }: { accountId: string }): React.JSX.Element {
  const [failure, setFailure] = useState<UsageFailureKind | null>(null)
  const [retrying, setRetrying] = useState(false)
  return (
    <span className="col-span-2 flex items-center gap-2 text-xs text-muted">
      {failure ? t(`errors.usage.${failure}`) : t('limits.unavailable')}
      <button
        type="button"
        className="link inline-flex items-center gap-1 disabled:cursor-default disabled:opacity-50 disabled:no-underline"
        disabled={retrying}
        aria-busy={retrying || undefined}
        onClick={() => {
          if (retrying) return
          setRetrying(true)
          run(
            window.moly
              .refreshLimits(accountId)
              .then(setFailure)
              .finally(() => setRetrying(false))
          )
        }}
      >
        {retrying && <LoaderCircle aria-hidden="true" className="lucide size-3 animate-spin" />}
        {t('common.retry')}
      </button>
    </span>
  )
}

function TimedText({
  id,
  time
}: {
  id: 'limits.reachedReset' | 'limits.resetAt' | 'limits.asOf'
  time: string
}): React.JSX.Element {
  const [before, after] = t(id, { time: '\0' }).split('\0')
  return (
    <>
      {before}
      <span className="num">{time}</span>
      {after}
    </>
  )
}

function Meter({
  window,
  snapshot,
  now
}: {
  window: (typeof LIMIT_WINDOWS)[number]
  snapshot: LimitSnapshot | undefined
  now: Date
}): React.JSX.Element {
  const value: LimitWindow | null | undefined = snapshot?.[window]
  if (!value) return <span className="text-xs text-muted">{t('limits.unavailable')}</span>
  const measured = withoutElapsed(snapshot, now)?.[window]
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      <UsageBar
        label={t(`limits.short.${window}`)}
        percent={measured?.usedPct ?? 0}
        pace={windowPace(window, measured?.resetsAt ?? null, now)}
        className="w-[72px]"
      />
      {reachedText(value, now) ? (
        <span className="text-xs">
          <TimedText
            id={resetPassed(value, now) ? 'limits.resetAt' : 'limits.reachedReset'}
            time={resetTime(value.resetsAt ?? '')}
          />
        </span>
      ) : (
        <>
          <span className="num w-[30px] text-right">
            {t('header.percent', { percent: ringPercent(value.usedPct) ?? 0 })}
          </span>
          {value.resetsAt && <span className="num text-muted">{resetTime(value.resetsAt)}</span>}
        </>
      )}
    </span>
  )
}
