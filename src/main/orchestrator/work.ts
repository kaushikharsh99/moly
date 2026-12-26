import { CommandRefusal } from '../../shared/localized-error'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { byId } from '../../shared/by-id'
import type { AutoRetryCause, StopKind } from '../../shared/orchestrator/state'
import { hasFreeAccount } from '../../shared/start-accounts'
import { stopKindOf } from '../limits/live-event'
import { lastReplyText } from '../../shared/content'
import { messageOf } from '../../shared/errors'
import { FABLE_RUN, sameRun, type Run } from '../../shared/orchestrator/builders'
import { forgottenAside, isAuthorAside } from '../../shared/orchestrator/put-aside'
import { startedTasks } from '../../shared/orchestrator/reducer'
import {
  approveEvent,
  checkPlan,
  planEditEvent,
  planEvents,
  plannedTasks,
  releasedPlans,
  type DraftTask,
  type PlanEdit
} from '../../shared/orchestrator/plan'
import {
  finishedQueuedGoals,
  leftoverCandidates,
  lookupKeysToRead,
  subjectNamesWork,
  ticketIdsToRead
} from '../../shared/orchestrator/finished-goals'
import {
  linearTicketOf,
  linearTickets,
  takeLimit,
  takenTicketIds,
  type LinearIssue,
  type LinearState,
  type LinearStage
} from '../../shared/orchestrator/linear-work'
import {
  checkingNext,
  nextRound,
  checksProgress,
  outOfRounds,
  retestAfterMerge,
  type CheckingTrigger
} from '../../shared/orchestrator/checking'
import {
  acceptOrder,
  awaitsNoChangeDecision,
  mergeable,
  noUndoRecord,
  retestsForMerge,
  unblockedReady,
  unchangedMode,
  type UnchangedMode,
  undoStep
} from '../../shared/orchestrator/merging'
import { mergeInFlight, mergeQueue } from '../../shared/orchestrator/merge-queue'
import { MergeBatchRuns } from './merge-batch-run'
import { onPull, pullNext, waitsOnPull, type PullNext } from '../../shared/orchestrator/pulls'
import { landingOf, READY_BRANCH, taskLanding } from '../../shared/orchestrator/landing'
import {
  planCheckEvents,
  planCheckOutcome,
  planDocument,
  planDocumentPath
} from '../../shared/orchestrator/plan-check'
import {
  failedTests,
  e2eRerunPassed,
  fixesFailedE2e,
  hasNamedFailures,
  fixGoalText,
  fullRunDue,
  fullRunWanted,
  openFixGoal,
  rerunPassed,
  testsToSteady,
  sendRefusal,
  waitsToSend
} from '../../shared/orchestrator/full-run'
import { dueQuestions, nextDeadline, timeoutEvent } from '../../shared/orchestrator/questions'
import type { HeavyWork } from '../heavy-work'
import type { HeavyKind, MachineHold } from '../../shared/core-budget'
import { resolveMacLimit, type TaskLimit } from '../../shared/task-limit'
import {
  heldToContinue,
  needsSlot,
  roomOnThisMac,
  roomToResume,
  tasksToStart
} from '../../shared/orchestrator/queue'
import { heldGoalIds } from '../../shared/orchestrator/hold'
import { changeStops, parseDiff, stopEvent } from '../../shared/orchestrator/stop-rules'
import { projectPreviewAddress, showsInPreview } from '../../shared/orchestrator/try-it'
import {
  finishedGoals,
  goalSummary,
  lessonProposals,
  sinceDue,
  sinceSummary
} from '../../shared/orchestrator/summaries'
import { builderIsAlive, reconcileTasks, type Remedy } from '../../shared/orchestrator/reconcile'
import type {
  FastModeChoice,
  MergedBy,
  OrchestratorEvent,
  OrchestratorGoal,
  OrchestratorLimits,
  OrchestratorQuestion,
  OrchestratorSettings,
  OrchestratorSettingsChange,
  OrchestratorState,
  OrchestratorTask,
  TaskTestsRan,
  PlanFailure,
  PlanHold,
  GoalDropReason,
  TaskName,
  PlanSummary,
  PlannedTask,
  PullStop,
  TaskMerge,
  TaskPull,
  WorkSource
} from '../../shared/orchestrator/state'
import {
  checkSplit,
  readyToSend,
  type Carries,
  type SendGroup,
  type SentPull
} from '../../shared/orchestrator/sending'
import {
  NO_PULL_REQUESTS,
  type PullRequest,
  type PullRequestsView
} from '../../shared/pull-requests'
import {
  limitLines,
  limitsReached,
  sessionsCost,
  withinLimits,
  type LimitReached
} from '../../shared/orchestrator/spend'
import { dayOf } from '../../shared/day'
import {
  givesWorkToOrchestrator,
  hasWorkRunning,
  isLiveSession,
  projectOfSession
} from '../../shared/sessions'
import { goalText, MAX_GOAL_CHARS } from '../../shared/orchestrator/goal-text'
import { duplicateOf, goalTitle } from '../../shared/orchestrator/goal-identity'
import type {
  AgentKind,
  AppState,
  CreateSessionOptions,
  FreshChecks,
  Session,
  SessionCost,
  SkillFlow,
  SkillFlowKind,
  Task,
  TurnEnd,
  FilesInTheWay,
  UndoMergeOutcome,
  WorkRecheck
} from '../../shared/types'
import { findFlow } from '../../shared/skill-flows'
import { clockTime } from '../../renderer/src/format'
import { t, tEnglish } from '../../renderer/src/strings/t'
import { LocalizedError } from '../../shared/localized-error'
import type { SessionManager, TaskLock } from '../agents/session-manager'
import type { LimitService } from '../limits/limit-service'
import { accountLimits } from '../limits/switch-policy'
import { defaultBranchOf, effectiveMergePolicy } from '../finish/merge-policy'
import { MAX_TIMER_MS } from '../deadline'
import {
  branchTip,
  fileAtCommit,
  createProjectRepo,
  findRepoRoot,
  git,
  gitFailureReason,
  repoBaseRef
} from '../git'
import { pathList } from '../../shared/git-paths'
import { readInWorktree, removeInWorktree, writeAtomicInWorktree } from '../worktree-fs'
import {
  builderForHandOver,
  handedContext,
  handedConversation,
  handOverEvents,
  runOf,
  sessionForHandOver,
  type HandedConversation
} from './hand-over'
import type { GoalMove } from '../../shared/orchestrator/goal-move'
import type { HandOverWay } from '../../shared/orchestrator/hand-over'
import { chainOf } from '../work/chain'
import { checksUnattended } from '../work/fresh-checks'
import type { TaskChecks } from '../work/task-checks'
import { onlyTests } from '../work/test-files'
import {
  deleteRefusal,
  holdGoalRefusal,
  goalMoveEvents,
  putAsideRefusal,
  resumeGoalRefusal,
  resumeRefusal,
  retryRefusal,
  unchangedRefusal
} from './commands'
import {
  acceptRefusal,
  afterBuilderTurn,
  builderAgent,
  builderNow,
  builderPrompt,
  builderTestLines,
  goalEvent,
  hasScript,
  nothingToMerge,
  noChangeReason,
  notStartedReason,
  homeConversation,
  orchestratorConversation,
  orchestratorHome,
  orchestratorModel,
  plannedBy,
  plannerName,
  plannerPrompt,
  pullFixPrompt,
  stalePlanners,
  workingTask,
  type GoalInput
} from './flow'
import { errorLine } from '../diagnostics/error-line'
import {
  deleteBranch,
  heldTips,
  mergeIntoFolder,
  mergeIntoReady,
  mergeTips,
  readAcceptFacts,
  readBranchWork,
  readUnchangedWork,
  readyStart,
  readUndoFacts,
  discardWorktreeAndBranch,
  type FolderMerge,
  removeWorktree,
  removeTask,
  takeOut,
  isAncestor,
  readResolution,
  undoStoppedMerge,
  updateFrom,
  type ReadyStart,
  type TargetUpdate
} from './local-merge'
import { linearTrouble, type LinearWorkSource } from './linear-source'
import {
  catchUpTarget,
  fetchTarget,
  pushBranch,
  pushCommit,
  type PullRequestGh
} from './pull-request'
import type { Orchestrators } from './orchestrators'
import type { runProjectTests, TestRun } from './project-tests'
import { FullRunQueue } from './full-run-queue'
import { fullRunFailure, fullRunSteps, type FullRunResult, type runFullRun } from './full-run'
import { readReality } from './reality'
import { SentPulls } from './sent-pulls'
import { StallWatch } from './stall-watch'
import { TaskInstalls } from './task-installs'
import { TurnQueue, type InTurn } from './turn-queue'
import { followed } from '../../shared/orchestrator/sent-pulls'
import { taskTestPlan, type TaskTestPlan } from './test-command'
import { testRerun, type TestRerun } from './test-rerun'
import {
  fullRunWatch,
  taskStages,
  TestProgressBoard,
  type LiveRunWatch
} from './test-progress-board'
import {
  ranStages,
  type RanStage,
  type TestProgress
} from '../../shared/orchestrator/test-progress'
import type { TestOutputReading } from '../../shared/orchestrator/test-output-reader'
import { OUTPUT_TAIL, ROUND_OUTPUT_TAIL } from '../../shared/orchestrator/output-tail'
import {
  fixTestsPrompt,
  roundFailure,
  tryAgainPrompt
} from '../../shared/orchestrator/round-failure'
import { isMissingCommand, isUnbriefed, SETUP_FAILED, setupReason } from './dependency-setup'
import { wordsCommand, type CommandShell } from './command-shell'
import {
  dropFolderLink,
  linkMainModules,
  readLinkedInstall,
  readWorktreeDependencies
} from './project-setup'
import {
  NoFastModeReset,
  fastModeEnd,
  fastModeOver,
  nearestWeeklyReset,
  workSessions
} from '../../shared/orchestrator/fast-mode'
import { findTask } from './views'
import { splitLines } from '../../shared/lines'
import { FAST_OPTION } from '../../shared/config-options'
import { workFlow } from '../../shared/work-flow'

// updating: it took in the target and tests again before it merges.
type MergeOutcome =
  | { kind: 'merged' | 'conflict' | 'pull' | 'updating' }
  | Extract<FolderMerge, { kind: 'in-the-way' }>

// The branch a task merges into, by the name its builder knows it by, and that branch's commit now.
interface MergeTarget {
  target: string
  commit: string
}

// A test turn's hold on the core budget. take waits for room unless the turn already holds it, and
// rejects with the signal's reason when the signal aborts the wait; release may be called at any
// time and again, and a take after it waits for room anew.
export interface TestRoom {
  take(signal: AbortSignal): Promise<void>
  release(): void
}

// What a task's dependencies still need once nothing can be linked.
interface NeededInstall {
  command: string[]
  lockfileHash: string
  // The dependency folder's path in the worktree; null when the project has none.
  folder: string | null
}

// The project's main branch tip, where the whole suite runs.
interface MainTip {
  repoPath: string
  commit: string
}

const FLOW_ERRORS = {
  code: { gone: 'orchestrator.checksFlowGone', wrongKind: 'orchestrator.checksFlowWrongKind' },
  plan: {
    gone: 'orchestrator.planChecksFlowGone',
    wrongKind: 'orchestrator.planChecksFlowWrongKind'
  }
} as const

export interface WorkDeps {
  orchestrators: Pick<
    Orchestrators,
    'canAct' | 'get' | 'all' | 'dispatch' | 'restore' | 'startOver'
  >
  state: () => AppState
  sessions: Pick<
    SessionManager,
    | 'createTask'
    | 'createSession'
    | 'renameSession'
    | 'sendPrompt'
    | 'enqueue'
    | 'savedSummary'
    | 'cancel'
    | 'lockTask'
    | 'notice'
    | 'resumeQuitWork'
    | 'markBuilder'
    | 'removeAfterTurn'
    | 'answerQuestion'
    | 'archiveSession'
    | 'transcriptSnapshot'
    | 'setOfferedOption'
    | 'takeSkillFlow'
    | 'quitSignal'
    | 'taskBusy'
    | 'endedTurnsClosed'
  >
  // What is known of each account's limits, to tell which builders have an account free to build on.
  limits: Pick<LimitService, 'snapshot' | 'exhaustedUntil'>
  startOptions: (projectId: string, agent: AgentKind) => CreateSessionOptions
  gitEnv: (projectId: string) => Promise<NodeJS.ProcessEnv>
  testEnv: () => Promise<NodeJS.ProcessEnv>
  // Looked up per run, so a Git for Windows installed while Moly runs is seen.
  commandShell: () => Promise<CommandShell>
  runTests: typeof runProjectTests
  runFullRun: typeof runFullRun
  report: (message: string) => void
  // Writes a line to the diagnostics log, showing nothing on screen.
  log: (line: string) => void
  // Ends a builder's wait for a limit reset, so the reset does not carry it on.
  dropLimitWait: (sessionId: string) => void
  skillFlows: () => Promise<SkillFlow[]>
  checks: Pick<TaskChecks, 'built' | 'round' | 'testsFixed' | 'resolved'>
  // Where tickets come from and where their status is kept; absent when no tracker is wired in.
  linear?: LinearWorkSource
  // gh for a project whose tasks go into main through pull requests; null where Moly merges them
  // on this Mac.
  pullRequests: (projectId: string) => Promise<PullRequestGh | null>
  // Asks the pull request watcher to read a project's pull requests now, not at its next poll.
  readPulls: (projectId: string) => void
  // Tells the author something only they can act on, when Moly is not in front.
  notify: (title: string, body: string) => void
  // Admits new tasks and the batch run only while this Mac has room for them.
  heavyWork: Pick<HeavyWork, 'enter' | 'whenRoom' | 'share' | 'autoCeiling'>
  // What on this Mac kept a project's queued tasks from starting at its last try, if anything.
  reportMachineHeld: (projectId: string, hold: MachineHold | null) => void
  // Sends the progress of the test runs going now to the window.
  publishTestProgress: (progress: TestProgress) => void
}

// How many of main's newest commits are read for the work of waiting goals.
const MAIN_HISTORY = 1000

// A run of a task's tests, with what its output told the board.
type TaskTestRun = TestRun & { reading?: TestOutputReading }

const RERUN_PASSED: Record<TestRerun['passes'], (run: TestRun) => boolean> = {
  exit: (run) => run.passed,
  unit: rerunPassed,
  e2e: e2eRerunPassed
}

// Carries a goal through its planner to tasks, and each task through its worktree and builder,
// tests, ready, and Accept into main.
export class OrchestratorWork {
  // Starts and accepts run one at a time, so two never share a slot or a repository's index.
  private readonly turns: TurnQueue
  private readonly inTurn: InTurn = (job, projectId, work) => this.turns.run(job, projectId, work)
  // The project test run in progress, by orchestrator task id.
  private readonly testRuns = new Map<string, AbortController>()
  // Tasks whose tests are running, by orchestrator task id.
  private readonly testing = new Map<string, Promise<void>>()
  // A project's full test command runs for one task at a time; a restart starts the waiting runs over.
  private readonly fullRuns = new FullRunQueue()
  // Each project's whole-suite run on main's tip going now, to stop it at quit.
  private readonly mainRuns = new Map<string, { stop: AbortController; done: Promise<void> }>()
  // Each checking task's last step forward, so two turn ends never move it at once.
  private readonly advancing = new Map<string, Promise<void>>()
  private readonly moves = new Set<Promise<void>>()
  private readonly moveTails = new Map<string, Promise<void>>()
  // The line about Linear last put in each project's conversation, so it is said once.
  private readonly linearSaid = new Map<string, string>()
  // The line about main's history that could not be read, so it is said once.
  private readonly mainUnreadSaid = new Map<string, string[]>()
  // The leftovers whose removal failed, so each failure is said once.
  private readonly leftoversSaid = new Map<string, string[]>()
  // Each project's leftovers whose removal started and failed: one left with neither worktree nor
  // branch is finished, as a missing branch otherwise keeps a task.
  private readonly leftoversRemoving = new Map<string, Set<string>>()
  private disposed = false
  // The pull request watcher's last read, which moves tasks waiting for GitHub on.
  private pulls: PullRequestsView = NO_PULL_REQUESTS
  // The limit lines, and the lines about tasks that wait to merge on their own, each project's
  // conversation was told, so each is said once, not at every start.
  private readonly limitsSaid = new Map<string, string[]>()
  private readonly mergeWaitsSaid = new Map<string, string[]>()
  // Wakes for the soonest question of any orchestrator to run out of time.
  private clock: NodeJS.Timeout | null = null
  // Each project's wait for room on this Mac, to drop at dispose.
  private readonly roomWaits = new Map<string, () => void>()

  private readonly sentPulls: SentPulls
  private readonly batches: MergeBatchRuns
  private readonly stalls: StallWatch
  private readonly installs: TaskInstalls
  private readonly liveTests: TestProgressBoard

  constructor(private readonly d: WorkDeps) {
    this.turns = new TurnQueue(d.log)
    this.liveTests = new TestProgressBoard({
      history: (projectId) => d.orchestrators.get(projectId).testHistory,
      measured: (projectId, step) => {
        if (!d.orchestrators.canAct(projectId)) return
        try {
          d.orchestrators.dispatch(projectId, { type: 'test-step-measured', ...step, at: stamp() })
        } catch (error) {
          d.report(messageOf(error))
        }
      },
      publish: d.publishTestProgress
    })
    this.installs = new TaskInstalls({ inTurn: this.inTurn, report: d.report })
    this.stalls = new StallWatch({
      ...d,
      autoCeiling: () => d.heavyWork.autoCeiling(),
      busy: () => this.busyTasks(),
      inTurn: this.inTurn,
      follow: (projectId, taskId, remedy) => this.follow(projectId, taskId, remedy),
      carryOn: (projectId, task, text) => this.carryOn(projectId, task, text),
      slotFreed: (projectId) => this.slotFreed(projectId),
      stopBuilder: (task) => this.stopWork(task),
      mainTip: async (projectId) => (await this.mainTip(projectId)).commit,
      limitLifted: (projectId, task) => this.limitLifted(projectId, task),
      autoRetry: (projectId, taskId, cause, main) => this.autoRetry(projectId, taskId, cause, main)
    })
    this.sentPulls = new SentPulls({
      ...d,
      fixBuilder: (projectId, taskId) => {
        const { agent, model, effort } = this.builderChoice(
          projectId,
          findTask(d.orchestrators.get(projectId), taskId)
        )
        return { agent, options: { ...d.startOptions(projectId, agent), model, effort } }
      }
    })
    this.batches = new MergeBatchRuns({
      ...d,
      fetchReadyStart: (repoPath, main, env) => this.fetchReadyStart(repoPath, main, env),
      testRoom: (projectId, key) => this.testRoom(projectId, key),
      testRun: (key, command, cwd, room) => this.testRun(key, command, cwd, room),
      runPlan: (projectId, key, plan, cwd, room, holds) =>
        this.runPlan(projectId, key, plan, null, cwd, room, holds),
      stopTests: (key) => this.testRuns.get(key)?.abort(),
      testPlanIn: (projectId, cwd, changedFiles) => this.testPlanIn(projectId, cwd, changedFiles),
      merged: (projectId, taskId, record, builderId) =>
        this.merged(projectId, taskId, record, builderId),
      inTurn: this.inTurn,
      tell: (projectId, line) => this.tell(projectId, line),
      ended: (projectId) => void this.checkSources([projectId])
    })
  }

  // Resolves with the goal's id once its planner has started.
  async addGoal(projectId: string, input: GoalInput): Promise<string> {
    const there = duplicateOf(this.d.orchestrators.get(projectId).goals, input)
    if (there)
      throw new LocalizedError('orchestrator.goalThere.refused', (say) => ({
        title: goalTitle(there.goal),
        state: say(`orchestrator.goalThere.state.${there.state}`)
      }))
    const goalId = this.newGoal(projectId, input)
    await this.inTurn('plan-goals', projectId, () =>
      this.planWaiting(projectId, (sessionId) => sessionId === null)
    )
    return goalId
  }

  // What a session hands to its project's orchestrator becomes a goal like any other, once.
  async handOverGoal(sessionId: string, title: string, details: string): Promise<string> {
    const state = this.d.state()
    const session = state.sessions.find(({ id }) => id === sessionId)
    const project = projectOfSession(state, session)
    if (!session || !project) throw new LocalizedError('comms.sessionNotFound')
    if (!givesWorkToOrchestrator(state, session))
      throw new LocalizedError('orchestrator.handOver.ownConversation')
    const text = goalText(title, details)
    if (text.length > MAX_GOAL_CHARS)
      throw new LocalizedError('orchestrator.handOver.tooLong', { max: MAX_GOAL_CHARS })
    const given = this.d.orchestrators
      .get(project.id)
      .goals.some(
        (goal) =>
          goal.source.kind === 'session' &&
          goal.source.sessionId === sessionId &&
          goal.text === text
      )
    if (given) throw new LocalizedError('orchestrator.handOver.given')
    return this.addGoal(project.id, {
      text,
      source: { kind: 'session', sessionId, sessionTitle: session.name }
    })
  }

  // The plan a planner gives for its goal, used only once it is well formed; on full autopilot it
  // resolves once its plan check has started, or once the tasks that can start have started.
  async submitPlan(
    projectId: string,
    sessionId: string,
    draft: DraftTask[],
    summary: PlanSummary
  ): Promise<'proposed' | 'checking' | 'planned'> {
    const taken = await this.inTurn('submit-plan', projectId, async () => {
      const state = this.d.orchestrators.get(projectId)
      const goal = plannedBy(this.d.state(), state, sessionId)
      if (!goal)
        throw new CommandRefusal(tEnglish('orchestrator.agent.planner.refused.notPlanning'))
      const planner = this.d.state().sessions.find(({ id }) => id === sessionId)
      if (planner?.work?.items.some(({ state }) => state === 'checking' || state === 'stuck'))
        throw new CommandRefusal(tEnglish('orchestrator.agent.planner.refused.remarksOpen'))
      const ordered = checkPlan(draft)
      if ('problems' in ordered) throw new Error(ordered.problems.join('\n'))
      const tasks = plannedTasks(ordered.ordered, state.settings.whoBuilds, randomUUID)
      const events = planEvents(state, goal.id, tasks, {
        checked: planner?.skillFlow?.fresh?.document !== undefined && {
          priorItem: planner.work?.items.at(-1)?.id ?? null
        },
        summary,
        at: stamp(),
        newId: randomUUID
      })
      if (events[0].type === 'plan-checking') await this.writePlan(projectId, goal, tasks)
      for (const event of events) this.d.orchestrators.dispatch(projectId, event)
      return events[0].type === 'plan-proposed'
        ? 'proposed'
        : events[0].type === 'plan-checking'
          ? 'checking'
          : 'planned'
    })
    if (taken === 'checking') await this.startPlanCheck(projectId, sessionId)
    if (taken === 'planned') await this.startQueued(projectId)
    return taken
  }

  // A check's report on a plan came in, or one of its checkers ended its turn: a plan whose checks
  // are all in, or that no checker is on any more, moves on. True when the check's remarks still go
  // to the session: a planner gets them only while its goal waits for a new plan. Never rejects.
  async planChecked(sessionId: string): Promise<boolean> {
    const state = this.d.state()
    const session = state.sessions.find(({ id }) => id === sessionId)
    const home = state.tasks.find(({ id }) => id === session?.taskId)
    if (!home?.orchestratorHome || !this.d.orchestrators.canAct(home.projectId)) return true
    await this.checkPlans(home.projectId)
    return (
      !session?.planner ||
      plannedBy(this.d.state(), this.d.orchestrators.get(home.projectId), sessionId) !== undefined
    )
  }

  // Hold for my review: a plan being checked waits for the author's Approve instead of starting.
  holdPlan(projectId: string, goalId: string): Promise<void> {
    return this.inTurn('hold-plan', projectId, async () => {
      const { plan } = byId(this.d.orchestrators.get(projectId).goals, goalId, 'goal')
      if (plan.state !== 'checking') throw new Error(t('orchestrator.plan.notChecking'))
      await this.holdCheckedPlan(projectId, goalId, plan.plannerSessionId, 'author')
    })
  }

  // Approve this plan lets the task start, and fixes for a pull request go to GitHub; Keep them puts
  // it aside with what it kept.
  async resolveStop(projectId: string, stopId: string, approved: boolean): Promise<void> {
    await this.inTurn('resolve-stop', projectId, async () => {
      const { taskId } = byId(this.d.orchestrators.get(projectId).stops, stopId, 'stop')
      this.d.orchestrators.dispatch(projectId, {
        type: 'stop-resolved',
        stopId,
        approved,
        at: stamp()
      })
      if (!approved)
        this.d.orchestrators.dispatch(projectId, { type: 'task-put-aside', taskId, at: stamp() })
      else {
        const pull = this.fixesToPush(projectId, taskId)
        if (pull) await this.pushFixes(projectId, taskId, pull.number)
      }
    })
    await this.startQueued(projectId)
  }

  async approvePlan(projectId: string, goalId: string): Promise<void> {
    const state = this.d.orchestrators.get(projectId)
    this.d.orchestrators.dispatch(projectId, approveEvent(state, goalId, stamp()))
    await this.startQueued(projectId)
  }

  editPlan(projectId: string, edit: PlanEdit): void {
    this.d.orchestrators.dispatch(projectId, planEditEvent(edit, stamp()))
  }

  // On the switch to full autopilot, the plans that wait for Approve are used at once; more tasks
  // at the same time start the queued ones that now have a slot.
  async changeSettings(
    projectId: string,
    settings: OrchestratorSettingsChange,
    before?: OrchestratorSettingsChange
  ): Promise<void> {
    this.d.orchestrators.dispatch(projectId, {
      type: 'settings-changed',
      at: stamp(),
      settings,
      ...(before === undefined ? {} : { before })
    })
    this.armClock()
    if (settings.watchStalls === false) this.stalls.forget(projectId)
    if (settings.autopilot === 'full')
      for (const event of releasedPlans(this.d.orchestrators.get(projectId), stamp(), randomUUID))
        this.d.orchestrators.dispatch(projectId, event)
    if (settings.autopilot === 'full' || settings.tasksAtOnce !== undefined)
      await this.startQueued(projectId)
  }

  // The planner plans the goal again with the author's changes; a planner that is gone is replaced.
  // A planned goal's tasks that started are kept: goal-replanned drops only the ones that did not.
  changePlan(
    projectId: string,
    goalId: string,
    changes: string,
    onlyNotStarted = false
  ): Promise<void> {
    return this.inTurn('change-plan', projectId, async () => {
      const goal = byId(this.d.orchestrators.get(projectId).goals, goalId, 'goal')
      if (goal.plan.state === 'planned')
        return this.replan(projectId, goal, changes, onlyNotStarted)
      if (goal.plan.state !== 'proposed')
        throw new CommandRefusal(tEnglish('orchestrator.agent.refused.noPlan'))
      const planner = orchestratorConversation(this.d.state(), goal.plan.plannerSessionId)
      this.d.orchestrators.dispatch(projectId, {
        type: 'plan-changes-asked',
        goalId,
        changes,
        at: stamp()
      })
      const asked = tEnglish('orchestrator.agent.planner.changes', { changes })
      if (!planner) return this.startPlanner(projectId, goal, asked)
      try {
        await this.d.sessions.sendPrompt(planner, asked)
      } catch (error) {
        this.failPlan(projectId, goalId, 'stopped', error)
      }
    })
  }

  private async replan(
    projectId: string,
    goal: OrchestratorGoal,
    changes: string,
    onlyNotStarted: boolean
  ): Promise<void> {
    if (goal.finishedAt)
      throw new LocalizedError('errors.orchestrator.alreadyFinished', { id: goal.id })
    if (goal.dropped) throw new LocalizedError('errors.orchestrator.alreadyLeft', { id: goal.id })
    const started = startedTasks(this.d.orchestrators.get(projectId), goal.id)
    const running = started.filter(({ status }) => status !== 'put-aside')
    if (running.length > 0 && !onlyNotStarted)
      throw new CommandRefusal(
        tEnglish('orchestrator.agent.refused.replanStarted', {
          tasks: running.map(({ title }) => title).join(', ')
        })
      )
    this.d.orchestrators.dispatch(projectId, {
      type: 'goal-replanned',
      goalId: goal.id,
      at: stamp()
    })
    const asked = tEnglish('orchestrator.agent.planner.changes', { changes })
    const kept =
      running.length > 0
        ? `\n\n${tEnglish('orchestrator.agent.planner.keptTasks', { tasks: running.map(({ title }) => `- ${title}`).join('\n') })}`
        : ''
    await this.startPlanner(projectId, goal, `${asked}${kept}`)
  }

  planAgain(projectId: string, goalId: string): Promise<void> {
    return this.inTurn('plan-again', projectId, async () => {
      const goal = byId(this.d.orchestrators.get(projectId).goals, goalId, 'goal')
      if (goal.plan.state !== 'failed')
        throw new Error(t('errors.orchestrator.notFailed', { id: goalId }))
      await this.startPlanner(projectId, goal)
    })
  }

  // The orchestrator's conversation, created on first use in a worktree of its own. A live one opens
  // at once; only creating one waits for the queue. It looks again there, as an open ahead of it may
  // have created the conversation meanwhile.
  async openSession(projectId: string): Promise<{ sessionId: string; created: boolean }> {
    return (
      this.openExisting(projectId) ??
      this.inTurn(
        'open-chat',
        projectId,
        async () => this.openExisting(projectId) ?? this.createConversation(projectId)
      )
    )
  }

  // Runs outside the queue too, so it must stay synchronous: the recorded id is read and written in
  // one step, which keeps a newer conversation from being overwritten.
  private openExisting(projectId: string): { sessionId: string; created: false } | null {
    const { sessionId: recorded, readOnly } = this.d.orchestrators.get(projectId)
    if (readOnly) {
      // A board from a newer build records no conversation and cannot record one, so it opens the latest the home worktree has.
      const sessionId = homeConversation(this.d.state(), projectId)
      if (sessionId === null) throw new Error(t('errors.orchestrator.olderThanData'))
      return { sessionId, created: false }
    }
    const home = orchestratorHome(this.d.state(), projectId, recorded)
    if (!home || !('sessionId' in home)) return null
    try {
      if (home.sessionId !== recorded) this.opened(projectId, home.sessionId)
      this.summarise(projectId, true)
    } catch (error) {
      this.d.report(messageOf(error))
    }
    return { sessionId: home.sessionId, created: false }
  }

  private async createConversation(
    projectId: string
  ): Promise<{ sessionId: string; created: true }> {
    this.summarise(projectId, true)
    const agent = builderAgent(this.d.state(), projectId)
    const options = {
      ...this.d.startOptions(projectId, agent),
      skillFlowId: null,
      model: orchestratorModel(agent)
    }
    const sessionId = await this.homeSession(projectId, agent, options)
    // A name set by hand keeps the first message from retitling the conversation.
    this.d.sessions.renameSession(sessionId, t('orchestrator.title'))
    this.opened(projectId, sessionId)
    return { sessionId, created: true }
  }

  // Stops the task at once, whatever it is doing: its builder, its checkers and a running test round.
  // It gives its slot up and keeps its worktree and branch. Recorded first, so a run that ends on
  // its own after the stop finds the task put aside and leaves it so.
  async putAside(projectId: string, taskId: string): Promise<void> {
    await this.inTurn('put-aside', projectId, async () => {
      const task = this.allowed(projectId, taskId, putAsideRefusal)
      this.d.orchestrators.dispatch(projectId, { type: 'task-put-aside', taskId, at: stamp() })
      await this.stopAll(task)
    })
    await this.slotFreed(projectId)
  }

  // Removes a task put aside with its worktree and branch, whatever is uncommitted in them. If the
  // removal fails part way the task stays, put aside, and deleting it again finishes the job.
  async deleteTask(projectId: string, taskId: string): Promise<void> {
    await this.inTurn('delete-task', projectId, () => this.deleteAside(projectId, taskId))
    await this.slotFreed(projectId)
  }

  // Deletes the author’s put-aside tasks; one failure does not hold the others back, and failures
  // are reported together.
  async clearPutAside(projectId: string): Promise<void> {
    await this.deleteAsideTasks(projectId, (state) =>
      state.tasks.filter(isAuthorAside).map(({ id }) => id)
    )
  }

  // Deletes the tasks the reminder listed that are still due, as Clear all does.
  async deleteForgottenAside(projectId: string, taskIds: string[]): Promise<void> {
    await this.deleteAsideTasks(projectId, (state) =>
      forgottenAside(state, new Date())
        .map(({ id }) => id)
        .filter((id) => taskIds.includes(id))
    )
  }

  keepAside(projectId: string): void {
    this.d.orchestrators.dispatch(projectId, { type: 'aside-kept', at: stamp() })
  }

  private async deleteAsideTasks(
    projectId: string,
    idsOf: (state: OrchestratorState) => string[]
  ): Promise<void> {
    try {
      await this.inTurn('delete-aside-tasks', projectId, async () => {
        const failures: string[] = []
        for (const id of idsOf(this.d.orchestrators.get(projectId)))
          try {
            await this.deleteAside(projectId, id)
          } catch (error) {
            failures.push(messageOf(error))
          }
        if (failures.length > 0) throw new Error(failures.join('\n'))
      })
    } finally {
      await this.slotFreed(projectId)
    }
  }

  // The goal goes at once with all its tasks: builders and runs stop, worktrees and branches are
  // removed. A task already in main stays there. If a removal fails the goal stays with its tasks
  // put aside, and cancelling it again finishes the job.
  async cancelGoal(projectId: string, goalId: string): Promise<void> {
    try {
      await this.inTurn('cancel-goal', projectId, async () => {
        const state = this.d.orchestrators.get(projectId)
        const goal = byId(state.goals, goalId, 'goal')
        if (goal.finishedAt)
          throw new LocalizedError('errors.orchestrator.alreadyFinished', { id: goal.id })
        const open = state.tasks.filter(
          ({ goalId: of, step }) => of === goalId && step !== 'merged'
        )
        for (const { id, status } of open)
          if (status !== 'put-aside')
            this.d.orchestrators.dispatch(projectId, {
              type: 'task-put-aside',
              taskId: id,
              at: stamp()
            })
        for (const task of open) await this.discardWork(projectId, task)
        this.d.orchestrators.dispatch(projectId, { type: 'goal-cancelled', goalId, at: stamp() })
        this.removePlanners(projectId)
        this.finishGoals(projectId)
      })
    } finally {
      await this.slotFreed(projectId)
    }
  }

  // Stops the goals' builders, checkers and test runs at once, as Put aside does, and keeps their
  // worktrees and branches; the freed slots go to the queue once all are held, so no task starts
  // in a slot of a goal about to be held. Recorded first, so a run that ends on its own after the
  // hold finds its task put aside and leaves it so. A planner at work finishes its plan, whose tasks
  // wait for Resume. All goals are checked before any is held.
  async holdGoals(projectId: string, goalIds: readonly string[]): Promise<void> {
    await this.inTurn('hold-goals', projectId, async () => {
      for (const goalId of goalIds) {
        const refusal = holdGoalRefusal(this.d.orchestrators.get(projectId), goalId)
        if (refusal !== null) throw new CommandRefusal(refusal)
      }
      const ids = new Set(goalIds)
      const going = new Set(
        this.d.orchestrators
          .get(projectId)
          .tasks.filter((task) => ids.has(task.goalId) && task.status !== 'put-aside')
          .map(({ id }) => id)
      )
      for (const goalId of ids)
        this.d.orchestrators.dispatch(projectId, { type: 'goal-held', goalId, at: stamp() })
      for (const task of this.d.orchestrators.get(projectId).tasks)
        if (going.has(task.id) && task.putAside === 'held') await this.stopAll(task)
    })
    await this.slotFreed(projectId)
  }

  holdGoal(projectId: string, goalId: string): Promise<void> {
    return this.holdGoals(projectId, [goalId])
  }

  // Only the order of the queue changes; the next freed slot goes by it.
  async moveGoal(projectId: string, goalId: string, move: GoalMove): Promise<void> {
    await this.inTurn('move-goal', projectId, async () => {
      for (const event of goalMoveEvents(
        this.d.orchestrators.get(projectId),
        goalId,
        move,
        stamp()
      ))
        this.d.orchestrators.dispatch(projectId, event)
    })
  }

  // Their tasks go on where they stopped as slots free up, before any new task starts, in the goals'
  // old order. All goals are checked before any is resumed.
  async resumeGoals(projectId: string, goalIds: readonly string[]): Promise<void> {
    await this.inTurn('resume-goals', projectId, async () => {
      const state = this.d.orchestrators.get(projectId)
      for (const goalId of goalIds) {
        const refusal = resumeGoalRefusal(state, goalId)
        if (refusal !== null) throw new CommandRefusal(refusal)
      }
      for (const { id } of state.goals)
        if (goalIds.includes(id))
          this.d.orchestrators.dispatch(projectId, {
            type: 'goal-resumed',
            goalId: id,
            at: stamp()
          })
    })
    await this.startQueued(projectId)
  }

  resumeGoal(projectId: string, goalId: string): Promise<void> {
    return this.resumeGoals(projectId, [goalId])
  }

  resumeAllGoals(projectId: string): Promise<void> {
    return this.resumeGoals(projectId, [...heldGoalIds(this.d.orchestrators.get(projectId))])
  }

  // Its planner goes too, and a plan it gives later is refused because no goal waits for it.
  async deleteGoal(projectId: string, goalId: string): Promise<void> {
    await this.inTurn('delete-goal', projectId, async () => {
      const state = this.d.orchestrators.get(projectId)
      const goal = byId(state.goals, goalId, 'goal')
      const started = startedTasks(state, goal.id)
      if (started.length > 0)
        throw new CommandRefusal(
          tEnglish('orchestrator.agent.refused.deleteStarted', {
            tasks: started.map(({ title }) => title).join(', ')
          })
        )
      this.d.orchestrators.dispatch(projectId, {
        type: 'goal-deleted',
        goalId: goal.id,
        title: goalTitle(goal),
        at: stamp()
      })
      this.removePlanners(projectId)
    })
    await this.startQueued(projectId)
  }

  // The same number the renderer holds, so the held-back line agrees with what starts.
  private macLimit(): TaskLimit {
    return resolveMacLimit(this.d.state().settings.tasksOnThisMac, this.d.heavyWork.autoCeiling())
  }

  async resume(projectId: string, taskId: string): Promise<void> {
    await this.inTurn('resume-task', projectId, async () => {
      const aside = this.allowed(projectId, taskId, resumeRefusal)
      const room = roomOnThisMac(this.macLimit(), this.d.orchestrators.all())
      if (
        !roomToResume(
          this.d.orchestrators.get(projectId),
          aside,
          room,
          this.d.heavyWork.autoCeiling()
        )
      )
        throw new LocalizedError('orchestrator.agent.refused.noSlot', { title: aside.title })
      this.d.orchestrators.dispatch(projectId, { type: 'task-resumed', taskId, at: stamp() })
      await this.goOn(projectId, taskId)
    })
    await this.startQueued(projectId)
  }

  // A task back from put aside goes on at its step. Its own builder may have no account free by
  // now, as for a task that starts.
  private async goOn(projectId: string, taskId: string, carryOnText?: string): Promise<void> {
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    if (task.status !== 'running') return
    if (task.step === 'building' && this.builderOf(task) && !isUnbriefed(task))
      await this.start(projectId, task, carryOnText)
    else await this.continueAt(projectId, task, carryOnText)
  }

  // The held tasks of resumed goals go on before new tasks start, each in a free slot when it needs
  // one, under the same limits and admission as a start. Returns the machine's hold that stopped them.
  private async continueHeld(
    projectId: string,
    reached: readonly LimitReached[]
  ): Promise<MachineHold | null> {
    const room = roomOnThisMac(this.macLimit(), this.d.orchestrators.all())
    const state = this.d.orchestrators.get(projectId)
    for (const task of heldToContinue(state, room, this.d.heavyWork.autoCeiling(), reached)) {
      if (needsSlot(task)) {
        const entry = await this.d.heavyWork.enter('task')
        if (!entry.admitted) return entry.hold
      }
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-resumed',
        taskId: task.id,
        at: stamp()
      })
      try {
        await this.goOn(projectId, task.id, tEnglish('orchestrator.agent.continueHeld'))
      } catch (error) {
        this.failedStart(projectId, task, error)
      }
    }
    return null
  }

  // Try once more: a stuck task carries on at its step, with one more round when it ran out of them.
  // byAuthor: the author asked for it, which alone resets the task's automatic tries.
  async retry(projectId: string, taskId: string, byAuthor = false): Promise<void> {
    await this.inTurn('retry-task', projectId, () => this.retryNow(projectId, taskId, byAuthor))
    await this.startQueued(projectId)
  }

  private async retryNow(projectId: string, taskId: string, byAuthor = false): Promise<void> {
    this.allowed(projectId, taskId, retryRefusal)
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-retried',
      taskId,
      at: stamp(),
      ...(byAuthor && { byAuthor })
    })
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    if (task.status === 'running') await this.continueAt(projectId, task)
  }

  // A stuck task tries again by itself, in the orchestrator's turn. One stopped on its tests or
  // checks takes main in first, as the merge queue does; a conflict goes to its builder to merge.
  // A task whose builder is at work, or with no slot free for it, waits for a later round.
  private async autoRetry(
    projectId: string,
    taskId: string,
    cause: AutoRetryCause,
    main: string
  ): Promise<void> {
    const state = this.d.orchestrators.get(projectId)
    const task = findTask(state, taskId)
    const builder = this.builderOf(task)
    if (builder && this.builderBusy(builder.sessionId, 'checker')) return
    const room = roomOnThisMac(this.macLimit(), this.d.orchestrators.all())
    if (!roomToResume(state, task, room, this.d.heavyWork.autoCeiling())) return
    const taken =
      cause === 'main-moved' && task.check ? await this.takeMain(projectId, task, main) : null
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-auto-retried',
      taskId,
      cause,
      ...(taken &&
        (taken.update.kind === 'conflict'
          ? { fromMain: 'conflict', resolving: { target: taken.target, commit: main } }
          : { fromMain: 'clean' })),
      at: stamp()
    })
    const after = findTask(this.d.orchestrators.get(projectId), taskId)
    if (after.status !== 'running') return
    if (taken?.update.kind === 'conflict')
      await this.carryOn(projectId, after, conflictPrompt(taken.target, taken.update))
    else await this.continueAt(projectId, after)
  }

  // Merges main's tip into the task's branch; a conflict leaves the branch as it was.
  private async takeMain(
    projectId: string,
    task: OrchestratorTask,
    main: string
  ): Promise<{ target: string; update: TargetUpdate }> {
    const molyTask = byId(this.d.state().tasks, task.molyTaskId ?? '', 'task')
    const target = (await this.landsInReady(projectId))
      ? READY_BRANCH
      : defaultBranchOf(molyTask.baseRef)
    const update = await updateFrom(molyTask.worktreePath, main, await this.d.gitEnv(projectId))
    return { target, update }
  }

  private limitLifted(projectId: string, task: OrchestratorTask): boolean {
    const state = this.d.state()
    const { spaceId } = byId(state.projects, projectId, 'project')
    const limits = accountLimits(state, this.d.limits, Date.now, spaceId)
    return hasFreeAccount(state, projectId, task.builder.agent, limits)
  }

  // Queued behind the turn going now, so it may be asked for from inside one.
  private retryStuckSoon(projectId: string): void {
    void this.inTurn('retry-stuck', projectId, () => this.stalls.retryStuck(projectId))
  }

  // A task that was stuck or put aside carries on at the step and phase it stopped at.
  private async continueAt(
    projectId: string,
    task: OrchestratorTask,
    carryOnText?: string
  ): Promise<void> {
    if (task.step === 'building') {
      if (!isUnbriefed(task)) return this.carryOn(projectId, task, carryOnText)
      const molyTask = this.d.state().tasks.find(({ id }) => id === task.molyTaskId)
      try {
        if (!molyTask) throw new Error(t('orchestrator.builderGone'))
        await this.setUpThenGive(projectId, task, molyTask)
      } catch (error) {
        this.failedStart(projectId, task, error)
      }
      return
    }
    if (task.step !== 'checking') return
    switch (task.check?.phase ?? 'tests') {
      case 'tests':
        return this.test(projectId, task.id)
      case 'fixing':
        return this.carryOn(projectId, task, tryAgainPrompt(task.check?.failure))
      // The last read is what stopped it, so the next one decides.
      case 'pull':
        this.d.readPulls(projectId)
        return
      case 'checks': {
        await this.advance(projectId, task.id, 'resume')
        // Checks that came in and moved the task on to its tests leave the builder's tree alone.
        const after = findTask(this.d.orchestrators.get(projectId), task.id)
        if (after.status === 'running' && after.check?.phase === 'checks')
          await this.carryOn(projectId, after, carryOnText)
      }
    }
  }

  // Run again: the whole suite runs on main's tip now, whether or not a run is due.
  async runAllTests(projectId: string): Promise<void> {
    await this.inTurn('run-all-tests', projectId, async () => {
      const main = await this.mainTip(projectId)
      if (!main.commit) throw new LocalizedError('orchestrator.fullRun.noCommit')
      // The author's Run again starts at once, so it holds no share to release.
      this.startMainRun(projectId, main, () => {})
    })
  }

  testProgress(): TestProgress {
    return this.liveTests.current()
  }

  // The run ends as stopped, not failed, and none starts on this commit until main moves.
  async stopFullRun(projectId: string): Promise<void> {
    const run = this.mainRuns.get(projectId)
    if (!run) throw new LocalizedError('orchestrator.fullRun.notRunning')
    run.stop.abort()
    await run.done
  }

  // The worktree, its branch and sessions stay; it becomes a task at its current step. A turn that
  // is running finishes first: its end moves the task on.
  async handOver(taskId: string, built: boolean): Promise<void> {
    // Only the project is read before the turn; the task may change while the job waits.
    const { projectId } = byId(this.d.state().tasks, taskId, 'task')
    return this.inTurn('hand-over-task', projectId, async () => {
      const state = this.d.state()
      const { title } = byId(state.tasks, taskId, 'task')
      const builder = builderForHandOver(state, this.d.orchestrators.get(projectId), taskId)
      // Before a running turn can end, so that end already runs the checks.
      const flow = await this.namedFlow(
        this.d.orchestrators.get(projectId).settings.taskChecks,
        'code'
      )
      await this.d.sessions.takeSkillFlow(
        builder.id,
        flow && { name: flow.name, skills: [...flow.skills], fresh: {} }
      )
      const ids = { goalId: randomUUID(), taskId: randomUUID() }
      this.d.sessions.markBuilder(builder.id)
      const run = { agent: builder.agent, model: null, effort: null }
      for (const event of handOverEvents({ id: taskId, title }, run, ids, stamp()))
        this.d.orchestrators.dispatch(projectId, event)
      if (this.d.orchestrators.get(projectId).settings.fastMode)
        this.reachFastMode(
          workSessions(this.d.state(), projectId).filter((session) => session.taskId === taskId),
          'on'
        )
      // Read again: a turn that ended while the flow was taken found no task to move on.
      const { status } = byId(this.d.state().sessions, builder.id, 'session')
      if (status === 'running' || status === 'queued') return
      if (built) {
        await this.built(projectId, ids.taskId, builder.id)
      } else {
        await this.carryOn(projectId, findTask(this.d.orchestrators.get(projectId), ids.taskId))
      }
    })
  }

  // The author's choice in the hand-over dialog. Gives the commit the session's work was taken from,
  // or null when the whole branch went.
  async give(sessionId: string, way: HandOverWay, built: boolean): Promise<string | null> {
    if (way === 'session') return this.handOverSession(sessionId, built)
    await this.handOver(byId(this.d.state().sessions, sessionId, 'session').taskId, built)
    return null
  }

  // The session's work goes on in a task of the orchestrator's own, started from the tip of the
  // session's branch, so its merge removes only what the hand-over made: the session's task, branch,
  // folder and other sessions stay. An agent session is tied to the folder it started in, so a fresh
  // builder on the session's run carries it on, its conversation riding along with whatever prompt
  // comes first: the brief, or for work handed over as built, a check's fix request. Gives the
  // commit it started from.
  private async handOverSession(sessionId: string, built: boolean): Promise<string> {
    const { taskId } = byId(this.d.state().sessions, sessionId, 'session')
    // Only the project is read before the turn; the task may change while the job waits.
    const { projectId } = byId(this.d.state().tasks, taskId, 'task')
    return this.inTurn('hand-over-session', projectId, async () => {
      const state = this.d.state()
      const from = byId(state.tasks, taskId, 'task')
      const handed = sessionForHandOver(state, this.d.orchestrators.get(projectId), sessionId)
      const { repoPath } = byId(state.projects, projectId, 'project')
      const startAt = await branchTip(repoPath, from.branch, await this.d.gitEnv(projectId))
      if (!startAt)
        throw new LocalizedError('orchestrator.handOver.noBranch', { branch: from.branch })
      const run = runOf(handed)
      const created = await this.d.sessions.createTask(
        { projectId, title: handed.name, agent: handed.agent, orchestrated: true, startAt },
        await this.builderOptions(projectId, run)
      )
      const ids = { goalId: randomUUID(), taskId: randomUUID() }
      const source = { kind: 'session' as const, sessionId, sessionTitle: handed.name }
      for (const event of handOverEvents(created.task, run, ids, stamp(), source, built))
        this.d.orchestrators.dispatch(projectId, event)
      const task = findTask(this.d.orchestrators.get(projectId), ids.taskId)
      try {
        await this.d.sessions.enqueue(created.session.id, {
          origin: 'transfer',
          text: handedContext(handed, from.branch, await this.conversationOf(sessionId)),
          startsTurn: false
        })
        await this.setUpThenGive(projectId, task, created.task)
      } catch (error) {
        this.failedStart(projectId, task, error)
      }
      return startAt
    })
  }

  private async conversationOf(sessionId: string): Promise<HandedConversation> {
    const items = this.d.sessions.transcriptSnapshot(sessionId)
    if (items.length > 0) return handedConversation(items)
    return { kind: 'summary', text: await this.d.sessions.savedSummary(sessionId) }
  }

  // Looks again for tickets to take, for the times nothing else in the project has happened, and
  // says what happened once the end of the day has passed.
  async checkSources(projectIds: readonly string[]): Promise<void> {
    for (const projectId of projectIds) {
      if (!this.d.orchestrators.canAct(projectId)) continue
      this.summarise(projectId, false)
      this.followWaits(projectId)
      await this.inTurn('retry-stuck', projectId, () => this.stalls.retryStuck(projectId))
      await this.startQueued(projectId)
    }
    this.armClock()
  }

  // A builder asked the author with its question tool: only its task waits, until the author
  // answers or the set time runs out.
  questionAsked(
    sessionId: string,
    question: Omit<OrchestratorQuestion, 'taskId' | 'askedAt' | 'answer'>
  ): void {
    const found = this.builderTask(sessionId)
    if (!found) return
    this.d.orchestrators.dispatch(found.projectId, {
      type: 'question-asked',
      question: { ...question, taskId: found.task.id },
      at: stamp()
    })
    this.armClock()
  }

  // The author answered the question in the builder's own chat.
  questionAnswered(questionId: string, answer: string): void {
    for (const state of this.d.orchestrators.all())
      if (state.questions.some(({ id, answer }) => id === questionId && answer === null)) {
        this.authorAnswered(state.projectId, questionId, answer)
        return
      }
  }

  // The author's answer from the question's card reaches its builder.
  async answerQuestion(projectId: string, questionId: string, answer: string): Promise<void> {
    const question = byId(this.d.orchestrators.get(projectId).questions, questionId, 'question')
    this.authorAnswered(projectId, questionId, answer)
    await this.deliver(
      projectId,
      question,
      answer,
      tEnglish('quickReplies.restoredAnswer', { question: question.text, answer })
    )
  }

  // A builder that carries on after waiting takes its task back to work.
  turnStarted(sessionId: string): void {
    const state = this.d.state()
    const session = state.sessions.find(({ id }) => id === sessionId)
    const molyTask = state.tasks.find(({ id }) => id === session?.taskId)
    if (!molyTask?.builderSessionId || !this.d.orchestrators.canAct(molyTask.projectId)) return
    if (orchestratorConversation(state, molyTask.builderSessionId) !== sessionId) return
    const task = this.d.orchestrators
      .get(molyTask.projectId)
      .tasks.find((one) => one.molyTaskId === molyTask.id && one.status === 'waits-until')
    if (task)
      this.d.orchestrators.dispatch(molyTask.projectId, {
        type: 'task-resumed',
        taskId: task.id,
        at: stamp()
      })
  }

  // The author keeps or skips a lesson a finished goal proposed.
  decideLesson(projectId: string, lessonId: string, kept: boolean): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'lesson-decided',
      lessonId,
      kept,
      at: stamp()
    })
  }

  async restoreSetAside(projectId: string): Promise<void> {
    await this.d.orchestrators.restore(projectId)
    await this.reconcile(projectId)
    await this.startQueued(projectId)
    this.armClock()
  }

  async startOver(projectId: string): Promise<void> {
    this.d.orchestrators.startOver(projectId)
    await this.startQueued(projectId)
  }

  async setLinearLabel(projectId: string, label: string): Promise<void> {
    this.d.orchestrators.dispatch(projectId, {
      type: 'settings-changed',
      at: stamp(),
      settings: { linearLabel: label.trim() }
    })
    await this.startQueued(projectId)
  }

  async setTakesWorkFrom(projectId: string, takesWorkFrom: WorkSource): Promise<void> {
    this.d.orchestrators.dispatch(projectId, {
      type: 'settings-changed',
      at: stamp(),
      settings: { takesWorkFrom }
    })
    await this.startQueued(projectId)
  }

  setFastMode(
    projectId: string,
    choice: FastModeChoice,
    before?: Pick<OrchestratorSettings, 'fastMode'>
  ): void {
    const sessions = workSessions(this.d.state(), projectId)
    const until =
      choice === 'until-reset'
        ? nearestWeeklyReset(sessions, (id) => this.d.limits.snapshot(id), Date.now())
        : null
    if (choice === 'until-reset' && until === null) throw new NoFastModeReset()
    const fastMode = choice === 'off' ? null : { until }
    this.d.orchestrators.dispatch(projectId, {
      type: 'settings-changed',
      at: stamp(),
      settings: { fastMode },
      ...(before === undefined ? {} : { before })
    })
    this.reachFastMode(sessions, fastMode ? 'on' : 'off')
    this.armClock()
  }

  // Sessions whose agent is not running take it from fastStartOptions when it starts.
  private reachFastMode(sessions: readonly Session[], value: 'on' | 'off'): void {
    for (const { id } of sessions)
      this.d.sessions
        .setOfferedOption(id, FAST_OPTION, value)
        .catch((error: unknown) =>
          this.d.report(t('orchestrator.fastMode.failed', { message: messageOf(error) }))
        )
  }

  private endFastMode(projectId: string): void {
    if (!this.d.orchestrators.canAct(projectId)) return
    const { fastMode } = this.d.orchestrators.get(projectId).settings
    const until = fastMode?.until
    if (!until || !fastModeOver(fastMode, Date.now())) return
    const sessions = workSessions(this.d.state(), projectId)
    this.d.orchestrators.dispatch(projectId, { type: 'fast-mode-lapsed', until, at: stamp() })
    this.reachFastMode(sessions, 'off')
    this.announceFastModeLapse(projectId)
  }

  // Said once; with no conversation yet, it waits for one.
  private announceFastModeLapse(projectId: string): void {
    const until = this.d.orchestrators.get(projectId).fastModeLapsed
    const sessionId = this.conversation(projectId)
    if (until === undefined || !sessionId) return
    this.d.sessions.notice(
      sessionId,
      t('orchestrator.line.fastModeLapsed', { time: clockTime(until) })
    )
    this.d.orchestrators.dispatch(projectId, { type: 'fast-mode-lapse-announced', at: stamp() })
  }

  // What a starting session asks of its agent: fast mode, for a session of work it is on for.
  fastStartOptions(sessionId: string): Record<string, string> {
    const state = this.d.state()
    const session = state.sessions.find(({ id }) => id === sessionId)
    const projectId = state.tasks.find(({ id }) => id === session?.taskId)?.projectId
    if (projectId === undefined || !this.d.orchestrators.canAct(projectId)) return {}
    const { fastMode } = this.d.orchestrators.get(projectId).settings
    if (
      !fastMode ||
      fastModeOver(fastMode, Date.now()) ||
      !workSessions(state, projectId).some(({ id }) => id === sessionId)
    )
      return {}
    return { [FAST_OPTION]: 'on' }
  }

  async setLimits(projectId: string, limits: OrchestratorLimits): Promise<void> {
    this.d.orchestrators.dispatch(projectId, {
      type: 'settings-changed',
      at: stamp(),
      settings: limits
    })
    await this.startQueued(projectId)
  }

  // Merges the task and the ready tasks it depends on, in order; a merge that conflicts sends its
  // task back to its builder, and the rest wait for it, as they wait for one that went to a pull
  // request. What the merges free starts afterwards. Files outside git in the way of one of them
  // stop the Accept there and are given back with that task; setAsideFor, the task the author then
  // chose to set them aside for, moves them out of the way for that task alone.
  async accept(
    projectId: string,
    taskId: string,
    setAsideFor?: string
  ): Promise<FilesInTheWay | null> {
    // A task can read ready while its builder's ended turn still closes. Waited for outside the
    // queue, which a turn-end handler may itself wait for.
    await Promise.all(
      this.acceptable(projectId, taskId).map(({ molyTaskId }) =>
        molyTaskId === null ? undefined : this.d.sessions.endedTurnsClosed(molyTaskId)
      )
    )
    const inTheWay = await this.inTurn('accept', projectId, () =>
      this.acceptInOrder(projectId, this.acceptable(projectId, taskId), setAsideFor)
    )
    // Not waited for, so a slow Linear never holds up the author's Accept.
    void this.startQueued(projectId)
    return inTheWay
  }

  // The author's accept asked through the orchestrator. While an agent still works in the task or
  // one it needs, it is marked and waits: mergeReadyTasks accepts it once they all stop.
  async acceptOrWait(projectId: string, taskId: string): Promise<FilesInTheWay | null> {
    const outcome = await this.inTurn(
      'accept-or-wait',
      projectId,
      async (): Promise<FilesInTheWay | null> => {
        const order = this.acceptable(projectId, taskId)
        try {
          if (!this.agentsAtWork(order)) return await this.acceptInOrder(projectId, order)
        } catch (error) {
          // An agent that started while the accept read git refuses its lock; the accept waits for it.
          if (!this.agentsAtWork(order)) throw error
        }
        this.d.orchestrators.dispatch(projectId, { type: 'task-accept-asked', taskId, at: stamp() })
        return null
      }
    )
    void this.startQueued(projectId)
    return outcome
  }

  private acceptable(projectId: string, taskId: string): OrchestratorTask[] {
    const accepted = acceptOrder(this.d.orchestrators.get(projectId), taskId)
    if ('refusal' in accepted) throw new Error(accepted.refusal)
    return accepted.order
  }

  private agentsAtWork(order: readonly OrchestratorTask[]): boolean {
    return order.some(
      ({ molyTaskId }) => molyTaskId !== null && this.d.sessions.taskBusy(molyTaskId)
    )
  }

  private async acceptInOrder(
    projectId: string,
    order: readonly OrchestratorTask[],
    setAsideFor?: string
  ): Promise<FilesInTheWay | null> {
    for (const { id } of order) {
      // A merge sends the ready tasks built on it to take main in and test again, so those, and
      // the tasks after them, wait until they are ready again.
      const task = findTask(this.d.orchestrators.get(projectId), id)
      if (task.step !== 'ready') return null
      // Only the accepted task itself, last in the order, can be held: held dependencies are done for it.
      if (task.noChangeFound) {
        await this.closeFound(projectId, id)
        return null
      }
      if (await this.settleUnchanged(projectId, id, this.unchangedMode(projectId, task))) continue
      this.batches.stop(id)
      const merged = await this.merge(projectId, id, 'author', setAsideFor === id)
      if (merged.kind === 'in-the-way')
        return { taskId: id, title: task.title, files: merged.differing }
      if (merged.kind !== 'merged') return null
    }
    return null
  }

  // The turn-end event comes before a session reads idle, so an accept the author asked for while
  // agents worked is tried again from here.
  sessionSettled(sessionId: string): void {
    const state = this.d.state()
    const session = state.sessions.find(({ id }) => id === sessionId)
    const molyTask = state.tasks.find(({ id }) => id === session?.taskId)
    if (this.disposed || !molyTask || !this.d.orchestrators.canAct(molyTask.projectId)) return
    const { tasks } = this.d.orchestrators.get(molyTask.projectId)
    if (tasks.some(({ acceptAskedAt }) => acceptAskedAt !== undefined))
      void this.startQueued(molyTask.projectId)
  }

  async closeUnchanged(projectId: string, taskId: string): Promise<void> {
    await this.inTurn('close-unchanged', projectId, async () => {
      this.allowed(projectId, taskId, unchangedRefusal)
      await this.closeFound(projectId, taskId)
    })
    void this.startQueued(projectId)
  }

  // Its builder gets another turn; what it commits then goes through checks as a fix does.
  async sendBackUnchanged(projectId: string, taskId: string): Promise<void> {
    await this.inTurn('send-back-unchanged', projectId, async () => {
      this.allowed(projectId, taskId, unchangedRefusal)
      this.backToFixing(projectId, taskId)
      await this.carryOn(
        projectId,
        findTask(this.d.orchestrators.get(projectId), taskId),
        tEnglish('orchestrator.agent.noChangeSentBack')
      )
    })
  }

  private backToFixing(projectId: string, taskId: string): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-checking',
      taskId,
      phase: 'fixing',
      at: stamp()
    })
  }

  // Undo this merge: main goes back to its commit from before the merge while nothing landed after
  // it; otherwise, once the author agrees, a commit takes the merge out.
  undoMerge(projectId: string, taskId: string, revert: boolean): Promise<UndoMergeOutcome> {
    return this.inTurn('undo-merge', projectId, async () => {
      const task = findTask(this.d.orchestrators.get(projectId), taskId)
      const { merge, title } = task
      if (!merge) throw new Error(noUndoRecord(task))
      const { repoPath } = byId(this.d.state().projects, projectId, 'project')
      const env = await this.d.gitEnv(projectId)
      const facts = await readUndoFacts(repoPath, merge, env)
      const decided = undoStep(this.d.orchestrators.get(projectId), taskId, facts)
      if ('refusal' in decided) throw new Error(decided.refusal)
      if (decided.step === 'revert' && !revert) return 'needs-revert'
      const { target, branch } = merge
      let done: boolean
      try {
        done = await takeOut(repoPath, merge, decided.step, env)
      } catch (error) {
        throw new Error(
          t('orchestrator.undo.failed', { title, target, reason: gitFailureReason(error) }),
          { cause: error }
        )
      }
      if (!done)
        throw new CommandRefusal(t('orchestrator.undo.refused.revertConflict', { title, target }))
      this.d.orchestrators.dispatch(projectId, {
        type: 'merge-undone',
        taskId,
        how: decided.step,
        branch,
        target,
        at: stamp()
      })
      return 'undone'
    })
  }

  // Which ready-to-send tasks already hold another's work, so a split keeps them together.
  async sendingCarries(projectId: string): Promise<Carries> {
    const { repoPath, env, start } = await this.sendingFrom(projectId)
    return this.carries(projectId, repoPath, start, env)
  }

  // Opens the author's split. It is checked in the turn that sends it; every group is built on
  // GitHub's main before any is pushed, so a conflict opens no pull request at all.
  sendPulls(projectId: string, split: readonly (readonly string[])[]): Promise<SentPull[]> {
    return this.inTurn('send-pulls', projectId, async () => {
      const { gh, repoPath, env, target, start } = await this.sendingFrom(projectId)
      const state = this.d.orchestrators.get(projectId)
      const checked = checkSplit(state, await this.carries(projectId, repoPath, start, env), split)
      if ('refusal' in checked) throw new Error(checked.refusal)
      const tested = await branchTip(repoPath, READY_BRANCH, env)
      for (const task of checked.groups.flatMap(({ tasks }) => tasks)) {
        const refusal = sendRefusal(state, task, tested)
        if (refusal) throw new Error(refusal)
      }
      const built: { group: SendGroup; commit: string }[] = []
      for (const group of checked.groups) {
        const tips = group.tasks.map(({ id, merge }) => ({
          id,
          branch: merge.branch,
          tip: merge.tip
        }))
        const result = await mergeTips(repoPath, start, target, tips, env)
        if ('conflict' in result)
          throw new Error(
            tEnglish('orchestrator.send.conflict', {
              title: findTask(state, result.conflict).title,
              group: group.title,
              target
            })
          )
        built.push({ group, commit: result.commit })
      }
      const sent: SentPull[] = []
      for (const { group, commit } of built) {
        const taskIds = group.tasks.map(({ id }) => id)
        try {
          // Named by its commit, so a branch left on GitHub by a failed try never blocks the next.
          const branch = `${READY_BRANCH}-${commit.slice(0, 12)}`
          await pushCommit(repoPath, commit, branch, env)
          const body = group.tasks
            .map(({ title, outcome }) => tEnglish('orchestrator.send.bodyTask', { title, outcome }))
            .join('\n')
          const { number, url } = await gh.open({ branch, target, title: group.title, body })
          const at = stamp()
          this.d.orchestrators.dispatch(projectId, {
            type: 'group-sent',
            group: {
              number,
              url,
              branch,
              target,
              head: commit,
              pushedAt: at,
              taskIds,
              remarks: 0,
              failedRounds: 0
            },
            at
          })
          sent.push({ title: group.title, url, taskIds })
        } catch (error) {
          if (sent.length === 0) throw error
          throw new Error(
            tEnglish('orchestrator.send.partly', {
              title: group.title,
              reason: messageOf(error),
              opened: sent.map(({ title, url }) => `${title} (${url})`).join(', ')
            }),
            { cause: error }
          )
        }
      }
      this.d.readPulls(projectId)
      return sent
    })
  }

  private async sendingFrom(projectId: string): Promise<{
    gh: PullRequestGh
    repoPath: string
    env: NodeJS.ProcessEnv
    target: string
    start: string
  }> {
    const gh = await this.d.pullRequests(projectId)
    if (!gh) throw new CommandRefusal(tEnglish('orchestrator.send.refused.noGithub'))
    const { repoPath } = byId(this.d.state().projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    const target = defaultBranchOf(await repoBaseRef(repoPath, env))
    try {
      return { gh, repoPath, env, target, start: await fetchTarget(repoPath, target, env) }
    } catch (error) {
      throw new Error(
        tEnglish('orchestrator.send.githubUnread', { reason: gitFailureReason(error) }),
        {
          cause: error
        }
      )
    }
  }

  private carries(
    projectId: string,
    repoPath: string,
    start: string,
    env: NodeJS.ProcessEnv
  ): Promise<Carries> {
    const tips = readyToSend(this.d.orchestrators.get(projectId)).map(({ id, merge }) => ({
      id,
      tip: merge.tip
    }))
    return heldTips(repoPath, tips, start, env)
  }

  // Merges a sent pull request on GitHub; only the author asks for it.
  async mergeSent(projectId: string, number: number): Promise<void> {
    await this.inTurn('merge-pull', projectId, () =>
      this.sentPulls.merge(projectId, number, this.openPulls(projectId))
    )
    void this.startQueued(projectId)
  }

  // The author names the task whose builder fixes what a sent pull request needs.
  fixSent(projectId: string, number: number, taskId: string): Promise<void> {
    return this.inTurn('assign-pull-fix', projectId, () =>
      this.sentPulls.assignFix(projectId, number, taskId, this.openPulls(projectId))
    )
  }

  // The branches of the sent pull requests Moly follows, which the watcher keeps reading.
  sentBranches(projectId: string): string[] {
    return this.d.orchestrators.canAct(projectId) ? this.sentPulls.branches(projectId) : []
  }

  // Each read of the pull request watcher moves on the tasks whose pull request waits for GitHub,
  // and the pull requests sent with ready-to-send tasks. Never rejects.
  async pullsRead(view: PullRequestsView): Promise<void> {
    this.pulls = view
    for (const projectId of Object.keys(view.repositories)) {
      if (this.disposed || !this.d.orchestrators.canAct(projectId)) continue
      // A failed read tells nothing of the pull requests, so none of them moves on it.
      if (view.repositories[projectId]?.kind !== 'read') continue
      const { tasks, sent } = this.d.orchestrators.get(projectId)
      if (!tasks.some(waitsOnPull) && !sent.some(followed)) continue
      const moved = await this.inTurn('follow-pulls', projectId, async () => {
        let any = false
        for (const { id } of this.d.orchestrators.get(projectId).tasks.filter(waitsOnPull))
          if (await this.followPull(projectId, id)) any = true
        if (await this.sentPulls.follow(projectId, this.openPulls(projectId))) any = true
        return any
      })
      if (moved) void this.startQueued(projectId)
    }
  }

  private openPulls(projectId: string): PullRequest[] {
    const repository = this.pulls.repositories[projectId]
    return repository?.kind === 'read' ? repository.pulls : []
  }

  // Resolves once the checks a built task needs have started, so the builder is never nudged about
  // checks that other sessions run.
  async onTurnEnd(turn: TurnEnd): Promise<void> {
    const state = this.d.state()
    const session = state.sessions.find(({ id }) => id === turn.sessionId)
    const molyTask = state.tasks.find(({ id }) => id === session?.taskId)
    if (session && molyTask?.orchestratorHome) {
      if (session.checker) await this.planChecked(session.id)
      else this.plannerTurnEnded(molyTask.projectId, turn, session.agent)
      return
    }
    if (!session || !molyTask || !this.d.orchestrators.canAct(molyTask.projectId)) return
    const { projectId } = molyTask
    const fixing = this.sentPulls.fixedBy(projectId, molyTask.id)
    if (fixing !== null) {
      if (molyTask.builderSessionId !== turn.sessionId) return
      const outcome = afterBuilderTurn(turn, session.agent)
      if (outcome === 'working') return
      // Held until a limit lifts, the builder carries on by itself then.
      if (outcome !== 'built' && session.pausedUntil) return
      const failure =
        outcome === 'built'
          ? null
          : outcome === 'not-started'
            ? notStartedReason(session.agent, turn.error)
            : t('orchestrator.sentPull.fixStuck')
      await this.inTurn('pull-fix-ended', projectId, () =>
        this.sentPulls.fixTurnEnded(projectId, fixing, failure)
      ).catch((error: unknown) => this.d.report(messageOf(error)))
      return
    }
    const task = workingTask(this.d.orchestrators.get(projectId), molyTask.id)
    if (!task) return
    if (session.checker) {
      if (task.step !== 'checking') return
      if (afterBuilderTurn(turn, session.agent) === 'connection')
        this.waitForConnection(projectId, task)
      else await this.advance(projectId, task.id, 'checker')
      return
    }
    // Other sessions the author opens in the task's worktree do not move it.
    if (molyTask.builderSessionId !== turn.sessionId) return
    const outcome = afterBuilderTurn(turn, session.agent)
    if (outcome === 'working') return
    // Held until a limit lifts, the builder carries on by itself then.
    if (outcome !== 'built' && session.pausedUntil) {
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-waits',
        taskId: task.id,
        until: session.pausedUntil,
        at: stamp()
      })
      return
    }
    if (outcome === 'connection') this.waitForConnection(projectId, task)
    else if (outcome === 'stuck' || outcome === 'not-started') {
      // While Moly Lab quits every start is refused; the start is made again after the restart.
      if (outcome === 'not-started' && this.leaving()) return
      const reason =
        outcome === 'not-started' ? notStartedReason(session.agent, turn.error) : undefined
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-stuck',
        taskId: task.id,
        kind: stopKindOf(turn.error, session.agent),
        reason,
        at: stamp()
      })
      void this.slotFreed(projectId)
    } else if (task.step === 'building') {
      // The turn was the author's own: the task itself is still to come, or waits behind it.
      if (this.installs.has(task.id) || this.promptQueued(turn.sessionId)) return
      if (isUnbriefed(task))
        await this.inTurn('brief-builder', projectId, () => this.giveUnbriefed(projectId, task.id))
      else await this.built(projectId, task.id, turn.sessionId)
    } else await this.advance(projectId, task.id, 'builder')
  }

  // The task keeps its slot while it waits.
  private waitForConnection(projectId: string, task: OrchestratorTask): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-waits-connection',
      taskId: task.id,
      at: stamp()
    })
  }

  // The builder's own recovery may have resumed it already; then the task only follows it.
  async connectionBack(projectIds: readonly string[]): Promise<void> {
    for (const projectId of projectIds) {
      if (this.disposed || !this.d.orchestrators.canAct(projectId)) continue
      const waiting = this.d.orchestrators
        .get(projectId)
        .tasks.filter(({ status }) => status === 'waits-connection')
      for (const { id } of waiting) {
        await this.inTurn('connection-back', projectId, async () => {
          const task = this.d.orchestrators.get(projectId).tasks.find((one) => one.id === id)
          if (task?.status !== 'waits-connection') return
          const builder = this.builderOf(task)
          if (task.step === 'building' && builder && this.builderBusy(builder.sessionId, 'checker'))
            this.resumeTask(projectId, id)
          else await this.retryNow(projectId, id)
        }).catch((error: unknown) => this.d.report(messageOf(error)))
        await this.startQueued(projectId)
      }
      if (this.disposed) return
      await this.inTurn('retry-stuck', projectId, () => this.stalls.retryStuck(projectId, true))
      await this.startQueued(projectId)
    }
  }

  private resumeTask(projectId: string, taskId: string): void {
    this.d.orchestrators.dispatch(projectId, { type: 'task-resumed', taskId, at: stamp() })
  }

  // Checks each task against its worktree, branch and builder and follows what is true. Never
  // rejects: a project that cannot be read is reported and left as it was.
  async reconcile(projectId: string): Promise<void> {
    // A planner handed over to a new session plans on in it.
    const planning = this.inTurn('plan-goals', projectId, () =>
      this.planWaiting(projectId, (sessionId) => {
        const state = this.d.state()
        const planner = orchestratorConversation(state, sessionId)
        return planner === null || !builderIsAlive(state, planner)
      })
    )
    const tasks = this.inTurn('reconcile-tasks', projectId, async () => {
      try {
        await this.sentPulls.recover(projectId)
        await this.reconcileNow(projectId)
      } catch (error) {
        this.d.report(messageOf(error))
      }
    })
    await Promise.all([planning, tasks, this.checkPlans(projectId)])
    await this.startQueued(projectId)
  }

  async reconcileAll(projectIds: readonly string[]): Promise<void> {
    for (const projectId of projectIds)
      if (this.d.orchestrators.canAct(projectId)) await this.reconcile(projectId)
    this.armClock()
    if (!this.disposed) this.stalls.start()
  }

  // Test runs are stopped; their tasks stay as they are and run the tests again after a restart.
  async dispose(): Promise<void> {
    this.disposed = true
    if (this.clock) clearTimeout(this.clock)
    for (const drop of this.roomWaits.values()) drop()
    this.roomWaits.clear()
    await this.stalls.dispose()
    this.liveTests.dispose()
    for (const run of this.testRuns.values()) run.abort()
    for (const { stop } of this.mainRuns.values()) stop.abort()
    await Promise.all([
      ...this.advancing.values(),
      ...this.testing.values(),
      this.installs.dispose(),
      ...this.moves,
      ...[...this.mainRuns.values()].map(({ done }) => done),
      this.batches.dispose()
    ])
    await this.turns.settled()
  }

  // Runs inside a turn. A planner that stopped part way through a quit carries on; every other goal
  // that the test picks gets a new planner. Never rejects.
  private async planWaiting(
    projectId: string,
    needsPlanner: (plannerSessionId: string | null) => boolean
  ): Promise<void> {
    if (!this.d.orchestrators.canAct(projectId)) return
    for (const goal of this.d.orchestrators.get(projectId).goals) {
      if (goal.plan.state !== 'planning' || !needsPlanner(goal.plan.plannerSessionId)) continue
      const state = this.d.state()
      const planner = orchestratorConversation(state, goal.plan.plannerSessionId)
      const held = state.sessions.find(({ id }) => id === planner)
      if (held?.quitWork)
        await this.d.sessions.resumeQuitWork(held.id).catch((error: unknown) => {
          if (!this.leaving()) this.failPlan(projectId, goal.id, 'stopped', error)
        })
      else if (goal.heldAt === undefined) await this.startPlanner(projectId, goal)
    }
    this.removePlanners(projectId)
  }

  // Gives the summary that is owed, when something happened to put in it.
  private summarise(projectId: string, opened: boolean): void {
    const state = this.d.orchestrators.get(projectId)
    const now = new Date()
    const kind = sinceDue(state, now, opened)
    const summary = kind && sinceSummary(state, now)
    if (kind && summary)
      this.d.orchestrators.dispatch(projectId, {
        type: 'since-summarised',
        kind,
        summary,
        at: stamp()
      })
  }

  // A goal whose tasks are all in main gets its summary and lessons once.
  private finishGoals(projectId: string): void {
    for (const goal of finishedGoals(this.d.orchestrators.get(projectId))) {
      const state = this.d.orchestrators.get(projectId)
      const at = stamp()
      this.d.orchestrators.dispatch(projectId, {
        type: 'goal-finished',
        goalId: goal.id,
        summary: goalSummary(state, goal, at),
        lessons: lessonProposals(state, goal, randomUUID),
        at
      })
    }
  }

  private authorAnswered(projectId: string, questionId: string, answer: string): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'question-answered',
      questionId,
      answer,
      by: 'author',
      at: stamp()
    })
    this.armClock()
  }

  // Each due question is read afresh after every delivery, since an answer or another run of this
  // may have settled it meanwhile.
  private async decideQuestions(): Promise<void> {
    for (;;) {
      const now = new Date()
      const due = this.d.orchestrators
        .all()
        .flatMap((state) => dueQuestions(state, now).map((question) => ({ state, question })))[0]
      if (!due) break
      const { state, question } = due
      // The recorded answer is replayed to agents in the task's history, so it stays English.
      const event = timeoutEvent(
        question,
        tEnglish('orchestrator.question.ownChoice'),
        now.toISOString()
      )
      this.d.orchestrators.dispatch(state.projectId, event)
      const told =
        question.suggested === null
          ? tEnglish('orchestrator.agent.question.ownChoice', { question: question.text })
          : tEnglish('orchestrator.agent.question.decided', {
              question: question.text,
              answer: question.suggested
            })
      const builder = await this.deliver(
        state.projectId,
        question,
        question.suggested ?? told,
        told
      )
      if (builder)
        this.notice(
          builder.sessionId,
          t('orchestrator.question.decidedNotice', {
            agent: builder.name,
            answer: question.suggested ?? t('orchestrator.question.ownChoice')
          })
        )
    }
    this.armClock()
  }

  private armClock(): void {
    if (this.clock) clearTimeout(this.clock)
    this.clock = null
    if (this.disposed) return
    const states = this.d.orchestrators.all()
    const fastEnds = states.flatMap((state) => {
      const end = fastModeEnd(state.settings.fastMode)
      return end === null || !this.d.orchestrators.canAct(state.projectId)
        ? []
        : [{ projectId: state.projectId, end }]
    })
    const deadlines = [nextDeadline(states)?.getTime(), ...fastEnds.map(({ end }) => end)]
    const soonest = Math.min(...deadlines.filter((one) => one !== undefined))
    if (soonest === Infinity) return
    const wait = Math.min(Math.max(0, soonest - Date.now()), MAX_TIMER_MS)
    this.clock = setTimeout(() => {
      this.clock = null
      for (const { projectId } of fastEnds) this.endFastMode(projectId)
      void this.decideQuestions()
    }, wait)
  }

  // The answer goes to the question's builder: in place while it still waits on that question,
  // otherwise as a message; a task put aside is not prompted, it asks again when resumed. Never rejects: an answer that cannot reach it is reported.
  private async deliver(
    projectId: string,
    question: OrchestratorQuestion,
    answer: string,
    otherwise: string
  ): Promise<{ sessionId: string; name: string } | null> {
    const task = findTask(this.d.orchestrators.get(projectId), question.taskId)
    if (task.status === 'put-aside') return null
    const builder = this.builderOf(task)
    const session = this.d.state().sessions.find(({ id }) => id === builder?.sessionId)
    if (!builder || !session) {
      this.d.report(
        t('orchestrator.continueFailed', {
          title: task.title,
          message: t('orchestrator.builderGone')
        })
      )
      return null
    }
    try {
      await this.d.sessions.answerQuestion(builder.sessionId, question.id, answer, otherwise)
    } catch (error) {
      this.d.report(
        t('orchestrator.continueFailed', { title: task.title, message: messageOf(error) })
      )
    }
    return { sessionId: session.id, name: session.name }
  }

  // The working task whose builder this session is.
  // A builder fixing failed tests gets no checkers: only the tests check its fix.
  fixingTests(builderId: string): boolean {
    return this.builderTask(builderId)?.task.check?.fixingTests === true
  }

  whoReviews(builderId: string): Run | null {
    const found = this.builderTask(builderId)
    return found ? this.d.orchestrators.get(found.projectId).settings.whoReviews : null
  }

  private builderTask(sessionId: string): { projectId: string; task: OrchestratorTask } | null {
    const molyTask = this.d
      .state()
      .tasks.find(({ builderSessionId }) => builderSessionId === sessionId)
    if (!molyTask || !this.d.orchestrators.canAct(molyTask.projectId)) return null
    const task = workingTask(this.d.orchestrators.get(molyTask.projectId), molyTask.id)
    return task ? { projectId: molyTask.projectId, task } : null
  }

  // A waiting task follows its builder: the time it continues moves with the limit's, and a
  // builder no longer held means the task is at work again.
  private followWaits(projectId: string): void {
    for (const task of this.d.orchestrators.get(projectId).tasks) {
      if (task.status !== 'waits-until') continue
      const builder = this.builderOf(task)
      const until = this.d.state().sessions.find(({ id }) => id === builder?.sessionId)?.pausedUntil
      if (until === undefined) continue
      if (until === null) this.resumeTask(projectId, task.id)
      else if (until !== task.waitsUntil)
        this.d.orchestrators.dispatch(projectId, {
          type: 'task-waits',
          taskId: task.id,
          until,
          at: stamp()
        })
    }
  }

  // What the task's sessions cost, kept on the task before they go. Nothing when they reported none.
  private recordedCost(molyTaskId: string | null | undefined): { cost?: SessionCost } {
    const cost = sessionsCost(this.d.state().sessions, molyTaskId, dayOf(new Date()))
    return cost ? { cost } : {}
  }

  // The remarks of skill checks that the task's builder applied.
  private checkRemarksFixed(builderId: string | undefined): number {
    const session = this.d.state().sessions.find(({ id }) => id === builderId)
    return (session?.work?.items ?? []).reduce((sum, { counts }) => sum + counts.applied, 0)
  }

  // A start that quitting refuses is made again when the project is reconciled after the restart,
  // with the goal alone: so one that carries the author's changes still fails where it can be seen.
  private async startPlanner(
    projectId: string,
    goal: OrchestratorGoal,
    changes?: string
  ): Promise<void> {
    const prompt =
      changes === undefined ? plannerPrompt(goal) : `${plannerPrompt(goal)}\n\n${changes}`
    try {
      const sessionId = await this.plannerSession(projectId, goal)
      this.d.orchestrators.dispatch(projectId, {
        type: 'planner-started',
        goalId: goal.id,
        sessionId,
        at: stamp()
      })
      await this.d.sessions.sendPrompt(sessionId, prompt)
    } catch (error) {
      if (changes !== undefined || !this.leaving())
        this.failPlan(projectId, goal.id, 'not-started', error)
    }
    this.removePlanners(projectId)
  }

  // Planners run in the orchestrator's home worktree, brought up to date first. With a plan check
  // set, the planner's plan is checked in fresh sessions over its plan document.
  private async plannerSession(projectId: string, goal: OrchestratorGoal): Promise<string> {
    const { planChecks, whoBuilds } = this.d.orchestrators.get(projectId).settings
    const { agent, model, effort } = whoBuilds.planner
    await this.catchUpHome(projectId)
    const flow = await this.freshFlow(planChecks, 'plan', {
      document: planDocumentPath(goal.id)
    })
    const options = {
      ...this.d.startOptions(projectId, agent),
      ...flow,
      model,
      effort,
      planner: true
    }
    const sessionId = await this.homeSession(projectId, agent, options)
    this.d.sessions.renameSession(sessionId, plannerName(goal))
    return sessionId
  }

  // The plan as its checkers read it, in the home worktree the planner and its checkers share.
  private async writePlan(
    projectId: string,
    goal: OrchestratorGoal,
    tasks: readonly PlannedTask[]
  ): Promise<void> {
    const home = this.homeTask(projectId)
    if (!home) throw new Error(t('orchestrator.noHome'))
    await writeAtomicInWorktree(
      home.worktreePath,
      planDocumentPath(goal.id),
      Buffer.from(planDocument(goal.text, tasks)),
      0o644
    )
  }

  // Never rejects: a check that cannot start is reported, and its plan waits for the author.
  private async startPlanCheck(projectId: string, plannerId: string): Promise<void> {
    const goal = plannedBy(
      this.d.state(),
      this.d.orchestrators.get(projectId),
      plannerId,
      'checking'
    )
    if (!goal) return
    try {
      await this.d.checks.built(plannerId, { title: plannerName(goal) })
    } catch (error) {
      this.d.report(messageOf(error))
      await this.inTurn('start-plan-check', projectId, async () => {
        const plan = this.d.orchestrators
          .get(projectId)
          .goals.find(({ id }) => id === goal.id)?.plan
        if (plan?.state === 'checking')
          await this.holdCheckedPlan(projectId, goal.id, plan.plannerSessionId, 'check-stopped')
      })
      return
    }
    await this.checkPlans(projectId)
  }

  // Runs inside a turn.
  private async holdCheckedPlan(
    projectId: string,
    goalId: string,
    plannerSessionId: string | null,
    why: PlanHold
  ): Promise<void> {
    this.d.orchestrators.dispatch(projectId, { type: 'plan-held', goalId, why, at: stamp() })
    await this.endPlanCheck(projectId, goalId, plannerSessionId)
  }

  private async checkPlans(projectId: string): Promise<void> {
    if (!this.d.orchestrators.canAct(projectId)) return
    const used = await this.inTurn('settle-plan-checks', projectId, async () => {
      try {
        return await this.settlePlanChecks(projectId)
      } catch (error) {
        this.d.report(messageOf(error))
        return false
      }
    })
    if (used) await this.startQueued(projectId)
  }

  // Runs inside a turn; true when a plan was used, so its tasks can start. A planner that is gone
  // checks nothing any more.
  private async settlePlanChecks(projectId: string): Promise<boolean> {
    let used = false
    for (const goal of this.d.orchestrators.get(projectId).goals) {
      if (goal.plan.state !== 'checking') continue
      const { sessions } = this.d.state()
      const plannerId = orchestratorConversation(this.d.state(), goal.plan.plannerSessionId)
      const planner = sessions.find(({ id }) => id === plannerId)
      const outcome = planner
        ? planCheckOutcome(
            planner.work?.items ?? [],
            goal.plan.priorItem,
            checksUnattended(planner, this.d.state())
          )
        : 'stopped'
      const events = planCheckEvents(
        this.d.orchestrators.get(projectId),
        goal.id,
        outcome,
        stamp(),
        randomUUID
      )
      for (const event of events) this.d.orchestrators.dispatch(projectId, event)
      if (events[0]?.type === 'tasks-planned') used = true
      if (events[0]?.type === 'tasks-planned' || events[0]?.type === 'plan-held')
        await this.endPlanCheck(projectId, goal.id, goal.plan.plannerSessionId)
    }
    return used
  }

  // A plan no longer checked loses its document and the checkers still on it. Never rejects.
  private async endPlanCheck(
    projectId: string,
    goalId: string,
    plannerSessionId: string | null
  ): Promise<void> {
    const { sessions } = this.d.state()
    const planner = sessions.find(
      ({ id }) => id === orchestratorConversation(this.d.state(), plannerSessionId)
    )
    if (planner)
      for (const session of sessions)
        if (session.checker?.chain === chainOf(planner) && isLiveSession(session))
          void this.d.sessions
            .removeAfterTurn(session.id)
            .catch((error: unknown) => this.d.report(messageOf(error)))
    const home = this.homeTask(projectId)
    if (!home) return
    try {
      await removeInWorktree(home.worktreePath, planDocumentPath(goalId))
    } catch (error) {
      this.d.report(messageOf(error))
    }
  }

  // A new session in the orchestrator's home worktree, made with it when the project has none.
  private async homeSession(
    projectId: string,
    agent: AgentKind,
    options: CreateSessionOptions
  ): Promise<string> {
    const home = this.homeTask(projectId)
    if (home) return (await this.d.sessions.createSession(home.id, agent, options)).session.id
    await this.ensureRepo(projectId)
    const { name } = byId(this.d.state().projects, projectId, 'project')
    const created = await this.d.sessions.createTask(
      { projectId, title: name, agent, orchestratorHome: true },
      options
    )
    return created.session.id
  }

  private homeTask(projectId: string): AppState['tasks'][number] | undefined {
    return this.d
      .state()
      .tasks.find((task) => task.projectId === projectId && task.orchestratorHome)
  }

  // Nothing commits in the home worktree, so it can follow the branch tasks merge into, the
  // ready-to-send branch while tasks go into it; a home that cannot is said, and planners read it as
  // it is.
  private async catchUpHome(projectId: string): Promise<void> {
    const home = this.homeTask(projectId)
    if (!home) return
    let target = defaultBranchOf(home.baseRef)
    try {
      const env = await this.d.gitEnv(projectId)
      if (await this.readyTip(projectId, home.worktreePath, env)) target = READY_BRANCH
      await git(home.worktreePath, ['merge', '--ff-only', `refs/heads/${target}`], env)
    } catch (error) {
      this.d.report(t('orchestrator.homeBehind', { target, reason: gitFailureReason(error) }))
    }
  }

  // A planner whose turn ends while its goal still waits for a plan has failed it, unless a prompt
  // waits to start its next turn, such as the remarks of its plan check.
  private plannerTurnEnded(projectId: string, turn: TurnEnd, agent: AgentKind): void {
    const outcome = afterBuilderTurn(turn, agent)
    if (
      outcome === 'working' ||
      outcome === 'not-started' ||
      !this.d.orchestrators.canAct(projectId)
    )
      return
    if (this.promptQueued(turn.sessionId)) return
    void this.inTurn('planner-ended', projectId, async () => {
      const goal = plannedBy(this.d.state(), this.d.orchestrators.get(projectId), turn.sessionId)
      if (goal) this.failPlan(projectId, goal.id, outcome === 'built' ? 'no-plan' : 'stopped')
      this.removePlanners(projectId, turn.sessionId)
    })
  }

  // Planners that plan no goal any more go once their turn settles; one still at work goes when
  // its turn ends. A planner still there because Moly Lab quit first is removed when its project is
  // reconciled after the restart.
  private removePlanners(projectId: string, ended?: string): void {
    if (this.leaving()) return
    for (const planner of stalePlanners(this.d.state(), this.d.orchestrators.get(projectId))) {
      if (planner.id !== ended && hasWorkRunning(planner)) continue
      void this.d.sessions.removeAfterTurn(planner.id).catch((error: unknown) => {
        if (!this.leaving()) this.d.report(messageOf(error))
      })
    }
  }

  private failPlan(projectId: string, goalId: string, reason: PlanFailure, error?: unknown): void {
    const goal = this.d.orchestrators.get(projectId).goals.find(({ id }) => id === goalId)
    if (goal?.plan.state === 'planning')
      this.d.orchestrators.dispatch(projectId, { type: 'plan-failed', goalId, reason, at: stamp() })
    if (error !== undefined) this.d.report(messageOf(error))
  }

  // Never rejects: a task that cannot start is stuck and reported, as is a project that went away.
  private async startQueued(projectId: string): Promise<void> {
    // Nothing is taken or started while the author has not chosen what to do with the old board.
    const board = this.d.orchestrators.get(projectId)
    if (board.setAside || board.readOnly) return
    // Read before queueing, so a slow Linear never holds up accepts and starts already waiting.
    const issues = await this.readLinear(projectId)
    const states = await this.readTicketStates(projectId)
    const inMain = await this.readInMain(projectId)
    return this.inTurn('start-queued', projectId, async () => {
      // A quit may dispose this while the reads wait; dispose waits only for turns queued before
      // it, so this one would start git and gh that outlive the app.
      if (this.disposed) return
      try {
        await this.removeLeftovers(projectId, states, inMain)
        await this.dropFinished(projectId, states, inMain)
        const reached = this.announceLimits(projectId)
        // Work taken at the day limit could not start, so none is taken until it lifts.
        if (!reached.some(({ limit }) => limit === 'day')) {
          this.takeFromLinear(projectId, issues)
        }
        let hold = await this.continueHeld(projectId, reached)
        await this.mergeReadyTasks(projectId)
        await this.planWaiting(projectId, (sessionId) => sessionId === null)
        await this.takeOverHeld(projectId, reached)
        // A run that cannot start never keeps the tasks from starting.
        const runHold = await this.mainRunIfDue(projectId).catch((error: unknown) => {
          this.d.report(t('orchestrator.fullRun.notRun', { message: messageOf(error) }))
          return null
        })
        const room = roomOnThisMac(this.macLimit(), this.d.orchestrators.all())
        // A held task the machine turned away goes first, so nothing new starts before it.
        const starting = hold
          ? []
          : tasksToStart(
              this.d.orchestrators.get(projectId),
              room,
              this.d.heavyWork.autoCeiling(),
              reached
            )
        // Each start is admitted on its own, so builders started together never pass on one reading.
        for (const task of starting) {
          const entry = await this.d.heavyWork.enter('task')
          if (!entry.admitted) {
            hold = entry.hold
            break
          }
          await this.start(projectId, task)
        }
        // A held task needs the least room, so its wait goes first; the run is tried again with it.
        if (hold) this.retryWhenRoom(projectId, 'task')
        else if (runHold) this.retryWhenRoom(projectId, 'batchRun')
        this.d.reportMachineHeld(projectId, hold)
      } catch (error) {
        this.d.report(messageOf(error))
      }
    })
  }

  private retryWhenRoom(projectId: string, kind: HeavyKind): void {
    if (this.disposed) return
    const drop = this.d.heavyWork.whenRoom(projectId, kind, () => {
      this.roomWaits.delete(projectId)
      if (this.d.orchestrators.canAct(projectId)) void this.startQueued(projectId)
    })
    this.roomWaits.set(projectId, drop)
  }

  private announceAutoMigration(projectId: string): void {
    const state = this.d.orchestrators.get(projectId)
    if (state.tasksAtOnceMigrated !== 'pending') return
    const sessionId = this.conversation(projectId)
    if (!sessionId) return
    this.d.sessions.notice(sessionId, t('orchestrator.line.tasksAtOnceAuto'))
    this.d.orchestrators.dispatch(projectId, {
      type: 'tasks-at-once-auto-announced',
      at: stamp()
    })
  }

  private announceLimits(projectId: string): LimitReached[] {
    this.announceAutoMigration(projectId)
    this.announceFastModeLapse(projectId)
    const state = this.d.orchestrators.get(projectId)
    const app = this.d.state()
    const reached = limitsReached(state, app.sessions, dayOf(new Date()))
    this.sayOnce(
      this.limitsSaid,
      projectId,
      limitLines(state, reached).map(({ text }) => text)
    )
    return reached
  }

  // Tells the project's conversation the lines it was not told yet; a line said once is said again
  // only after it went away. Lines with no conversation to tell wait for one.
  private sayOnce(said: Map<string, string[]>, projectId: string, lines: string[]): void {
    const sessionId = this.conversation(projectId)
    if (!sessionId && lines.length > 0) return
    const before = said.get(projectId) ?? []
    const fresh = lines.filter((line) => !before.includes(line))
    if (sessionId && fresh.length > 0) this.d.sessions.notice(sessionId, fresh.join('\n'))
    said.set(projectId, lines)
  }

  // Tickets labelled for agents, and the open children of a labelled epic. Linear being out of
  // reach is said once in the conversation; the work already planned carries on.
  private async readLinear(projectId: string): Promise<LinearIssue[] | null> {
    const { linear } = this.d
    if (!linear || this.disposed || !this.d.orchestrators.canAct(projectId)) return null
    const state = this.d.orchestrators.get(projectId)
    if (takeLimit(state, this.d.heavyWork.autoCeiling()) <= 0) return null
    try {
      const issues = await linear.readyIssues(projectId, state.settings.linearLabel)
      this.linearSaid.delete(projectId)
      return issues
    } catch (error) {
      this.sayLinear(projectId, linearTrouble(error))
      return null
    }
  }

  // What Linear says of the tickets of goals waiting or with a task put aside; nothing when it
  // cannot be read, so nothing is dropped for it.
  private async readTicketStates(projectId: string): Promise<Map<string, LinearState>> {
    const { linear } = this.d
    const ids = ticketIdsToRead(this.d.orchestrators.get(projectId))
    if (!linear || this.disposed || !this.d.orchestrators.canAct(projectId) || ids.length === 0)
      return new Map()
    try {
      const states = await linear.ticketStates(projectId, ids)
      this.linearSaid.delete(`${projectId}:states`)
      return states ?? new Map()
    } catch (error) {
      this.sayLinear(projectId, linearTrouble(error), `${projectId}:states`)
      return new Map()
    }
  }

  // The commits of main that have the work of goals waiting or with a task put aside. Whatever
  // cannot be read drops nothing. Never rejects.
  private async readInMain(projectId: string): Promise<Map<string, string>> {
    const inMain = new Map<string, string>()
    if (this.disposed || !this.d.orchestrators.canAct(projectId)) return inMain
    const keys = lookupKeysToRead(this.d.orchestrators.get(projectId))
    if (keys.length === 0) return inMain
    const project = this.d.state().projects.find(({ id }) => id === projectId)
    if (!project) return inMain
    const { repoPath } = project
    try {
      const env = await this.d.gitEnv(projectId)
      const target = defaultBranchOf(await repoBaseRef(repoPath, env))
      const log = await git(
        repoPath,
        [
          'log',
          `refs/heads/${target}`,
          '--first-parent',
          `--max-count=${MAIN_HISTORY}`,
          '--fixed-strings',
          '--regexp-ignore-case',
          '--format=%h\t%s',
          ...keys.map((key) => `--grep=${key}`)
        ],
        env
      )
      for (const line of splitLines(log)) {
        const [commit, ...subject] = line.split('\t')
        for (const key of keys)
          if (!inMain.has(key) && subjectNamesWork(subject.join('\t'), key)) inMain.set(key, commit)
      }
      this.sayOnce(this.mainUnreadSaid, projectId, [])
    } catch (error) {
      const reason = gitFailureReason(error)
      this.sayOnce(this.mainUnreadSaid, projectId, [t('orchestrator.finished.unread', { reason })])
    }
    return inMain
  }

  // Runs inside a turn: a put-aside task whose goal is done elsewhere goes with its worktree and
  // branch, but only once git shows it has nothing of its own. A removal that fails keeps the task
  // put aside, and the next pass tries again.
  private async removeLeftovers(
    projectId: string,
    states: ReadonlyMap<string, LinearState>,
    inMain: ReadonlyMap<string, string>
  ): Promise<void> {
    const state = this.d.orchestrators.get(projectId)
    const removing = new Set(
      [...(this.leftoversRemoving.get(projectId) ?? [])].filter((id) =>
        state.tasks.some((task) => task.id === id)
      )
    )
    this.leftoversRemoving.set(projectId, removing)
    const removed = new Map<GoalDropReason, TaskName[]>()
    const failures: string[] = []
    for (const { taskId, reason } of leftoverCandidates(state, states, inMain)) {
      const task = findTask(state, taskId)
      const molyTask = this.d.state().tasks.find(({ id }) => id === task.molyTaskId)
      if (!molyTask) continue
      try {
        if (!(await this.isEmptyLeftover(projectId, molyTask, removing.has(taskId)))) continue
      } catch (error) {
        failures.push(
          t('orchestrator.leftoverUnread', { title: task.title, message: messageOf(error) })
        )
        continue
      }
      removing.add(taskId)
      try {
        await this.discardWork(projectId, task)
        removing.delete(taskId)
        removed.set(reason, [...(removed.get(reason) ?? []), { taskId, title: task.title }])
      } catch (error) {
        failures.push(messageOf(error))
      }
    }
    for (const [reason, tasks] of removed)
      this.d.orchestrators.dispatch(projectId, {
        type: 'leftovers-removed',
        reason,
        tasks,
        at: stamp()
      })
    this.sayOnce(this.leftoversSaid, projectId, failures)
    if (removed.size > 0) this.finishGoals(projectId)
  }

  // True when the branch is there with no commit its target lacks, and its worktree is there on that
  // branch with nothing uncommitted; or, for a removal that failed part way, when neither is left.
  // Throws when git cannot say.
  private async isEmptyLeftover(
    projectId: string,
    molyTask: Task,
    removing: boolean
  ): Promise<boolean> {
    const { repoPath } = byId(this.d.state().projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    if (!existsSync(molyTask.worktreePath))
      return removing && (await branchTip(repoPath, molyTask.branch, env)) === ''
    const target = [`refs/heads/${defaultBranchOf(molyTask.baseRef)}`]
    const own = await readBranchWork(repoPath, molyTask, target, env)
    const head = (await git(molyTask.worktreePath, ['rev-parse', 'HEAD'], env)).trim()
    return nothingToMerge(own) && head === own.tip
  }

  // Runs inside a turn: a goal that is already done leaves the queue before any task of it starts.
  private async dropFinished(
    projectId: string,
    states: ReadonlyMap<string, LinearState>,
    inMain: ReadonlyMap<string, string>
  ): Promise<void> {
    const state = this.d.orchestrators.get(projectId)
    const drops = finishedQueuedGoals(state, states, inMain)
    for (const drop of drops) {
      const goal = state.goals.find(({ id }) => id === drop.goalId)
      this.d.orchestrators.dispatch(projectId, { type: 'goal-dropped', at: stamp(), ...drop })
      if (goal?.plan.state === 'checking')
        await this.endPlanCheck(projectId, goal.id, goal.plan.plannerSessionId)
    }
    if (drops.length > 0) this.removePlanners(projectId)
  }

  private takeFromLinear(projectId: string, issues: readonly LinearIssue[] | null): void {
    if (!issues) return
    const state = this.d.orchestrators.get(projectId)
    let room = takeLimit(state, this.d.heavyWork.autoCeiling())
    // A ticket whose goal is already on the board is passed over quietly at every read.
    for (const ticket of linearTickets(issues, takenTicketIds(state))) {
      if (room <= 0) return
      const input = { text: ticket.title, source: { kind: 'ticket', ticket } } as const
      if (duplicateOf(this.d.orchestrators.get(projectId).goals, input)) continue
      this.newGoal(projectId, input)
      room -= 1
    }
  }

  // A read of Linear says its trouble on its own channel, so one that works never hides another.
  private sayLinear(projectId: string, line: string, channel = projectId): void {
    if (this.linearSaid.get(channel) === line) return
    const sessionId = this.conversation(projectId)
    if (!sessionId) return
    this.d.sessions.notice(sessionId, line)
    this.linearSaid.set(channel, line)
  }

  // Keeps a ticket's status true to its task. Never rejects: a status that cannot move is said once.
  private moveTicket(
    projectId: string,
    taskId: string,
    stage: LinearStage,
    commentBody?: string
  ): void {
    const { linear } = this.d
    const state = this.d.orchestrators.get(projectId)
    const task = state.tasks.find(({ id }) => id === taskId)
    const goal = state.goals.find(({ id }) => id === task?.goalId)
    const ticket = goal && linearTicketOf(goal.source)
    if (!linear || !task || !ticket) return
    // One ticket's moves land in the order its task reached them.
    const move = (this.moveTails.get(ticket.id) ?? Promise.resolve())
      .then(() => linear.moveIssue(projectId, ticket.id, stage, task.title, commentBody))
      .catch((error: unknown) => this.sayLinear(projectId, linearTrouble(error)))
      .finally(() => {
        this.moves.delete(move)
        if (this.moveTails.get(ticket.id) === move) this.moveTails.delete(ticket.id)
      })
    this.moves.add(move)
    this.moveTails.set(ticket.id, move)
  }

  // Every goal, whatever it came from, waits for its planner.
  private newGoal(projectId: string, input: GoalInput): string {
    const goalId = randomUUID()
    this.d.orchestrators.dispatch(projectId, goalEvent(input, goalId, stamp()))
    return goalId
  }

  private async start(
    projectId: string,
    task: OrchestratorTask,
    carryOnText?: string
  ): Promise<void> {
    try {
      // A task that kept its worktree goes on in it, with a new builder when its own agent has no
      // account free.
      const builder = this.builderOf(task)
      const builds = this.builderChoice(projectId, task)
      if (builder) {
        const started = (): void => {
          this.d.orchestrators.dispatch(projectId, {
            type: 'task-started',
            taskId: task.id,
            molyTaskId: builder.molyTaskId,
            at: stamp()
          })
        }
        if (sameRun(builds, task.builder)) {
          started()
          return this.carryOn(projectId, task, carryOnText)
        }
        const sessionId = await this.replaceBuilder(projectId, builder, builds)
        started()
        this.recordSwitch(projectId, task, builds)
        await this.brief(projectId, task, builder.molyTaskId, sessionId)
        return
      }
      await this.ensureRepo(projectId)
      const goal = byId(this.d.orchestrators.get(projectId).goals, task.goalId, 'goal')
      const created = await this.d.sessions.createTask(
        {
          projectId,
          title: task.title,
          agent: builds.agent,
          orchestrated: true,
          startAt: await this.startAt(projectId, task),
          ...(goal.source.kind === 'ticket' ? { ticket: goal.source.ticket } : {})
        },
        await this.builderOptions(projectId, builds)
      )
      this.recordSwitch(projectId, task, builds)
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-started',
        taskId: task.id,
        molyTaskId: created.task.id,
        at: stamp()
      })
      this.moveTicket(projectId, task.id, 'building')
      await this.setUpThenGive(projectId, task, created.task)
    } catch (error) {
      this.failedStart(projectId, task, error)
    }
  }

  // Read from the commit the batch run tests. The author's command counts as running tests; else
  // only a test or e2e step does, and a tip without package.json, or no tip yet, has nothing to run.
  private async builderTestsOf(
    projectId: string,
    goal: OrchestratorGoal,
    agent: AgentKind
  ): Promise<string[]> {
    const main = await this.mainTip(projectId)
    const env = await this.d.gitEnv(projectId)
    const packageJson = main.commit
      ? await fileAtCommit(main.repoPath, main.commit, 'package.json', env)
      : null
    const { runAllTests, testsPerTask, fullRunCommand } =
      this.d.orchestrators.get(projectId).settings
    return builderTestLines({
      // Every Codex mode keeps the sandbox that blocks AppKit registration.
      e2eUnavailable: agent === 'codex',
      batchRunsSomething:
        fullRunCommand !== null ||
        (packageJson !== null &&
          fullRunSteps(packageJson).some(({ step }) => step === 'test' || step === 'e2e')),
      fixesRedRun: goal.source.kind === 'full-run',
      runAllTests,
      testsPerTask
    })
  }

  // Runs inside a turn. The task is given out once its dependencies stand: at once when there is
  // nothing to install, otherwise in a later turn, so this resolves once the install has started.
  private async setUpThenGive(
    projectId: string,
    task: OrchestratorTask,
    molyTask: Task
  ): Promise<void> {
    const needed = await this.prepareInstall(projectId, task, molyTask, 'new')
    if (!needed) return this.giveTask(projectId, task.id)
    if (this.leaving()) return
    this.installs.start(
      projectId,
      task.id,
      async (signal) => {
        const room = this.testRoom(projectId, task.id)
        try {
          const failure = await this.install(needed, molyTask.worktreePath, room, signal)
          if (failure !== null) throw new Error(failure)
        } finally {
          room.release()
        }
      },
      (error) => this.installEnded(projectId, task.id, needed.lockfileHash, error)
    )
  }

  // Runs inside a turn. A pause, a move or a deletion that landed during the install wins.
  private async installEnded(
    projectId: string,
    taskId: string,
    lockfileHash: string,
    error: unknown
  ): Promise<void> {
    if (this.leaving()) return
    const task = this.d.orchestrators.canAct(projectId)
      ? this.d.orchestrators.get(projectId).tasks.find(({ id }) => id === taskId)
      : undefined
    if (task?.status !== 'running' || task.step !== 'building') {
      if (error !== null) this.d.report(messageOf(error))
      return
    }
    try {
      if (error !== null) throw error
      this.recordSetUp(projectId, taskId, lockfileHash)
      await this.giveTask(projectId, taskId)
    } catch (failure) {
      this.failedStart(projectId, task, failure)
      if (!this.leaving()) void this.slotFreed(projectId)
    }
  }

  // Its builder may have changed during the setup, so it is read now.
  private async giveTask(projectId: string, taskId: string): Promise<void> {
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    const builder = this.builderOf(task)
    if (!builder) throw new Error(t('orchestrator.builderGone'))
    if (task.asBuilt) await this.built(projectId, taskId, builder.sessionId)
    else await this.brief(projectId, task, builder.molyTaskId, builder.sessionId)
  }

  // Runs inside a turn. The builder worked for the author before it ever got its task, as after a
  // limit or a restart. An install still going gives the task out itself.
  private async giveUnbriefed(projectId: string, taskId: string): Promise<void> {
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    if (task.status === 'running' && isUnbriefed(task) && !this.installs.has(taskId))
      await this.continueAt(projectId, task)
  }

  // The builder's prompt, which says whether Moly Lab set its dependencies up and how to install
  // when the worktree's packages are linked.
  private async brief(
    projectId: string,
    task: OrchestratorTask,
    molyTaskId: string,
    builderId: string
  ): Promise<void> {
    try {
      const { goals, settings, tasks } = this.d.orchestrators.get(projectId)
      const goal = byId(goals, task.goalId, 'goal')
      const { agent } = byId(this.d.state().sessions, builderId, 'session')
      const tests = await this.builderTestsOf(projectId, goal, agent)
      // Read now: the task given may predate the setup that just ran.
      const { setUpFrom } = byId(tasks, task.id, 'task')
      const { worktreePath } = byId(this.d.state().tasks, molyTaskId, 'task')
      const prompt = builderPrompt(goal, task, tests, {
        ready: setUpFrom !== undefined && setUpFrom !== SETUP_FAILED,
        linkedInstall: await readLinkedInstall(worktreePath, settings.setupCommand)
      })
      await this.d.sessions.sendPrompt(builderId, prompt)
    } catch (error) {
      // It never got the task, so the next try gives it again instead of the words to carry on.
      this.recordSetUp(projectId, task.id, SETUP_FAILED)
      throw error
    }
  }

  // Sets the dependencies of a task under test up again when they no longer stand. Returns what
  // failed, or null. A stop that lands at any moment of it rejects before the command starts.
  private setUp(
    projectId: string,
    task: OrchestratorTask,
    molyTask: Task,
    cause: 'missingCommand' | null,
    room: TestRoom
  ): Promise<string | null> {
    return this.stoppable(task.id, async (signal) => {
      const needed = await this.prepareInstall(projectId, task, molyTask, cause)
      if (!needed) return null
      const failure = await this.install(needed, molyTask.worktreePath, room, signal)
      if (failure === null) this.recordSetUp(projectId, task.id, needed.lockfileHash)
      return failure
    })
  }

  // Readies the task's worktree for its dependencies and gives the install it needs, or null when
  // they stand. They are set up always for a new task or after a check could not find a command,
  // otherwise when its lockfile changed since the last setup or its dependency folder is missing or
  // a dead link. A task from before the setup was recorded is checked by its folder alone. When it
  // may, this links the main folder's node_modules and no install is needed; never after a missing
  // command, which an install of the task's own may bring, nor while a stopped install may still
  // write there.
  private async prepareInstall(
    projectId: string,
    task: OrchestratorTask,
    molyTask: Task,
    cause: 'new' | 'missingCommand' | null
  ): Promise<NeededInstall | null> {
    const { command, lockfileHash, folder, folderPresent, linkMain, staleLink } =
      await this.dependencies(projectId, molyTask)
    if (!command) {
      if (task.setUpFrom === SETUP_FAILED) this.recordSetUp(projectId, task.id, undefined)
      return null
    }
    const why =
      cause ??
      setupReason({ recorded: task.setUpFrom, hash: lockfileHash, folderPresent, staleLink })
    if (why === null) {
      if (task.setUpFrom === undefined) this.recordSetUp(projectId, task.id, lockfileHash)
      return null
    }
    if (why !== 'new')
      this.notice(molyTask.builderSessionId ?? '', t(`orchestrator.setupAgain.${why}`))
    // A setup cut short leaves a half-filled folder, so it counts as failed until it stands, even
    // after a crash.
    this.recordSetUp(projectId, task.id, SETUP_FAILED)
    if (linkMain && why !== 'missingCommand' && !this.installs.has(task.id)) {
      const { repoPath } = byId(this.d.state().projects, projectId, 'project')
      const env = await this.d.gitEnv(projectId)
      if (await linkMainModules(repoPath, molyTask.worktreePath, env)) {
        this.recordSetUp(projectId, task.id, lockfileHash)
        return null
      }
    }
    return { command, lockfileHash, folder }
  }

  // Gives what failed, or null.
  private async install(
    { command, folder }: NeededInstall,
    cwd: string,
    room: TestRoom,
    signal: AbortSignal
  ): Promise<string | null> {
    if (folder) await dropFolderLink(folder)
    const run = await this.runInRoom(command, cwd, room, signal)
    return run.passed
      ? null
      : t('orchestrator.setupFailed', {
          command: command.join(' '),
          output: run.output.slice(-OUTPUT_TAIL)
        })
  }

  private recordSetUp(projectId: string, taskId: string, setUpFrom: string | undefined): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-set-up',
      taskId,
      lockfileHash: setUpFrom,
      at: stamp()
    })
  }

  private dependencies(
    projectId: string,
    molyTask: Task
  ): ReturnType<typeof readWorktreeDependencies> {
    return readWorktreeDependencies(
      molyTask.worktreePath,
      byId(this.d.state().projects, projectId, 'project').repoPath,
      this.d.orchestrators.get(projectId).settings.setupCommand
    )
  }

  // A task built on one that waits in the ready-to-send branch starts from that branch.
  private async startAt(projectId: string, task: OrchestratorTask): Promise<string | undefined> {
    const { tasks } = this.d.orchestrators.get(projectId)
    const onReady = tasks.some(
      ({ id, merge }) => task.dependsOn.includes(id) && merge?.target === READY_BRANCH
    )
    if (!onReady) return undefined
    const { repoPath } = byId(this.d.state().projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    return (await branchTip(repoPath, READY_BRANCH, env)) === ''
      ? undefined
      : `refs/heads/${READY_BRANCH}`
  }

  // Accepted tasks go into the ready-to-send branch (see landingOf).
  private async landsInReady(projectId: string): Promise<boolean> {
    const { sendEachTask } = this.d.orchestrators.get(projectId).settings
    const github = (await this.d.pullRequests(projectId)) !== null
    return landingOf({ github, sendEachTask }) === 'ready'
  }

  // The ready-to-send branch's tip while the project's accepted tasks go into it and it exists; ''
  // otherwise. cwd: any worktree of the project.
  private async readyTip(projectId: string, cwd: string, env: NodeJS.ProcessEnv): Promise<string> {
    return (await this.landsInReady(projectId)) ? branchTip(cwd, READY_BRANCH, env) : ''
  }

  private builderChoice(projectId: string, task: OrchestratorTask): Run {
    const state = this.d.state()
    const { spaceId } = byId(state.projects, projectId, 'project')
    const limits = accountLimits(state, this.d.limits, Date.now, spaceId)
    const orchestrator = this.d.orchestrators.get(projectId)
    const goal = byId(orchestrator.goals, task.goalId, 'goal')
    return builderNow(state, projectId, orchestrator.settings.whoBuilds, task, goal, limits)
  }

  // Recorded once the builder it names exists, so a failed start never logs a builder that is not there.
  private recordSwitch(projectId: string, task: OrchestratorTask, builds: Run): void {
    if (sameRun(builds, task.builder)) return
    const { source } = byId(this.d.orchestrators.get(projectId).goals, task.goalId, 'goal')
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-builder-switched',
      taskId: task.id,
      from: task.builder,
      to: builds,
      ...(fixesFailedE2e(source) && sameRun(builds, FABLE_RUN) ? { runsE2e: true as const } : {}),
      at: stamp()
    })
  }

  private async builderOptions(projectId: string, builds: Run): Promise<CreateSessionOptions> {
    const { agent, model, effort } = builds
    return {
      ...this.d.startOptions(projectId, agent),
      model,
      effort,
      ...(await this.freshFlow(this.d.orchestrators.get(projectId).settings.taskChecks, 'code', {}))
    }
  }

  // A task whose builder waits for its agent's reset goes on in its worktree with a builder that has
  // an account free, when one has; within the spend limits, as it keeps the slot it holds. Never rejects.
  private async takeOverHeld(projectId: string, reached: readonly LimitReached[]): Promise<void> {
    const held = this.d.orchestrators
      .get(projectId)
      .tasks.filter(
        (task) =>
          task.step === 'building' && task.status === 'waits-until' && withinLimits(task, reached)
      )
    for (const task of held) {
      const builder = this.builderOf(task)
      if (!builder) continue
      const builds = this.builderChoice(projectId, task)
      if (sameRun(builds, task.builder)) continue
      try {
        const sessionId = await this.replaceBuilder(projectId, builder, builds)
        this.recordSwitch(projectId, task, builds)
        if (isUnbriefed(task)) await this.giveUnbriefed(projectId, task.id)
        else await this.brief(projectId, task, builder.molyTaskId, sessionId)
      } catch (error) {
        this.failedStart(projectId, task, error)
      }
    }
  }

  // A new builder of the given kind in the task's worktree, its session id returned. The old builder is
  // archived so it never carries on in the worktree at its agent's reset.
  private async replaceBuilder(
    projectId: string,
    builder: { molyTaskId: string; sessionId: string },
    builds: Run
  ): Promise<string> {
    const options = await this.builderOptions(projectId, builds)
    await this.d.sessions.archiveSession(builder.sessionId)
    const { session } = await this.d.sessions.createSession(
      builder.molyTaskId,
      builds.agent,
      options
    )
    this.d.sessions.markBuilder(session.id)
    return session.id
  }

  // The skill flow a setting names, its checks run in fresh sessions; none when the setting is unset.
  private async freshFlow(
    name: string | null,
    kind: SkillFlowKind,
    fresh: FreshChecks
  ): Promise<Pick<CreateSessionOptions, 'skillFlowId' | 'freshChecks'>> {
    const flow = await this.namedFlow(name, kind)
    return flow ? { skillFlowId: flow.id, freshChecks: fresh } : { skillFlowId: null }
  }

  // A name of another kind is refused: a plan check never runs a code preset, nor the reverse.
  private async namedFlow(name: string | null, kind: SkillFlowKind): Promise<SkillFlow | null> {
    if (name === null) return null
    const flows = await this.d.skillFlows()
    const flow = findFlow(flows, name, kind)
    if (flow) return flow
    const errors = FLOW_ERRORS[kind]
    const exists = flows.some((entry) => entry.name === name)
    throw new Error(t(exists ? errors.wrongKind : errors.gone, { name }))
  }

  // Tasks Moly Lab itself works on now, whose idle builder is not stopped.
  private busyTasks(): Set<string> {
    return new Set([...this.installs.taskIds(), ...this.testing.keys(), ...this.advancing.keys()])
  }

  private async reconcileNow(projectId: string): Promise<void> {
    // A run left going by the last quit has no process any more.
    if (this.d.orchestrators.get(projectId).fullRun.running && !this.mainRuns.has(projectId))
      this.d.orchestrators.dispatch(projectId, { type: 'full-run-stopped', at: stamp() })
    const { projects } = this.d.state()
    const { repoPath } = byId(projects, projectId, 'project')
    const tasks = this.d.orchestrators
      .get(projectId)
      .tasks.filter(({ molyTaskId }) => molyTaskId !== null)
    const reality = await readReality(
      this.d.state(),
      repoPath,
      tasks,
      await this.d.gitEnv(projectId)
    )
    // A task that is installing, or began checking or testing while git was read, is not stopped.
    for (const id of this.busyTasks()) reality.delete(id)
    for (const { taskId, event, remedy } of reconcileTasks(
      this.d.orchestrators.get(projectId),
      reality,
      stamp()
    )) {
      if (event.type !== 'task-found-merged') {
        this.d.orchestrators.dispatch(projectId, event)
        if (remedy) await this.follow(projectId, taskId, remedy)
        continue
      }
      const { molyTaskId } = findTask(this.d.orchestrators.get(projectId), taskId)
      const builderId = this.d.state().tasks.find(({ id }) => id === molyTaskId)?.builderSessionId
      this.d.orchestrators.dispatch(projectId, {
        ...event,
        checkRemarksFixed: this.checkRemarksFixed(builderId),
        ...this.recordedCost(molyTaskId)
      })
      this.moveTicket(projectId, taskId, 'merged')
      this.finishGoals(projectId)
      await this.retestDependents(projectId, taskId)
      if (remedy) await this.follow(projectId, taskId, remedy)
    }
  }

  private async follow(projectId: string, taskId: string, remedy: Remedy): Promise<void> {
    const task = byId(this.d.orchestrators.get(projectId).tasks, taskId, 'orchestratorTask')
    try {
      const molyTask = byId(this.d.state().tasks, task.molyTaskId ?? '', 'task')
      const builder = this.d.state().sessions.find(({ id }) => id === molyTask.builderSessionId)
      if (remedy === 'rerun-tests') return this.test(projectId, taskId)
      if (remedy === 'restart-checks' || remedy === 'replace-checkers') {
        if (builder?.quitWork) await this.d.sessions.resumeQuitWork(builder.id)
        return await this.advance(projectId, taskId, 'restart')
      }
      if (!builder) throw new Error(t('orchestrator.noBuilder'))
      const held = builder.quitWork
      if (held) await this.d.sessions.resumeQuitWork(builder.id)
      if (isUnbriefed(task)) return await this.continueAt(projectId, task)
      if (!held)
        await this.d.sessions.sendPrompt(builder.id, tEnglish('orchestrator.agent.carryOn'))
    } catch (error) {
      if (this.leaving()) return
      this.stuckOn(projectId, taskId, error, task.builder.agent)
      this.d.report(
        t('orchestrator.continueFailed', { title: task.title, message: messageOf(error) })
      )
    }
  }

  // The builder says the task is built: a builder with a skill flow has its checks run first, any
  // other goes straight to the project's tests, and so does handed-over work with no changes, on to
  // the close of a task with nothing to merge.
  private async built(projectId: string, taskId: string, builderId: string): Promise<void> {
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    if (!this.builderHasFlow(builderId)) {
      this.test(projectId, taskId)
      return
    }
    if (task.handedOver) {
      // The author may stop the task while git is read.
      const holds = (): boolean => {
        const now = this.d.orchestrators.get(projectId).tasks.find(({ id }) => id === taskId)
        return now?.status === 'running' && now.step === 'building'
      }
      let changed: string[]
      try {
        const molyTask = byId(this.d.state().tasks, task.molyTaskId ?? '', 'task')
        changed = await this.changedFiles(projectId, taskId, molyTask)
      } catch (error) {
        if (this.leaving() || !holds()) return
        this.stuckOn(projectId, taskId, error)
        this.notice(builderId, t('orchestrator.changesNotRead', { message: messageOf(error) }))
        return
      }
      if (!holds()) return
      if (changed.length === 0) {
        this.test(projectId, taskId)
        return
      }
    }
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-checking',
      taskId,
      phase: 'checks',
      at: stamp()
    })
    // In the task's order, so a checker's turn end never finds a check that is still starting.
    await this.inOrder(taskId, async () => {
      await this.startChecks(
        projectId,
        findTask(this.d.orchestrators.get(projectId), taskId),
        builderId
      )
      // Its turn just ended, so what is left to wait for is its checkers.
      await this.advanceNow(projectId, taskId, 'checker')
    })
  }

  private async startChecks(
    projectId: string,
    task: OrchestratorTask,
    builderId: string,
    recheck?: WorkRecheck | 'full'
  ): Promise<void> {
    const molyTask = byId(this.d.state().tasks, task.molyTaskId ?? '', 'task')
    await this.d.checks.built(
      builderId,
      {
        ...this.checkedWork(projectId, task),
        changesOnlyTests: async () =>
          onlyTests(await this.changedFiles(projectId, task.id, molyTask))
      },
      recheck
    )
  }

  // The work item the task's checks are opened under.
  private checkedWork(
    projectId: string,
    task: OrchestratorTask
  ): { title: string; ticket?: string } {
    const goal = this.d.orchestrators.get(projectId).goals.find(({ id }) => id === task.goalId)
    return {
      title: task.title,
      ...(goal?.source.kind === 'ticket' ? { ticket: goal.source.ticket.id } : {})
    }
  }

  private advance(projectId: string, taskId: string, trigger: CheckingTrigger): Promise<void> {
    return this.inOrder(taskId, () => this.advanceNow(projectId, taskId, trigger))
  }

  // Never rejects: what goes wrong is reported, and the task is stuck where it cannot go on.
  private inOrder(taskId: string, work: () => Promise<void>): Promise<void> {
    const next = (this.advancing.get(taskId) ?? Promise.resolve())
      .then(work)
      .catch((error: unknown) => this.d.report(messageOf(error)))
    this.advancing.set(taskId, next)
    void next.finally(() => {
      if (this.advancing.get(taskId) === next) this.advancing.delete(taskId)
    })
    return next
  }

  private async advanceNow(
    projectId: string,
    taskId: string,
    trigger: CheckingTrigger
  ): Promise<void> {
    const checking = (): OrchestratorTask | undefined => {
      const task = this.d.orchestrators.get(projectId).tasks.find(({ id }) => id === taskId)
      return task?.step === 'checking' && task.status === 'running' && task.check ? task : undefined
    }
    const task = checking()
    const builder = task && this.builderOf(task)
    if (!task?.check || !builder) return
    const { resolving } = task.check
    if (resolving) {
      if (trigger !== 'checker' && !this.builderBusy(builder.sessionId, trigger))
        await this.afterConflict(projectId, task, builder.sessionId, resolving)
      return
    }
    const next = (on: CheckingTrigger): ReturnType<typeof checkingNext> | null => {
      const current = checking()?.check
      if (!current) return null
      const { sessions } = this.d.state()
      const session = sessions.find(({ id }) => id === builder.sessionId)
      return checkingNext({
        phase: current.phase,
        fixingTests: current.fixingTests === true,
        trigger: on,
        checks: checksProgress(session?.work?.items ?? []),
        unattended: session ? checksUnattended(session, this.d.state()) : false,
        builderBusy: this.builderBusy(builder.sessionId, on)
      })
    }
    let step = next(trigger)
    if (step === 'start-checks') {
      if (task.check.phase !== 'checks')
        this.d.orchestrators.dispatch(projectId, {
          type: 'task-checking',
          taskId,
          phase: 'checks',
          at: stamp()
        })
      await this.startChecks(projectId, task, builder.sessionId)
      // Checks that are all in already leave nothing to wait for.
      step = next('checker')
    }
    if (step === 'retest-fix') this.d.checks.testsFixed(builder.sessionId)
    if (step === 'run-tests') {
      const reopened =
        task.check.phase !== 'tests' && (await this.afterChecks(projectId, task, builder.sessionId))
      if (!reopened) this.test(projectId, taskId)
    }
    if (step === 'retest-fix') this.test(projectId, taskId)
    if (step === 'stuck') this.checksStuck(projectId, taskId, builder.sessionId)
  }

  // The builder sent to resolve a conflict stopped. Left unresolved, the task takes the target in
  // again, a failed try when it still conflicts; resolved, the checks look at the resolution alone,
  // not at the target's own work, then the tests run.
  private async afterConflict(
    projectId: string,
    task: OrchestratorTask,
    builderId: string,
    into: MergeTarget
  ): Promise<void> {
    let merge: string | null
    try {
      const { worktreePath: cwd } = byId(this.d.state().tasks, task.molyTaskId ?? '', 'task')
      const env = await this.d.gitEnv(projectId)
      let resolution = await readResolution(cwd, into.commit, env)
      if (!resolution.resolved) {
        await undoStoppedMerge(cwd, env)
        const update = await updateFrom(cwd, into.commit, env)
        if (update.kind === 'conflict')
          return await this.conflicted(projectId, task.id, into, update)
        resolution = await readResolution(cwd, into.commit, env)
      }
      merge = resolution.resolved ? resolution.merge : null
    } catch (error) {
      this.stuckOn(projectId, task.id, error)
      this.d.report(
        t('orchestrator.continueFailed', { title: task.title, message: messageOf(error) })
      )
      return
    }
    if (!this.builderHasFlow(builderId)) return this.test(projectId, task.id)
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-checking',
      taskId: task.id,
      phase: 'checks',
      at: stamp()
    })
    await this.d.checks.resolved(
      builderId,
      this.checkedWork(projectId, task),
      merge ? { commit: merge, remarks: [], merge: true } : { commit: into.commit, remarks: [] }
    )
    await this.advanceNow(projectId, task.id, 'checker')
  }

  // The checks are in: records the commit they covered, then opens the round after the builder's
  // fixes, as the setting says, or leaves the tests to run. A round that ran no checks leaves the
  // recorded commit be.
  private async afterChecks(
    projectId: string,
    task: OrchestratorTask,
    builderId: string
  ): Promise<boolean> {
    const last = await this.d.checks.round(builderId)
    if (last.commit && last.commit !== task.check?.covered)
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-checks-covered',
        taskId: task.id,
        commit: last.commit,
        at: stamp()
      })
    const round = nextRound({
      setting: this.d.orchestrators.get(projectId).settings.recheckAfterFixes,
      covered: last.commit,
      canRecheck: last.canRecheck,
      fixed: last.remarks.length > 0,
      rechecked: !!task.check?.rechecked
    })
    if (round.kind === 'tests') return false
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-checks-reopened',
      taskId: task.id,
      at: stamp()
    })
    await this.startChecks(
      projectId,
      task,
      builderId,
      round.kind === 'changes' ? { commit: round.commit, remarks: last.remarks } : 'full'
    )
    return true
  }

  // An item of the builder became stuck, or the author ran, skipped or closed part of one: the task
  // moves on from what its items now say.
  async itemChanged(sessionId: string): Promise<void> {
    const found = this.builderTask(sessionId)
    if (found) await this.advance(found.projectId, found.task.id, 'builder')
  }

  // With no item stuck, a checker gave up and left its step unattended. An item the builder's
  // reminders left stuck has no kind of its own.
  private checksStuck(projectId: string, taskId: string, builderId: string): void {
    const item = this.d
      .state()
      .sessions.find(({ id }) => id === builderId)
      ?.work?.items.findLast(({ state }) => state === 'stuck')
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-stuck',
      taskId,
      kind: item ? (item.stuckKind ?? 'other') : 'check-could-not-run',
      reason: item?.stuckReason,
      at: stamp()
    })
    this.notice(builderId, t('orchestrator.checksStuck'))
    void this.slotFreed(projectId)
  }

  // At its own turn end the builder is busy only when another prompt waits to start its next turn.
  private builderBusy(builderId: string, trigger: CheckingTrigger): boolean {
    const session = this.d.state().sessions.find(({ id }) => id === builderId)
    return (
      this.promptQueued(builderId) ||
      (trigger !== 'builder' && (session?.status === 'running' || session?.status === 'queued'))
    )
  }

  private promptQueued(sessionId: string): boolean {
    return this.d
      .state()
      .pendingPrompts.some(
        (prompt) =>
          prompt.sessionId === sessionId && prompt.status === 'queued' && prompt.startsTurn
      )
  }

  private test(projectId: string, taskId: string): void {
    const latest = (): boolean => this.testing.get(taskId) === run
    const run: Promise<void> = this.testRound(projectId, taskId, this.testing.get(taskId), latest)
    this.testing.set(taskId, run)
    void run.finally(() => {
      if (latest()) this.testing.delete(taskId)
    })
  }

  // Ready tasks that depend on the task that merged take in the branch it merged into and run their
  // tests again; one that conflicts with it goes to its builder to merge.
  private async retestDependents(projectId: string, mergedId: string): Promise<void> {
    // Main moved, which may be what a stuck task waits for.
    this.retryStuckSoon(projectId)
    const { merge } = findTask(this.d.orchestrators.get(projectId), mergedId)
    for (const task of retestAfterMerge(this.d.orchestrators.get(projectId), mergedId)) {
      try {
        const molyTask = byId(this.d.state().tasks, task.molyTaskId ?? '', 'task')
        const target = merge?.target ?? defaultBranchOf(molyTask.baseRef)
        const env = await this.d.gitEnv(projectId)
        const commit = (
          await git(
            molyTask.worktreePath,
            ['rev-parse', '--verify', `refs/heads/${target}^{commit}`],
            env
          )
        ).trim()
        const update = await updateFrom(molyTask.worktreePath, commit, env)
        this.d.orchestrators.dispatch(projectId, {
          type: 'task-updated-from-main',
          taskId: task.id,
          dependencyId: mergedId,
          conflict: update.kind === 'conflict',
          ...(update.kind === 'conflict' ? { resolving: { target, commit } } : {}),
          at: stamp()
        })
        if (update.kind === 'updated') this.test(projectId, task.id)
        else await this.carryOn(projectId, task, conflictPrompt(target, update))
      } catch (error) {
        this.stuckOn(projectId, task.id, error)
        this.d.report(
          t('orchestrator.continueFailed', { title: task.title, message: messageOf(error) })
        )
      }
    }
  }

  // A freed slot may be the one a task of another project waits for under the Mac's ceiling.
  private async slotFreed(projectId: string): Promise<void> {
    const others = this.d.orchestrators
      .all()
      .map((state) => state.projectId)
      .filter((id) => id !== projectId)
    await this.checkSources([projectId, ...others])
  }

  // A builder held after a quit is resumed first, or the words would wait behind its held work.
  private async carryOn(
    projectId: string,
    task: OrchestratorTask,
    text = tEnglish('orchestrator.agent.carryOn')
  ): Promise<void> {
    try {
      const builder = this.builderOf(task)
      if (!builder) throw new Error(t('orchestrator.builderGone'))
      if (this.d.state().sessions.find(({ id }) => id === builder.sessionId)?.quitWork)
        await this.d.sessions.resumeQuitWork(builder.sessionId)
      await this.d.sessions.sendPrompt(builder.sessionId, text)
    } catch (error) {
      if (this.leaving()) return
      this.stuckOn(projectId, task.id, error, task.builder.agent)
      this.d.report(
        t('orchestrator.continueFailed', { title: task.title, message: messageOf(error) })
      )
    }
  }

  // A builder handed over without checks still has its open items checked before the tests.
  private builderHasFlow(builderId: string): boolean {
    const builder = this.d.state().sessions.find(({ id }) => id === builderId)
    return Boolean(builder && workFlow(builder))
  }

  // Moly Lab is quitting: the sessions' quitSignal has aborted or this was disposed, in either
  // order. The sessions refuse every prompt and removal from then on. What was refused stays as it
  // is and is done again when the project is reconciled after the restart, so a failure of its own
  // shows up then.
  private leaving(): boolean {
    return this.disposed || this.d.sessions.quitSignal.aborted
  }

  // The chat line and the task's card carry the error's first line as why the task is stuck. agent:
  // the one whose call failed, when one did.
  private stuckOn(projectId: string, taskId: string, error: unknown, agent?: AgentKind): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-stuck',
      taskId,
      kind: stopKindOf(error, agent),
      reason: errorLine(error),
      at: stamp()
    })
    this.retryStuckSoon(projectId)
  }

  private failedStart(projectId: string, task: OrchestratorTask, error: unknown): void {
    if (this.leaving()) return
    this.stuckOn(projectId, task.id, error, task.builder.agent)
    this.d.report(t('orchestrator.startFailed', { title: task.title, message: messageOf(error) }))
  }

  private async stopAll(task: OrchestratorTask): Promise<void> {
    this.testRuns.get(task.id)?.abort()
    this.installs.stop(task.id)
    this.batches.stop(task.id)
    await this.stopWork(task)
  }

  // The builder stops where it is at the steps it works in, and so do the checkers on its work; a
  // checker between turns is left alone. Resumed, the builder carries on and the checks start again.
  private async stopWork(task: OrchestratorTask): Promise<void> {
    if (task.step !== 'building' && task.step !== 'checking') return
    const { sessions } = this.d.state()
    const builder = sessions.find(({ id }) => id === this.builderOf(task)?.sessionId)
    if (!builder) return
    this.d.dropLimitWait(builder.id)
    const chain = chainOf(builder)
    const checkers = sessions.filter(
      (session) =>
        session.checker?.chain === chain &&
        (session.status === 'running' || session.status === 'queued')
    )
    for (const { id } of [builder, ...checkers])
      try {
        await this.d.sessions.cancel(id)
      } catch (error) {
        this.d.report(messageOf(error))
      }
  }

  private async deleteAside(projectId: string, taskId: string): Promise<void> {
    const task = this.allowed(projectId, taskId, deleteRefusal)
    await this.discardWork(projectId, task)
    this.d.orchestrators.dispatch(projectId, { type: 'task-deleted', taskId, at: stamp() })
    this.finishGoals(projectId)
  }

  // Stops the task's builder, checks and test run and throws its worktree and branch away.
  private async discardWork(projectId: string, task: OrchestratorTask): Promise<void> {
    const molyTask = this.d.state().tasks.find(({ id }) => id === task.molyTaskId)
    if (!molyTask) return
    const { repoPath } = byId(this.d.state().projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    this.testRuns.get(task.id)?.abort()
    this.installs.stop(task.id)
    this.batches.stop(task.id)
    let lock: TaskLock | undefined
    try {
      await this.stopWork(task)
      await this.installs.ended(task.id)
      lock = this.d.sessions.lockTask(molyTask.id, 'orchestrator.discardLocked')
      await lock.stopAdapters()
      await discardWorktreeAndBranch(repoPath, molyTask, env)
      await lock.forget()
    } catch (error) {
      throw new Error(
        t('orchestrator.discardFailed', { title: task.title, message: messageOf(error) }),
        { cause: error }
      )
    } finally {
      lock?.unlock()
    }
  }

  private builderOf(task: OrchestratorTask): { molyTaskId: string; sessionId: string } | null {
    const molyTask = this.d.state().tasks.find(({ id }) => id === task.molyTaskId)
    return molyTask?.builderSessionId
      ? { molyTaskId: molyTask.id, sessionId: molyTask.builderSessionId }
      : null
  }

  private allowed(
    projectId: string,
    taskId: string,
    refusalOf: (task: OrchestratorTask, now: Date, state: OrchestratorState) => string | null
  ): OrchestratorTask {
    const state = this.d.orchestrators.get(projectId)
    const task = findTask(state, taskId)
    const refusal = refusalOf(task, new Date(), state)
    if (refusal) throw new Error(refusal)
    return task
  }

  private async ensureRepo(projectId: string): Promise<void> {
    const project = byId(this.d.state().projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    if ((await findRepoRoot(project.repoPath, env)) !== null) return
    await createProjectRepo(project.repoPath, env)
    this.d.orchestrators.dispatch(projectId, { type: 'repo-initialized', at: stamp() })
  }

  private opened(projectId: string, sessionId: string): void {
    this.d.orchestrators.dispatch(projectId, { type: 'session-opened', sessionId, at: stamp() })
    this.announceAutoMigration(projectId)
    this.announceFastModeLapse(projectId)
  }

  // One round of the typecheck and the task's own tests; a project with neither tests nor a typecheck
  // reaches ready untested. Putting the task aside while this runs wins: the task stays where the
  // author put it. earlier: the task's round before this one, which may still be stopping; latest:
  // whether no round began after this one, so a stopped round never speaks for a resumed task.
  private async testRound(
    projectId: string,
    taskId: string,
    earlier: Promise<void> | undefined,
    latest: () => boolean
  ): Promise<void> {
    const current = (): OrchestratorTask | undefined =>
      this.d.orchestrators.get(projectId).tasks.find(({ id }) => id === taskId)
    const first = current()
    const molyTask = this.d.state().tasks.find(({ id }) => id === first?.molyTaskId)
    if (!first || !molyTask) return
    const builderId = molyTask.builderSessionId ?? ''
    const toTests = (): void => {
      if (current()?.check?.phase !== 'tests')
        this.d.orchestrators.dispatch(projectId, {
          type: 'task-checking',
          taskId,
          phase: 'tests',
          at: stamp()
        })
    }
    // Before any wait, so a turn end that lands while this runs never starts a second round.
    if (first.step === 'checking') toTests()
    let step = first.step
    const room = this.testRoom(projectId, taskId)
    const holds = (): boolean => {
      const task = current()
      return (
        !this.disposed &&
        latest() &&
        task?.status === 'running' &&
        task.step === step &&
        (step !== 'checking' || task.check?.phase === 'tests')
      )
    }
    const stuck = (notice: string, kind: StopKind): void => {
      if (!holds()) return
      this.d.orchestrators.dispatch(projectId, { type: 'task-stuck', taskId, kind, at: stamp() })
      this.notice(builderId, notice)
      this.retryStuckSoon(projectId)
    }
    // On full autopilot a task whose changes do what the author wants to be asked about stops at ready.
    const ready = async (untested: boolean, changedFiles: string[]): Promise<void> => {
      let stop: OrchestratorEvent | null
      try {
        stop = await this.changesStop(projectId, taskId, molyTask)
      } catch (error) {
        stuck(t('orchestrator.changesNotRead', { message: messageOf(error) }), stopKindOf(error))
        return
      }
      if (!holds()) return
      // Fixes for an open pull request go to GitHub, once the author approved what they change.
      const pull = current()?.pull
      if (pull) {
        if (stop) this.d.orchestrators.dispatch(projectId, stop)
        else await this.pushFixes(projectId, taskId, pull.number)
        return
      }
      const address = projectPreviewAddress(this.d.state(), projectId)
      this.ready(projectId, taskId, {
        untested,
        tryAt: address && changedFiles.some(showsInPreview) ? address : null
      })
      if (stop) this.d.orchestrators.dispatch(projectId, stop)
    }
    try {
      const changedFiles = parseDiff(await this.taskDiff(projectId, taskId, molyTask)).map(
        ({ path }) => path
      )
      if (!holds()) return
      const { plan, packageJson, goMod } = await this.testPlanIn(
        projectId,
        molyTask.worktreePath,
        changedFiles
      )
      const rerun = testRerun(
        byId(this.d.orchestrators.get(projectId).goals, first.goalId, 'goal').source,
        packageJson ?? ''
      )
      if (!holds()) return
      if (!plan.typecheck && plan.tests.kind === 'none' && !rerun) {
        // The batch run catches what a task's own tests cannot name; only a project with no tests
        // at all is ready untested.
        await ready(!hasScript(packageJson, 'test') && !goMod, changedFiles)
        return
      }
      toTests()
      step = 'checking'
      // Neither may still write into the worktree.
      await earlier
      await this.installs.ended(taskId)
      if (!holds()) return
      const failure = await this.setUp(projectId, first, molyTask, null, room)
      if (!holds()) return
      if (failure) return stuck(failure, 'check-could-not-run')
      const runRound = (): ReturnType<typeof this.runPlan> =>
        this.runPlan(projectId, taskId, plan, rerun, molyTask.worktreePath, room, holds)
      let result = await runRound()
      // A missing command is the setup's to fix, not the builder's: one more setup, then the round
      // again, which counts as the same round. With no setup to run, it is the builder's after all.
      if (
        result &&
        isMissingCommand(result) &&
        (await this.dependencies(projectId, molyTask)).command
      ) {
        const again = await this.setUp(projectId, first, molyTask, 'missingCommand', room)
        if (!holds()) return
        if (again) return stuck(again, 'check-could-not-run')
        result = await runRound()
        if (result && isMissingCommand(result))
          return stuck(
            t('orchestrator.commandNotFound', { output: result.output.slice(-OUTPUT_TAIL) }),
            'check-could-not-run'
          )
      }
      if (!result) return
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-tests-ran',
        taskId,
        ran: result.ran,
        at: stamp()
      })
      if (result.passed) await ready(false, changedFiles)
      else await this.roundFailed(projectId, taskId, builderId, result)
    } catch (error) {
      // Quitting leaves the task checking: the next start runs its tests again.
      if (!this.disposed) {
        const kind = stopKindOf(error)
        stuck(
          t('orchestrator.testsNotRun', { message: messageOf(error) }),
          kind === 'other' ? 'check-could-not-run' : kind
        )
      }
    } finally {
      room.release()
      if (!this.disposed) void this.slotFreed(projectId)
    }
  }

  // The typecheck, then the tests the plan names, then the rerun; null when a pause, a move or
  // quitting landed while they ran. The whole suite and the rerun, which may start the app, wait
  // their turn in the queue; the tests of one task's changes do not. The round keeps its room from
  // its first command through its own tests; a queued job gets none until it runs, then takes it once
  // for all its commands.
  private async runPlan(
    projectId: string,
    taskId: string,
    plan: TaskTestPlan,
    rerun: TestRerun | null,
    cwd: string,
    room: TestRoom,
    holds: () => boolean
  ): Promise<(TaskTestRun & { ran: TaskTestsRan }) | null> {
    const live = this.liveTests.task(projectId, taskId)
    try {
      live.planned(taskStages(plan, rerun))
      const { tests } = plan
      const testsRun = tests.kind !== 'none'
      const record = (
        run: TaskTestRun,
        ran: { tests: boolean; rerun?: TestRerun['kind'] }
      ): TaskTestRun & { ran: TaskTestsRan } => ({
        ...run,
        ran: {
          typecheck: plan.typecheck !== null,
          tests: ran.tests ? tests.kind : 'none',
          ...(ran.tests && tests.kind === 'all' ? { reason: tests.reason } : {}),
          ...(ran.rerun ? { rerun: ran.rerun } : {}),
          passed: run.passed
        }
      })
      let run: TaskTestRun = { passed: true, code: 0, output: '' }
      if (plan.typecheck) {
        run = await this.testRun(taskId, plan.typecheck, cwd, room, live)
        if (!holds()) return null
        if (!run.passed) return record(run, { tests: false })
      }
      const runCommands = async (
        commands: readonly string[][],
        passed = RERUN_PASSED.exit
      ): Promise<TaskTestRun | null> => {
        let last: TaskTestRun = run
        for (const command of commands) {
          if (!holds() || this.disposed) return null
          const next = await this.testRun(taskId, command, cwd, room, live)
          last =
            next.passed && !passed(next)
              ? {
                  ...next,
                  passed: false,
                  output: `${t('orchestrator.ranNoTest', { command: command.join(' ') })}\n${next.output}`
                }
              : next
          if (!last.passed) break
        }
        return holds() ? last : null
      }
      if (tests.kind !== 'none') {
        const ownTests = (): Promise<TaskTestRun | null> => runCommands(tests.commands)
        // One job for all of a task's whole-suite commands, so no other task's suite runs between them.
        let next: TaskTestRun | null
        if (tests.kind === 'all') {
          room.release()
          next = await this.fullRuns.run(projectId, ownTests)
        } else next = await ownTests()
        if (!next) return null
        run = next
        if (!run.passed) return record(run, { tests: true })
      }
      if (!rerun) return record(run, { tests: testsRun })
      const { build, commands, passes, kind } = rerun
      room.release()
      const next = await this.fullRuns.run(projectId, async () => {
        const built = build ? await runCommands([build]) : run
        return built?.passed ? runCommands(commands, RERUN_PASSED[passes]) : built
      })
      if (!next) return null
      return record(next, { tests: testsRun, rerun: kind })
    } finally {
      room.release()
      live.end()
    }
  }

  // The typecheck and tests that check changedFiles in cwd, with the project files that chose them.
  private async testPlanIn(
    projectId: string,
    cwd: string,
    changedFiles: string[]
  ): Promise<{ plan: TaskTestPlan; packageJson: string | null; goMod: boolean }> {
    const [packageFile, goMod] = await Promise.all([
      readInWorktree(cwd, 'package.json'),
      readInWorktree(cwd, 'go.mod')
    ])
    const packageJson = packageFile?.toString('utf8') ?? null
    const { testsPerTask, taskTestCommand } = this.d.orchestrators.get(projectId).settings
    const plan = taskTestPlan({
      packageJson,
      changedFiles,
      goPackages: goMod ? await this.goPackages(projectId, cwd) : null,
      testsPerTask,
      workers: this.d.heavyWork.share('testRound'),
      customCommand: taskTestCommand
    })
    return { plan, packageJson, goMod: goMod !== null }
  }

  // The folders holding the project's Go files, '' for the module root.
  private async goPackages(projectId: string, cwd: string): Promise<Set<string>> {
    const files = await git(cwd, ['ls-files', '-z', '--', '*.go'], await this.d.gitEnv(projectId))
    return new Set(
      files
        .split('\0')
        .filter(Boolean)
        .map((file) => file.split('/').slice(0, -1).join('/'))
    )
  }

  // What the task's branch changes since it left the branch it merges into, as Accept would merge
  // it; a pull request merges into that branch as GitHub has it, which may be ahead of the one here.
  // A task may start from the ready-to-send branch, so that branch counts while tasks go into it.
  private async taskDiff(projectId: string, taskId: string, molyTask: Task): Promise<string> {
    const env = await this.d.gitEnv(projectId)
    const base = await this.taskBase(projectId, taskId, molyTask, env)
    return git(
      molyTask.worktreePath,
      [
        '-c',
        'core.quotePath=false',
        'diff',
        '-U0',
        '--no-color',
        '--no-ext-diff',
        '--no-renames',
        '--src-prefix=a/',
        '--dst-prefix=b/',
        `${base}...HEAD`
      ],
      env
    )
  }

  // Every file the task changes from where its branch left the base, uncommitted and untracked work
  // included, since checks run on the worktree as the builder left it.
  private async changedFiles(projectId: string, taskId: string, molyTask: Task): Promise<string[]> {
    const env = await this.d.gitEnv(projectId)
    const base = await this.taskBase(projectId, taskId, molyTask, env)
    const [changed, untracked] = await Promise.all([
      // Moly reads while the builder may be committing: an optional index lock here would make
      // the builder's own git add fail.
      git(
        molyTask.worktreePath,
        ['--no-optional-locks', 'diff', '--name-only', '-z', '--no-renames', '--merge-base', base],
        env
      ),
      git(molyTask.worktreePath, ['ls-files', '--others', '--exclude-standard', '-z'], env)
    ])
    return `${changed}${untracked}`.split('\0').filter(Boolean)
  }

  private async taskBase(
    projectId: string,
    taskId: string,
    molyTask: Task,
    env: NodeJS.ProcessEnv
  ): Promise<string> {
    const { pull } = findTask(this.d.orchestrators.get(projectId), taskId)
    return pull
      ? fetchTarget(molyTask.worktreePath, pull.target, env)
      : (await this.readyTip(projectId, molyTask.worktreePath, env)) ||
          `refs/heads/${defaultBranchOf(molyTask.baseRef)}`
  }

  // Changes the author already approved as they are stop nothing again.
  private async changesStop(
    projectId: string,
    taskId: string,
    molyTask: Task
  ): Promise<OrchestratorEvent | null> {
    const orchestrator = this.d.orchestrators.get(projectId)
    const { settings, stops } = orchestrator
    if (settings.autopilot !== 'full' || !settings.alwaysAskBefore.length) return null
    const diff = await this.taskDiff(projectId, taskId, molyTask)
    const matches = changeStops(parseDiff(diff), settings.alwaysAskBefore)
    if (!matches.length) return null
    const event = stopEvent('changes', taskId, matches, stamp(), randomUUID())
    const approved = stops.some(
      (stop) =>
        stop.taskId === taskId &&
        stop.about === 'changes' &&
        stop.resolution?.approved === true &&
        stop.text === event.stop.text
    )
    return approved ? null : event
  }

  private ready(
    projectId: string,
    taskId: string,
    { untested, tryAt }: { untested: boolean; tryAt: string | null }
  ): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-step-reached',
      taskId,
      step: 'ready',
      ...(untested ? { untested: true as const } : {}),
      ...(tryAt ? { tryAt } : {}),
      at: stamp()
    })
    this.moveTicket(projectId, taskId, 'ready')
  }

  // A failed round goes back to the builder to fix, until the task runs out of rounds and is stuck.
  private async roundFailed(
    projectId: string,
    taskId: string,
    builderId: string,
    { output, reading }: TaskTestRun
  ): Promise<void> {
    const { check } = findTask(this.d.orchestrators.get(projectId), taskId)
    const lastRound =
      check !== undefined && outOfRounds({ ...check, failedRounds: check.failedRounds + 1 })
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-round-failed',
      taskId,
      ...(lastRound ? { stuck: true as const } : {}),
      failure: roundFailure(reading ?? null, output),
      at: stamp()
    })
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    if (task.status === 'stuck') {
      // Out of merge tries instead, the board says why.
      if (task.check && outOfRounds(task.check))
        this.notice(
          builderId,
          t('orchestrator.roundsFailed', {
            count: task.check.failedRounds,
            output: output.slice(-OUTPUT_TAIL)
          })
        )
      this.retryStuckSoon(projectId)
      return
    }
    await this.carryOn(projectId, task, fixTestsPrompt(output, reading ?? null))
  }

  private notice(sessionId: string, text: string): void {
    if (this.d.state().sessions.some(({ id }) => id === sessionId))
      this.d.sessions.notice(sessionId, text)
  }

  // live: the round on the board the run is the next stage of; a task's dependency setup shows
  // nowhere. The run takes the room if the turn does not hold it yet, and leaves it held.
  private async testRun(
    taskId: string,
    command: string[],
    cwd: string,
    room: TestRoom,
    live?: LiveRunWatch
  ): Promise<TaskTestRun> {
    return this.stoppable(taskId, (signal) => this.runInRoom(command, cwd, room, signal, live))
  }

  // Work of a task's test round that a pause, a deletion or quitting stops.
  private async stoppable<T>(
    taskId: string,
    work: (signal: AbortSignal) => Promise<T>
  ): Promise<T> {
    const run = new AbortController()
    this.testRuns.set(taskId, run)
    try {
      return await work(run.signal)
    } finally {
      if (this.testRuns.get(taskId) === run) this.testRuns.delete(taskId)
    }
  }

  private async runInRoom(
    command: string[],
    cwd: string,
    room: TestRoom,
    signal: AbortSignal,
    live?: LiveRunWatch
  ): Promise<TaskTestRun> {
    await room.take(signal)
    const env = await this.d.testEnv()
    const argv = wordsCommand(command, await this.d.commandShell())
    live?.started()
    const result = await this.d.runTests(argv, {
      cwd,
      env,
      signal,
      onLine: live?.line,
      tailChars: ROUND_OUTPUT_TAIL,
      lowPriority: true
    })
    const reading = live?.ended(result)
    return reading ? { ...result, reading } : result
  }

  private testRoom(projectId: string, taskId: string): TestRoom {
    let held: (() => void) | null = null
    return {
      take: async (signal) => {
        held ??= await this.roomForTests(projectId, taskId, signal)
      },
      release: () => {
        held?.()
        held = null
      }
    }
  }

  // Waits for a test round to fit the core budget, the task's card saying so. The wait is outside
  // the run's own timeout, which starts with the process. A stop rejects with the signal's reason.
  // A task has one run at a time, so its wait key is its own.
  private async roomForTests(
    projectId: string,
    taskId: string,
    signal: AbortSignal
  ): Promise<() => void> {
    for (;;) {
      const entry = await this.d.heavyWork.enter('testRound')
      if (signal.aborted) {
        if (entry.admitted) entry.release()
        throw signal.reason
      }
      if (entry.admitted) {
        this.markRoomWait(projectId, taskId, null)
        return entry.release
      }
      this.markRoomWait(projectId, taskId, entry.hold)
      await new Promise<void>((resolve, reject) => {
        const drop = this.d.heavyWork.whenRoom(
          `tests:${taskId}`,
          'testRound',
          () => {
            signal.removeEventListener('abort', onAbort)
            resolve()
          },
          (hold) => this.markRoomWait(projectId, taskId, hold)
        )
        const onAbort = (): void => {
          drop()
          reject(signal.reason)
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }).catch((error: unknown) => {
        this.markRoomWait(projectId, taskId, null)
        throw error
      })
    }
  }

  private markRoomWait(projectId: string, taskId: string, hold: MachineHold | null): void {
    const task = this.d.orchestrators.get(projectId).tasks.find(({ id }) => id === taskId)
    if (task?.step !== 'checking' || !task.check || (task.check.waitsForRoom ?? null) === hold)
      return
    this.d.orchestrators.dispatch(projectId, { type: 'task-room-wait', taskId, hold, at: stamp() })
  }

  // Tested tasks merge on their own in order, unless the project's merge policy is manual only,
  // which keeps every merge into the default branch with a person. Never rejects: a task that
  // cannot merge now is said once in the conversation and waits.
  private async mergeReadyTasks(projectId: string): Promise<void> {
    const waits: string[] = []
    const wait = (title: string, reason: string): void => {
      waits.push(t('orchestrator.autoMergeWaits', { title, reason }))
    }
    // Once merged, a failure is the cleanup's and is reported; before, the task waits.
    const failed = (task: OrchestratorTask, error: unknown): void => {
      if (findTask(this.d.orchestrators.get(projectId), task.id).step === 'merged')
        this.d.report(messageOf(error))
      else wait(task.title, messageOf(error))
    }
    const waiting = new Set<string>()
    // Finished or held for the author first, so a task with nothing to merge never meets the merge
    // policy or GitHub. A task already held is settled again only to close.
    const orchestrator = this.d.orchestrators.get(projectId)
    const settling = [
      ...unblockedReady(orchestrator),
      ...orchestrator.tasks.filter(awaitsNoChangeDecision)
    ]
      .map((task) => ({ task, mode: this.unchangedMode(projectId, task) }))
      .filter(({ task, mode }) => task.noChangeFound === undefined || mode === 'close')
    for (const { task, mode } of settling) {
      try {
        await this.settleUnchanged(projectId, task.id, mode)
      } catch (error) {
        if (error instanceof WorktreeKept) waits.push(error.message)
        else failed(task, error)
        waiting.add(task.id)
      }
    }
    await this.acceptWaiting(projectId)
    // From the head of the queue, read again after each merge, which may make room for a task that
    // depends on it; a task that cannot merge now gives the head to the next. Several ready tasks
    // are tested and land together; a batch split down to one task merges as a single task does.
    const tried = new Set(waiting)
    for (;;) {
      const state = this.d.orchestrators.get(projectId)
      const batch = state.mergeBatch
      if (batch && batch.taskIds.length > 1) {
        this.batches.resume(projectId)
        break
      }
      const half = batch ? findTask(state, batch.taskIds[0]) : null
      if (half ? !mergeable(half) : mergeInFlight(state)) break
      const queue = half ? [half] : mergeQueue(state).filter(({ id }) => !tried.has(id))
      const task = queue.at(0)
      if (!task || tried.has(task.id)) break
      if (effectiveMergePolicy(this.d.state(), task.molyTaskId ?? '') === 'manual') {
        tried.add(task.id)
        wait(task.title, t('orchestrator.manualPolicy'))
        if (half)
          this.d.orchestrators.dispatch(projectId, { type: 'merge-batch-dropped', at: stamp() })
        continue
      }
      try {
        const together = half ? [] : await this.batches.next(projectId, queue)
        if (together.length > 1) {
          for (const [id, reason] of await this.batches.begin(projectId, together)) {
            tried.add(id)
            wait(findTask(state, id).title, reason)
          }
          continue
        }
        tried.add(task.id)
        const merged = await this.merge(projectId, task.id, 'autopilot')
        if (merged.kind === 'in-the-way')
          wait(
            task.title,
            t('orchestrator.inTheWay.autopilot', { paths: pathList(merged.differing) })
          )
        const after = findTask(this.d.orchestrators.get(projectId), task.id)
        if (half && after.merge)
          this.d.orchestrators.dispatch(projectId, {
            type: 'merge-batch-landed',
            base: after.merge.commit,
            at: stamp()
          })
      } catch (error) {
        tried.add(task.id)
        failed(task, error)
      }
      // A half that could not merge and still waits gives up the batch, so the queue moves on.
      if (half && mergeable(findTask(this.d.orchestrators.get(projectId), half.id)))
        this.d.orchestrators.dispatch(projectId, { type: 'merge-batch-dropped', at: stamp() })
    }
    this.sayOnce(this.mergeWaitsSaid, projectId, waits)
  }

  // Accepts by the author, as Accept does, the tasks the author asked to accept once no agent works
  // in them or the tasks they need; the merge policy and a task that merges next never hold them.
  // One that cannot go through is told and forgotten, so it never merges later without the author.
  private async acceptWaiting(projectId: string): Promise<void> {
    const asked = (id: string): boolean =>
      this.d.orchestrators.get(projectId).tasks.find((one) => one.id === id)?.acceptAskedAt !==
      undefined
    const marked = this.d.orchestrators
      .get(projectId)
      .tasks.filter(({ acceptAskedAt }) => acceptAskedAt !== undefined)
    const retesting = (id: string): boolean => {
      const task = this.d.orchestrators.get(projectId).tasks.find((one) => one.id === id)
      return task !== undefined && retestsForMerge(task)
    }
    for (const { id, title } of marked) {
      if (!asked(id) || retesting(id)) continue
      const refused = (reason: string): void =>
        this.tell(projectId, t('orchestrator.acceptAskedRefused', { title, reason }))
      try {
        const order = this.acceptable(projectId, id)
        if (this.agentsAtWork(order)) continue
        try {
          const inTheWay = await this.acceptInOrder(projectId, order)
          if (inTheWay)
            refused(t('orchestrator.inTheWay.autopilot', { paths: pathList(inTheWay.files) }))
        } catch (error) {
          // An agent that started while the accept read git refuses its lock; the accept waits for it.
          if (this.agentsAtWork(order)) continue
          throw error
        }
      } catch (error) {
        // Once merged, a failure is the cleanup's and is reported.
        const task = this.d.orchestrators.get(projectId).tasks.find((one) => one.id === id)
        if (task?.step === 'merged') this.d.report(messageOf(error))
        else refused(messageOf(error))
      }
      // It took in its target and merges by the author once its tests pass.
      if (retesting(id)) continue
      const after = this.d.orchestrators.get(projectId).tasks.find((one) => one.id === id)
      // A merge before it sent it back to its checks, or its own merge conflicted.
      if (after?.step === 'checking' && !after.pull)
        refused(t('orchestrator.acceptAskedBackToChecks'))
      if (asked(id))
        this.d.orchestrators.dispatch(projectId, {
          type: 'task-accept-dropped',
          taskId: id,
          at: stamp()
        })
    }
  }

  private unchangedMode(projectId: string, task: OrchestratorTask): UnchangedMode {
    const goal = byId(this.d.orchestrators.get(projectId).goals, task.goalId, 'goal')
    const molyTask = this.d.state().tasks.find(({ id }) => id === task.molyTaskId)
    const worktreeGone = molyTask !== undefined && !existsSync(molyTask.worktreePath)
    return unchangedMode(goal.source, task, worktreeGone)
  }

  // A ready task whose branch has no commits beyond main and what its dependencies merged needed
  // no code change; closed, it is recorded done once its worktree is removed, and a refused removal
  // throws WorktreeKept with the task left in Ready. Gives back whether the task had nothing to merge.
  private async settleUnchanged(
    projectId: string,
    taskId: string,
    mode: UnchangedMode
  ): Promise<boolean> {
    const orchestrator = this.d.orchestrators.get(projectId)
    const task = findTask(orchestrator, taskId)
    const state = this.d.state()
    const molyTask = state.tasks.find(({ id }) => id === task.molyTaskId)
    if (!molyTask) return false
    const { repoPath } = byId(state.projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    const work = (): ReturnType<typeof readUnchangedWork> =>
      readUnchangedWork(repoPath, molyTask, task, orchestrator.tasks, env)
    // Read before locking, so a ready task with work to merge is never locked; again once locked,
    // so a commit that landed in between keeps the task.
    if (!nothingToMerge(await work())) return false
    if (mode === 'ask') {
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-no-change-found',
        taskId,
        reason: noChangeReason(this.lastSaid(molyTask.builderSessionId)),
        at: stamp()
      })
      return true
    }
    const lock = this.d.sessions.lockTask(molyTask.id, 'orchestrator.acceptLocked')
    try {
      const locked = await work()
      if (!nothingToMerge(locked)) return false
      await removeUnchangedWorktree(lock, { repoPath, molyTask, env, title: task.title })
      // Reads the task's sessions for its cost and remarks, so they are forgotten after. Its branch
      // has no new commits, so it is recorded before the branch goes: one left behind loses nothing.
      await this.merged(projectId, taskId, { noChange: true }, molyTask.builderSessionId)
      await deleteBranch(repoPath, molyTask.branch, locked.tip, env).catch((error: unknown) =>
        this.tell(
          projectId,
          t('orchestrator.noChangeBranchLeft', {
            title: task.title,
            branch: molyTask.branch,
            reason: messageOf(error)
          })
        )
      )
      await lock.forget()
      return true
    } finally {
      lock.unlock()
    }
  }

  // Reported when the project has no conversation to tell.
  private tell(projectId: string, line: string): void {
    const sessionId = this.conversation(projectId)
    if (sessionId) this.d.sessions.notice(sessionId, line)
    else this.d.report(line)
  }

  private conversation(projectId: string): string | null {
    return orchestratorConversation(this.d.state(), this.d.orchestrators.get(projectId).sessionId)
  }

  private lastSaid(sessionId: string | undefined): string {
    if (!sessionId) return ''
    return lastReplyText(this.d.sessions.transcriptSnapshot(sessionId))
  }

  // The author's Close as done on a task found with nothing to merge. A commit that landed since
  // sends it through its checks instead, as after its builder's fix.
  private async closeFound(projectId: string, taskId: string): Promise<void> {
    if (await this.settleUnchanged(projectId, taskId, 'close')) return
    this.backToFixing(projectId, taskId)
    void this.advance(projectId, taskId, 'resume')
  }

  // One task where accepted work goes (see landingOf): main on this Mac without GitHub; with GitHub
  // the ready-to-send branch, or a pull request of its own. A merge on this Mac records the target's
  // commit before it so it can be undone; a conflict sends the task back to its builder to merge
  // the target in.
  private async merge(
    projectId: string,
    taskId: string,
    by: MergedBy,
    setAside = false
  ): Promise<MergeOutcome> {
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    const state = this.d.state()
    const molyTask = state.tasks.find(({ id }) => id === task.molyTaskId)
    if (!molyTask) throw new Error(t('orchestrator.acceptRefused.notReady'))
    const { repoPath } = byId(state.projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    const main = defaultBranchOf(molyTask.baseRef)
    const gh = await this.d.pullRequests(projectId)
    const { sendEachTask } = this.d.orchestrators.get(projectId).settings
    const landing = taskLanding({ github: gh !== null, sendEachTask }, task)
    if (gh && landing === 'pull') {
      await this.openPull(projectId, task, molyTask, { repoPath, target: main, env, by, gh })
      return { kind: 'pull' }
    }
    const lock = this.d.sessions.lockTask(molyTask.id, 'orchestrator.acceptLocked')
    try {
      const start = landing === 'ready' ? await this.fetchReadyStart(repoPath, main, env) : null
      const target = start ? READY_BRANCH : main
      const facts = await readAcceptFacts(repoPath, molyTask, target, env, start?.commit)
      const refusal = acceptRefusal(facts, landing)
      if (refusal) throw new Error(refusal)
      const takeIn = async (commit: string): Promise<MergeOutcome> => {
        const into = { target: start?.name ?? main, commit }
        const kind = await this.takeIn(projectId, taskId, molyTask, lock, by, into)
        if (kind === 'conflict' && setAside)
          this.tell(
            projectId,
            t('orchestrator.copiesAside.conflict', { title: task.title, target: main })
          )
        return { kind }
      }
      // A green result counts only for the target it was tested on.
      if (!(await isAncestor(repoPath, facts.targetTip, facts.tip, env)))
        return takeIn(facts.targetTip)
      const readyCommit = start && (await mergeIntoReady(repoPath, molyTask.branch, start, env))
      const merged: FolderMerge = start
        ? readyCommit
          ? { kind: 'merged', commit: readyCommit, setAsideIn: null }
          : { kind: 'conflict' }
        : await mergeIntoFolder(
            repoPath,
            molyTask.branch,
            main,
            env,
            (message) => this.d.report(message),
            setAside ? new Date() : undefined
          )
      if (merged.kind === 'in-the-way') return merged
      // Main moved since it was read, so the task takes in where it is now.
      if (merged.kind === 'conflict')
        return takeIn(start?.commit ?? (await branchTip(repoPath, main, env)))
      await this.merged(
        projectId,
        taskId,
        {
          merge: {
            branch: molyTask.branch,
            target,
            before: facts.targetTip,
            commit: merged.commit,
            tip: facts.tip,
            by
          }
        },
        molyTask.builderSessionId
      )
      if (merged.setAsideIn)
        this.tell(
          projectId,
          t('orchestrator.copiesAside.done', { title: task.title, path: merged.setAsideIn })
        )
      await removeTask(lock, { repoPath, molyTask, tip: facts.tip, env }, (message) =>
        t('orchestrator.cleanupFailed', { target, message })
      )
      return { kind: 'merged' }
    } finally {
      lock.unlock()
    }
  }

  // Takes the target into the task's branch, under its lock. Clean, its tests run again before it
  // merges, holding no build slot, and an Accept by the author merges once they pass; a conflict
  // goes to its builder to resolve.
  private async takeIn(
    projectId: string,
    taskId: string,
    molyTask: Task,
    lock: TaskLock,
    by: MergedBy,
    into: MergeTarget
  ): Promise<'updating' | 'conflict'> {
    const update = await updateFrom(
      molyTask.worktreePath,
      into.commit,
      await this.d.gitEnv(projectId)
    )
    if (update.kind === 'conflict') {
      // Unlocked first, so the builder can take the prompt.
      lock.unlock()
      await this.conflicted(projectId, taskId, into, update)
      return 'conflict'
    }
    const at = stamp()
    if (by === 'author')
      this.d.orchestrators.dispatch(projectId, { type: 'task-accept-asked', taskId, at })
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-updated-for-merge',
      taskId,
      target: into.target,
      at
    })
    lock.unlock()
    this.test(projectId, taskId)
    return 'updating'
  }

  // A failed merge try; out of tries, the task waits for the author instead of its builder.
  private async conflicted(
    projectId: string,
    taskId: string,
    into: MergeTarget,
    update: Extract<TargetUpdate, { kind: 'conflict' }>
  ): Promise<void> {
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-merge-conflict',
      taskId,
      ...into,
      at: stamp()
    })
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    if (task.status === 'stuck') return
    await this.carryOn(projectId, task, conflictPrompt(into.target, update))
  }

  // Where the task joins the ready-to-send branch, read against GitHub's main as it is now.
  private async fetchReadyStart(
    repoPath: string,
    main: string,
    env: NodeJS.ProcessEnv
  ): Promise<ReadyStart> {
    try {
      await fetchTarget(repoPath, main, env)
    } catch (error) {
      throw new Error(
        t('orchestrator.acceptRefused.githubUnread', { reason: gitFailureReason(error) }),
        { cause: error }
      )
    }
    return readyStart(repoPath, main, env)
  }

  // Pushes the task and opens its pull request, or takes the one already open for its branch; it
  // merges once GitHub's checks pass.
  private async openPull(
    projectId: string,
    task: OrchestratorTask,
    molyTask: Task,
    o: {
      repoPath: string
      target: string
      env: NodeJS.ProcessEnv
      by: MergedBy
      gh: PullRequestGh
    }
  ): Promise<void> {
    const { repoPath, target, env, by, gh } = o
    const { branch } = molyTask
    const facts = await readAcceptFacts(repoPath, molyTask, target, env)
    const refusal =
      acceptRefusal(facts, 'pull') ??
      sendRefusal(this.d.orchestrators.get(projectId), task, (await this.mainTip(projectId)).commit)
    if (refusal) throw new Error(refusal)
    const head = await pushBranch(repoPath, branch, env)
    const repository = this.pulls.repositories[projectId]
    const open =
      (repository?.kind === 'read' &&
        repository.pulls.find((pull) => pull.branch === branch && pull.base === target)) ||
      (await gh.open({ branch, target, title: task.title, body: task.outcome }))
    const at = stamp()
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-pull-opened',
      taskId: task.id,
      pull: { number: open.number, url: open.url, target, head, pushedAt: at, remarks: 0, by },
      at
    })
    this.d.readPulls(projectId)
  }

  // Runs inside a turn. Gives back whether the task moved on.
  private async followPull(projectId: string, taskId: string): Promise<boolean> {
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    const { pull } = task
    const repository = this.pulls.repositories[projectId]
    if (!pull || !waitsOnPull(task) || repository?.kind !== 'read') return false
    const found = repository.pulls.find(({ number }) => number === pull.number)
    // Remarks handed over that were resolved since count no longer, so new ones send it back.
    const remarks = Math.min(pull.remarks, found?.unresolved ?? pull.remarks)
    if (remarks < pull.remarks)
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-pull-remarks-resolved',
        taskId,
        remarks,
        at: stamp()
      })
    const next = pullNext({ ...pull, remarks }, found, new Date())
    const stopped = (reason: PullStop, detail?: string): void =>
      this.pullStopped(projectId, taskId, { number: pull.number, reason, detail })
    if (next.kind === 'wait') return false
    if (next.kind === 'fix') {
      await this.pullFailed(projectId, task, pull, next)
      return true
    }
    if (next.kind === 'review' || next.kind === 'pushed') {
      stopped(next.kind)
      return true
    }
    try {
      const gh = await this.d.pullRequests(projectId)
      if (!gh) throw new Error(t('orchestrator.pull.noGithub'))
      if (next.kind === 'merge') await gh.merge(pull.number, pull.head)
      else {
        // Gone from the open pull requests: merged or closed on GitHub, or not read yet.
        const state = await gh.state(pull.number)
        if (state === 'OPEN') return false
        if (state === 'CLOSED') {
          stopped('closed')
          return true
        }
      }
      await this.pullMerged(projectId, taskId, pull)
    } catch (error) {
      stopped('failed', messageOf(error))
    }
    return true
  }

  private async pullFailed(
    projectId: string,
    task: OrchestratorTask,
    pull: TaskPull,
    next: Extract<PullNext, { kind: 'fix' }>
  ): Promise<void> {
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-pull-failed',
      taskId: task.id,
      fixes: next.fixes,
      remarks: next.remarks,
      at: stamp()
    })
    const after = findTask(this.d.orchestrators.get(projectId), task.id)
    const prompt = pullFixPrompt(pull, next.fixes)
    if (after.status !== 'stuck') return this.carryOn(projectId, after, prompt)
    const builder = this.builderOf(after)
    if (builder)
      this.notice(
        builder.sessionId,
        t('orchestrator.pull.roundsFailed', {
          count: after.check?.failedRounds ?? 0,
          prompt
        })
      )
  }

  private pullStopped(
    projectId: string,
    taskId: string,
    { number, reason, detail }: { number: number; reason: PullStop; detail?: string | undefined }
  ): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-pull-stopped',
      taskId,
      number,
      reason,
      ...(detail === undefined ? {} : { detail }),
      at: stamp()
    })
  }

  // Fixes that passed the tests wait to be pushed only while the author was asked about them.
  private fixesToPush(projectId: string, taskId: string): TaskPull | undefined {
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    return onPull(task, 'tests') && !this.testing.has(taskId) ? task.pull : undefined
  }

  private async pushFixes(projectId: string, taskId: string, number: number): Promise<void> {
    const task = findTask(this.d.orchestrators.get(projectId), taskId)
    const molyTask = this.d.state().tasks.find(({ id }) => id === task.molyTaskId)
    if (!molyTask) return
    try {
      const { repoPath } = byId(this.d.state().projects, projectId, 'project')
      const head = await pushBranch(repoPath, molyTask.branch, await this.d.gitEnv(projectId))
      this.d.orchestrators.dispatch(projectId, {
        type: 'task-pull-pushed',
        taskId,
        head,
        at: stamp()
      })
      this.d.readPulls(projectId)
    } catch (error) {
      this.pullStopped(projectId, taskId, { number, reason: 'failed', detail: messageOf(error) })
    }
  }

  // GitHub merged the pull request: the target here catches up with it, then the task is in main
  // and its worktree goes. Rejects only while the task is not recorded as merged yet.
  private async pullMerged(projectId: string, taskId: string, pull: TaskPull): Promise<void> {
    const { title, molyTaskId } = findTask(this.d.orchestrators.get(projectId), taskId)
    const state = this.d.state()
    const molyTask = state.tasks.find(({ id }) => id === molyTaskId)
    const { repoPath } = byId(state.projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    const { behind } = await catchUpTarget(repoPath, pull.target, env)
    if (behind !== null)
      this.d.report(t('orchestrator.pull.behind', { title, target: pull.target, reason: behind }))
    await this.merged(projectId, taskId, { pull }, molyTask?.builderSessionId)
    if (!molyTask) return
    const lock = this.d.sessions.lockTask(molyTask.id, 'orchestrator.acceptLocked')
    try {
      await removeTask(lock, { repoPath, molyTask, tip: pull.head, env }, (message) =>
        t('orchestrator.cleanupFailed', { target: pull.target, message })
      )
    } catch (error) {
      this.d.report(messageOf(error))
    } finally {
      lock.unlock()
    }
  }

  // Records the merge, or a task done with nothing to merge, moves its ticket on, finishes goals
  // now all in main and updates the tasks built on it.
  private async merged(
    projectId: string,
    taskId: string,
    record: { merge: TaskMerge } | { pull: TaskPull } | { noChange: true },
    builderId: string | undefined
  ): Promise<void> {
    const { molyTaskId, noChangeFound } = findTask(this.d.orchestrators.get(projectId), taskId)
    // Read before the step moves on, which drops what the author closed the task on.
    const closedUnchanged =
      'noChange' in record && noChangeFound
        ? tEnglish('orchestrator.linear.comment.closedUnchanged', { reason: noChangeFound.reason })
        : undefined
    this.d.orchestrators.dispatch(projectId, {
      type: 'task-step-reached',
      taskId,
      step: 'merged',
      ...record,
      checkRemarksFixed: this.checkRemarksFixed(builderId),
      ...this.recordedCost(molyTaskId),
      at: stamp()
    })
    this.moveTicket(projectId, taskId, 'merged', closedUnchanged)
    this.finishGoals(projectId)
    await this.retestDependents(projectId, taskId)
  }

  // Runs inside a turn. The whole suite starts on main's tip when a run is due and the Mac has room
  // for it; before work goes to GitHub, it is due for the tip that work would be sent onto. Git is
  // read only once a run is wanted. Gives what on this Mac holds a due run back, if anything.
  private async mainRunIfDue(projectId: string): Promise<MachineHold | null> {
    if (roomOnThisMac(this.macLimit(), this.d.orchestrators.all()) <= 0) return null
    const state = this.d.orchestrators.get(projectId)
    const beforeSend =
      waitsToSend(state) &&
      state.settings.sendEachTask &&
      (await this.d.pullRequests(projectId)) !== null
    if (!fullRunWanted(state, beforeSend)) return null
    const main = await this.mainTip(projectId)
    const context = { mainCommit: main.commit, beforeSend }
    if (!main.commit || !fullRunDue(this.d.orchestrators.get(projectId), context)) return null
    const entry = await this.d.heavyWork.enter('batchRun')
    if (!entry.admitted) return entry.hold
    this.startMainRun(projectId, main, entry.release)
    return null
  }

  private async mainTip(projectId: string): Promise<MainTip> {
    const { repoPath } = byId(this.d.state().projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    // While accepted tasks wait in the ready-to-send branch, main does not have them yet.
    const ready = await this.readyTip(projectId, repoPath, env)
    if (ready) return { repoPath, commit: ready }
    const main = defaultBranchOf(await repoBaseRef(repoPath, env))
    return { repoPath, commit: await branchTip(repoPath, main, env) }
  }

  // Recorded as started before anything waits, so no second trigger starts another run; the reducer
  // refuses a start while a run is going. The run itself goes on outside the turn.
  private startMainRun(projectId: string, main: MainTip, release: () => void): void {
    this.d.orchestrators.dispatch(projectId, {
      type: 'full-run-started',
      commit: main.commit,
      at: stamp()
    })
    const stop = new AbortController()
    const done = this.mainRun(projectId, main, stop.signal, release).finally(() => {
      this.mainRuns.delete(projectId)
    })
    this.mainRuns.set(projectId, { stop, done })
  }

  // A red run, or one that could not run, opens one fix task while none is open, so a run that keeps
  // failing is never left without a way on. Never rejects.
  private async mainRun(
    projectId: string,
    main: MainTip,
    signal: AbortSignal,
    release: () => void
  ): Promise<void> {
    let outcome: FullRunResult | { kind: 'not-run'; message: string } | { kind: 'stopped' }
    let stages: RanStage[] = []
    // A stopped run leaves the board at once, not after its copy is removed.
    const live = this.liveTests.fullRun(projectId)
    signal.addEventListener('abort', live.end, { once: true })
    try {
      const { setupCommand, fullRunCommand } = this.d.orchestrators.get(projectId).settings
      outcome = await this.d.runFullRun({
        ...main,
        setupCommand,
        fullRunCommand,
        env: await this.d.testEnv(),
        shell: await this.d.commandShell(),
        signal,
        watch: fullRunWatch(live, fullRunCommand)
      })
    } catch (error) {
      outcome = {
        kind: 'not-run',
        message: t('orchestrator.fullRun.notRun', { message: messageOf(error) })
      }
      if (!this.disposed && !signal.aborted) this.d.report(outcome.message)
    } finally {
      // Before the result asks for the turn: its holder may be a setup waiting for this room.
      release()
      signal.removeEventListener('abort', live.end)
      stages = ranStages(this.liveTests.current().fullRuns[projectId])
      live.end()
    }
    if (signal.aborted) outcome = { kind: 'stopped' }
    if (this.disposed) return
    await this.inTurn('record-full-run', projectId, async () => {
      if (outcome.kind === 'stopped') {
        this.d.orchestrators.dispatch(projectId, {
          type: 'full-run-stopped',
          commit: main.commit,
          at: stamp()
        })
        return
      }
      if (outcome.kind === 'passed') {
        this.d.orchestrators.dispatch(projectId, {
          type: 'full-run-passed',
          flaky: outcome.flaky,
          ...(stages.length ? { stages } : {}),
          at: stamp()
        })
        for (const test of testsToSteady(this.d.orchestrators.get(projectId), outcome.flaky ?? []))
          this.newGoal(projectId, {
            text: tEnglish('orchestrator.fullRun.steadyGoal', { test }),
            source: { kind: 'steady-test', test },
            urgent: false
          })
        return
      }
      if (outcome.kind === 'nothing-to-run') {
        this.d.orchestrators.dispatch(projectId, { type: 'full-run-nothing-to-run', at: stamp() })
        return
      }
      const notRun = outcome.kind === 'not-run'
      const failed =
        outcome.kind === 'not-run'
          ? [outcome.message]
          : (outcome.failedTests ?? failedTests(outcome.output))
      const text = fixGoalText(
        this.d.orchestrators.get(projectId),
        failed,
        outcome.kind === 'failed' && (outcome.failedTests || hasNamedFailures(outcome.output))
          ? outcome.output
          : null
      )
      this.d.orchestrators.dispatch(projectId, {
        type: 'full-run-failed',
        failed,
        ...(notRun ? { notRun: true as const } : {}),
        ...(stages.length ? { stages } : {}),
        at: stamp()
      })
      if (openFixGoal(this.d.orchestrators.get(projectId))) return
      const failure = outcome.kind === 'failed' ? fullRunFailure(outcome) : undefined
      this.newGoal(projectId, {
        text,
        source: { kind: 'full-run', ...(failure ? { failure } : {}) },
        urgent: true
      })
    }).catch((error: unknown) => this.d.report(messageOf(error)))
    void this.slotFreed(projectId)
  }
}

// A task with nothing to merge that stays in Ready because its worktree could not be removed.
class WorktreeKept extends Error {}

// A task with no code change loses its worktree before anything is recorded, so a refusal throws
// WorktreeKept.
async function removeUnchangedWorktree(
  lock: Pick<TaskLock, 'stopAdapters'>,
  o: { repoPath: string; molyTask: Task; env: NodeJS.ProcessEnv; title: string }
): Promise<void> {
  try {
    await lock.stopAdapters()
    await removeWorktree(o.repoPath, o.molyTask.worktreePath, o.env)
  } catch (error) {
    throw new WorktreeKept(
      t('orchestrator.noChangeNotRemoved', { title: o.title, reason: messageOf(error) }),
      { cause: error }
    )
  }
}

function conflictPrompt(
  target: string,
  { files, commits }: Extract<TargetUpdate, { kind: 'conflict' }>
): string {
  const listed = (lines: string[]): string =>
    lines.length > 0 ? lines.join('\n') : tEnglish('orchestrator.agent.mergeUnlisted')
  return tEnglish('orchestrator.agent.mergeMain', {
    target,
    files: listed(files),
    commits: listed(commits)
  })
}

function stamp(): string {
  return new Date().toISOString()
}
