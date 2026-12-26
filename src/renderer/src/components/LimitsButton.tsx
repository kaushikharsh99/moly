import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Gauge } from 'lucide-react'
import type { MoveTarget } from '../account-freeze'
import { weekUsage } from '../../../shared/grok-usage'
import type { AgentKind, AppState, LimitSnapshot, Space } from '../../../shared/types'
import { agentName } from '../format'
import { useNow, usePopover } from '../hooks'
import {
  accountsByAgent,
  accountsInSpace,
  agentReserves,
  boardAccounts,
  currentAgentLimit,
  frozenAccounts,
  grokCostLabel,
  limitsHint,
  showsWeekSpend,
  spaceAccountIds,
  type AgentReserve,
  type BoardAccount
} from '../limits'
import { placePopover, type PopoverPlacement } from '../popover-placement'
import { openSettings, useMoly } from '../store'
import { t } from '../strings/t'
import { usageTone } from '../usage-bar'
import { AgentLogo } from './AgentLogo'
import { AgentHeading, LimitsAccount, LimitsHead } from './LimitsAccount'
import { MoveSessionsDialog } from './MoveSessionsDialog'

const POPOVER_WIDTH = 470

export function LimitsButton({
  state,
  space,
  rail = false
}: {
  state: AppState
  space: Space
  rail?: boolean
}): React.JSX.Element {
  const { ref, open, setOpen } = usePopover<HTMLDivElement>()
  const [targets, setTargets] = useState<MoveTarget[] | null>(null)
  const now = useNow()
  const limits = useMoly((store) => store.limits)
  const board = boardAccounts(state, limits)
  const accounts = accountsInSpace(board, space.id)
  const frozen = frozenAccounts(state, space.id, now)
  const reserves = agentReserves(accounts, frozen, spaceAccountIds(state, space.id), now)
  const hint = limitsHint(reserves)
  const shown = rail ? undefined : currentAgentLimit(state, board, space.id, now)
  const marks = reserves.filter(
    (reserve) => reserve.state !== 'room' && reserve.vendor !== shown?.vendor
  )
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <div ref={ref} className="contents">
        <button
          ref={trigger}
          type="button"
          className={rail ? 'limits-btn rail-item' : 'usage-btn'}
          aria-label={hint}
          title={hint}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen(!open)}
        >
          {shown ? (
            <AgentUsage
              {...shown}
              state={reserves.find(({ vendor }) => vendor === shown.vendor)?.state ?? 'room'}
            />
          ) : (
            <Gauge />
          )}
          {marks.length > 0 && (
            <span className="limits-marks" aria-hidden>
              {marks.map(({ vendor, state }) => (
                <AgentMark key={vendor} agent={vendor} state={state} />
              ))}
            </span>
          )}
        </button>
        {open && (
          <LimitsPopover rail={rail} anchor={trigger}>
            <AccountList
              accounts={accounts}
              frozen={frozen}
              space={space}
              state={state}
              limits={limits}
              now={now}
              onMove={(moves) => {
                setOpen(false)
                setTargets(moves)
              }}
              onSettings={() => {
                setOpen(false)
                openSettings('accounts')
              }}
            />
          </LimitsPopover>
        )}
      </div>
      {targets && <MoveSessionsDialog targets={targets} onClose={() => setTargets(null)} />}
    </>
  )
}

function AgentUsage({
  vendor,
  percent,
  state
}: {
  vendor: AgentKind
  percent: number
  state: AgentReserve['state']
}): React.JSX.Element {
  return (
    <>
      <svg viewBox="0 0 16 16" className={`usage-dial ${usageTone(percent)}`}>
        <circle cx="8" cy="8" r="6.5" />
        <circle cx="8" cy="8" r="6.5" pathLength={100} strokeDasharray={`${percent} 100`} />
      </svg>
      <AgentMark agent={vendor} state={state} />
      <span className="num">{t('header.percent', { percent })}</span>
    </>
  )
}

// Low and blocked differ by shape (half-filled ring vs solid pause badge, grey logo), not only colour.
function AgentMark({
  agent,
  state
}: {
  agent: AgentKind
  state: AgentReserve['state']
}): React.JSX.Element {
  return (
    <span className={`limits-mark ${state}`}>
      <AgentLogo agent={agent} title={null} decorative />
      {state !== 'room' && (
        <span className="limits-badge">
          {state === 'blocked' && (
            <svg width="7" height="7" viewBox="0 0 8 8" fill="currentColor">
              <rect x="1.6" y="1.4" width="1.6" height="5.2" rx="0.4" />
              <rect x="4.8" y="1.4" width="1.6" height="5.2" rx="0.4" />
            </svg>
          )}
        </span>
      )}
    </span>
  )
}

function LimitsPopover({
  rail,
  anchor,
  children
}: {
  rail: boolean
  anchor: RefObject<HTMLButtonElement | null>
  children: ReactNode
}): React.JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null)
  const placed = placement !== null
  useLayoutEffect(() => {
    const place = (): void => {
      const trigger = anchor.current
      if (!trigger) return
      setPlacement(
        placePopover(
          trigger.getBoundingClientRect(),
          { width: window.innerWidth, height: window.innerHeight },
          rail ? 'beside' : 'above',
          POPOVER_WIDTH
        )
      )
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor, rail])
  useEffect(() => {
    if (placed) ref.current?.focus()
  }, [placed])
  if (!placement) return null
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={t('limits.button')}
      tabIndex={-1}
      className="pop limits-popover"
      style={{ position: 'fixed', ...placement }}
    >
      {children}
    </div>
  )
}

function AccountList({
  accounts,
  frozen,
  space,
  state,
  limits,
  now,
  onMove,
  onSettings
}: {
  accounts: BoardAccount[]
  frozen: ReadonlyMap<string, string | null>
  space: Space
  state: AppState
  limits: LimitSnapshot[]
  now: Date
  onMove: (targets: MoveTarget[]) => void
  onSettings: () => void
}): React.JSX.Element {
  return (
    <>
      <div className="flex items-center justify-between gap-2 px-2 py-1">
        <h2 className="min-w-0 truncate text-[13px] font-semibold">
          {t('limits.popoverTitle', { space: space.name })}
        </h2>
        <button type="button" className="btn btn-ghost shrink-0" onClick={onSettings}>
          {t('limits.openSettings')}
        </button>
      </div>
      {accounts.length === 0 && (
        <p className="px-2 pb-1 text-xs text-muted">{t('limits.noAccounts')}</p>
      )}
      {accounts.length > 0 && (
        <table className="limits-table">
          <LimitsHead />
          {accountsByAgent(accounts).map(({ vendor, accounts: own }) => (
            <tbody key={vendor} aria-label={agentName(vendor)}>
              <AgentHeading vendor={vendor} />
              {own.map((account) => (
                <LimitsAccount
                  key={account.id}
                  account={account}
                  own={state.aiAccounts.find(({ id }) => id === account.id)}
                  frozenUntil={frozen.get(account.id)}
                  spend={
                    showsWeekSpend(account, now)
                      ? grokCostLabel(
                          weekUsage(state.grokUsage, account.id, now.getTime()).costUsdTicks
                        )
                      : null
                  }
                  state={state}
                  spaceId={space.id}
                  limits={limits}
                  now={now}
                  onMove={onMove}
                />
              ))}
            </tbody>
          ))}
        </table>
      )}
    </>
  )
}
