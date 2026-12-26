import { isAccountFrozen } from '../shared/account-freeze'
import { chooseAccount, startAccounts } from '../shared/start-accounts'
import { byId } from '../shared/by-id'
import { newSessionFlowId } from '../shared/skill-flows'
import {
  defaultLimitId,
  type AgentKind,
  type AppState,
  type CreateSessionOptions
} from '../shared/types'
import { t } from '../renderer/src/strings/t'
import type { LimitService } from './limits/limit-service'

interface StartRequest {
  projectId: string
  agent: AgentKind
  accountId?: string
  skillFlowId?: string | null
}

// How a new session in the project starts: the account asked for, or the best unfrozen one, and its skill flow.
export function startOptions(
  state: AppState,
  limits: Pick<LimitService, 'all' | 'exhaustedUntil'>,
  { projectId, agent, accountId, skillFlowId }: StartRequest
): CreateSessionOptions {
  const now = Date.now()
  const project = byId(state.projects, projectId, 'project')
  const accounts = startAccounts(state, projectId, agent)
  if (accountId !== undefined && !accounts.some((account) => account.id === accountId))
    throw new Error(t('comms.accountRemoved'))
  const free = accounts
    .filter(
      (a) =>
        !isAccountFrozen(state, a.id, project.spaceId, now) && limits.exhaustedUntil(a.id) === null
    )
    .map((a) => a.id)
  const id =
    accountId ?? chooseAccount(free, limits.all(), now, state.settings.switching.thresholdPct)
  return {
    accountId: id === defaultLimitId(agent) ? null : id,
    skillFlowId: newSessionFlowId(state.settings, skillFlowId),
    startInBackground: true
  }
}
