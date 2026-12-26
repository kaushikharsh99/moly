import { isAccountFrozen } from '../../shared/account-freeze'
import { byId } from '../../shared/by-id'
import { overAccountLimit } from '../../shared/comparison-limit'
import { sessionModelFamily } from '../../shared/model-family'
import { resolveIdentity } from '../../shared/overrides'
import { remainingPct, weeklyResetAt, type AccountUsage } from '../../shared/start-accounts'
import { t } from '../../renderer/src/strings/t'
import {
  accountIdsFor,
  defaultLimitId,
  type AppState,
  type Session,
  type SwitchSettings
} from '../../shared/types'
import type { LimitService } from './limit-service'

export type SwitchDecision =
  | { kind: 'none' }
  | { kind: 'offer'; toAccountId: string }
  | { kind: 'switch'; toAccountId: string; thenContinue: boolean }

const SWITCH_RETRY_MS = 60_000

export interface SwitchInput {
  now: number
  trigger: 'turn-end' | 'exhausted'
  currentId: string
  candidates: string[]
  remaining(id: string): number | null
  weeklyResetAt(id: string): number | null
  exhaustedUntil(id: string): number | null
  frozen(id: string): boolean
  needsSignIn(id: string): boolean
  // The comparison the session is part of may use no further account.
  overLimit(id: string): boolean
  failedAt(id: string): number | null
  settings: SwitchSettings
}

export function recentlyFailed(input: Pick<SwitchInput, 'now' | 'failedAt'>, id: string): boolean {
  const at = input.failedAt(id)
  return at !== null && input.now - at < SWITCH_RETRY_MS
}

// An account that just failed goes last. Weekly allowance about to reset is lost if unused, so it goes
// first; unknown usage is a last resort.
export function switchOrder(
  ids: string[],
  usage: Pick<SwitchInput, 'now' | 'failedAt' | 'remaining' | 'weeklyResetAt'>
): string[] {
  return ids
    .map((id) => ({
      id,
      failed: Number(recentlyFailed(usage, id)),
      unknown: Number(usage.remaining(id) === null),
      resetAt: usage.weeklyResetAt(id) ?? Number.MAX_SAFE_INTEGER
    }))
    .sort((a, b) => a.failed - b.failed || a.unknown - b.unknown || a.resetAt - b.resetAt)
    .map(({ id }) => id)
}

export function decideSwitch(input: SwitchInput): SwitchDecision {
  if (input.trigger === 'exhausted' && !input.settings.autoSwitchSameVendor) return { kind: 'none' }
  if (
    input.trigger === 'turn-end' &&
    (input.remaining(input.currentId) ?? Infinity) > input.settings.thresholdPct
  )
    return { kind: 'none' }

  const usable = input.candidates.filter(
    (id) => id !== input.currentId && blocker(input, () => false, id) === null
  )
  const [toAccountId] = switchOrder(usable, input)
  if (toAccountId !== undefined) {
    return input.settings.autoSwitchSameVendor
      ? { kind: 'switch', toAccountId, thenContinue: input.trigger === 'exhausted' }
      : { kind: 'offer', toAccountId }
  }
  return { kind: 'none' }
}

export type NoSwitchReason = 'autoOff' | 'noOther' | 'allExhausted' | Blocker

type Blocker = 'compareLimit' | 'frozen' | 'needSignIn' | 'failedRecently'

function blocker(
  input: SwitchInput,
  failed: (id: string) => boolean,
  id: string
): Blocker | 'exhausted' | null {
  if (
    input.exhaustedUntil(id) !== null ||
    (input.remaining(id) ?? Infinity) <= input.settings.thresholdPct
  )
    return 'exhausted'
  if (input.overLimit(id)) return 'compareLimit'
  if (input.frozen(id)) return 'frozen'
  if (input.needsSignIn(id)) return 'needSignIn'
  if (failed(id)) return 'failedRecently'
  return null
}

// Why an exhausted session stays on its account; null while some other account could still take it.
export function noSwitchReason(
  input: SwitchInput,
  failed: (id: string) => boolean
): NoSwitchReason | null {
  if (!input.settings.autoSwitchSameVendor) return 'autoOff'
  const others = input.candidates.filter((id) => id !== input.currentId)
  if (others.length === 0) return 'noOther'
  const blockers = new Set(others.map((id) => blocker(input, failed, id)))
  if (blockers.has(null)) return null
  return (
    (['compareLimit', 'frozen', 'needSignIn', 'failedRecently'] as const).find((b) =>
      blockers.has(b)
    ) ?? 'allExhausted'
  )
}

export function earliestReset(
  ids: string[],
  exhaustedUntil: (id: string) => number | null
): { id: string; at: number } | null {
  let earliest: { id: string; at: number } | null = null
  for (const id of ids) {
    const at = exhaustedUntil(id)
    if (at !== null && (earliest === null || at < earliest.at)) earliest = { id, at }
  }
  return earliest
}

export interface AccountLimits extends AccountUsage {
  exhaustedUntil(id: string): number | null
  label(id: string): string
}

export function accountLimits(
  state: AppState,
  limits: Pick<LimitService, 'snapshot' | 'exhaustedUntil'>,
  now: () => number = Date.now,
  spaceId: string | null
): AccountLimits {
  return {
    remaining: (id) => remainingPct(limits.snapshot(id), now()),
    exhaustedUntil: (id) => limits.exhaustedUntil(id),
    frozen: (id) => isAccountFrozen(state, id, spaceId, now()),
    label: (id) => accountLabel(state, id)
  }
}

export function accountLabel(state: AppState, id: string): string {
  return (
    state.aiAccounts.find((a) => a.id === id)?.label ??
    t('switching.defaultLogin', {
      vendor: t(id === defaultLimitId('codex') ? 'vendor.codex' : 'vendor.claude')
    })
  )
}

export function sessionSwitchInput(
  state: AppState,
  limits: Pick<LimitService, 'snapshot' | 'exhaustedUntil'>,
  now: () => number,
  session: Session,
  trigger: SwitchInput['trigger'],
  needsSignIn: SwitchInput['needsSignIn'],
  failedAt: SwitchInput['failedAt'] = () => null
): SwitchInput {
  const task = byId(state.tasks, session.taskId, 'task')
  const project = byId(state.projects, task.projectId, 'project')
  const space = byId(state.spaces, project.spaceId, 'space')
  const family = session.limitHit?.family ?? sessionModelFamily(session)
  return {
    now: now(),
    trigger,
    currentId: session.accountId ?? defaultLimitId(session.agent),
    candidates: accountIdsFor(resolveIdentity(space, project), session.agent),
    remaining: (id) => remainingPct(limits.snapshot(id), now(), family),
    weeklyResetAt: (id) => weeklyResetAt(limits.snapshot(id), now()),
    exhaustedUntil: (id) => limits.exhaustedUntil(id, family),
    frozen: (id) => isAccountFrozen(state, id, space.id, now()),
    needsSignIn,
    overLimit: (id) => overAccountLimit(state, session.taskId, id),
    failedAt,
    settings: state.settings.switching
  }
}
