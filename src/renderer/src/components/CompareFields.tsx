import type { ComparedAgent } from '../../../shared/comparison'
import type { AgentKind, LimitSnapshot } from '../../../shared/types'
import type { AgentChoice } from '../compare-choice'
import { agentName } from '../format'
import { t } from '../strings/t'
import { AccountPills } from './AccountPills'
import { AgentLogo } from './AgentLogo'
import { AgentTile } from './AgentTile'

export function CompareSwitch({
  on,
  disabled,
  onChange
}: {
  on: boolean
  disabled: boolean
  onChange: (on: boolean) => void
}): React.JSX.Element {
  return (
    <div className="flex items-start gap-3 text-xs">
      <div className="min-w-0 flex-1">
        <b className="font-medium">{t('compare.start.agents')}</b>
        <p className="mt-0.5 text-muted">{t('compare.start.about')}</p>
      </div>
      <button
        type="button"
        role="switch"
        className="toggle shrink-0"
        aria-label={t('compare.start.agents')}
        aria-checked={on}
        disabled={disabled}
        onClick={() => onChange(!on)}
      />
    </div>
  )
}

export function CompareText({
  text,
  disabled,
  onChange
}: {
  text: string
  disabled: boolean
  onChange: (text: string) => void
}): React.JSX.Element {
  return (
    <label className="field">
      {t('compare.start.text')}
      <textarea
        className="input h-auto min-h-20 resize-y py-1.5"
        rows={4}
        value={text}
        disabled={disabled}
        placeholder={t('compare.start.textPlaceholder')}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

export function CompareAgents({
  choices,
  chosen,
  disabled,
  onToggle
}: {
  choices: AgentChoice[]
  chosen: ComparedAgent[]
  disabled: boolean
  onToggle: (agent: AgentKind) => void
}): React.JSX.Element {
  const reasons = choices.flatMap(({ reason }) => reason ?? [])
  return (
    <div role="group" aria-label={t('compare.start.choose')} className="field">
      {t('compare.start.choose')}
      <div className="flex gap-2">
        {choices.map(({ agent, reason }) => (
          <AgentTile
            key={agent}
            agent={agent}
            checked={chosen.some((item) => item.agent === agent)}
            disabled={disabled || reason !== null}
            reason={reason}
            onClick={() => onToggle(agent)}
          />
        ))}
      </div>
      {reasons.map((reason) => (
        <span key={reason} className="text-xs font-normal text-muted">
          {reason}
        </span>
      ))}
    </div>
  )
}

export function CompareAccounts({
  choices,
  chosen,
  limits,
  now,
  frozen,
  disabled,
  onAccount
}: {
  choices: AgentChoice[]
  chosen: ComparedAgent[]
  limits: LimitSnapshot[]
  now: number
  frozen: (accountId: string) => boolean
  disabled: boolean
  onAccount: (agent: AgentKind, accountId: string) => void
}): React.JSX.Element | null {
  const accountOf = (agent: AgentKind): string | undefined =>
    chosen.find((item) => item.agent === agent)?.accountId
  if (chosen.length === 0) return null
  return (
    <div className="field">
      {t('compare.start.accounts')}
      {choices
        .filter(({ agent }) => accountOf(agent) !== undefined)
        .map(({ agent, accounts, best }) => (
          <div
            key={agent}
            role="radiogroup"
            aria-label={t('compare.start.accountOf', { agent: agentName(agent) })}
            className="flex items-start gap-2"
          >
            <span className="choice-mark small mt-1 flex-none">
              <AgentLogo agent={agent} title={null} decorative />
            </span>
            <div className="grid max-h-44 min-w-0 flex-1 gap-1.5 overflow-y-auto">
              <AccountPills
                accounts={accounts}
                value={accountOf(agent)}
                best={best}
                limits={limits}
                now={now}
                frozen={frozen}
                disabled={disabled}
                onChoose={(accountId) => onAccount(agent, accountId)}
              />
            </div>
          </div>
        ))}
    </div>
  )
}
