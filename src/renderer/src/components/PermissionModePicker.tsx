import {
  AGENT_KINDS,
  PERMISSION_POLICIES,
  accountIdsFor,
  type PermissionPolicy,
  type SpaceIdentity
} from '../../../shared/types'
import { agentName } from '../format'
import { t } from '../strings/t'
import { OptionRow, RowGroup } from './SettingRows'
import { AgentLogo } from './AgentLogo'

export function PermissionModePicker({
  value,
  identities,
  onSelect
}: {
  value: PermissionPolicy
  identities: SpaceIdentity[]
  onSelect: (policy: PermissionPolicy) => void
}): React.JSX.Element {
  const agents = AGENT_KINDS.filter(
    (agent) =>
      agent !== 'grok' || identities.some((identity) => accountIdsFor(identity, agent).length > 0)
  )
  return (
    <RowGroup title={t('settings.permissions')} lead={t('settings.permissionsHelp')}>
      {/* 9px: RowGroup's 10px corner inside its 1px border, so the selected row stays within it. */}
      <div
        role="radiogroup"
        aria-label={t('settings.permissions')}
        className="grid divide-y divide-line overflow-hidden rounded-t-[9px]"
      >
        {PERMISSION_POLICIES.map((policy) => (
          <OptionRow
            key={policy}
            checked={value === policy}
            inCard
            name={t(`permissionModes.${policy}.name`)}
            line={t(`permissionModes.${policy}.description`)}
            onSelect={() => {
              if (value !== policy) onSelect(policy)
            }}
          />
        ))}
      </div>
      <div className="space-y-1.5 px-3.5 py-2.5 text-xs leading-[18px] text-muted">
        {agents.map((agent) => (
          <p key={agent} className="flex items-start gap-2 [&>.agent-logo]:mt-0.5">
            <AgentLogo agent={agent} title={null} decorative />
            <span>
              {t('settings.permissionsAgentLine', {
                agent: agentName(agent),
                line: t(`permissionModes.${value}.${agent}`)
              })}
            </span>
          </p>
        ))}
      </div>
    </RowGroup>
  )
}
