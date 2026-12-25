import type { AgentKind } from '../../../shared/types'
import { agentName } from '../format'
import { t } from '../strings/t'
import { AgentLogo } from './AgentLogo'

export function AgentRadio({
  agents,
  value,
  onChange,
  missing = () => false
}: {
  agents: readonly AgentKind[]
  value: AgentKind | null
  onChange: (agent: AgentKind) => void
  missing?: (agent: AgentKind) => boolean
}): React.JSX.Element {
  return (
    <div className="flex gap-2">
      {agents.map((agent) => (
        <button
          key={agent}
          type="button"
          role="radio"
          aria-checked={value === agent}
          disabled={missing(agent)}
          title={missing(agent) ? t('newTask.noAccount', { agent: agentName(agent) }) : undefined}
          className="option-card flex-1"
          onClick={() => onChange(agent)}
        >
          <span className="choice-mark small">
            <AgentLogo agent={agent} title={null} decorative />
          </span>
          {agentName(agent)}
        </button>
      ))}
    </div>
  )
}
