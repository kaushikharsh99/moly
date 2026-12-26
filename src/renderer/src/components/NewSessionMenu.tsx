import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { isTextEntry } from '../dom'
import {
  chooseAccount,
  accountScore,
  startAccounts,
  startFrozen
} from '../../../shared/start-accounts'
import { StartAccount } from './StartAccount'
import { accountTooltip, snapshotOf } from '../limits'
import { handOverCandidate } from '../../../shared/orchestrator/hand-over'
import { AGENT_KINDS, type AgentKind, type Task } from '../../../shared/types'
import { agentName } from '../format'
import { useNow, usePopover } from '../hooks'
import { noteWarning, run, selectCreated, useMoly } from '../store'
import { t } from '../strings/t'
import { AgentLogo } from './AgentLogo'
import { HandOverDialog } from './HandOverDialog'
import { OrchestratorIcon } from './OrchestratorIcon'

export function NewSessionMenu(props: {
  task: Task
  className: string
  buttonClassName: string
  opensRight?: boolean
  canHandOver?: boolean
  onSelect?: () => void
  children: ReactNode
}): React.JSX.Element {
  const menuRef = useRef<HTMLDivElement>(null)
  const now = useNow().getTime()
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const state = useMoly((store) => store.state)
  const limits = useMoly((store) => store.limits)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [handing, setHanding] = useState<{ sessionId: string; built: boolean } | null>(null)
  const openId = useMoly((store) => store.selectedSessionId)
  const label = t('sidebar.addSession', { task: props.task.title })
  const add = (agent: AgentKind, accountId: string): void => {
    setOpen(false)
    props.onSelect?.()
    run(
      window.moly
        .createSession({ taskId: props.task.id, agent, accountId })
        .then(({ session, warning }) => {
          noteWarning(session.id, warning)
          selectCreated(session.id)
        })
    )
  }
  useEffect(() => {
    if (open) menuRef.current?.showPopover()
  }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (
        isTextEntry(event.target) ||
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        !/^[1-3]$/.test(event.key)
      )
        return
      event.preventDefault()
      menuRef.current
        ?.querySelectorAll<HTMLButtonElement>('[data-session-row]')
        [Number(event.key) - 1]?.click()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
  if (!state) return <></>
  const handed = handOverCandidate(state.sessions, props.task.id, openId)
  return (
    <div ref={ref} className={`new-session-anchor ${props.className}`}>
      <button
        type="button"
        className={props.buttonClassName}
        aria-label={label}
        title={label}
        aria-expanded={open}
        onClick={() => {
          setExpanded(null)
          setOpen(!open)
        }}
      >
        {props.children}
      </button>
      {open && (
        <div
          ref={menuRef}
          popover="manual"
          role="menu"
          aria-label={t('newSession.title', { task: props.task.title })}
          className={`pop new-session-menu ${props.opensRight ? 'new-session-menu-right' : ''}`}
        >
          <div className="new-session-heading">
            {t('newSession.title', { task: props.task.title })}
          </div>
          {AGENT_KINDS.map((agent) => {
            const accounts = startAccounts(state, props.task.projectId, agent)
            const frozen = (id: string): boolean =>
              startFrozen(state, props.task.projectId, id, now)
            const best = chooseAccount(
              accounts.filter((a) => !frozen(a.id)).map((a) => a.id),
              limits,
              now,
              state.settings.switching.thresholdPct
            )
            const selected = accounts.find((a) => a.id === best)
            return (
              <div key={agent}>
                <div className="flex items-center">
                  <button
                    type="button"
                    role="menuitem"
                    data-session-row=""
                    className="menu-item min-w-0 flex-1 disabled:opacity-50"
                    disabled={!selected}
                    title={
                      selected
                        ? accountTooltip(snapshotOf(limits, selected.id), new Date(now))
                        : accounts.length
                          ? t('limits.freeze.allFrozen', { agent: agentName(agent) })
                          : t('newTask.noAccount', { agent: agentName(agent) })
                    }
                    onClick={() => {
                      if (selected) add(agent, selected.id)
                    }}
                  >
                    <AgentLogo agent={agent} decorative title={null} />
                    <span className="new-session-details">
                      <span className="font-medium">{agentName(agent)}</span>
                      {selected && (
                        <span className="text-muted">
                          <StartAccount
                            account={selected}
                            now={now}
                            snapshot={snapshotOf(limits, selected.id)}
                            summary
                          />
                        </span>
                      )}
                    </span>
                  </button>
                  {selected && accounts.length > 1 && (
                    <button
                      type="button"
                      role="menuitem"
                      className="menu-item w-auto px-2"
                      aria-label={t('newTask.otherAccounts', { agent: agentName(agent) })}
                      aria-expanded={expanded === agent}
                      onClick={() => setExpanded(expanded === agent ? null : agent)}
                    >
                      <ChevronRight
                        className={`size-3.5 transition-transform ${expanded === agent ? 'rotate-90' : ''}`}
                      />
                    </button>
                  )}
                </div>
                {expanded === agent &&
                  accounts
                    .filter((a) => a.id !== selected?.id)
                    .sort(
                      (a, b) => accountScore(limits, b.id, now) - accountScore(limits, a.id, now)
                    )
                    .map((account) => (
                      <button
                        key={account.id}
                        type="button"
                        role="menuitem"
                        className="menu-item new-session-alternative text-muted disabled:opacity-100"
                        disabled={frozen(account.id)}
                        title={accountTooltip(snapshotOf(limits, account.id), new Date(now))}
                        onClick={() => add(agent, account.id)}
                      >
                        <StartAccount
                          account={account}
                          now={now}
                          snapshot={snapshotOf(limits, account.id)}
                          frozen={frozen(account.id)}
                        />
                      </button>
                    ))}
              </div>
            )
          })}
          {props.canHandOver && (
            <>
              <div role="separator" className="my-1 border-t border-line" />
              {([false, true] as const).map((built) => (
                <button
                  key={String(built)}
                  type="button"
                  role="menuitem"
                  className="menu-item disabled:opacity-50"
                  disabled={!handed}
                  title={handed ? undefined : t('orchestrator.handOver.noSession')}
                  onClick={() => {
                    setOpen(false)
                    if (handed) setHanding({ sessionId: handed.id, built })
                  }}
                >
                  <OrchestratorIcon className="lucide size-3.5" />
                  {t(built ? 'orchestrator.handOver.built' : 'orchestrator.handOver.action')}
                </button>
              ))}
            </>
          )}
        </div>
      )}
      {handing && (
        <HandOverDialog
          sessionId={handing.sessionId}
          onConfirm={(way) => window.moly.handToOrchestrator(handing.sessionId, way, handing.built)}
          onClose={() => setHanding(null)}
        />
      )}
    </div>
  )
}
