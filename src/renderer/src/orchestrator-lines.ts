import { shortCommit } from '../../shared/commit'
import { eventOutcome } from '../../shared/orchestrator/archive'
import { runLabel } from '../../shared/orchestrator/builders'
import { MAX_FAILED_ROUNDS } from '../../shared/orchestrator/checking'
import { finishedAt, landedAt, whereWords } from '../../shared/orchestrator/landing'
import type { OrchestratorEvent, OrchestratorState } from '../../shared/orchestrator/state'
import type { ChatLine, UndoMergeRef } from './chat-lines'
import { messageTimeLabel } from './format'
import { goalTitle } from '../../shared/orchestrator/goal-identity'
import { afterTestEvent, testLineText, type TestRounds } from './orchestrator-test-lines'
import { goalDoneText, sinceText, titleList } from './orchestrator-story'
import { FORGOTTEN_AFTER_DAYS } from '../../shared/orchestrator/put-aside'
import { listNames, plural, t } from './strings/t'

interface Titles {
  task: (taskId: string) => string
  goal: (goalId: string) => string
  stop: (stopId: string) => string
  question: (questionId: string) => string
  // Where a merged task's work went, as words.
  where: (taskId: string) => string
  // The tasks sent in a pull request.
  sent: (number: number) => string[]
}

function textsOf(event: OrchestratorEvent, title: Titles, now: Date): string[] {
  switch (event.type) {
    case 'goal-added': {
      const { source, text } = event.goal
      if (source.kind === 'ticket')
        return [
          t('orchestrator.line.pickedUp', { id: source.ticket.id, title: source.ticket.title })
        ]
      const head = text.split('\n', 1)[0]
      if (source.kind === 'backlog') return [t('orchestrator.line.fromBacklog', { title: head })]
      if (source.kind === 'session')
        return [t('orchestrator.line.fromSession', { session: source.sessionTitle, title: head })]
      if (source.kind === 'full-run') return [t('orchestrator.line.fullRunFix')]
      if (source.kind === 'steady-test')
        return [t('orchestrator.line.steadyTest', { test: source.test })]
      return []
    }
    case 'backlog-retired':
      return [
        ...(event.modeSwitched ? [t('orchestrator.line.backlogSwitched')] : []),
        ...(event.items.length > 0
          ? [
              plural('orchestrator.line.backlogLeft', event.items.length, {
                items: event.items
                  .map(({ title, details }) => (details ? `${title}\n${details}` : title))
                  .join('\n\n')
              })
            ]
          : [])
      ]
    case 'plan-proposed':
      return [
        plural('orchestrator.line.planProposed', event.tasks.length, {
          goal: title.goal(event.goalId)
        })
      ]
    case 'plan-failed':
      return [t('orchestrator.line.planFailed', { goal: title.goal(event.goalId) })]
    case 'plan-checking':
      return [t('orchestrator.line.planChecking', { goal: title.goal(event.goalId) })]
    case 'plan-check-failed':
      return [t('orchestrator.line.planCheckFailed', { goal: title.goal(event.goalId) })]
    case 'plan-held':
      return [t(`orchestrator.line.planHeld.${event.why}`, { goal: title.goal(event.goalId) })]
    case 'stop-raised':
      return [
        t('orchestrator.line.stopped', {
          title: title.task(event.stop.taskId),
          text: event.stop.text
        })
      ]
    case 'stop-resolved':
      return [
        t(`orchestrator.line.${event.approved ? 'stopApproved' : 'stopKept'}`, {
          title: title.stop(event.stopId)
        })
      ]
    case 'question-asked':
      return [
        t('orchestrator.line.asked', {
          title: title.task(event.question.taskId),
          text: event.question.text
        })
      ]
    case 'question-answered':
      return [
        t(`orchestrator.line.${event.by === 'timeout' ? 'decided' : 'answered'}`, {
          title: title.question(event.questionId),
          answer: event.answer
        })
      ]
    case 'tasks-planned':
      return event.tasks.map((task) => t('orchestrator.line.planned', { title: task.title }))
    case 'task-started':
      return [t('orchestrator.line.started', { title: title.task(event.taskId) })]
    case 'task-step-reached':
      if (event.step === 'merged') {
        const record = event.merge ?? event.pull
        const by = record?.by === 'author' ? 'accepted' : 'mergedOnItsOwn'
        const said = record ? (`${by}${event.pull ? 'Pull' : ''}` as const) : 'merged'
        return [
          t(`orchestrator.line.${said}`, {
            title: title.task(event.taskId),
            where: whereWords(finishedAt(event)),
            ...(event.pull ? { number: event.pull.number } : {})
          })
        ]
      }
      return [t(`orchestrator.line.${event.step}`, { title: title.task(event.taskId) })]
    case 'task-merge-conflict':
      return [
        t('orchestrator.line.mergeConflict', {
          title: title.task(event.taskId),
          target: event.target
        })
      ]
    case 'task-updated-for-merge':
      return [
        t('orchestrator.line.updatedForMerge', {
          title: title.task(event.taskId),
          target: event.target
        })
      ]
    case 'merge-undone':
      return [
        t(`orchestrator.line.undone.${event.how}`, {
          title: title.task(event.taskId),
          target: event.target,
          branch: event.branch
        })
      ]
    case 'task-checking':
      return event.phase === 'checks'
        ? [t('orchestrator.line.checking', { title: title.task(event.taskId) })]
        : []
    case 'task-pull-opened':
      return [
        t('orchestrator.line.pullOpened', {
          title: title.task(event.taskId),
          number: event.pull.number
        })
      ]
    case 'task-pull-pushed':
      return [t('orchestrator.line.pullPushed', { title: title.task(event.taskId) })]
    case 'task-pull-failed':
      return [
        t('orchestrator.line.pullFailed', {
          title: title.task(event.taskId),
          problems: listNames(event.fixes.map((fix) => t(`orchestrator.line.pullProblem.${fix}`)))
        })
      ]
    case 'task-pull-stopped':
      return [
        t(`orchestrator.line.pullStopped.${event.reason}`, {
          title: title.task(event.taskId),
          number: event.number,
          detail: event.detail ?? ''
        })
      ]
    case 'group-checks-passed':
      return [t('orchestrator.line.sentPassed', { number: event.number })]
    case 'group-failed': {
      const problems = listNames(
        event.fixes.map((fix) => t(`orchestrator.line.pullProblem.${fix}`))
      )
      return [
        event.forTask === null
          ? t('orchestrator.line.sentUnclear', { number: event.number, problems })
          : t('orchestrator.line.sentFailed', {
              number: event.number,
              problems,
              title: title.task(event.forTask)
            })
      ]
    }
    case 'group-pushed':
      return [t('orchestrator.line.sentPushed', { number: event.number })]
    case 'group-stopped':
      return [
        t(`orchestrator.line.sentStopped.${event.reason}`, {
          number: event.number,
          detail: event.detail ?? '',
          rounds: MAX_FAILED_ROUNDS
        })
      ]
    case 'group-merged': {
      const taskIds = title.sent(event.number)
      const titles = listNames(taskIds.map(title.task))
      return [
        event.inProject
          ? plural('orchestrator.line.sentMerged', taskIds.length, {
              number: event.number,
              titles,
              where: whereWords('pull')
            })
          : t('orchestrator.line.sentMergedBehind', { number: event.number, titles })
      ]
    }
    case 'task-retried':
      return [t('orchestrator.line.retried', { title: title.task(event.taskId) })]
    case 'task-auto-retried':
      return [
        t(`orchestrator.line.autoRetried.${event.cause}`, { title: title.task(event.taskId) })
      ]
    case 'task-updated-from-main':
      return [
        t(`orchestrator.line.${event.conflict ? 'updatedConflict' : 'updated'}`, {
          title: title.task(event.taskId),
          dependency: title.task(event.dependencyId),
          where: title.where(event.dependencyId)
        })
      ]
    case 'task-stuck':
      return [
        event.reason
          ? t('orchestrator.line.stuckBecause', {
              title: title.task(event.taskId),
              reason: event.reason
            })
          : t('orchestrator.line.stuck', { title: title.task(event.taskId) })
      ]
    case 'task-resumed':
      return [t('orchestrator.line.resumed', { title: title.task(event.taskId) })]
    case 'task-waits-connection':
      return [t('orchestrator.line.waitsConnection', { title: title.task(event.taskId) })]
    case 'task-waits':
      return [
        t('orchestrator.line.waits', {
          title: title.task(event.taskId),
          time: messageTimeLabel(event.until, now)
        })
      ]
    case 'task-builder-switched':
      return [
        event.runsE2e
          ? t('orchestrator.line.builderRunsE2e', {
              builder: runLabel(event.to),
              title: title.task(event.taskId)
            })
          : t('orchestrator.line.builderSwitched', {
              agent: t(`vendor.${event.from.agent}`),
              builder: runLabel(event.to),
              title: title.task(event.taskId)
            })
      ]
    case 'task-found-merged':
      return [t('orchestrator.restart.merged', { title: title.task(event.taskId) })]
    case 'task-found-lost':
      return [t(`orchestrator.restart.${event.missing}Lost`, { title: title.task(event.taskId) })]
    case 'task-found-builder-stopped':
      return [t('orchestrator.restart.builderStopped', { title: title.task(event.taskId) })]
    case 'task-found-tests-stopped':
      return [t('orchestrator.restart.testsStopped', { title: title.task(event.taskId) })]
    case 'task-found-checks-stopped':
      return [t('orchestrator.restart.checksStopped', { title: title.task(event.taskId) })]
    case 'task-stall-moved':
      return [
        t('orchestrator.line.stallMoved', {
          title: title.task(event.taskId),
          minutes: event.minutes,
          action: t(`orchestrator.stall.moved.${event.action}`)
        })
      ]
    case 'task-put-aside':
      return [
        event.reason
          ? t('orchestrator.line.putAsideStalled', {
              title: title.task(event.taskId),
              reason: t(`orchestrator.stall.reason.${event.reason}`)
            })
          : t('orchestrator.line.putAside', { title: title.task(event.taskId) })
      ]
    case 'queue-stopped':
      return [
        plural('orchestrator.line.queueStopped', event.waiting.length, {
          titles: listNames(event.stalled)
        })
      ]
    case 'goal-dropped':
      return [
        t(`orchestrator.line.goalDropped.${event.reason}`, {
          goal: title.goal(event.goalId),
          detail: event.detail
        })
      ]
    case 'goal-replanned':
      return [t('orchestrator.line.goalReplanned', { goal: title.goal(event.goalId) })]
    case 'goal-deleted':
      return [t('orchestrator.line.goalDeleted', { goal: event.title })]
    case 'goal-finished':
      return [goalDoneText(title.goal(event.goalId), event.summary)]
    case 'leftovers-removed':
      return [
        plural(`orchestrator.line.leftoversRemoved.${event.reason}`, event.tasks.length, {
          titles: titleList(event.tasks.map(({ title }) => title))
        })
      ]
    case 'aside-kept':
      return [t('orchestrator.line.asideKept', { days: FORGOTTEN_AFTER_DAYS })]
    case 'since-summarised':
      return [sinceText(event.kind, event.summary)]
    case 'repo-initialized':
      return [t('orchestrator.repoInitialized')]
    case 'update-prepared':
      return [t('orchestrator.line.update.prepared', { commit: shortCommit(event.commit) })]
    case 'update-no-green-run':
      return [t('orchestrator.line.update.noGreenRun')]
    case 'update-not-prepared':
      return [
        t(`orchestrator.line.update.notPrepared.${event.reason}`, {
          commit: shortCommit(event.commit)
        }),
        ...(event.detail ? [event.detail] : [])
      ]
    case 'update-installed':
      return [t('orchestrator.line.update.installed', { commit: shortCommit(event.commit) })]
    case 'update-rolled-back': {
      const commit = shortCommit(event.commit)
      return event.reason
        ? [t('orchestrator.line.update.rolledBack', { commit }), event.reason]
        : [t('orchestrator.line.update.wentBack', { commit })]
    }
    case 'update-stuck':
      return [
        t('orchestrator.line.update.stuck', { commit: shortCommit(event.commit) }),
        event.reason
      ]
    default:
      return []
  }
}

// What the engine did, as lines for the orchestrator's conversation: goals picked up, tasks
// planned, built, checked and finished, and what it corrected after a restart. The line of a merge
// still in main offers to undo it. Archived events, read for a past day the author opened, come
// before the log's and tell their story the same way.
export function eventLines(
  state: OrchestratorState,
  now: Date,
  archived: readonly OrchestratorEvent[] = []
): ChatLine[] {
  // Events read from the archive may still be in the state's log a moment longer.
  const inLog = new Set(state.log.map(keyOf))
  const log = [...archived.filter((event) => !inLog.has(keyOf(event))), ...state.log]
  const inMain = new Set(state.tasks.flatMap(({ merge }) => (merge ? [merge.commit] : [])))
  const undoOf = (event: OrchestratorEvent): UndoMergeRef | undefined =>
    event.type === 'task-step-reached' && event.merge && inMain.has(event.merge.commit)
      ? { projectId: state.projectId, taskId: event.taskId }
      : undefined
  const tasks = new Map(state.tasks.map((task) => [task.id, task]))
  const known = namesInLog(log)
  for (const goal of state.goals) known.goals.set(goal.id, goalTitle(goal))
  for (const task of state.tasks) known.tasks.set(task.id, task.title)
  for (const { id, taskId } of state.stops) known.stops.set(id, taskId)
  for (const { id, taskId } of state.questions) known.questions.set(id, taskId)
  const taskTitle = (taskId: string): string =>
    known.tasks.get(taskId) ?? t('orchestrator.line.unknownTask')
  const title: Titles = {
    task: taskTitle,
    goal: (goalId) => known.goals.get(goalId) ?? t('orchestrator.line.unknownGoal'),
    stop: (stopId) => taskTitle(known.stops.get(stopId) ?? ''),
    question: (questionId) => taskTitle(known.questions.get(questionId) ?? ''),
    where: (taskId) => whereWords(landedAt(tasks.get(taskId) ?? {})),
    sent: (number) => state.sent.find((group) => group.number === number)?.taskIds ?? []
  }
  const lines: ChatLine[] = []
  // Each task's tests, as the line that tells them and the state it tells.
  const tests = new Map<string, { index: number; rounds: TestRounds }>()
  // Lines of tests that never ran to an end.
  const left = new Set<number>()
  for (const event of log) {
    const undoMerge = undoOf(event)
    const outcome = eventOutcome(event)
    const sessionId =
      event.type === 'goal-added' && event.goal.source.kind === 'session'
        ? event.goal.source.sessionId
        : undefined
    textsOf(event, title, now).forEach((text, part) =>
      lines.push({
        id: [event.at, event.type, subjectOf(event), part].join(':'),
        at: event.at,
        text,
        ...(undoMerge ? { undoMerge } : {}),
        ...(outcome ? { outcome } : {}),
        ...(sessionId ? { sessionId } : {})
      })
    )
    if (!('taskId' in event)) continue
    const known = tests.get(event.taskId)
    const rounds = afterTestEvent(known?.rounds ?? null, event)
    if (rounds === 'none') {
      tests.delete(event.taskId)
      if (known) left.add(known.index)
    } else if (!rounds) {
      tests.delete(event.taskId)
    } else if (!known || (known.rounds.phase === 'passed' && rounds.phase !== 'passed')) {
      tests.set(event.taskId, { index: lines.length, rounds })
      lines.push({
        id: [event.at, 'tests', event.taskId].join(':'),
        at: event.at,
        text: testLineText(title.task(event.taskId), rounds)
      })
    } else if (rounds !== known.rounds) {
      tests.set(event.taskId, { index: known.index, rounds })
      lines[known.index] = {
        ...lines[known.index],
        text: testLineText(title.task(event.taskId), rounds)
      }
    }
  }
  return lines.filter((_, index) => !left.has(index))
}

// Names that events carry themselves, for the tasks and goals a day's events mention after their
// own entries left the state.
// An event's identity whatever the order of its fields: events read from the archive come back in
// the schema's order, the log's in the order they were built.
function keyOf(event: OrchestratorEvent): string {
  return JSON.stringify(event, (_, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value
  )
}

type Names = Record<'tasks' | 'goals' | 'stops' | 'questions', Map<string, string>>

function namesInLog(log: readonly OrchestratorEvent[]): Names {
  const names: Names = {
    tasks: new Map<string, string>(),
    goals: new Map<string, string>(),
    stops: new Map<string, string>(),
    questions: new Map<string, string>()
  }
  for (const event of log) {
    if (event.type === 'goal-added') names.goals.set(event.goal.id, goalTitle(event.goal))
    else if (event.type === 'plan-proposed' || event.type === 'tasks-planned')
      for (const task of event.tasks) names.tasks.set(task.id, task.title)
    else if (event.type === 'stop-raised') names.stops.set(event.stop.id, event.stop.taskId)
    else if (event.type === 'question-asked')
      names.questions.set(event.question.id, event.question.taskId)
  }
  return names
}

// The log keeps a bounded tail, so a line is known by its event, not by its place in the log.
function subjectOf(event: OrchestratorEvent): string {
  if ('taskId' in event) {
    if ('step' in event) return `${event.taskId}:${event.step}`
    return 'phase' in event ? `${event.taskId}:${event.phase}` : event.taskId
  }
  if (event.type === 'goal-added') return event.goal.id
  if (event.type === 'question-asked') return event.question.id
  if (event.type === 'group-sent') return String(event.group.number)
  if ('number' in event) return String(event.number)
  if ('questionId' in event) return event.questionId
  if ('goalId' in event) return event.goalId
  return ''
}
