import { CirclePause, Gauge } from 'lucide-react'
import { Fragment } from 'react'
import { LIMIT_WINDOWS, type AppState, type LimitSnapshot } from '../../../shared/types'
import { needsAccountSignIn } from '../account-health'
import { agentName, clockTime } from '../format'
import { useNow } from '../hooks'
import {
  boardAccounts,
  limitsResetCell,
  limitsRow,
  modelRows,
  type BoardAccount,
  type ModelRow,
  type ResetCell
} from '../limits'
import { useMoly } from '../store'
import { t } from '../strings/t'
import { UsageBar } from '../UsageBar'
import { AgentLogo } from './AgentLogo'
import { SpaceTag } from './SpaceTag'

type WindowKey = (typeof LIMIT_WINDOWS)[number]

const PAD = 'px-3 first:pl-4 last:pr-4'
const HEAD = `${PAD} border-b border-line py-2.5 text-left font-medium text-muted`
const CELL = `${PAD} py-3 align-middle`
const MODEL_CELL = `${PAD} pb-3 align-middle`

export function LimitsTable({ state }: { state: AppState }): React.JSX.Element {
  const snapshots = useMoly((store) => store.limits)
  const health = useMoly((store) => store.accountHealth)
  const now = useNow()
  const rows = boardAccounts(state, snapshots).map((account) => {
    const signedOut = needsAccountSignIn(health[account.id])
    return {
      ...limitsRow(account, now),
      signedOut,
      models: signedOut ? [] : modelRows(account, now)
    }
  })
  if (!rows.length) return <p className="text-xs text-muted">{t('limits.table.none')}</p>
  return (
    <div className="card overflow-x-auto p-0">
      <table
        aria-label={t('limits.table.label')}
        className="w-full min-w-[34rem] text-xs tabular-nums"
      >
        <thead>
          <tr>
            <th className={HEAD}>{t('limits.table.account')}</th>
            {LIMIT_WINDOWS.map((key) => (
              <th key={key} className={HEAD}>
                {t(`limits.shortWindow.${key}`)}
              </th>
            ))}
            <th className={HEAD}>{t('limits.table.reset')}</th>
            <th className={HEAD}>{t('limits.table.spaces')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            return (
              <Fragment key={row.account.id}>
                <tr
                  data-limits-row={row.account.id}
                  className={index > 0 ? 'border-t border-line' : ''}
                >
                  <td className={`${CELL} max-w-[13rem]`}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="choice-mark small flex-none">
                        <AgentLogo agent={row.account.vendor} />
                      </span>
                      <span className="min-w-0">
                        <span
                          className="block truncate text-[13px] font-medium text-fg"
                          title={row.account.label}
                        >
                          {row.account.label}
                        </span>
                        <span className="block text-[11px] text-muted">
                          {agentName(row.account.vendor)}
                        </span>
                        <StaleNote snapshot={row.account.snapshot} />
                      </span>
                    </span>
                  </td>
                  {row.signedOut ? (
                    <td colSpan={3} className={`${CELL} text-st-error`}>
                      {t('accounts.signedOut')}
                    </td>
                  ) : (
                    <>
                      <td className={CELL}>
                        <WindowMeter
                          account={row.account.accountLabel}
                          window="fiveHour"
                          percent={row.fiveHour}
                        />
                      </td>
                      <td className={CELL}>
                        <WindowMeter
                          account={row.account.accountLabel}
                          window="weekly"
                          percent={row.weekly}
                        />
                      </td>
                      <td className={`${CELL} whitespace-nowrap`}>
                        <Reset cell={limitsResetCell(row, state.grokUsage, now)} />
                      </td>
                    </>
                  )}
                  <td className={CELL}>
                    <span className="flex flex-wrap gap-x-2 gap-y-1">
                      {row.account.spaces.length
                        ? row.account.spaces.map((space) => (
                            <SpaceTag key={space.id} space={space} always />
                          ))
                        : t('limits.table.empty')}
                    </span>
                  </td>
                </tr>
                {row.models.map((model) => (
                  <ModelLimitRow key={model.family} account={row.account} model={model} />
                ))}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function StaleNote({
  snapshot
}: {
  snapshot: LimitSnapshot | undefined
}): React.JSX.Element | null {
  if (!snapshot?.stale) return null
  return (
    <span className="block text-[11px] text-muted">
      {t('limits.asOf', { time: clockTime(snapshot.fetchedAt) })}
    </span>
  )
}

function WindowMeter({
  account,
  window,
  percent
}: {
  account: string
  window: WindowKey
  percent: number | undefined
}): React.JSX.Element {
  if (percent === undefined) return <span className="text-muted">{t('limits.table.empty')}</span>
  return (
    <Share
      label={t('limits.table.meter', { account, window: t(`limits.shortWindow.${window}`) })}
      percent={percent}
    />
  )
}

function Share({
  label,
  percent,
  className = ''
}: {
  label: string
  percent: number
  className?: string
}): React.JSX.Element {
  return (
    <span className="flex min-w-24 items-center gap-2 text-fg-2">
      <UsageBar label={label} percent={percent} className={`flex-1 ${className}`} />
      <span className="w-8 flex-none text-right">{t('limits.percentOnly', { percent })}</span>
    </span>
  )
}

function Reset({ cell }: { cell: ResetCell | null }): React.JSX.Element {
  if (!cell) return <span className="text-muted">{t('limits.table.empty')}</span>
  return <span className={cell.reached ? 'text-st-error' : 'text-muted'}>{cell.text}</span>
}

function ModelLimitRow({
  account,
  model
}: {
  account: BoardAccount
  model: ModelRow
}): React.JSX.Element {
  const Icon = model.tone === 'full' ? CirclePause : Gauge
  const name = t('limits.modelWeekly', { model: t(`limits.model.${model.family}`) })
  return (
    <tr data-limits-model={`${account.id}:${model.family}`}>
      <td className={`${MODEL_CELL} max-w-[13rem]`}>
        <span className="block truncate pl-[38px] text-fg-2" title={name}>
          {name}
        </span>
      </td>
      <td className={`${MODEL_CELL} text-muted`}>{t('limits.table.empty')}</td>
      <td className={MODEL_CELL}>
        <Share
          label={t('limits.table.meter', { account: account.accountLabel, window: name })}
          percent={model.percent}
          className="patterned"
        />
        {model.tone !== 'room' && (
          <span className="mt-1 flex items-center gap-1 text-[11px] text-fg-2">
            <Icon aria-hidden className="size-3.5 flex-none text-st-paused" />
            {t(`limits.tone.${model.tone}`)}
          </span>
        )}
      </td>
      <td className={`${MODEL_CELL} whitespace-nowrap`}>
        {model.reset ? (
          <span className={model.tone === 'full' ? 'font-semibold text-fg' : 'text-muted'}>
            {model.reset}
          </span>
        ) : (
          <span className="text-muted">{t('limits.table.empty')}</span>
        )}
      </td>
      <td className={MODEL_CELL} />
    </tr>
  )
}
