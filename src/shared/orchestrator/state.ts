import type { AgentKind, SessionCost, TicketRef } from '../types'
import { defaultWhoBuilds, type Run, type WhoBuilds } from './builders'
import type { Landed } from './landing'
import type { MergeBatch } from './merge-batch'
import type { MachineHold } from '../core-budget'
import type { MacLimit } from '../task-limit'
import type { MeasuredStep, RanStage } from './test-progress'

export const ORCHESTRATOR_VERSION = 1

export const READY_LABEL = 'Ready for agents'

export const TASK_STEPS = ['planning', 'building', 'checking', 'ready', 'merged'] as const
export type TaskStep = (typeof TASK_STEPS)[number]

export const TASK_STATUSES = [
  'running',
  'needs-you',
  'queued',
  'waits-until',
  'waits-connection',
  'stuck',
  'idle',
  'put-aside'
] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

// The skill flow's checks and the builder's fixes of their remarks, the builder fixing what a round
// of the project's tests or of the pull request found, the tests running, or the pull request
// waiting for its GitHub checks.
export const CHECK_PHASES = ['checks', 'fixing', 'tests', 'pull'] as const
export type CheckPhase = (typeof CHECK_PHASES)[number]

// What a failed round of a task's tests found. failed is 0 when its output counted and named no
// failed test, as a typecheck's; total is null when the tool never named it.
export interface RoundFailure {
  failed: number
  total: number | null
  // The first of the failed tests, by name.
  tests: string[]
}

export interface TaskCheck {
  phase: CheckPhase
  // Rounds of the project's tests that failed since the task started checking.
  failedRounds: number
  // Rounds the author gave it with Try once more.
  extraRounds: number
  // The commit the task's last round of checks covered. A new check starts without it, so the round
  // after a main merge, a conflict or a pull request is full.
  covered?: string
  // The round after the builder's fixes was opened; it is the only one.
  rechecked?: true
  // Only while fixing what a round of the project's tests failed on: its fix goes to the tests alone.
  fixingTests?: true
  // What the last round of the tests failed on, while that is being fixed or the task is stuck on it.
  failure?: RoundFailure
  // Only while the tests wait for room on this Mac: what the machine is short of.
  waitsForRoom?: MachineHold
  // Only while its tests run again after it took in the target at the head of the merge queue: they
  // hold no build slot, no other task merges meanwhile, and a red round counts as a failed merge.
  mergeRetest?: { target: string }
  // Only while its builder resolves a conflict with the target: the target's commit it must take in.
  // The checks after it look at the resolution alone, not at the target's own work.
  resolving?: { target: string; commit: string }
}

export const MERGE_FAILURES = ['conflict', 'tests'] as const
export type MergeFailure = (typeof MERGE_FAILURES)[number]

// Who merged a task: the author's Accept, or the orchestrator on its own.
export const MERGED_BY = ['author', 'autopilot'] as const
export type MergedBy = (typeof MERGED_BY)[number]

// How Undo this merge takes a merge out: restore puts the target back on its commit from before
// the merge; revert adds a commit that takes the merge out, for when something landed after it.
export const UNDO_STEPS = ['restore', 'revert'] as const
export type UndoStep = (typeof UNDO_STEPS)[number]

// A merge Moly made into the project's branch, kept so Undo this merge can take it out again.
export interface TaskMerge {
  branch: string
  target: string
  // The target's commit before the merge, the merge commit, and the branch tip it took in.
  before: string
  commit: string
  tip: string
  by: MergedBy
}

// How the stall timer moves a task that stood still: the builder carries on, the tests or the checks
// run again, the builder is reminded of undecided remarks, or asked what is left.
export const STALL_REMEDIES = [
  'continue-builder',
  'rerun-tests',
  'restart-checks',
  'replace-checkers',
  'remind-remarks',
  'ask-why'
] as const
export type StallRemedy = (typeof STALL_REMEDIES)[number]

// Put aside by the author, by the author undoing its merge, with its goal on hold, or by the stall
// timer after its last remedy moved nothing.
export type PutAsideWhy = 'author' | 'merge-undone' | 'held' | { reason: StallRemedy }

// What a pull request needs from the builder before it can merge.
export const PULL_FIXES = ['conflict', 'checks', 'remarks'] as const
export type PullFix = (typeof PULL_FIXES)[number]

// Why a pull request cannot go on by itself: it waits for a person's review, it was closed on
// GitHub, gh or git failed, or someone else pushed to its branch.
export const PULL_STOPS = ['review', 'closed', 'failed', 'pushed'] as const
export type PullStop = (typeof PULL_STOPS)[number]

// A pull request Moly opened for a task, where a project's origin is on GitHub; kept once merged.
export interface TaskPull {
  number: number
  url: string
  target: string
  // The commit Moly pushed last, and when; GitHub's checks are read only once they are on it.
  head: string
  pushedAt: string
  // Unresolved review threads already handed to the builder, so only new ones send it back.
  remarks: number
  by: MergedBy
  // Why it stopped, until the author tries once more.
  stop?: { reason: PullStop; detail?: string }
}

// Why a sent pull request waits for the author: what it needs cannot be traced to one of its tasks,
// its fixes ran out of rounds, or gh, git or its fix's builder failed.
export const SENT_STOPS = ['unclear', 'rounds', 'failed'] as const
export type SentStop = (typeof SENT_STOPS)[number]

// How following a sent pull request ends without a merge: as a stop above, or closed on GitHub,
// after which it is no longer sent and its tasks wait to be sent again. Untraced needs stop it
// through group-failed.
export const SENT_ENDS = ['rounds', 'failed', 'closed'] as const
export type SentEnd = (typeof SENT_ENDS)[number]

// A pull request Moly opened on the author's word with tasks from the ready-to-send branch. It
// merges only when the author asks.
export interface SentGroup {
  number: number
  url: string
  // Its branch on GitHub and the branch it goes into.
  branch: string
  target: string
  // The commit on its branch Moly follows, and when it got there; '' for a pull request sent before
  // Moly followed them, which is left alone.
  head: string
  pushedAt: string
  // In the order their work went in.
  taskIds: string[]
  // Unresolved review threads already handed over, so only new ones count.
  remarks: number
  failedRounds: number
  // GitHub's checks passed on head, as told in the conversation.
  passed?: true
  // A builder makes a fix for the task whose work the failure was traced to, starting at from.
  fix?: { taskId: string; molyTaskId: string; from: string }
  stop?: { reason: SentStop; detail?: string }
  merged?: true
}

export const AUTOPILOT_LEVELS = ['ask-me', 'full'] as const
export type AutopilotLevel = (typeof AUTOPILOT_LEVELS)[number]

export const WORK_SOURCES = ['only-given', 'ready-for-agents'] as const
export type WorkSource = (typeof WORK_SOURCES)[number]

export const RUN_ALL_TESTS = ['stops-and-every-10', 'stops', 'off'] as const
export type RunAllTests = (typeof RUN_ALL_TESTS)[number]

export const FULL_RUN_EVERY = 10

// own: a task runs the tests related to its changes; all: it runs the whole suite every round.
export const TESTS_PER_TASK = ['own', 'all'] as const
export type TestsPerTask = (typeof TESTS_PER_TASK)[number]

export const RECHECK_AFTER_FIXES = ['changes', 'full', 'off'] as const
export type RecheckAfterFixes = (typeof RECHECK_AFTER_FIXES)[number]

export const FAST_MODE_CHOICES = ['off', 'on', 'until-reset'] as const
export type FastModeChoice = (typeof FAST_MODE_CHOICES)[number]

export function fastModeChoice(fastMode: FastMode | null): FastModeChoice {
  if (!fastMode) return 'off'
  return fastMode.until === null ? 'on' : 'until-reset'
}

// until: the weekly limit reset it lasts to; null lasts until the author turns it off.
export interface FastMode {
  until: string | null
}

export type WholeSuiteReason = { kind: 'setting' } | { kind: 'shared-file'; file: string }

// What a task's last test round ran: the typecheck, and which tests besides it.
export interface TaskTestsRan {
  typecheck: boolean
  tests: 'related' | 'all' | 'none'
  // Only when the whole suite ran.
  reason?: WholeSuiteReason
  // Only when the tests a red run failed, or the test a steady goal steadies, ran after them.
  rerun?: 'failed' | 'steady'
  passed: boolean
}

// How many times in a row a task of a steady goal runs its test before it merges.
export const STEADY_RUNS = 5

// Where the author's command for one task's tests takes the changed files and Go packages.
export const TEST_COMMAND_PLACES = { files: '{files}', packages: '{packages}' } as const

export const ASK_BEFORE = [
  'deleting-data',
  'database-changes',
  'payments',
  'access',
  'secrets'
] as const
export type AskBefore = (typeof ASK_BEFORE)[number]

// Why a goal has no plan: its planner never started, stopped part way, or finished without one.
export const PLAN_FAILURES = ['not-started', 'stopped', 'no-plan'] as const
export type PlanFailure = (typeof PLAN_FAILURES)[number]

// Why a plan waits for the author on full autopilot: its check found remarks a second time, its
// check could not finish, or the author held it to look first.
export const PLAN_HOLDS = ['check-failed', 'check-stopped', 'author'] as const
export type PlanHold = (typeof PLAN_HOLDS)[number]

// A stop is raised by a plan before its tasks start, or by a task's changes once it is ready.
export const STOP_ABOUT = ['plan', 'changes'] as const
export type StopAbout = (typeof STOP_ABOUT)[number]

export const ANSWERED_BY = ['author', 'timeout'] as const
export type AnsweredBy = (typeof ANSWERED_BY)[number]

// The step of a red full run that failed: a project script, or the author's own command. tests: the
// failed tests the run could name, empty when it named none.
export type FullRunFailure =
  | { step: 'test' | 'e2e'; script: string; tests: string[] }
  | { step: 'build'; script: string }
  | { step: 'command'; command: string }

// full-run: the orchestrator opened the goal to fix a red full test run; failure is absent on goals
// opened before it was kept, and when the run failed at its install or could not run. A session's
// goal keeps the session's title from when it was handed over, so it still reads right once the
// session is renamed or gone.
export type GoalSource =
  | { kind: 'words' }
  | { kind: 'backlog'; itemId: string }
  | { kind: 'ticket'; ticket: TicketRef }
  | { kind: 'session'; sessionId: string; sessionTitle: string }
  | { kind: 'full-run'; failure?: FullRunFailure }
  | { kind: 'steady-test'; test: string }

export type GoalPlan =
  // plannerSessionId is null until the planner starts. checkFailed: the plan check sent remarks back
  // once, so the next plan that fails it goes to the author.
  | { state: 'planning'; plannerSessionId: string | null; checkFailed?: true }
  // A second agent checks the plan before it is used. priorItem: the planner's newest work item
  // when the plan came in; this round's check is a newer one.
  | {
      state: 'checking'
      plannerSessionId: string | null
      tasks: PlannedTask[]
      priorItem: string | null
      checkFailed?: true
    }
  // Waits for the author's Approve.
  | { state: 'proposed'; plannerSessionId: string | null; tasks: ProposedTask[]; held?: PlanHold }
  | { state: 'failed'; reason: PlanFailure }
  // Its tasks are in the orchestrator's tasks.
  | { state: 'planned' }

export interface OrchestratorGoal {
  id: string
  text: string
  source: GoalSource
  urgent: boolean
  addedAt: string
  plan: GoalPlan
  // The planner's words for the author, in the author's language; absent on goals planned before it was asked for.
  plainSummary?: PlanSummary
  // When every task of the goal was in main and its summary was given; absent until then.
  finishedAt?: string
  // When the goal left the queue unfinished, and why; its unstarted tasks went with it.
  dropped?: { at: string } & GoalDrop
  // While the author holds the goal: none of it starts or runs, and Moly never drops it or its work.
  heldAt?: string
}

export interface PlanSummary {
  line: string
  details: string
}

export const GOAL_DROP_REASONS = ['ticket-closed', 'in-main'] as const
export type GoalDropReason = (typeof GOAL_DROP_REASONS)[number]

// Typed over every reason, so a new one cannot be left out of the summary's counts.
export const NO_LEFTOVERS_REMOVED: Readonly<Record<GoalDropReason, number>> = {
  'ticket-closed': 0,
  'in-main': 0
}

// A task and the title the log calls it by once it is gone.
export interface TaskName {
  taskId: string
  title: string
}

export interface GoalDrop {
  reason: GoalDropReason
  // What the author reads next to the reason: the ticket's state, the commit that has the work, or the finished goal that has it.
  detail: string
}

// What a finished goal came to, as numbers the conversation turns into a sentence.
export interface GoalSummary {
  tasks: number
  landing: Landed
  // From the goal being added to its last task finishing.
  minutes: number
  answeredByAuthor: number
  // Questions nobody answered in time, so the agent took its suggestion.
  decidedByAgent: number
  // Remarks of checks and rounds of the project's tests that builders fixed.
  remarksFixed: number
}

// What happened between two summaries, as the conversation says it.
export interface SinceSummary {
  merged: string[]
  landing: Landed
  stuck: string[]
  decidedByAgent: number
  goalsFinished: number
  // What waits for the author now, and the tasks at work.
  needYou: number
  working: number
  // Tasks the author put aside more than two days ago and has not chosen to keep.
  asideForgotten: number
  // Put-aside tasks that went on their own, by why.
  leftoversRemoved: Record<GoalDropReason, number>
}

export const SINCE_KINDS = ['evening', 'morning'] as const
export type SinceKind = (typeof SINCE_KINDS)[number]

export const LESSON_STATUSES = ['proposed', 'kept', 'skipped'] as const
export type LessonStatus = (typeof LESSON_STATUSES)[number]

// A rule a goal taught: text is what agents read, why is what the author sees.
export interface Lesson {
  id: string
  goalId: string
  text: string
  why: string
  status: LessonStatus
}

export type LessonProposal = Pick<Lesson, 'id' | 'text' | 'why'>

// How the planner sees a task: what the author sees once it is done, how, and how hard it is.
export interface TaskPlan {
  outcome: string
  approach: string
  risks: string[]
  // 1 to 10.
  complexity: number
  // The files the planner expects it to change; absent for tasks planned without a list.
  files?: string[]
  // Its own copy, so it keeps building on it when the level it came from changes or goes.
  builder: Run
}

export const STOP_KINDS = [
  'tests-failed',
  'check-could-not-run',
  'connection',
  'limit',
  'no-room',
  'needs-author',
  'other'
] as const

export type StopKind = (typeof STOP_KINDS)[number]

export interface TaskStop {
  kind: StopKind
  at: string
  // Main's tip when it stopped, once noted: a new commit on main since is what retries a stop on
  // tests by itself.
  main?: string
}

export const AUTO_RETRY_CAUSES = ['main-moved', 'waited', 'cleared'] as const

export type AutoRetryCause = (typeof AUTO_RETRY_CAUSES)[number]

export const AUTO_RETRY_FROM_MAIN = ['clean', 'conflict'] as const

export interface OrchestratorTask extends TaskPlan {
  id: string
  goalId: string
  title: string
  dependsOn: string[]
  // The Moly task (a worktree) doing the work; null until the task starts.
  molyTaskId: string | null
  step: TaskStep
  status: TaskStatus
  waitsUntil: string | null
  // Only while the task is put aside; it carries on from its step when resumed.
  putAside?: PutAsideWhy
  putAsideAt?: string
  // Only while the task is checking.
  check?: TaskCheck
  // What the last test round ran; kept while it is checking and when it is ready.
  tests?: TaskTestsRan
  // The hash of the lockfile its dependencies were last set up from.
  setUpFrom?: string
  // Ready without tests to check it, so it waits for Accept and never merges on its own.
  untested?: true
  // Ready with changes the project's preview shows: the preview address Try it opens.
  tryAt?: string
  // Once in main: the remarks of skill checks its builder fixed, kept because its sessions go.
  checkRemarksFixed?: number
  // Once in main: what its sessions cost, kept because they go. It stands in for them from then on.
  cost?: SessionCost
  // When it reached main, or found its way there.
  mergedAt?: string
  // Finished with nothing to merge: its branch had no commits its target lacked.
  noChange?: true
  // Only while ready: its branch has nothing to merge and it waits for the author to close it.
  // reason: what its builder last said.
  noChangeFound?: { reason: string; at: string }
  // Only while stuck for a known reason: one line, such as an agent that could not start.
  stuckReason?: string
  // Only while stuck: what kind of stop it was, and when. Absent on a task stuck before it was kept.
  stop?: TaskStop
  // Automatic tries since the author last retried by hand, never more than MAX_AUTO_TRIES; absent
  // for none. Only the author's Try once more resets it, or a task could loop between stuck and retry.
  autoTries?: number
  lastAutoTry?: { cause: AutoRetryCause; at: string }
  // Only while merged by Moly on this Mac.
  merge?: TaskMerge
  // From the moment Moly opens its pull request; it stays once the pull request merged.
  pull?: TaskPull
  // Sent from the ready-to-send branch in a pull request that GitHub merged.
  onGithub?: true
  // When it became ready, which orders the merge queue; only while ready, or while it settles a
  // merge conflict, so it keeps its place in the queue.
  readyAt?: string
  // Only while ready after it passed its tests again on the target it took in, so the merge queue
  // takes it first. Another merge makes the result stale and clears it; main moving by other means
  // is caught when merging, which takes the target in again.
  retestPassed?: true
  // Failed merges since it was planned, last merged or the author last retried it, the branch the
  // last one was into, and how it failed: a conflict, or tests that taking the branch in broke.
  mergeAttempts?: { count: number; target: string; failure: MergeFailure }
  // Only while ready, or testing again before it merges: when the author asked to accept it while an
  // agent still worked in it or a task it needs, or while it had to take its target in first; it
  // merges by the author once they all stop and its tests pass.
  acceptAskedAt?: string
  // Handed to the orchestrator, not planned by it: built with no changes, it skips the checks.
  handedOver?: true
  // Handed over as already built: once set up it goes to its checks, not to its builder.
  asBuilt?: true
}

export interface OrchestratorQuestion {
  id: string
  taskId: string
  text: string
  // The suggested option first.
  options: string[]
  // The option the agent recommended; null when it recommended none and the timer leaves the
  // choice to the agent.
  suggested: string | null
  askedAt: string
  answer: { text: string; by: AnsweredBy; at: string } | null
}

export interface OrchestratorStop {
  id: string
  taskId: string
  about: StopAbout
  reason: AskBefore
  text: string
  raisedAt: string
  resolution: { approved: boolean; at: string } | null
}

// Local clock times, 'HH:MM'; a span that ends before it starts runs over midnight.
export interface QuietHours {
  from: string
  to: string
}

export const DEFAULT_QUIET_HOURS: QuietHours = { from: '22:00', to: '08:00' }

export interface OrchestratorSettings {
  autopilot: AutopilotLevel
  mergeOnItsOwn: boolean
  // With GitHub: a pull request for every accepted task, instead of the ready-to-send branch.
  sendEachTask: boolean
  takesWorkFrom: WorkSource
  // The Linear label that marks an issue as ready for agents.
  linearLabel: string
  tasksAtOnce: MacLimit
  // null: a question waits for the author however long it takes.
  decideQuestionsAfterMinutes: number | null
  // The clock on a question stops while these last; null: it runs day and night.
  quietHours: QuietHours | null
  alwaysAskBefore: AskBefore[]
  // A skill flow's name; null runs no checks.
  planChecks: string | null
  taskChecks: string | null
  recheckAfterFixes: RecheckAfterFixes
  // Dollars; null is no limit. Reaching one starts no new work; running steps finish.
  goalLimitUsd: number | null
  dayLimitUsd: number | null
  // Display only: limits are checked whether cost is shown or not.
  showCost: boolean
  whoBuilds: WhoBuilds
  whoReviews: Run
  runAllTests: RunAllTests
  testsPerTask: TestsPerTask
  // The author's command for one task's tests, with TEST_COMMAND_PLACES; null runs the detected ones.
  taskTestCommand: string | null
  // The author's command for the batch run, split on whitespace; null runs the project's test, build and e2e scripts.
  fullRunCommand: string | null
  // The author's command that installs a task's dependencies; null runs the one its lockfile names.
  setupCommand: string | null
  watchStalls: boolean
  // Only in Moly Lab's own source: Moly Lab updates itself from what it builds there.
  selfUpdate: boolean
  // Every builder, checker and planner of the work runs in its agent's fast mode while set.
  fastMode: FastMode | null
}

export type OrchestratorLimits = Pick<OrchestratorSettings, 'goalLimitUsd' | 'dayLimitUsd'>

// The settings the author changes from the orchestrator page.
export type OrchestratorSettingsChange = Partial<
  Pick<
    OrchestratorSettings,
    | 'autopilot'
    | 'mergeOnItsOwn'
    | 'sendEachTask'
    | 'tasksAtOnce'
    | 'decideQuestionsAfterMinutes'
    | 'quietHours'
    | 'alwaysAskBefore'
    | 'planChecks'
    | 'taskChecks'
    | 'recheckAfterFixes'
    | 'whoBuilds'
    | 'whoReviews'
    | 'runAllTests'
    | 'testsPerTask'
    | 'taskTestCommand'
    | 'fullRunCommand'
    | 'setupCommand'
    | 'showCost'
    | 'watchStalls'
    | 'selfUpdate'
  >
>

// The project's last full test run, finished or still going, and the tasks merged since.
export interface FullRun {
  // The run in progress: the commit of main it tests, and the tasks merged since the last green
  // run when it started, which a pass covers.
  running: { commit: string; covers: string[] } | null
  last: {
    // nothing-to-run: the commit has no tests, build or e2e to run, which is not a pass.
    result: 'green' | 'red' | 'nothing-to-run'
    commit: string
    at: string
    // Names of the failing tests, or the end of the output when none could be told apart.
    failed: string[]
    // The run could not run; failed holds why.
    notRun?: true
    // A green run's tests that failed once and passed on the second try.
    flaky?: string[]
    // A pass's count of the tasks merged since the green run before it, which it covered.
    covered?: number
    // Its stages that started, in order; absent from runs recorded before stages were kept.
    stages?: RanStage[]
  } | null
  // Task ids merged since the last green run, and since the last run of any result. A run with
  // nothing to run clears the first too: without tests, the tasks it covers broke none.
  mergedSinceGreen: string[]
  mergedSinceRun: string[]
  // The commit whose run the author stopped; no run starts on it by itself.
  stopped?: string
}

export function emptyFullRun(): FullRun {
  return { running: null, last: null, mergedSinceGreen: [], mergedSinceRun: [] }
}

// What one past day left in the archive: events, questions asked and answered, tasks that
// reached main, and tasks that got stuck.
export interface DaySummary {
  // The author's calendar day, YYYY-MM-DD.
  day: string
  events: number
  messages: number
  merged: number
  stuck: number
}

// The events that fell off the log's tail live in the project's archive file; bytes is how much
// of it this state accounts for, and days summarises what it holds.
export interface EventArchive {
  bytes: number
  days: DaySummary[]
}

export function emptyArchive(): EventArchive {
  return { bytes: 0, days: [] }
}

export interface OrchestratorState {
  version: typeof ORCHESTRATOR_VERSION
  projectId: string
  // The orchestrator's own conversation; null until the author opens it.
  sessionId: string | null
  // Pending until the migration notice reaches the project's conversation.
  tasksAtOnceMigrated?: 'pending' | 'done'
  // The weekly reset that turned fast mode off, until its line reaches the project's conversation.
  fastModeLapsed?: string
  goals: OrchestratorGoal[]
  // Tracker tickets of goals the author cancelled, so reading the tracker again does not take them back.
  cancelledTickets: string[]
  // In plan order.
  tasks: OrchestratorTask[]
  questions: OrchestratorQuestion[]
  stops: OrchestratorStop[]
  lessons: Lesson[]
  // When the last summary of what happened was given; null until the first.
  summarisedAt: string | null
  // When the author last kept the put-aside tasks that were due for a reminder; null until then.
  asideKeptAt: string | null
  fullRun: FullRun
  // Each test step's last finished run, so the next one can tell its total and time left.
  testHistory: MeasuredStep[]
  sent: SentGroup[]
  // Only while ready tasks are tested together before they land on main as one group.
  mergeBatch?: MergeBatch
  log: OrchestratorEvent[]
  archive: EventArchive
  settings: OrchestratorSettings
  // The saved state that could not be read, still on disk, while the author has not chosen
  // between restoring it and starting over.
  setAside?: { path: string; reason: string }
  // The saved board comes from a newer build: empty here, never written, changes refused.
  readOnly?: true
}

// Restoring a set-aside board replaces this one, so it may not hold anything the author or the
// engine added since it started fresh.
export function boardHasWork(state: OrchestratorState): boolean {
  return (
    state.goals.length > 0 ||
    state.tasks.length > 0 ||
    state.questions.length > 0 ||
    state.stops.length > 0 ||
    state.lessons.length > 0
  )
}

export interface PlannedTask extends TaskPlan {
  id: string
  title: string
  dependsOn: string[]
}

export interface ProposedTask extends PlannedTask {
  dropped: boolean
}

export type OrchestratorEvent = { at: string } & (
  | { type: 'session-opened'; sessionId: string }
  | { type: 'tasks-at-once-auto-announced' }
  | { type: 'fast-mode-lapsed'; until: string }
  | { type: 'fast-mode-lapse-announced' }
  // The backlog was retired: what it still held, for the author to hand over by hand, and whether
  // its mode was switched to only what the author gives.
  | {
      type: 'backlog-retired'
      items: { title: string; details: string }[]
      modeSwitched: boolean
    }
  | { type: 'goal-added'; goal: Omit<OrchestratorGoal, 'addedAt' | 'plan'> }
  | { type: 'goal-urgency-set'; goalId: string; urgent: boolean }
  | { type: 'goal-moved'; goalId: string; index: number }
  // Its started tasks still at work are put aside as held, keeping their worktrees; stuck ones stay
  // stuck. They go on only after goal-resumed.
  | { type: 'goal-held'; goalId: string }
  // Its held tasks stay put aside until each continues, as places free up.
  | { type: 'goal-resumed'; goalId: string }
  // The goal goes with all its tasks, those in main too; their code stays in main. Tasks of other
  // goals that waited for one of them no longer do.
  | { type: 'goal-cancelled'; goalId: string }
  // The goal stays on the board with its reason; tasks already started go on, the rest never start.
  | ({ type: 'goal-dropped'; goalId: string } & GoalDrop)
  // The goal's tasks that never started go, with their stops and questions; the goal keeps its place
  // and is planned again.
  | { type: 'goal-replanned'; goalId: string }
  // The goal and its tasks go; refused once any task started. title: what the log calls it after.
  | { type: 'goal-deleted'; goalId: string; title: string }
  | { type: 'planner-started'; goalId: string; sessionId: string }
  // The plan waits for the author's Approve.
  | { type: 'plan-proposed'; goalId: string; tasks: PlannedTask[]; plainSummary?: PlanSummary }
  | {
      type: 'plan-checking'
      goalId: string
      tasks: PlannedTask[]
      priorItem: string | null
      plainSummary?: PlanSummary
    }
  // The plan check found remarks; they went back to the planner.
  | { type: 'plan-check-failed'; goalId: string }
  | { type: 'plan-held'; goalId: string; why: PlanHold }
  | { type: 'plan-task-dropped'; goalId: string; taskId: string; dropped: boolean }
  | { type: 'plan-task-builder-set'; goalId: string; taskId: string; builder: Run }
  // The planner plans the goal again with the author's changes.
  | { type: 'plan-changes-asked'; goalId: string; changes: string }
  | { type: 'plan-failed'; goalId: string; reason: PlanFailure }
  // The plan is used: on its own on full autopilot once its check passed, or by the author's Approve.
  | { type: 'tasks-planned'; goalId: string; tasks: PlannedTask[]; plainSummary?: PlanSummary }
  | { type: 'task-started'; taskId: string; molyTaskId: string; handedOver?: true; asBuilt?: true }
  | {
      type: 'task-step-reached'
      taskId: string
      step: 'checking' | 'ready' | 'merged'
      untested?: true
      tryAt?: string
      checkRemarksFixed?: number
      cost?: SessionCost
      noChange?: true
      merge?: TaskMerge
      pull?: TaskPull
    }
  | { type: 'task-no-change-found'; taskId: string; reason: string }
  | { type: 'task-accept-asked'; taskId: string }
  // The accept the author asked for could not go through once the agents stopped.
  | { type: 'task-accept-dropped'; taskId: string }
  | { type: 'task-checking'; taskId: string; phase: CheckPhase }
  | { type: 'task-checks-covered'; taskId: string; commit: string }
  | { type: 'task-room-wait'; taskId: string; hold: MachineHold | null }
  | { type: 'task-checks-reopened'; taskId: string }
  | { type: 'task-tests-ran'; taskId: string; ran: TaskTestsRan }
  // Without a hash the project has nothing to set up any more.
  | { type: 'task-set-up'; taskId: string; lockfileHash?: string }
  // `stuck`: it was the task's last round.
  | { type: 'task-round-failed'; taskId: string; stuck?: true; failure?: RoundFailure }
  // Try once more: a stuck task carries on, with one more round when it ran out of them.
  // byAuthor: the author's Try once more, which alone resets the automatic tries.
  | { type: 'task-retried'; taskId: string; byAuthor?: true }
  // Main's tip when a stuck task stopped.
  | { type: 'task-stop-noted'; taskId: string; main: string }
  // A stuck task tried again by itself. fromMain: it took main in first, cleanly or with a conflict
  // its builder resolves by merging resolving.commit in.
  | {
      type: 'task-auto-retried'
      taskId: string
      cause: AutoRetryCause
      fromMain?: (typeof AUTO_RETRY_FROM_MAIN)[number]
      resolving?: { target: string; commit: string }
    }
  // A task it depends on merged, so it took main in and checks again; on a conflict its builder
  // merges resolving.commit in instead, absent from an event logged before it was recorded.
  | {
      type: 'task-updated-from-main'
      taskId: string
      dependencyId: string
      conflict: boolean
      resolving?: { target: string; commit: string }
    }
  // Taking the target in conflicted, so its builder merges commit, the target's tip, and resolves
  // it; an event logged before commit was recorded has none.
  | { type: 'task-merge-conflict'; taskId: string; target: string; commit?: string }
  // At the head of the merge queue it took in the target cleanly, so its tests run again before it merges.
  | { type: 'task-updated-for-merge'; taskId: string; target: string }
  // Ready tasks, in the order they land, are tested together on a copy of target made from base.
  | { type: 'merge-batch-started'; taskIds: string[]; target: string; base: string }
  // The batch failed: its first half is tested now, the second after it landed.
  | { type: 'merge-batch-split' }
  // Every task of the batch is in the target, now at base; the next half, if any, is tested.
  | { type: 'merge-batch-landed'; base: string }
  // The batch, and the halves it still held back, is given up; its tasks queue as before.
  | { type: 'merge-batch-dropped' }
  // Accept or merging on its own pushed the task and opened its pull request, or took one already open.
  | { type: 'task-pull-opened'; taskId: string; pull: TaskPull }
  // The builder's fixes passed the tests and were pushed to the pull request.
  | { type: 'task-pull-pushed'; taskId: string; head: string }
  // The pull request needs fixes; it counts as a failed round, and its remarks as handed over.
  | { type: 'task-pull-failed'; taskId: string; fixes: PullFix[]; remarks: number }
  // Remarks handed over were resolved on GitHub, so fewer of them count as handed over.
  | { type: 'task-pull-remarks-resolved'; taskId: string; remarks: number }
  | { type: 'task-pull-stopped'; taskId: string; number: number; reason: PullStop; detail?: string }
  // Ready-to-send tasks went to GitHub together in one pull request, as the author agreed.
  | { type: 'group-sent'; group: SentGroup }
  | { type: 'group-checks-passed'; number: number }
  | { type: 'group-remarks-resolved'; number: number; remarks: number }
  // GitHub's checks failed, it conflicts or has new remarks: a failed round, with its remarks handed
  // over. forTask: the task whose builder fixes it; null when it cannot be traced to one, which
  // counts as no round.
  | {
      type: 'group-failed'
      number: number
      fixes: PullFix[]
      remarks: number
      forTask: string | null
    }
  | { type: 'group-fix-started'; number: number; forTask: string; molyTaskId: string; from: string }
  // A fix, or a commit someone else pushed, is the pull request's head now.
  | { type: 'group-pushed'; number: number; head: string }
  | { type: 'group-stopped'; number: number; reason: SentEnd; detail?: string }
  // inProject: main on this Mac followed GitHub's.
  | { type: 'group-merged'; number: number; inProject: boolean }
  // After a merge on GitHub the ready-to-send branch was made again from GitHub's main with the
  // tasks still waiting there; each one's merge is the new one.
  | {
      type: 'ready-rebuilt'
      merges: { taskId: string; before: string; commit: string }[]
    }
  // Undo this merge took it out of the target; it is put aside, its work kept on its branch.
  | {
      type: 'merge-undone'
      taskId: string
      how: UndoStep
      branch: string
      target: string
    }
  | { type: 'task-waits'; taskId: string; until: string }
  // The builder's or checker's turn ended with a lost connection; the task tries again once it is back.
  | { type: 'task-waits-connection'; taskId: string }
  // The task’s own builder had no account free to build on, so another builds it; runsE2e: it went to
  // a builder that can run the failed e2e tests its goal fixes instead.
  | { type: 'task-builder-switched'; taskId: string; from: Run; to: Run; runsE2e?: true }
  | { type: 'task-resumed'; taskId: string }
  // reason: one line on why, when it is known.
  | { type: 'task-stuck'; taskId: string; kind: StopKind; reason?: string }
  // Corrections found when the orchestrator checked its tasks against reality.
  | { type: 'task-found-merged'; taskId: string; checkRemarksFixed?: number; cost?: SessionCost }
  | { type: 'task-found-lost'; taskId: string; missing: 'worktree' | 'branch' }
  | { type: 'task-found-builder-stopped'; taskId: string }
  | { type: 'task-found-tests-stopped'; taskId: string }
  | { type: 'task-found-checks-stopped'; taskId: string }
  // A task stood still for `minutes`, and the timer moved it on with this remedy.
  | { type: 'task-stall-moved'; taskId: string; action: StallRemedy; minutes: number }
  // Stopped at once at its step; it keeps its worktree and branch and gives its slot up. The author
  // did it unless reason names the last remedy of the stall timer, whose tries moved nothing.
  | { type: 'task-put-aside'; taskId: string; reason?: StallRemedy }
  // A task put aside is removed with its worktree and branch; tasks that waited for it no longer do.
  | { type: 'task-deleted'; taskId: string }
  // Put-aside tasks with nothing of their own whose goal is done elsewhere went with their worktrees
  // and branches; the titles are what the log calls them after.
  | {
      type: 'leftovers-removed'
      reason: GoalDropReason
      tasks: TaskName[]
    }
  // The author chose to keep the tasks put aside before now; the reminder waits for newer ones.
  | { type: 'aside-kept' }
  // No task started while places were free: the titles of the tasks that wait, and of the stalled ones they wait for.
  | { type: 'queue-stopped'; waiting: string[]; stalled: string[] }
  | { type: 'question-asked'; question: Omit<OrchestratorQuestion, 'askedAt' | 'answer'> }
  | { type: 'question-answered'; questionId: string; answer: string; by: AnsweredBy }
  | { type: 'stop-raised'; stop: Omit<OrchestratorStop, 'raisedAt' | 'resolution'> }
  | { type: 'stop-resolved'; stopId: string; approved: boolean }
  // before: the values the changed settings had, when the change came from the chat.
  | {
      type: 'settings-changed'
      settings: Partial<OrchestratorSettings>
      before?: Partial<OrchestratorSettings>
    }
  // Every task of the goal is in main: its summary, and the lessons it proposes.
  | { type: 'goal-finished'; goalId: string; summary: GoalSummary; lessons: LessonProposal[] }
  | { type: 'lesson-decided'; lessonId: string; kept: boolean }
  | { type: 'since-summarised'; kind: SinceKind; summary: SinceSummary }
  // The project folder was not a git repository, so Moly ran git init in it.
  | { type: 'repo-initialized' }
  // The whole suite started on this commit of main.
  | { type: 'full-run-started'; commit: string }
  | { type: 'full-run-passed'; flaky?: string[]; stages?: RanStage[] }
  | { type: 'full-run-nothing-to-run' }
  // notRun: the run could not start or finish, and failed holds why instead of test names.
  | { type: 'full-run-failed'; failed: string[]; notRun?: true; stages?: RanStage[] }
  // The run ended without a result: the author stopped it (commit holds back its rerun), or its
  // process was lost.
  | { type: 'full-run-stopped'; commit?: string }
  // A test step finished; a stopped or lost step records nothing.
  | ({ type: 'test-step-measured' } & MeasuredStep)
  // Moly Lab's own project packaged this commit and its start check opened the window.
  | { type: 'update-prepared'; commit: string }
  // No batch run has finished yet, so there is nothing to update from.
  | { type: 'update-no-green-run' }
  // No update is ready from this commit; detail is the last line of the failed step's output.
  | { type: 'update-not-prepared'; commit: string; reason: UpdateNotPrepared; detail?: string }
  // Moly Lab installed the update to this commit and the new version opened its window.
  | { type: 'update-installed'; commit: string }
  // The update to this commit was undone; reason says why, and is absent when the author went back.
  | { type: 'update-rolled-back'; commit: string; reason?: string }
  // The update to this commit could be neither finished nor undone; the author sorts it out by hand.
  | { type: 'update-stuck'; commit: string; reason: string }
)

// The steps of preparing an update, in order.
export const UPDATE_STEPS = ['setup', 'package', 'start'] as const
export type UpdateStep = (typeof UPDATE_STEPS)[number]
export const UPDATE_NOT_PREPARED = ['red-run', 'nothing-to-run', ...UPDATE_STEPS, 'error'] as const
export type UpdateNotPrepared = (typeof UPDATE_NOT_PREPARED)[number]

export function newOrchestrator(
  projectId: string,
  agents: readonly AgentKind[],
  { linearConnected = true }: { linearConnected?: boolean } = {}
): OrchestratorState {
  return {
    version: ORCHESTRATOR_VERSION,
    projectId,
    sessionId: null,
    tasksAtOnceMigrated: 'done',
    goals: [],
    cancelledTickets: [],
    tasks: [],
    questions: [],
    stops: [],
    lessons: [],
    summarisedAt: null,
    asideKeptAt: null,
    fullRun: emptyFullRun(),
    testHistory: [],
    sent: [],
    log: [],
    archive: emptyArchive(),
    settings: {
      ...defaultOrchestratorSettings(agents),
      ...(linearConnected ? {} : { takesWorkFrom: 'only-given' as const })
    }
  }
}

// agents: those with an account in the space.
export function defaultOrchestratorSettings(agents: readonly AgentKind[]): OrchestratorSettings {
  return {
    autopilot: 'full',
    mergeOnItsOwn: false,
    sendEachTask: false,
    takesWorkFrom: 'ready-for-agents',
    linearLabel: READY_LABEL,
    tasksAtOnce: 'auto',
    decideQuestionsAfterMinutes: 4 * 60,
    quietHours: { ...DEFAULT_QUIET_HOURS },
    alwaysAskBefore: [...ASK_BEFORE],
    planChecks: null,
    taskChecks: null,
    recheckAfterFixes: 'changes',
    goalLimitUsd: null,
    dayLimitUsd: null,
    showCost: false,
    whoBuilds: defaultWhoBuilds(agents),
    whoReviews: { agent: 'claude', model: null, effort: null },
    runAllTests: 'stops-and-every-10',
    testsPerTask: 'own',
    taskTestCommand: null,
    fullRunCommand: null,
    setupCommand: null,
    watchStalls: true,
    selfUpdate: false,
    fastMode: null
  }
}
