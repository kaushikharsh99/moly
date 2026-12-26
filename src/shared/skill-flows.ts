import type { OrchestratorSettings } from './orchestrator/state'
import type {
  AppState,
  SessionSkillFlow,
  Settings,
  SkillFlow,
  SkillFlowKind,
  StoredSkillFlow
} from './types'

export function newSessionFlowId(
  settings: Pick<Settings, 'newSessionSkillFlowId'>,
  chosen: string | null | undefined
): string | null {
  return chosen === undefined ? settings.newSessionSkillFlowId : chosen
}

export function copySkillFlow(
  flows: SkillFlow[],
  id: string | null | undefined
): SessionSkillFlow | undefined {
  const flow = flows.find((entry) => entry.id === id)
  return flow && { name: flow.name, skills: [...flow.skills] }
}

export function clearFlowDefault(state: AppState, id: string): void {
  const { settings } = state
  if (settings.newSessionSkillFlowId === id) settings.newSessionSkillFlowId = null
  if (settings.compare.skillFlowId === id) settings.compare.skillFlowId = null
}

export const withFlowKind = (flow: StoredSkillFlow): SkillFlow => ({
  ...flow,
  kind: flow.kind ?? 'code'
})

export const flowsOfKind = (flows: readonly SkillFlow[], kind: SkillFlowKind): SkillFlow[] =>
  flows.filter((flow) => flow.kind === kind)

export const findFlow = (
  flows: readonly SkillFlow[],
  name: string | null,
  kind: SkillFlowKind
): SkillFlow | undefined => flowsOfKind(flows, kind).find((flow) => flow.name === name)

type OrchestratorChecks = Pick<OrchestratorSettings, 'planChecks' | 'taskChecks'>

// The checks that name the flow, pointed at its new name, or at None when it is deleted (to: null);
// null when none names it.
export function checksAfterFlowChange(
  settings: OrchestratorChecks,
  name: string,
  to: string | null
): Partial<OrchestratorChecks> | null {
  const change: Partial<OrchestratorChecks> = {}
  if (settings.planChecks === name) change.planChecks = to
  if (settings.taskChecks === name) change.taskChecks = to
  return Object.keys(change).length === 0 ? null : change
}
