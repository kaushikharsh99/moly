import type { AgentKind } from '../../../shared/types'
import { agentName } from '../format'
import { AgentLogo } from './AgentLogo'
import { CheckMark } from './CheckMark'

export function AgentTile({
  agent,
  checked,
  disabled,
  reason,
  onClick
}: {
  agent: AgentKind
  checked: boolean
  disabled: boolean
  // Why the agent cannot be chosen.
  reason: string | null
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      title={reason ?? undefined}
      onClick={onClick}
      className="option-card flex-1"
    >
      <span className="choice-mark small">
        <AgentLogo agent={agent} title={null} decorative />
      </span>
      <span className="flex-1">{agentName(agent)}</span>
      <CheckMark checked={checked} />
    </button>
  )
}
