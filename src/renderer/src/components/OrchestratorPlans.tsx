import { Check, ChevronDown, X } from 'lucide-react'
import { useState } from 'react'
import {
  levelFor,
  levelRanges,
  runLabel,
  runOf,
  runWithFreeAccount,
  sameRun,
  sizeOf,
  type Run,
  type WhoBuilds
} from '../../../shared/orchestrator/builders'
import { approvedTasks, type PlanEdit } from '../../../shared/orchestrator/plan'
import type {
  OrchestratorGoal,
  OrchestratorState,
  ProposedTask
} from '../../../shared/orchestrator/state'
import { listsAccount } from '../../../shared/start-accounts'
import type { AgentKind, AppState } from '../../../shared/types'
import { errorMessage } from '../format'
import { usePopover } from '../hooks'
import { PLAN_WORDS } from '../orchestrator-rows'
import { goalTitle } from '../../../shared/orchestrator/goal-identity'
import { run } from '../store'
import { listNames, plural, t } from '../strings/t'
import { AgentLogo } from './AgentLogo'
import { StatusGlyph } from './StatusGlyph'

// A goal still on its way to tasks: being planned, failed to plan, being checked, or waiting for
// Approve.
export function GoalPlan({
  state,
  projectId,
  orchestrator,
  goal,
  onTalk
}: {
  state: AppState
  projectId: string
  orchestrator: OrchestratorState
  goal: OrchestratorGoal
  onTalk: () => void
}): React.JSX.Element | null {
  const { plan } = goal
  switch (plan.state) {
    case 'planned':
      return null
    case 'proposed':
      return (
        <PlanCard
          projectId={projectId}
          goal={goal}
          tasks={plan.tasks}
          rule={orchestrator.settings.whoBuilds}
          hasAccount={(agent) => listsAccount(state, projectId, agent)}
          onTalk={onTalk}
        />
      )
    case 'checking':
      return <PlanCheckCard projectId={projectId} goal={goal} />
    case 'planning': {
      const [word, glyph] = PLAN_WORDS.planning
      return (
        <p className="flex h-8 min-w-0 items-center gap-2 text-xs text-muted">
          <StatusGlyph state={glyph} />
          {t(`orchestrator.word.${word}`)}
        </p>
      )
    }
    case 'failed':
      return (
        <div className="flex min-h-8 min-w-0 flex-wrap items-center gap-2 py-1 text-xs">
          <StatusGlyph state={PLAN_WORDS.failed[1]} />
          <span className="min-w-0 flex-1 text-st-error">
            {t(`orchestrator.plan.failed.${plan.reason}`)}
          </span>
          <button
            type="button"
            className="btn shrink-0"
            onClick={() => run(window.moly.planOrchestratorGoalAgain(projectId, goal.id))}
          >
            {t('orchestrator.plan.again')}
          </button>
        </div>
      )
  }
}

// On full autopilot the plan starts once its check passes; the author may hold it to look first.
function PlanCheckCard({
  projectId,
  goal
}: {
  projectId: string
  goal: OrchestratorGoal
}): React.JSX.Element {
  const [holding, setHolding] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const hold = (): void => {
    setHolding(true)
    setRefusal(null)
    window.moly
      .holdOrchestratorPlan(projectId, goal.id)
      .catch((failure: unknown) => setRefusal(errorMessage(failure)))
      .finally(() => setHolding(false))
  }
  return (
    <article
      aria-label={t('orchestrator.plan.label', { goal: goalTitle(goal) })}
      className="grid w-full gap-2 rounded-md border border-line-strong px-3 py-3"
    >
      <div className="flex min-w-0 items-center gap-2 text-[13px]">
        <StatusGlyph state={PLAN_WORDS.checking[1]} />
        <b className="font-medium">{t('orchestrator.plan.checking.title')}</b>
      </div>
      <p className="text-xs leading-[18px] text-fg-2">{t('orchestrator.plan.checking.starts')}</p>
      <p className="text-xs leading-[18px] text-muted">{t('orchestrator.plan.checking.why')}</p>
      {refusal && (
        <p role="alert" className="text-xs text-st-error">
          {refusal}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" disabled={holding} onClick={hold}>
          {holding ? t('orchestrator.plan.checking.holding') : t('orchestrator.plan.checking.hold')}
        </button>
      </div>
    </article>
  )
}

function PlanCard({
  projectId,
  goal,
  tasks,
  rule,
  hasAccount,
  onTalk
}: {
  projectId: string
  goal: OrchestratorGoal
  tasks: ProposedTask[]
  rule: WhoBuilds
  hasAccount: (agent: AgentKind) => boolean
  onTalk: () => void
}): React.JSX.Element {
  const [approving, setApproving] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const title = goalTitle(goal)
  const kept = new Map(approvedTasks(tasks).map((task) => [task.id, task.dependsOn]))
  const titleOf = new Map(tasks.map((task) => [task.id, task.title]))
  const edit = (change: PlanEdit): void => run(window.moly.editOrchestratorPlan(projectId, change))
  const approve = (): void => {
    setApproving(true)
    setRefusal(null)
    window.moly
      .approveOrchestratorPlan(projectId, goal.id)
      .catch((failure: unknown) => setRefusal(errorMessage(failure)))
      .finally(() => setApproving(false))
  }
  return (
    <article
      aria-label={t('orchestrator.plan.label', { goal: title })}
      className="grid w-full gap-2 rounded-md border border-line-strong px-3 py-3"
    >
      <div className="flex min-w-0 items-center gap-2 text-[13px]">
        <StatusGlyph state={PLAN_WORDS.proposed[1]} />
        <b className="font-medium">{plural('orchestrator.plan.ready', kept.size)}</b>
      </div>
      <ol aria-label={t('orchestrator.plan.label', { goal: title })} className="grid">
        {tasks.map((task, index) => (
          <PlanRow
            key={task.id}
            index={index}
            task={task}
            after={(kept.get(task.id) ?? task.dependsOn).map((id) => titleOf.get(id) ?? id)}
            rule={rule}
            hasAccount={hasAccount}
            onEdit={(change) => edit({ goalId: goal.id, taskId: task.id, ...change })}
          />
        ))}
      </ol>
      {goal.plan.state === 'proposed' && goal.plan.held && (
        <p className="text-xs leading-[18px] text-st-wait">
          {t(`orchestrator.plan.held.${goal.plan.held}`)}
        </p>
      )}
      <p className="text-xs leading-[18px] text-fg-2">{t('orchestrator.plan.readyLine')}</p>
      <p className="text-xs leading-[18px] text-muted">{t('orchestrator.plan.why')}</p>
      {refusal && (
        <p role="alert" className="text-xs text-st-error">
          {refusal}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" disabled={approving} onClick={approve}>
          {approving ? t('orchestrator.plan.approving') : t('orchestrator.plan.approve')}
        </button>
        <button type="button" className="btn" onClick={onTalk}>
          {t('orchestrator.plan.change')}
        </button>
      </div>
    </article>
  )
}

function PlanRow({
  index,
  task,
  after,
  rule,
  hasAccount,
  onEdit
}: {
  index: number
  task: ProposedTask
  after: string[]
  rule: WhoBuilds
  hasAccount: (agent: AgentKind) => boolean
  onEdit: (change: { dropped: boolean } | { builder: Run }) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  // The rule explains the builder only while it is the one the rule gives.
  const ruled = levelFor(task.complexity, rule.levels)
  const range = sameRun(ruled, task.builder)
    ? levelRanges(rule.levels).find(({ level }) => level === ruled)
    : undefined
  return (
    <li aria-label={task.title} className={task.dropped ? 'opacity-50' : undefined}>
      <div className="flex min-w-0 items-start gap-2 py-1.5 text-[13px]">
        <span className="w-5 shrink-0 pt-px text-xs text-muted tabular-nums">{index + 1}</span>
        <div className="grid min-w-0 flex-1 gap-1">
          <button
            type="button"
            className="grid min-w-0 text-left"
            aria-expanded={open}
            aria-label={t('orchestrator.plan.details', { title: task.title })}
            onClick={() => setOpen(!open)}
          >
            <b className={`font-medium break-words ${task.dropped ? 'line-through' : ''}`}>
              {task.title}
            </b>
            <span className="text-xs break-words text-muted">{task.outcome}</span>
          </button>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <BuilderPick
              task={task}
              rule={rule}
              hasAccount={hasAccount}
              onPick={(builder) => onEdit({ builder })}
            />
            <span className="text-[11px]" title={t('orchestrator.plan.sizeTitle')}>
              <span className="font-mono tabular-nums">
                {t('orchestrator.plan.size', { complexity: task.complexity })}
              </span>
              {t('orchestrator.plan.sizeWord', {
                size: t(`orchestrator.plan.sizes.${sizeOf(task.complexity)}`)
              })}
            </span>
            <span className="min-w-0 break-words">
              {after.length
                ? t('orchestrator.plan.after', { titles: listNames(after) })
                : t('orchestrator.plan.startsFirst')}
            </span>
          </div>
        </div>
        <span className="flex w-11 shrink-0 justify-end">
          {task.dropped ? (
            <button
              type="button"
              className="btn btn-ghost px-1"
              aria-label={t('orchestrator.plan.undoLabel', { title: task.title })}
              onClick={() => onEdit({ dropped: false })}
            >
              {t('orchestrator.plan.undo')}
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn sm"
              aria-label={t('orchestrator.plan.dropLabel', { title: task.title })}
              title={t('orchestrator.plan.drop')}
              onClick={() => onEdit({ dropped: true })}
            >
              <X />
            </button>
          )}
        </span>
      </div>
      {open && (
        <div className="grid gap-2 pb-2 pl-7 text-xs leading-[18px] break-words">
          <div>
            <h4 className="mb-1 text-[11px] font-semibold text-muted">
              {t('orchestrator.plan.how')}
            </h4>
            <p className="text-fg-2">{task.approach}</p>
          </div>
          {task.risks.length > 0 && (
            <div>
              <h4 className="mb-1 text-[11px] font-semibold text-muted">
                {t('orchestrator.plan.watchOut')}
              </h4>
              <ul className="list-disc pl-4 text-fg-2">
                {task.risks.map((risk, index) => (
                  <li key={index}>{risk}</li>
                ))}
              </ul>
            </div>
          )}
          {range && (
            <p className="text-muted">
              {t('orchestrator.plan.complexityLine', {
                complexity: task.complexity,
                builder: runLabel(task.builder),
                from: range.from,
                to: range.to
              })}
            </p>
          )}
        </div>
      )}
    </li>
  )
}

function BuilderPick({
  task,
  rule,
  hasAccount,
  onPick
}: {
  task: ProposedTask
  rule: WhoBuilds
  hasAccount: (agent: AgentKind) => boolean
  onPick: (builder: Run) => void
}): React.JSX.Element {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const builds = runWithFreeAccount(task, rule, hasAccount)
  const levels = levelRanges(rule.levels).map(({ level, from, to }) => ({
    run: runOf(level),
    from,
    to
  }))
  // A task keeps its own run when the level it came from changed or went.
  const choices = levels.some(({ run }) => sameRun(run, task.builder))
    ? levels
    : [{ run: task.builder }, ...levels]
  return (
    <div ref={ref} className="relative -ml-1.5 shrink-0">
      <button
        type="button"
        className="btn btn-ghost max-w-full px-1.5 font-normal text-fg-2"
        aria-label={t('orchestrator.plan.changeAgent', { title: task.title })}
        aria-expanded={open}
        title={
          sameRun(builds, task.builder)
            ? undefined
            : t('orchestrator.plan.fallback', {
                wanted: runLabel(task.builder),
                builder: runLabel(builds)
              })
        }
        onClick={() => setOpen(!open)}
      >
        <AgentLogo agent={builds.agent} decorative />
        <span className="truncate">{runLabel(builds)}</span>
        <ChevronDown className="lucide size-3 shrink-0 text-faint" />
      </button>
      {open && (
        <div role="menu" className="pop top-full left-0 mt-1 w-52">
          {choices.map((choice, index) => {
            const { run } = choice
            const chosen = sameRun(run, task.builder)
            return (
              <button
                key={index}
                type="button"
                role="menuitemradio"
                aria-checked={chosen}
                className="menu-item"
                onClick={() => {
                  setOpen(false)
                  if (!chosen) onPick(run)
                }}
              >
                <AgentLogo agent={run.agent} decorative />
                <span className="grid">
                  <span>{runLabel(run)}</span>
                  <span className="text-[11px] text-muted">
                    {'from' in choice
                      ? t('orchestrator.plan.builds', { from: choice.from, to: choice.to })
                      : t('orchestrator.plan.buildsNone')}
                  </span>
                </span>
                {chosen && <Check className="lucide ml-auto size-3.5 text-muted" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
