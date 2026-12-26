import { MIN_COMPARED, type ComparedAgent } from '../../shared/comparison'
import {
  chooseAccount,
  startAccounts,
  startFrozen,
  type AccountOption
} from '../../shared/start-accounts'
import {
  AGENT_KINDS,
  type AgentKind,
  type AppState,
  type CompareSettings,
  type LimitSnapshot
} from '../../shared/types'
import { agentName } from './format'
import { t } from './strings/t'

export interface AgentChoice {
  agent: AgentKind
  accounts: AccountOption[]
  // The account a session would start on; none means the agent cannot start.
  best: string | undefined
  reason: string | null
}

export function agentChoice(
  state: AppState,
  projectId: string,
  agent: AgentKind,
  limits: LimitSnapshot[],
  now: number
): AgentChoice {
  const accounts = startAccounts(state, projectId, agent)
  const free = accounts.filter(({ id }) => !startFrozen(state, projectId, id, now))
  const best = chooseAccount(
    free.map(({ id }) => id),
    limits,
    now,
    state.settings.switching.thresholdPct
  )
  const reason = accounts.length === 0 ? 'newTask.noAccount' : 'limits.freeze.allFrozen'
  return {
    agent,
    accounts,
    best,
    reason: best === undefined ? t(reason, { agent: agentName(agent) }) : null
  }
}

export function agentChoices(
  state: AppState,
  projectId: string,
  limits: LimitSnapshot[],
  now: number
): AgentChoice[] {
  return AGENT_KINDS.map((agent) => agentChoice(state, projectId, agent, limits, now))
}

// What the author picked, less the agents that cannot start and accounts frozen since.
export function chosenAgents(
  choices: readonly AgentChoice[],
  left: ReadonlySet<AgentKind>,
  picked: Partial<Record<AgentKind, string>>,
  frozen: (accountId: string) => boolean
): ComparedAgent[] {
  return choices.flatMap(({ agent, accounts, best }) => {
    if (best === undefined || left.has(agent)) return []
    const pick = accounts.find(({ id }) => id === picked[agent] && !frozen(id))
    return [{ agent, accountId: pick?.id ?? best }]
  })
}

// The agents a new comparison starts without: those the settings leave out, and any the account
// limit has no room for.
export function firstLeftOut(
  choices: readonly AgentChoice[],
  { agents, maxAccounts }: Pick<CompareSettings, 'agents' | 'maxAccounts'>
): ReadonlySet<AgentKind> {
  const first = choices
    .filter(({ agent, best }) => best !== undefined && agents.includes(agent))
    .slice(0, maxAccounts)
  return new Set(AGENT_KINDS.filter((kind) => !first.some(({ agent }) => agent === kind)))
}

// Why the comparison cannot start as it is set up.
export function startBlock(
  chosen: readonly ComparedAgent[],
  skillFlowId: string | null,
  { needsPreset, maxAccounts }: Pick<CompareSettings, 'needsPreset' | 'maxAccounts'>,
  anyPreset: boolean
): string | null {
  if (chosen.length < MIN_COMPARED) return t('compare.start.pickMore')
  if (chosen.length > maxAccounts) return t('compare.overLimit', { limit: maxAccounts })
  if (!needsPreset || skillFlowId !== null) return null
  return t(anyPreset ? 'compare.needsPreset' : 'compare.noPresets')
}
