import { t } from '../renderer/src/strings/t'
import { isAccountFrozen } from './account-freeze'
import type { ModelFamily } from './model-family'
import { resolveIdentity } from './overrides'
import {
  accountIdsFor,
  AGENT_KINDS,
  defaultLimitId,
  HAS_DEFAULT_LOGIN,
  type LimitWindow,
  type AgentKind,
  type AiAccount,
  type AppState,
  type LimitSnapshot
} from './types'

export function liveUsedPct(
  window: LimitWindow | null | undefined,
  now: number
): number | undefined {
  return window && (window.resetsAt === null || Date.parse(window.resetsAt) > now)
    ? window.usedPct
    : undefined
}

export function remainingPct(
  snapshot: LimitSnapshot | null | undefined,
  now: number,
  family: ModelFamily | null = null
): number | null {
  if (!snapshot) return null
  const familyWindow = family && snapshot.weeklyModels?.find((w) => w.family === family)
  const windows = [snapshot.fiveHour, snapshot.weekly, familyWindow]
    .map((window) => liveUsedPct(window, now))
    .filter((percent) => percent !== undefined)
  return windows.length ? 100 - Math.max(...windows) : null
}

export function weeklyResetOf(
  snapshot: LimitSnapshot | null | undefined,
  now: number
): string | null {
  const resetsAt = snapshot?.weekly?.resetsAt
  return resetsAt && Date.parse(resetsAt) > now ? resetsAt : null
}

export function weeklyResetAt(
  snapshot: LimitSnapshot | null | undefined,
  now: number
): number | null {
  const resetsAt = weeklyResetOf(snapshot, now)
  return resetsAt === null ? null : Date.parse(resetsAt)
}

export function accountScore(limits: LimitSnapshot[], id: string, now: number): number {
  return (
    remainingPct(
      limits.find((snapshot) => snapshot.accountId === id),
      now
    ) ?? -1
  )
}

export function bestAccount(
  ids: string[],
  limits: LimitSnapshot[],
  now: number
): string | undefined {
  if (!ids.length) return undefined
  return ids.reduce(
    (best, id) => (accountScore(limits, id, now) > accountScore(limits, best, now) ? id : best),
    ids[0]
  )
}

export function accountName(state: AppState, accountId: string | null): string {
  return state.aiAccounts.find(({ id }) => id === accountId)?.label ?? t('accounts.defaultLogin')
}

export function chooseAccount(
  ids: string[],
  limits: LimitSnapshot[],
  now: number,
  thresholdPct: number
): string | undefined {
  if (!ids.length) return undefined
  const resets = ids
    .filter((id) => accountScore(limits, id, now) > thresholdPct)
    .map((id) => ({
      id,
      at: weeklyResetAt(
        limits.find((one) => one.accountId === id),
        now
      )
    }))
    .filter((one): one is { id: string; at: number } => one.at !== null)
    .sort((a, b) => a.at - b.at)
  return resets[0]?.id ?? bestAccount(ids, limits, now)
}

export type AccountOption = Pick<AiAccount, 'id' | 'vendor' | 'label'>

export function startAccounts(
  state: AppState,
  projectId: string,
  agent: AgentKind
): AccountOption[] {
  const project = state.projects.find((p) => p.id === projectId)
  const space = state.spaces.find((s) => s.id === project?.spaceId)
  if (!project || !space) return []
  const ids = accountIdsFor(resolveIdentity(space, project), agent)
  if (!ids.length && HAS_DEFAULT_LOGIN[agent])
    return [{ id: defaultLimitId(agent), vendor: agent, label: t('accounts.defaultLogin') }]
  return ids.flatMap((id) => {
    const account = state.aiAccounts.find((a) => a.id === id && a.vendor === agent)
    return account ? [account] : []
  })
}

// Whether the project's space lists an account of the agent's; the default sign-in does not count.
export function listsAccount(state: AppState, projectId: string, agent: AgentKind): boolean {
  const project = state.projects.find((p) => p.id === projectId)
  const space = state.spaces.find((s) => s.id === project?.spaceId)
  if (!project || !space) return false
  return accountIdsFor(resolveIdentity(space, project), agent).some((id) =>
    state.aiAccounts.some((account) => account.id === id && account.vendor === agent)
  )
}

// The agents the project's space lists an account of.
export function spaceAgents(state: AppState, projectId: string): AgentKind[] {
  return AGENT_KINDS.filter((agent) => listsAccount(state, projectId, agent))
}

export function startFrozen(
  state: AppState,
  projectId: string,
  accountId: string,
  now: number
): boolean {
  const project = state.projects.find((p) => p.id === projectId)
  return project !== undefined && isAccountFrozen(state, accountId, project.spaceId, now)
}

// Whether the project's space lists an account of the agent's, or lists no agent's account at all
// and the agent has a default sign-in to fall back on.
function offeredInSpace(state: AppState, projectId: string, agent: AgentKind): boolean {
  return spaceAgents(state, projectId).length === 0 || listsAccount(state, projectId, agent)
}

export function agentInSpace(state: AppState, projectId: string, agent: AgentKind): boolean {
  return (
    offeredInSpace(state, projectId, agent) && startAccounts(state, projectId, agent).length > 0
  )
}

export interface AccountUsage {
  remaining(id: string): number | null
  exhaustedUntil?(id: string): number | null
  frozen(id: string): boolean
}

export function isFreeAccount(id: string, usage: AccountUsage): boolean {
  return (
    (usage.exhaustedUntil?.(id) ?? null) === null &&
    !usage.frozen(id) &&
    (usage.remaining(id) ?? Infinity) > 0
  )
}

// Whether the agent is offered in the space and has an account that is not at a limit or frozen.
export function hasFreeAccount(
  state: AppState,
  projectId: string,
  agent: AgentKind,
  usage: AccountUsage
): boolean {
  return (
    offeredInSpace(state, projectId, agent) &&
    startAccounts(state, projectId, agent).some(({ id }) => isFreeAccount(id, usage))
  )
}

// The agents a session of the project can start on.
export function startableAgents(state: AppState, projectId: string): AgentKind[] {
  return AGENT_KINDS.filter((agent) => agentInSpace(state, projectId, agent))
}
