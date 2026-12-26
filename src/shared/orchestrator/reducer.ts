import type { en } from '../../renderer/src/strings/en'
import { t } from '../../renderer/src/strings/t'
import { byId } from '../by-id'
import { foldIntoArchive } from './archive'
import { isGoalHeld } from './hold'
import { MAX_AUTO_TRIES } from './auto-retry'
import { newCheck, outOfRounds } from './checking'
import { linearTicketOf } from './linear-work'
import {
  joinsBatch,
  MERGE_BATCH_SIZE,
  settleMergeBatch,
  splitMergeBatch,
  type MergeBatch
} from './merge-batch'
import { outOfMergeTries } from './merge-queue'
import { readyToSend } from './sending'
import { sentGroupOf } from './sent-pulls'
import type { RanStage } from './test-progress'
import type {
  GoalPlan,
  OrchestratorEvent,
  OrchestratorGoal,
  OrchestratorState,
  OrchestratorTask,
  TaskStop,
  ProposedTask,
  CheckPhase,
  MergeFailure,
  TaskCheck,
  TaskPull,
  TaskStatus,
  TaskStep
} from './state'

// The file is rewritten on every event, so the log keeps a bounded tail; older events go to the archive.
const LOG_LIMIT = 1000
// Newest last; a changed command leaves its old step behind, which falls off here.
const TEST_HISTORY_LIMIT = 20

// Every change to an orchestrator goes through here; an event that names something the
// orchestrator does not have, reuses an id, or settles something already settled, is refused
// with a throw.
// For callers that do not keep the archive; one that saves the state uses reduceWithArchive.
export function reduceOrchestrator(
  state: OrchestratorState,
  event: OrchestratorEvent
): OrchestratorState {
  return reduceWithArchive(state, event).state
}

// Also the events that fell off the log's tail, already counted in the state's archive; the
// caller appends them to the archive file.
export function reduceWithArchive(
  state: OrchestratorState,
  event: OrchestratorEvent
): { state: OrchestratorState; dropped: OrchestratorEvent[] } {
  const draft = structuredClone(state)
  apply(draft, event)
  for (const target of draft.tasks) {
    if (target.status !== 'put-aside') {
      delete target.putAside
      delete target.putAsideAt
    }
    if (target.status !== 'stuck') {
      delete target.stuckReason
      delete target.stop
    }
    if (target.status === 'put-aside' || (target.step !== 'ready' && !target.check?.mergeRetest))
      delete target.acceptAskedAt
    if (target.status === 'put-aside') delete target.retestPassed
  }
  settleMergeBatch(draft)
  const log = [...draft.log, structuredClone(event)]
  const dropped = log.slice(0, -LOG_LIMIT)
  draft.log = log.slice(-LOG_LIMIT)
  if (dropped.length > 0) draft.archive = foldIntoArchive(draft.archive, dropped)
  return { state: draft, dropped }
}

function apply(draft: OrchestratorState, event: OrchestratorEvent): void {
  switch (event.type) {
    case 'session-opened':
      draft.sessionId = event.sessionId
      return
    case 'tasks-at-once-auto-announced':
      draft.tasksAtOnceMigrated = 'done'
      return
    case 'fast-mode-lapsed':
      draft.settings.fastMode = null
      draft.fastModeLapsed = event.until
      return
    case 'fast-mode-lapse-announced':
      delete draft.fastModeLapsed
      return
    case 'backlog-retired':
      return
    case 'goal-added':
      add(
        draft.goals,
        { ...event.goal, addedAt: event.at, plan: { state: 'planning', plannerSessionId: null } },
        'goal'
      )
      return
    case 'goal-urgency-set':
      byId(draft.goals, event.goalId, 'goal').urgent = event.urgent
      return
    case 'goal-moved': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (event.index >= draft.goals.length)
        throw new Error(t('errors.orchestrator.goalPlace', { count: draft.goals.length }))
      draft.goals = draft.goals.filter((other) => other !== goal)
      draft.goals.splice(event.index, 0, goal)
      return
    }
    case 'goal-held': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (goal.finishedAt)
        throw new Error(t('errors.orchestrator.alreadyFinished', { id: goal.id }))
      if (goal.dropped) throw new Error(t('errors.orchestrator.alreadyLeft', { id: goal.id }))
      if (goal.heldAt) throw new Error(t('errors.orchestrator.alreadyHeld', { id: goal.id }))
      goal.heldAt = event.at
      for (const target of startedTasks(draft, goal.id))
        if (target.step !== 'merged' && target.status !== 'stuck' && target.status !== 'put-aside')
          Object.assign(target, {
            status: 'put-aside',
            putAside: 'held',
            putAsideAt: event.at,
            waitsUntil: null
          })
      return
    }
    case 'goal-resumed': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (!goal.heldAt) throw new Error(t('errors.orchestrator.notHeld', { id: goal.id }))
      delete goal.heldAt
      return
    }
    case 'planner-started': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (goal.plan.state !== 'planning' && goal.plan.state !== 'failed')
        throw new Error(t('errors.orchestrator.notPlanning', { id: goal.id }))
      goal.plan = {
        state: 'planning',
        plannerSessionId: event.sessionId,
        ...(goal.plan.state === 'planning' && goal.plan.checkFailed ? { checkFailed: true } : {})
      }
      return
    }
    case 'plan-proposed': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      const { plannerSessionId } = planning(goal)
      goal.plan = {
        state: 'proposed',
        plannerSessionId,
        tasks: event.tasks.map((planned) => ({ ...planned, dropped: false }))
      }
      if (event.plainSummary) goal.plainSummary = event.plainSummary
      return
    }
    case 'plan-checking': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      const { plannerSessionId, checkFailed } = planning(goal)
      goal.plan = {
        state: 'checking',
        plannerSessionId,
        tasks: event.tasks,
        priorItem: event.priorItem,
        ...(checkFailed ? { checkFailed } : {})
      }
      if (event.plainSummary) goal.plainSummary = event.plainSummary
      return
    }
    case 'plan-check-failed': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      const { plannerSessionId } = checking(goal)
      goal.plan = { state: 'planning', plannerSessionId, checkFailed: true }
      return
    }
    case 'plan-held': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      const { plannerSessionId, tasks } = checking(goal)
      goal.plan = {
        state: 'proposed',
        plannerSessionId,
        tasks: tasks.map((planned) => ({ ...planned, dropped: false })),
        held: event.why
      }
      return
    }
    case 'plan-task-dropped':
      proposedTask(draft, event.goalId, event.taskId).dropped = event.dropped
      return
    case 'plan-task-builder-set':
      proposedTask(draft, event.goalId, event.taskId).builder = event.builder
      return
    case 'plan-changes-asked': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      goal.plan = { state: 'planning', plannerSessionId: proposed(goal).plannerSessionId }
      return
    }
    case 'plan-failed': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      planning(goal)
      goal.plan = { state: 'failed', reason: event.reason }
      return
    }
    case 'tasks-planned': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (goal.plan.state !== 'proposed' && goal.plan.state !== 'checking') planning(goal)
      goal.plan = { state: 'planned' }
      if (event.plainSummary) goal.plainSummary = event.plainSummary
      // A task may depend only on tasks before it, so a plan can never wait on itself.
      for (const planned of event.tasks) {
        for (const id of planned.dependsOn) task(draft, id)
        add(
          draft.tasks,
          {
            ...planned,
            goalId: event.goalId,
            molyTaskId: null,
            step: 'planning',
            status: 'queued',
            waitsUntil: null
          },
          'orchestratorTask'
        )
      }
      return
    }
    case 'task-started':
      Object.assign(moveTo(task(draft, event.taskId), 'building'), {
        molyTaskId: event.molyTaskId,
        status: 'running',
        waitsUntil: null,
        ...(event.handedOver ? { handedOver: true } : {}),
        ...(event.asBuilt ? { asBuilt: true } : {})
      })
      return
    case 'task-step-reached': {
      const target = task(draft, event.taskId)
      const retested = target.check?.mergeRetest !== undefined
      moveTo(target, event.step)
      if (event.step === 'checking') target.check = newCheck('tests')
      if (event.step === 'ready') target.readyAt ??= event.at
      if (event.step === 'ready' && retested) target.retestPassed = true
      if (event.step === 'ready' && event.untested) target.untested = true
      if (event.step === 'ready' && event.tryAt) target.tryAt = event.tryAt
      if (event.step === 'merged' && event.checkRemarksFixed !== undefined)
        target.checkRemarksFixed = event.checkRemarksFixed
      if (event.step === 'merged' && event.cost) target.cost = event.cost
      if (event.step === 'merged' && event.merge) target.merge = event.merge
      if (event.step === 'merged' && event.pull) target.pull = event.pull
      if (event.step === 'merged') target.mergedAt = event.at
      if (event.step === 'merged' && event.noChange) target.noChange = true
      else if (event.step === 'merged') {
        countMerge(draft, target.id)
        for (const other of draft.tasks) delete other.retestPassed
      }
      release(draft, event.taskId)
      return
    }
    case 'task-no-change-found': {
      const target = task(draft, event.taskId)
      if (target.step !== 'ready')
        throw new Error(t('errors.orchestrator.noChangeNotReady', { title: target.title }))
      target.noChangeFound = { reason: event.reason, at: event.at }
      return
    }
    case 'task-accept-asked': {
      const target = task(draft, event.taskId)
      if (target.step !== 'ready') throw new Error(t('orchestrator.acceptRefused.notReady'))
      target.acceptAskedAt = event.at
      return
    }
    case 'task-accept-dropped':
      delete task(draft, event.taskId).acceptAskedAt
      return
    case 'task-checking': {
      const target = task(draft, event.taskId)
      if (target.step === 'checking' && target.check) moveOn(target.check, event.phase)
      else moveTo(target, 'checking').check = newCheck(event.phase)
      if (event.phase === 'tests') delete target.tests
      release(draft, event.taskId)
      return
    }
    case 'task-checks-covered':
      checkOf(task(draft, event.taskId)).covered = event.commit
      return
    case 'task-room-wait': {
      const check = checkOf(task(draft, event.taskId))
      if (event.hold) check.waitsForRoom = event.hold
      else delete check.waitsForRoom
      return
    }
    case 'task-checks-reopened': {
      const check = checkOf(task(draft, event.taskId))
      Object.assign(check, { phase: 'checks', rechecked: true })
      release(draft, event.taskId)
      return
    }
    case 'task-tests-ran':
      task(draft, event.taskId).tests = event.ran
      return
    case 'task-set-up':
      if (event.lockfileHash === undefined) delete task(draft, event.taskId).setUpFrom
      else task(draft, event.taskId).setUpFrom = event.lockfileHash
      return
    case 'task-round-failed': {
      const target = task(draft, event.taskId)
      const retest = checkOf(target).mergeRetest
      failRound(target, 'tests', event.at)
      if (retest) failMerge(target, retest.target, 'tests', event.at)
      const check = checkOf(target)
      if (event.failure) check.failure = structuredClone(event.failure)
      else delete check.failure
      return
    }
    case 'task-pull-opened': {
      const target = moveTo(task(draft, event.taskId), 'checking')
      Object.assign(target, { check: newCheck('pull'), pull: event.pull })
      release(draft, event.taskId)
      return
    }
    case 'task-pull-pushed': {
      const target = task(draft, event.taskId)
      Object.assign(pullOf(target), { head: event.head, pushedAt: event.at })
      moveOn(checkOf(target), 'pull')
      release(draft, event.taskId)
      return
    }
    case 'task-pull-failed': {
      const target = task(draft, event.taskId)
      pullOf(target).remarks = event.remarks
      failRound(target, 'pull', event.at)
      return
    }
    case 'task-pull-remarks-resolved':
      pullOf(task(draft, event.taskId)).remarks = event.remarks
      return
    case 'task-pull-stopped': {
      const target = task(draft, event.taskId)
      pullOf(target).stop = {
        reason: event.reason,
        ...(event.detail === undefined ? {} : { detail: event.detail })
      }
      stick(target, { kind: event.reason === 'review' ? 'needs-author' : 'other', at: event.at })
      return
    }
    case 'group-sent': {
      const ready = readyToSend(draft)
      for (const id of event.group.taskIds)
        if (!ready.some((target) => target.id === id))
          throw new Error(t('orchestrator.send.refused.notReady', { id }))
      draft.sent.push(structuredClone(event.group))
      return
    }
    case 'group-remarks-resolved':
      sentGroupOf(draft, event.number).remarks = event.remarks
      return
    case 'group-checks-passed':
      sentGroupOf(draft, event.number).passed = true
      return
    case 'group-failed': {
      const group = sentGroupOf(draft, event.number)
      group.remarks = event.remarks
      if (event.forTask === null) group.stop = { reason: 'unclear' }
      else group.failedRounds += 1
      return
    }
    case 'group-fix-started': {
      const group = sentGroupOf(draft, event.number)
      if (!group.taskIds.includes(event.forTask))
        throw new Error(
          t('errors.orchestrator.notSent', { id: event.forTask, number: group.number })
        )
      group.fix = { taskId: event.forTask, molyTaskId: event.molyTaskId, from: event.from }
      delete group.stop
      return
    }
    case 'group-pushed': {
      const group = sentGroupOf(draft, event.number)
      Object.assign(group, { head: event.head, pushedAt: event.at })
      delete group.passed
      delete group.fix
      delete group.stop
      return
    }
    case 'group-stopped': {
      const group = sentGroupOf(draft, event.number)
      // Closed on GitHub, its tasks wait to be sent again.
      if (event.reason === 'closed') {
        draft.sent = draft.sent.filter((sent) => sent !== group)
        return
      }
      group.stop = {
        reason: event.reason,
        ...(event.detail === undefined ? {} : { detail: event.detail })
      }
      delete group.fix
      return
    }
    case 'group-merged': {
      const group = sentGroupOf(draft, event.number)
      group.merged = true
      delete group.fix
      delete group.stop
      for (const id of group.taskIds) task(draft, id).onGithub = true
      return
    }
    case 'ready-rebuilt':
      for (const { taskId, before, commit } of event.merges) {
        const { merge, title } = task(draft, taskId)
        if (!merge) throw new Error(t('errors.orchestrator.notReadyToSend', { title }))
        Object.assign(merge, { before, commit })
      }
      return
    case 'task-retried': {
      const target = notHeld(draft, event.taskId)
      if (target.status !== 'stuck' && target.status !== 'waits-connection')
        throw new Error(t('errors.orchestrator.notStuck', { title: target.title }))
      carryOn(draft, target)
      if (event.byAuthor) {
        delete target.autoTries
        delete target.lastAutoTry
      }
      return
    }
    case 'task-stop-noted': {
      const target = task(draft, event.taskId)
      if (target.status !== 'stuck' || !target.stop)
        throw new Error(t('errors.orchestrator.noStopToNote', { title: target.title }))
      target.stop.main = event.main
      return
    }
    case 'task-auto-retried': {
      const target = notHeld(draft, event.taskId)
      const tries = target.autoTries ?? 0
      if (target.status !== 'stuck')
        throw new Error(t('errors.orchestrator.notStuck', { title: target.title }))
      if (tries >= MAX_AUTO_TRIES)
        throw new Error(t('errors.orchestrator.autoTriesUsed', { title: target.title }))
      if (event.fromMain === 'conflict' && !target.check)
        throw new Error(t('errors.orchestrator.noCheckForConflict', { title: target.title }))
      carryOn(draft, target)
      if (event.fromMain === 'conflict' && target.check) {
        moveOn(target.check, 'fixing')
        delete target.check.failure
        if (event.resolving) target.check.resolving = event.resolving
      }
      target.autoTries = tries + 1
      target.lastAutoTry = { cause: event.cause, at: event.at }
      return
    }
    case 'task-updated-from-main': {
      task(draft, event.dependencyId)
      const check = newCheck(event.conflict ? 'fixing' : 'tests')
      if (event.resolving) check.resolving = event.resolving
      moveTo(task(draft, event.taskId), 'checking').check = check
      release(draft, event.taskId)
      return
    }
    case 'task-merge-conflict': {
      const target = task(draft, event.taskId)
      // Out of tries it waits for the author where it is, so Try once more merges it again.
      if (failMerge(target, event.target, 'conflict', event.at)) return
      const { readyAt } = target
      const check = newCheck('fixing')
      if (event.commit) check.resolving = { target: event.target, commit: event.commit }
      moveTo(target, 'checking').check = check
      if (readyAt) target.readyAt = readyAt
      release(draft, event.taskId)
      return
    }
    case 'task-updated-for-merge': {
      const target = task(draft, event.taskId)
      const { readyAt } = target
      moveTo(target, 'checking').check = {
        ...newCheck('tests'),
        mergeRetest: { target: event.target }
      }
      if (readyAt) target.readyAt = readyAt
      release(draft, event.taskId)
      return
    }
    case 'merge-batch-started': {
      if (draft.mergeBatch) throw new Error(t('errors.orchestrator.mergeBatch.running'))
      const members = event.taskIds.map((id) => task(draft, id))
      if (
        members.length === 0 ||
        members.length > MERGE_BATCH_SIZE ||
        new Set(event.taskIds).size !== members.length ||
        !members.every(joinsBatch)
      )
        throw new Error(t('errors.orchestrator.mergeBatch.members'))
      draft.mergeBatch = {
        taskIds: [...event.taskIds],
        target: event.target,
        base: event.base,
        pending: []
      }
      return
    }
    case 'merge-batch-split': {
      const split = splitMergeBatch(mergeBatchOf(draft))
      if (!split) throw new Error(t('errors.orchestrator.mergeBatch.tooSmall'))
      draft.mergeBatch = split
      return
    }
    case 'merge-batch-landed': {
      const batch = mergeBatchOf(draft)
      if (!batch.taskIds.every((id) => task(draft, id).step === 'merged'))
        throw new Error(t('errors.orchestrator.mergeBatch.notLanded'))
      const [next, ...pending] = batch.pending
      if (next) draft.mergeBatch = { ...batch, taskIds: next, base: event.base, pending }
      else delete draft.mergeBatch
      return
    }
    case 'merge-batch-dropped':
      mergeBatchOf(draft)
      delete draft.mergeBatch
      return
    case 'merge-undone': {
      const target = task(draft, event.taskId)
      if (target.step !== 'merged' || !target.merge)
        throw new Error(t('errors.orchestrator.notMerged', { title: target.title }))
      Object.assign(moveTo(target, 'planning'), {
        molyTaskId: null,
        status: 'put-aside',
        putAside: 'merge-undone',
        putAsideAt: event.at,
        waitsUntil: null
      })
      uncountMerge(draft, target.id)
      return
    }
    case 'task-waits':
      Object.assign(task(draft, event.taskId), { status: 'waits-until', waitsUntil: event.until })
      return
    case 'task-waits-connection':
      Object.assign(task(draft, event.taskId), { status: 'waits-connection', waitsUntil: null })
      return
    case 'task-resumed':
      settle(draft, notHeld(draft, event.taskId))
      return
    case 'task-builder-switched': {
      const target = task(draft, event.taskId)
      target.builder = event.to
      if (target.status === 'waits-until') settle(draft, target)
      return
    }
    case 'task-stuck': {
      const target = task(draft, event.taskId)
      stick(target, { kind: event.kind, at: event.at })
      if (event.reason) target.stuckReason = event.reason
      return
    }
    case 'task-found-lost':
      stick(task(draft, event.taskId), { kind: 'other', at: event.at })
      return
    case 'task-put-aside':
      Object.assign(keptHeld(draft, event.taskId), {
        status: 'put-aside',
        putAside: event.reason ? { reason: event.reason } : 'author',
        putAsideAt: event.at,
        waitsUntil: null
      })
      return
    case 'goal-cancelled': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (goal.finishedAt)
        throw new Error(t('errors.orchestrator.alreadyFinished', { id: goal.id }))
      removeGoal(draft, goal)
      dropTasks(
        draft,
        draft.tasks.filter(({ goalId }) => goalId === goal.id).map(({ id }) => id)
      )
      return
    }
    case 'goal-replanned': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (goal.plan.state !== 'planned' && goal.plan.state !== 'failed')
        throw new Error(t('errors.orchestrator.notPlanned', { id: goal.id }))
      if (goal.finishedAt)
        throw new Error(t('errors.orchestrator.alreadyFinished', { id: goal.id }))
      if (goal.dropped) throw new Error(t('errors.orchestrator.alreadyLeft', { id: goal.id }))
      goal.plan = { state: 'planning', plannerSessionId: null }
      dropTasks(draft, unstartedIds(draft, goal.id))
      return
    }
    case 'goal-deleted': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (goal.finishedAt)
        throw new Error(t('errors.orchestrator.alreadyFinished', { id: goal.id }))
      if (goal.dropped) throw new Error(t('errors.orchestrator.alreadyLeft', { id: goal.id }))
      if (startedTasks(draft, goal.id).length > 0)
        throw new Error(t('errors.orchestrator.goalStarted', { id: goal.id }))
      removeGoal(draft, goal)
      dropTasks(draft, unstartedIds(draft, goal.id))
      return
    }
    case 'goal-dropped': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (goal.finishedAt || goal.dropped)
        throw new Error(t('errors.orchestrator.alreadyLeft', { id: goal.id }))
      goal.dropped = { at: event.at, reason: event.reason, detail: event.detail }
      goal.plan = { state: 'planned' }
      dropTasks(
        draft,
        draft.tasks
          .filter(
            ({ goalId, step, putAside }) =>
              goalId === goal.id && step === 'planning' && putAside !== 'merge-undone'
          )
          .map(({ id }) => id)
      )
      return
    }
    case 'task-deleted':
      dropAside(draft, [event.taskId])
      return
    case 'leftovers-removed':
      dropAside(
        draft,
        event.tasks.map(({ taskId }) => taskId)
      )
      return
    case 'task-found-merged': {
      const target = moveTo(task(draft, event.taskId), 'merged')
      target.mergedAt = event.at
      if (event.checkRemarksFixed !== undefined) target.checkRemarksFixed = event.checkRemarksFixed
      if (event.cost) target.cost = event.cost
      countMerge(draft, target.id)
      release(draft, event.taskId)
      return
    }
    case 'task-found-builder-stopped':
    case 'task-found-tests-stopped':
    case 'task-found-checks-stopped':
    case 'task-stall-moved':
      task(draft, event.taskId)
      return
    case 'queue-stopped':
      return
    case 'question-asked':
      task(draft, event.question.taskId)
      add(draft.questions, { ...event.question, askedAt: event.at, answer: null }, 'question')
      release(draft, event.question.taskId)
      return
    case 'question-answered': {
      const question = byId(draft.questions, event.questionId, 'question')
      if (question.answer) throw new Error(t('errors.orchestrator.alreadyAnswered'))
      question.answer = { text: event.answer, by: event.by, at: event.at }
      release(draft, question.taskId)
      return
    }
    case 'stop-raised':
      task(draft, event.stop.taskId)
      add(draft.stops, { ...event.stop, raisedAt: event.at, resolution: null }, 'stop')
      release(draft, event.stop.taskId)
      return
    case 'stop-resolved': {
      const stop = byId(draft.stops, event.stopId, 'stop')
      if (stop.resolution) throw new Error(t('errors.orchestrator.alreadyResolved'))
      stop.resolution = { approved: event.approved, at: event.at }
      if (event.approved) release(draft, stop.taskId)
      else Object.assign(task(draft, stop.taskId), { status: 'idle', waitsUntil: null })
      return
    }
    case 'settings-changed':
      draft.settings = { ...draft.settings, ...event.settings }
      // A lapse not yet told is stale once fast mode is on again.
      if (event.settings.fastMode) delete draft.fastModeLapsed
      return
    case 'goal-finished': {
      const goal = byId(draft.goals, event.goalId, 'goal')
      if (goal.finishedAt)
        throw new Error(t('errors.orchestrator.alreadyFinished', { id: goal.id }))
      if (goal.dropped) throw new Error(t('errors.orchestrator.alreadyLeft', { id: goal.id }))
      goal.finishedAt = event.at
      for (const { id, text, why } of event.lessons)
        add(draft.lessons, { id, goalId: goal.id, text, why, status: 'proposed' }, 'lesson')
      return
    }
    case 'lesson-decided': {
      const lesson = byId(draft.lessons, event.lessonId, 'lesson')
      if (lesson.status !== 'proposed') throw new Error(t('errors.orchestrator.alreadyDecided'))
      lesson.status = event.kept ? 'kept' : 'skipped'
      return
    }
    case 'since-summarised':
      draft.summarisedAt = event.at
      return
    case 'aside-kept':
      draft.asideKeptAt = event.at
      return
    case 'repo-initialized':
    case 'update-prepared':
    case 'update-no-green-run':
    case 'update-not-prepared':
    case 'update-installed':
    case 'update-rolled-back':
    case 'update-stuck':
      return
    case 'full-run-started':
      if (draft.fullRun.running) throw new Error(t('errors.orchestrator.fullRunGoing'))
      draft.fullRun.running = {
        commit: event.commit,
        covers: [...draft.fullRun.mergedSinceGreen]
      }
      delete draft.fullRun.stopped
      return
    case 'full-run-passed':
      finishRun(draft, 'green', event.at, [], { flaky: event.flaky, stages: event.stages })
      return
    case 'full-run-nothing-to-run':
      finishRun(draft, 'nothing-to-run', event.at, [])
      return
    case 'full-run-failed':
      finishRun(draft, 'red', event.at, event.failed, {
        notRun: event.notRun,
        stages: event.stages
      })
      return
    case 'full-run-stopped':
      if (!draft.fullRun.running) throw new Error(t('errors.orchestrator.noFullRun'))
      if (event.commit) draft.fullRun.stopped = event.commit
      draft.fullRun.running = null
      return
    case 'test-step-measured': {
      const { key, total, durationMs } = event
      draft.testHistory = [
        ...draft.testHistory.filter((step) => step.key !== key),
        { key, total, durationMs }
      ].slice(-TEST_HISTORY_LIMIT)
      return
    }
  }
}

function finishRun(
  draft: OrchestratorState,
  result: 'green' | 'red' | 'nothing-to-run',
  at: string,
  failed: string[],
  { notRun, flaky, stages }: { notRun?: true; flaky?: string[]; stages?: RanStage[] } = {}
): void {
  const run = draft.fullRun
  if (!run.running) throw new Error(t('errors.orchestrator.noFullRun'))
  const { commit, covers } = run.running
  const uncovered = (ids: string[]): string[] => ids.filter((id) => !covers.includes(id))
  run.mergedSinceRun = uncovered(run.mergedSinceRun)
  if (result !== 'red') run.mergedSinceGreen = uncovered(run.mergedSinceGreen)
  run.last = {
    result,
    commit,
    at,
    failed,
    ...(notRun ? { notRun } : {}),
    ...(flaky?.length ? { flaky } : {}),
    ...(result === 'green' ? { covered: covers.length } : {}),
    ...(stages?.length ? { stages } : {})
  }
  run.running = null
}

function countMerge(draft: OrchestratorState, taskId: string): void {
  const run = draft.fullRun
  if (!run.mergedSinceGreen.includes(taskId)) run.mergedSinceGreen.push(taskId)
  if (!run.mergedSinceRun.includes(taskId)) run.mergedSinceRun.push(taskId)
  delete run.stopped
}

function uncountMerge(draft: OrchestratorState, taskId: string): void {
  const run = draft.fullRun
  run.mergedSinceGreen = run.mergedSinceGreen.filter((id) => id !== taskId)
  run.mergedSinceRun = run.mergedSinceRun.filter((id) => id !== taskId)
}

// What a task does at its step when nothing holds it.
const STATUS_AT: Record<TaskStep, TaskStatus> = {
  planning: 'queued',
  building: 'running',
  checking: 'running',
  ready: 'idle',
  merged: 'idle'
}

// A task put aside stays so until it is resumed.
function release(draft: OrchestratorState, taskId: string): void {
  const target = task(draft, taskId)
  if (target.status !== 'put-aside') settle(draft, target)
}

// A task waits for the author while any of its questions or stops is open.
function settle(draft: OrchestratorState, target: OrchestratorTask): void {
  const taskId = target.id
  const open =
    draft.questions.some((question) => question.taskId === taskId && !question.answer) ||
    draft.stops.some((stop) => stop.taskId === taskId && !stop.resolution)
  target.status = open ? 'needs-you' : STATUS_AT[target.step]
  target.waitsUntil = null
}

// A task whose merge was undone has no Moly task again, but its work was built.
export const isStarted = ({ molyTaskId, putAside }: OrchestratorTask): boolean =>
  molyTaskId !== null || putAside === 'merge-undone'

export function startedTasks(state: OrchestratorState, goalId: string): OrchestratorTask[] {
  return state.tasks.filter((task) => task.goalId === goalId && isStarted(task))
}

function unstartedIds(draft: OrchestratorState, goalId: string): string[] {
  return draft.tasks
    .filter((task) => task.goalId === goalId && !isStarted(task))
    .map(({ id }) => id)
}

// Its ticket stays off the board, so reading the tracker again does not take the goal back.
function removeGoal(draft: OrchestratorState, goal: OrchestratorGoal): void {
  const ticket = linearTicketOf(goal.source)
  if (ticket) draft.cancelledTickets.push(ticket.id)
  draft.goals = draft.goals.filter((other) => other !== goal)
  draft.lessons = draft.lessons.filter(({ goalId }) => goalId !== goal.id)
}

// Removes tasks with what hangs on them; the tasks that waited for them no longer do.
function dropTasks(draft: OrchestratorState, ids: readonly string[]): void {
  const gone = new Set(ids)
  draft.tasks = draft.tasks.filter(({ id }) => !gone.has(id))
  for (const other of draft.tasks) other.dependsOn = other.dependsOn.filter((id) => !gone.has(id))
  draft.questions = draft.questions.filter(({ taskId }) => !gone.has(taskId))
  draft.stops = draft.stops.filter(({ taskId }) => !gone.has(taskId))
  for (const group of draft.sent) group.taskIds = group.taskIds.filter((id) => !gone.has(id))
  draft.sent = draft.sent.filter(({ taskIds }) => taskIds.length > 0)
}

function dropAside(draft: OrchestratorState, ids: readonly string[]): void {
  for (const id of ids) {
    const target = task(draft, id)
    if (target.status !== 'put-aside')
      throw new Error(t('errors.orchestrator.notPutAside', { title: target.title }))
    if (target.putAside === 'held')
      throw new Error(t('errors.orchestrator.onHold', { title: target.title }))
  }
  dropTasks(draft, ids)
}

// No task of a held goal goes on, its stuck ones neither.
function notHeld(draft: OrchestratorState, taskId: string): OrchestratorTask {
  const target = task(draft, taskId)
  if (isGoalHeld(draft, target.goalId))
    throw new Error(t('errors.orchestrator.onHold', { title: target.title }))
  return target
}

// A held task keeps its reason until it goes on with its goal, so heldToContinue still finds it.
function keptHeld(draft: OrchestratorState, taskId: string): OrchestratorTask {
  const target = task(draft, taskId)
  if (target.putAside === 'held')
    throw new Error(t('errors.orchestrator.onHold', { title: target.title }))
  return target
}

function planning(goal: OrchestratorGoal): Extract<GoalPlan, { state: 'planning' }> {
  if (goal.plan.state !== 'planning')
    throw new Error(t('errors.orchestrator.notPlanning', { id: goal.id }))
  return goal.plan
}

function checking(goal: OrchestratorGoal): Extract<GoalPlan, { state: 'checking' }> {
  if (goal.plan.state !== 'checking')
    throw new Error(t('errors.orchestrator.planNotChecked', { id: goal.id }))
  return goal.plan
}

function proposed(goal: OrchestratorGoal): Extract<GoalPlan, { state: 'proposed' }> {
  if (goal.plan.state !== 'proposed')
    throw new Error(t('errors.orchestrator.noProposal', { id: goal.id }))
  return goal.plan
}

function proposedTask(draft: OrchestratorState, goalId: string, taskId: string): ProposedTask {
  return byId(proposed(byId(draft.goals, goalId, 'goal')).tasks, taskId, 'planTask')
}

// What a task kept for its step goes when it moves to another one.
function moveTo(target: OrchestratorTask, step: TaskStep): OrchestratorTask {
  if (target.step !== step) {
    delete target.check
    delete target.untested
    delete target.tryAt
    if (step !== 'ready') delete target.tests
    if (step !== 'ready') delete target.readyAt
    delete target.retestPassed
    if (step === 'merged' || step === 'planning') delete target.mergeAttempts
    delete target.merge
    delete target.pull
    delete target.checkRemarksFixed
    delete target.cost
    delete target.mergedAt
    delete target.noChangeFound
  }
  target.step = step
  return target
}

function checkOf(target: OrchestratorTask): TaskCheck {
  if (target.step !== 'checking' || !target.check)
    throw new Error(t('errors.orchestrator.notChecking', { title: target.title }))
  return target.check
}

// A task put aside stays so: only its resume brings it back. A reason from before is no longer why.
function stick(target: OrchestratorTask, stop: TaskStop): void {
  if (target.status === 'put-aside') return
  Object.assign(target, { status: 'stuck', waitsUntil: null, stop })
  delete target.stuckReason
}

// Counts a failed merge into target; out of tries, the task is stuck for the author. Gives back
// whether it ran out.
function failMerge(
  target: OrchestratorTask,
  into: string,
  failure: MergeFailure,
  at: string
): boolean {
  const count = (target.mergeAttempts?.count ?? 0) + 1
  target.mergeAttempts = { count, target: into, failure }
  if (!outOfMergeTries(target.mergeAttempts)) return false
  stick(target, { kind: failure === 'tests' ? 'tests-failed' : 'other', at })
  return true
}

// A failed round sends the task back to its builder, until it runs out of rounds and is stuck.
function failRound(target: OrchestratorTask, round: 'tests' | 'pull', at: string): void {
  const check = checkOf(target)
  check.failedRounds += 1
  if (outOfRounds(check)) stick(target, { kind: 'tests-failed', at })
  else fixAfter(check, round)
}

// A stuck task carries on at its step, with one more round when it ran out of them.
function carryOn(draft: OrchestratorState, target: OrchestratorTask): void {
  const { check, pull } = target
  if (check && outOfRounds(check)) {
    check.extraRounds += 1
    // A pull request that ran out of rounds is read from GitHub again, and every remark still
    // open then goes to the builder; any other ran out on its tests, so the builder fixes them.
    if (pull && check.phase === 'pull') pull.remarks = 0
    else fixAfter(check, 'tests')
  }
  if (pull) delete pull.stop
  delete target.mergeAttempts
  settle(draft, target)
}

function fixAfter(check: TaskCheck, round: 'tests' | 'pull'): void {
  moveOn(check, 'fixing')
  if (round === 'tests') check.fixingTests = true
}

// The mark of a test fix lasts only while that fix does; what the tests failed on stays until they
// run again.
function moveOn(check: TaskCheck, phase: CheckPhase): void {
  check.phase = phase
  delete check.fixingTests
  delete check.waitsForRoom
  delete check.mergeRetest
  delete check.resolving
  if (phase !== 'fixing') delete check.failure
}

function mergeBatchOf(draft: OrchestratorState): MergeBatch {
  if (!draft.mergeBatch) throw new Error(t('errors.orchestrator.mergeBatch.none'))
  return draft.mergeBatch
}

function pullOf(target: OrchestratorTask): TaskPull {
  if (!target.pull) throw new Error(t('errors.orchestrator.noPull', { title: target.title }))
  return target.pull
}

function task(draft: OrchestratorState, id: string): OrchestratorTask {
  return byId(draft.tasks, id, 'orchestratorTask')
}

function add<T extends { id: string }>(
  items: T[],
  item: T,
  kind: keyof typeof en.errors.orchestrator.duplicate
): void {
  if (items.some(({ id }) => id === item.id))
    throw new Error(t(`errors.orchestrator.duplicate.${kind}`, { id: item.id }))
  items.push(item)
}
