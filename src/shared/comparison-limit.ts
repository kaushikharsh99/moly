import { comparisonOf, held, MAX_COMPARED, MIN_COMPARED, type Comparison } from './comparison'
import { taskSessions } from './sessions'
import type { AppState, CompareSettings } from './types'

export const ACCOUNT_LIMITS = [2, 3] as const

export const DEFAULT_COMPARE_SETTINGS: CompareSettings = {
  agents: ['claude', 'codex', 'grok'],
  needsPreset: false,
  skillFlowId: null,
  maxAccounts: 3
}

export function validDefaultAgents(agents: readonly unknown[]): boolean {
  return (
    agents.length >= MIN_COMPARED &&
    agents.length <= MAX_COMPARED &&
    new Set(agents).size === agents.length
  )
}

// Every account the comparison's agents have run on, those they moved off included.
export function accountsUsed(state: AppState, { members, leftAccounts }: Comparison): Set<string> {
  const started = members.filter(({ notStarted }) => notStarted === undefined)
  return new Set([
    ...started.map(({ accountId }) => accountId),
    ...started.flatMap(({ taskId }) =>
      taskId ? taskSessions(state.sessions, taskId).flatMap(({ accountId }) => accountId ?? []) : []
    ),
    ...(leftAccounts ?? [])
  ])
}

// Whether moving the task to the account would have its comparison spend on more accounts than the
// author allows.
export function overAccountLimit(state: AppState, taskId: string, accountId: string): boolean {
  const comparison = comparisonOf(state, taskId)
  if (!comparison || !held(state, taskId)) return false
  const used = accountsUsed(state, comparison)
  return !used.has(accountId) && used.size >= state.settings.compare.maxAccounts
}

export function noteLeftAccount(draft: AppState, taskId: string, accountId: string | null): void {
  const comparison = comparisonOf(draft, taskId)
  if (!comparison || accountId === null || comparison.leftAccounts?.includes(accountId)) return
  comparison.leftAccounts = [...(comparison.leftAccounts ?? []), accountId]
}
