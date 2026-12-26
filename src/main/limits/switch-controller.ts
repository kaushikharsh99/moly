import {
  type MolyEvent,
  type Session,
  type SwitchOffer,
  RESUME_MODE,
  type TurnEnd
} from '../../shared/types'
import { t } from '../../renderer/src/strings/t'
import type { SessionManager } from '../agents/session-manager'
import { byId } from '../../shared/by-id'
import type { StateStore } from '../store'
import { type LimitService, TURN_END_MAX_AGE_MS } from './limit-service'
import { classifyTurnError } from './live-event'
import {
  accountLimits,
  decideSwitch,
  earliestReset,
  noSwitchReason,
  recentlyFailed,
  sessionSwitchInput,
  type NoSwitchReason,
  type SwitchInput
} from './switch-policy'

const MAX_SWITCH_FAILURES = 3

interface SwitchFailure {
  at: number
  count: number
}

function usedPct(input: SwitchInput): number {
  return Math.round(100 - (input.remaining(input.currentId) ?? 0))
}

export class SwitchController {
  private readonly now: () => number
  private readonly switching = new Set<string>()
  private readonly failed = new Map<string, Map<string, SwitchFailure>>()
  private readonly offered = new Map<string, SwitchOffer & { dismissed: boolean }>()
  // The limit hit each session was last told about, so one hit gets one reason line.
  private readonly explained = new Map<string, string>()

  constructor(
    private readonly d: {
      store: StateStore
      sessions: SessionManager
      limits: LimitService
      needsSignIn: SwitchInput['needsSignIn']
      emit: (e: MolyEvent) => void
      now?: () => number
    }
  ) {
    this.now = d.now ?? Date.now
    d.sessions.onRemoved((ids) => {
      for (const id of ids) {
        this.switching.delete(id)
        this.failed.delete(id)
        this.offered.delete(id)
        this.explained.delete(id)
      }
    })
  }

  isSwitching(sessionId: string): boolean {
    return this.switching.has(sessionId)
  }

  onTurnEnd(e: TurnEnd): void {
    const s = byId(this.d.store.get().sessions, e.sessionId, 'session')
    if (
      s.removing ||
      s.supersededBy ||
      e.origins.includes('compact') ||
      this.d.sessions.quitSignal.aborted
    )
      return
    const offer = this.offered.get(s.id)
    if (offer && (offer.fromAccountId !== s.accountId || this.d.needsSignIn(offer.toAccountId)))
      this.offered.delete(s.id)
    if (this.switching.has(s.id)) return
    const exhausted = classifyTurnError(s.agent, e.error) === 'exhausted' && s.limitHit !== null
    if (!exhausted && (!e.started || e.stopReason !== 'end_turn' || e.error || s.pausedUntil))
      return
    const input = this.input(s, exhausted ? 'exhausted' : 'turn-end')
    const eligible = {
      ...input,
      candidates: this.usable(s, input)
    }
    let decision = decideSwitch(eligible)
    if (decision.kind === 'none') decision = decideSwitch(input)
    if (!exhausted) void this.d.limits.refresh(input.currentId, { maxAgeMs: TURN_END_MAX_AGE_MS })
    if (decision.kind === 'switch') {
      if (RESUME_MODE[s.agent] === 'handoff' || this.heldBack(s, input, decision.toAccountId)) {
        if (!exhausted) this.offer(s, decision.toAccountId, usedPct(input))
      } else {
        this.startSwitch(s, decision.toAccountId, decision.thenContinue, input)
        return
      }
    } else if (decision.kind === 'offer') this.offer(s, decision.toAccountId, usedPct(input))
    if (exhausted)
      this.explain(
        s,
        noSwitchReason(input, (id) => this.heldBack(s, input, id))
      )
    if (exhausted && input.settings.autoSwitchSameVendor && RESUME_MODE[s.agent] === 'load') {
      const earliest = earliestReset(
        [input.currentId, ...eligible.candidates.filter((id) => !input.needsSignIn(id))],
        input.exhaustedUntil
      )
      if (earliest && s.pausedUntil && earliest.at < Date.parse(s.pausedUntil)) {
        this.d.store.update((draft) => {
          byId(draft.sessions, s.id, 'session').pausedUntil = new Date(earliest.at).toISOString()
        })
      }
    }
  }

  pendingOffers(): Record<string, SwitchOffer> {
    return Object.fromEntries(
      [...this.offered].flatMap(([id, { dismissed, ...offer }]) =>
        dismissed || this.d.needsSignIn(offer.toAccountId) ? [] : [[id, offer]]
      )
    )
  }

  dismissOffer(sessionId: string): void {
    const s = byId(this.d.store.get().sessions, sessionId, 'session')
    const offer = this.offered.get(sessionId)
    if (offer?.fromAccountId === s.accountId) offer.dismissed = true
    else this.offered.delete(sessionId)
  }

  resumeElsewhere(sessionId: string): boolean {
    const s = byId(this.d.store.get().sessions, sessionId, 'session')
    if (
      s.supersededBy ||
      this.d.sessions.quitSignal.aborted ||
      this.switching.has(s.id) ||
      RESUME_MODE[s.agent] !== 'load'
    )
      return false
    const input = this.input(s, 'exhausted')
    input.candidates = this.usable(s, input)
    const decision = decideSwitch(input)
    if (decision.kind !== 'switch') return false
    this.startSwitch(s, decision.toAccountId, true, input)
    return true
  }

  private failure(s: Session, id: string): SwitchFailure | undefined {
    return this.failed.get(s.id)?.get(id)
  }

  private heldBack(s: Session, input: SwitchInput, id: string): boolean {
    return recentlyFailed(input, id) || (this.failure(s, id)?.count ?? 0) >= MAX_SWITCH_FAILURES
  }

  private usable(s: Session, input: SwitchInput): string[] {
    return input.candidates.filter((id) => !input.overLimit(id) && !this.heldBack(s, input, id))
  }

  private input(s: Session, trigger: SwitchInput['trigger']): SwitchInput {
    return sessionSwitchInput(
      this.d.store.get(),
      this.d.limits,
      this.now,
      s,
      trigger,
      this.d.needsSignIn,
      (id) => this.failure(s, id)?.at ?? null
    )
  }

  private offer(s: Session, to: string, usedPct: number): void {
    const previous = this.offered.get(s.id)
    if (
      previous?.fromAccountId === s.accountId &&
      (previous.dismissed || previous.toAccountId === to)
    )
      return
    const offer = {
      fromAccountId: s.accountId,
      toAccountId: to,
      usedPct
    }
    this.offered.set(s.id, { ...offer, dismissed: false })
    this.d.emit({ type: 'switch-offer', sessionId: s.id, ...offer })
  }

  private explain(s: Session, reason: NoSwitchReason | null): void {
    if (reason === null || s.limitHit === null) return
    if (this.explained.get(s.id) === s.limitHit.at) return
    this.explained.set(s.id, s.limitHit.at)
    this.d.sessions.notice(
      s.id,
      t(`switching.notSwitched.${reason}`, { agent: t(`vendor.${s.agent}`) })
    )
  }

  private startSwitch(s: Session, to: string, thenContinue: boolean, input: SwitchInput): void {
    const state = this.d.store.get()
    const task = byId(state.tasks, s.taskId, 'task')
    const project = byId(state.projects, task.projectId, 'project')
    const { label } = accountLimits(state, this.d.limits, this.now, project.spaceId)
    const notice = thenContinue
      ? t('switching.exhausted', { to: label(to), from: label(input.currentId) })
      : t('switching.threshold', {
          to: label(to),
          from: label(input.currentId),
          percent: usedPct(input)
        })
    this.switching.add(s.id)
    // Never awaited: it queues behind the calling turn-end or reset step, so awaiting deadlocks.
    void this.d.sessions
      .switchAccount(s.id, to, { thenContinue, from: s.accountId })
      .then(
        (result) => {
          if (this.d.sessions.quitSignal.aborted || result.mode === 'stale') return
          this.offered.delete(s.id)
          this.d.sessions.notice(s.id, notice)
        },
        () => {
          if (this.d.sessions.quitSignal.aborted) return
          const failed = this.failed.get(s.id) ?? new Map<string, SwitchFailure>()
          failed.set(to, { at: this.now(), count: (this.failure(s, to)?.count ?? 0) + 1 })
          this.failed.set(s.id, failed)
          const current = this.d.store.get().sessions.find(({ id }) => id === s.id)
          if (current) this.explain(current, 'failedRecently')
        }
      )
      .finally(() => {
        this.switching.delete(s.id)
      })
  }
}
