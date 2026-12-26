import type { OrchestratorSettings } from '../../shared/orchestrator/state'
import type { Project, Settings, SkillFlow, SkillFlowKind } from '../../shared/types'
import { t } from './strings/t'

type Checks = {
  settings: Pick<OrchestratorSettings, 'planChecks' | 'taskChecks'>
  readOnly?: true
}

export const presetGroupId = (kind: SkillFlowKind): string => `${kind}-review-presets`

// Every place that runs the preset and falls back to None when it is deleted: new sessions and comparisons
// keep its id, orchestrator checks its name, each takes only its own kind, and a read-only board is
// never changed.
export function presetPlaces(
  flow: SkillFlow,
  settings: Pick<Settings, 'newSessionSkillFlowId' | 'compare'>,
  orchestrators: Readonly<Record<string, Checks>>,
  projects: readonly Pick<Project, 'id' | 'name'>[]
): string[] {
  const defaults =
    flow.kind === 'code'
      ? [
          ...(settings.newSessionSkillFlowId === flow.id ? [t('skillFlows.card.newSessions')] : []),
          ...(settings.compare.skillFlowId === flow.id ? [t('compare.settings.title')] : [])
        ]
      : []
  const checks = projects.flatMap(({ id, name }) => {
    const orchestrator = orchestrators[id]
    if (!orchestrator || orchestrator.readOnly) return []
    const checks = orchestrator.settings
    const slot = flow.kind === 'plan' ? checks.planChecks : checks.taskChecks
    return slot === flow.name ? [t(`skillFlows.card.orchestrator.${flow.kind}`, { name })] : []
  })
  return [...defaults, ...checks]
}

// Names are unique across both kinds, ignoring case, as main checks them.
export function newPresetName(
  flows: readonly Pick<SkillFlow, 'name'>[],
  kind: SkillFlowKind
): string {
  const taken = new Set(flows.map((flow) => flow.name.trim().toLowerCase()))
  const base = t(`skillFlows.groups.${kind}.new`)
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`
    if (!taken.has(name.toLowerCase())) return name
  }
}
