import { z } from 'zod'
import { t } from '../../renderer/src/strings/t'
import { writtenByNewer } from '../written-by'
import {
  CODEX_RUN,
  COMPLEXITY_MAX,
  defaultWhoBuilds,
  levelRanges,
  OPUS_RUN,
  SONNET_RUN,
  validLevels,
  type Level,
  type Run,
  type WhoBuilds
} from '../../shared/orchestrator/builders'
import { settleMergeBatch } from '../../shared/orchestrator/merge-batch'
import { withoutBacklog, type BacklogFile } from '../../shared/orchestrator/backlog-migration'
import { DAY_PATTERN } from '../../shared/orchestrator/archive'
import { CLOCK_TIME } from '../../shared/orchestrator/questions'
import { LANDED } from '../../shared/orchestrator/landing'
import { TEST_STAGE_NAMES } from '../../shared/orchestrator/test-progress'
import { MAX_AUTO_TRIES } from '../../shared/orchestrator/auto-retry'
import {
  AUTO_RETRY_CAUSES,
  AUTO_RETRY_FROM_MAIN,
  GOAL_DROP_REASONS,
  NO_LEFTOVERS_REMOVED,
  STOP_KINDS
} from '../../shared/orchestrator/state'
import { MACHINE_HOLDS } from '../../shared/core-budget'
import { isRecord } from '../../shared/record'
import { AGENT_KINDS, TICKET_PROVIDERS } from '../../shared/types'
import { finishedGoals } from '../../shared/orchestrator/summaries'
import {
  ANSWERED_BY,
  ASK_BEFORE,
  AUTOPILOT_LEVELS,
  DEFAULT_QUIET_HOURS,
  CHECK_PHASES,
  MERGE_FAILURES,
  MERGED_BY,
  UNDO_STEPS,
  ORCHESTRATOR_VERSION,
  LESSON_STATUSES,
  PLAN_FAILURES,
  PLAN_HOLDS,
  PULL_FIXES,
  RECHECK_AFTER_FIXES,
  RUN_ALL_TESTS,
  TESTS_PER_TASK,
  emptyArchive,
  emptyFullRun,
  defaultOrchestratorSettings,
  type EventArchive,
  type FullRun,
  PULL_STOPS,
  READY_LABEL,
  SENT_ENDS,
  SENT_STOPS,
  STALL_REMEDIES,
  SINCE_KINDS,
  STOP_ABOUT,
  UPDATE_NOT_PREPARED,
  TASK_STATUSES,
  TASK_STEPS,
  WORK_SOURCES,
  type FullRunFailure,
  type GoalPlan,
  type GoalSource,
  type GoalSummary,
  type LessonProposal,
  type PlanSummary,
  type SinceSummary,
  type OrchestratorEvent,
  type OrchestratorState,
  type WorkSource
} from '../../shared/orchestrator/state'

const time = z.iso.datetime()

const fullRunFailure: z.ZodType<FullRunFailure> = z.discriminatedUnion('step', [
  z.object({ step: z.enum(['test', 'e2e']), script: z.string(), tests: z.array(z.string()) }),
  z.object({ step: z.literal('build'), script: z.string() }),
  z.object({ step: z.literal('command'), command: z.string() })
])

const goalSource: z.ZodType<GoalSource> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('words') }),
  z.object({ kind: z.literal('full-run'), failure: fullRunFailure.optional() }),
  z.object({ kind: z.literal('steady-test'), test: z.string() }),
  z.object({ kind: z.literal('backlog'), itemId: z.string() }),
  z.object({ kind: z.literal('session'), sessionId: z.string(), sessionTitle: z.string() }),
  z.object({
    kind: z.literal('ticket'),
    ticket: z.object({
      provider: z.enum(TICKET_PROVIDERS),
      id: z.string(),
      title: z.string(),
      url: z.string()
    })
  })
])

const backlogItem = z.object({
  id: z.string(),
  title: z.string(),
  details: z.string(),
  ready: z.boolean()
})

const planSummary: z.ZodType<PlanSummary> = z.object({ line: z.string(), details: z.string() })

const goalDrop = z.object({ reason: z.enum(GOAL_DROP_REASONS), detail: z.string() })

const goal = z.object({ id: z.string(), text: z.string(), source: goalSource, urgent: z.boolean() })

const run = z.object({
  agent: z.enum(AGENT_KINDS),
  model: z.string().min(1).nullable(),
  effort: z.string().min(1).nullable()
})

// Before levels, a task and its events named one of three fixed builders.
const builderName = z.enum(['codex', 'sonnet', 'opus'])
const NAMED_RUNS: Record<z.infer<typeof builderName>, Run> = {
  codex: CODEX_RUN,
  sonnet: SONNET_RUN,
  opus: OPUS_RUN
}

const builder: z.ZodType<Run, unknown> = z.union([
  run,
  builderName.transform((name) => ({ ...NAMED_RUNS[name] }))
])

// Tasks planned before the planner have no plan of their own.
const taskPlan = {
  outcome: z.string().default(''),
  approach: z.string().default(''),
  risks: z.array(z.string()).default([]),
  complexity: z.int().min(1).max(COMPLEXITY_MAX).default(5),
  files: z.array(z.string()).optional(),
  builder: builder.default(() => ({ ...SONNET_RUN }))
}

const plannedTask = z.object({
  id: z.string(),
  title: z.string(),
  dependsOn: z.array(z.string()),
  ...taskPlan
})

const checkFailed = z.literal(true).optional()

const goalPlan: z.ZodType<GoalPlan> = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('planning'),
    plannerSessionId: z.string().nullable(),
    checkFailed
  }),
  z.object({
    state: z.literal('checking'),
    plannerSessionId: z.string().nullable(),
    tasks: z.array(plannedTask),
    priorItem: z.string().nullable(),
    checkFailed
  }),
  z.object({
    state: z.literal('proposed'),
    plannerSessionId: z.string().nullable(),
    tasks: z.array(plannedTask.extend({ dropped: z.boolean() })),
    held: z.enum(PLAN_HOLDS).optional()
  }),
  z.object({ state: z.literal('failed'), reason: z.enum(PLAN_FAILURES) }),
  z.object({ state: z.literal('planned') })
])

const levels = z.array(run.extend({ upTo: z.int() })).refine(validLevels)

export const whoBuildsRule = z.strictObject({ levels, planner: run.strict() })

// Before levels, Codex built up to codexUpTo, Sonnet up to sonnetUpTo and Opus the rest, where a
// builder with an empty range built nothing; Opus planned.
const borders = z
  .object({ codexUpTo: z.int().min(0), sonnetUpTo: z.int().max(COMPLEXITY_MAX) })
  .refine(({ codexUpTo, sonnetUpTo }) => codexUpTo <= sonnetUpTo)
  .transform(({ codexUpTo, sonnetUpTo }): WhoBuilds => {
    const named: Level[] = [
      { ...NAMED_RUNS.codex, upTo: codexUpTo },
      { ...NAMED_RUNS.sonnet, upTo: sonnetUpTo },
      { ...NAMED_RUNS.opus, upTo: COMPLEXITY_MAX }
    ]
    return {
      levels: levelRanges(named)
        .filter(({ from, to }) => from <= to)
        .map(({ level }) => level),
      planner: { ...NAMED_RUNS.opus }
    }
  })

const whoBuilds: z.ZodType<WhoBuilds, unknown> = z.union([
  z.object({ levels, planner: run }),
  borders
])

const amount = z.number().finite().nonnegative()

const sessionCost = z.object({
  usd: z.number().finite().optional(),
  reported: z.number().finite(),
  day: z.string(),
  todayUsd: z.number().finite(),
  tokens: z
    .object({ input: amount, output: amount, cacheRead: amount, cacheWrite: amount })
    .optional(),
  model: z.string().optional(),
  workMs: amount.optional()
})

const roundFailure = z.object({
  failed: z.int().nonnegative(),
  total: z.int().nonnegative().nullable(),
  tests: z.array(z.string())
})

const taskTestsRan = z.object({
  typecheck: z.boolean(),
  tests: z.enum(['related', 'all', 'none']),
  reason: z
    .discriminatedUnion('kind', [
      z.object({ kind: z.literal('setting') }),
      z.object({ kind: z.literal('shared-file'), file: z.string() })
    ])
    .optional(),
  rerun: z.enum(['failed', 'steady']).optional(),
  passed: z.boolean()
})

const taskMerge = z.object({
  branch: z.string(),
  target: z.string(),
  before: z.string(),
  commit: z.string(),
  tip: z.string(),
  by: z.enum(MERGED_BY)
})

const taskPull = z.object({
  number: z.int().positive(),
  url: z.string(),
  target: z.string(),
  head: z.string(),
  pushedAt: time,
  remarks: z.int().nonnegative(),
  by: z.enum(MERGED_BY),
  stop: z.object({ reason: z.enum(PULL_STOPS), detail: z.string().optional() }).optional()
})

// Files written before put aside existed hold paused tasks and tasks in the backlog; why a backlog
// task got there was not kept, so each reads as put aside by the author.
function asPutAside(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || !('status' in value)) return value
  return value.status === 'paused' || value.status === 'backlog'
    ? { ...value, status: 'put-aside', putAside: 'author' }
    : value
}

// Pull requests sent before Moly followed them have only their number and tasks.
const sentGroup = z.object({
  number: z.int().positive(),
  url: z.string().default(''),
  branch: z.string().default(''),
  target: z.string().default(''),
  head: z.string().default(''),
  pushedAt: time.default(new Date(0).toISOString()),
  taskIds: z.array(z.string()).min(1),
  remarks: z.int().nonnegative().default(0),
  failedRounds: z.int().nonnegative().default(0),
  passed: z.literal(true).optional(),
  fix: z.object({ taskId: z.string(), molyTaskId: z.string(), from: z.string() }).optional(),
  stop: z.object({ reason: z.enum(SENT_STOPS), detail: z.string().optional() }).optional(),
  merged: z.literal(true).optional()
})

const task = plannedTask.extend({
  goalId: z.string(),
  molyTaskId: z.string().nullable(),
  step: z.enum(TASK_STEPS),
  status: z.enum(TASK_STATUSES),
  waitsUntil: time.nullable(),
  putAsideAt: time.optional(),
  putAside: z
    .union([
      z.enum(['author', 'merge-undone', 'held']),
      z.object({ reason: z.enum(STALL_REMEDIES) })
    ])
    .optional(),
  check: z
    .object({
      phase: z.enum(CHECK_PHASES),
      failedRounds: z.int().nonnegative(),
      extraRounds: z.int().nonnegative(),
      covered: z.string().optional(),
      rechecked: z.literal(true).optional(),

      fixingTests: z.literal(true).optional(),
      failure: roundFailure.optional(),
      waitsForRoom: z
        .union([z.enum(MACHINE_HOLDS), z.literal(true).transform(() => 'load' as const)])
        .optional(),
      mergeRetest: z.object({ target: z.string() }).optional(),
      resolving: z.object({ target: z.string(), commit: z.string() }).optional()
    })
    .optional(),
  tests: taskTestsRan.optional(),
  setUpFrom: z.string().optional(),
  untested: z.literal(true).optional(),
  tryAt: z.string().optional(),
  checkRemarksFixed: z.int().nonnegative().optional(),
  cost: sessionCost.optional(),
  mergedAt: time.optional(),
  noChange: z.literal(true).optional(),
  noChangeFound: z.object({ reason: z.string(), at: time }).optional(),
  stuckReason: z.string().optional(),
  stop: z.object({ kind: z.enum(STOP_KINDS), at: time, main: z.string().optional() }).optional(),
  autoTries: z.int().positive().max(MAX_AUTO_TRIES).optional(),
  lastAutoTry: z.object({ cause: z.enum(AUTO_RETRY_CAUSES), at: time }).optional(),
  merge: taskMerge.optional(),
  pull: taskPull.optional(),
  onGithub: z.literal(true).optional(),
  readyAt: time.optional(),
  retestPassed: z.literal(true).optional(),
  mergeAttempts: z
    .object({
      count: z.int().positive(),
      target: z.string(),
      failure: z.enum(MERGE_FAILURES).default('conflict')
    })
    .optional(),
  acceptAskedAt: time.optional(),
  handedOver: z.literal(true).optional(),
  asBuilt: z.literal(true).optional()
})

const question = z.object({
  id: z.string(),
  taskId: z.string(),
  text: z.string(),
  options: z.array(z.string()),
  suggested: z.string().nullable()
})

const stop = z.object({
  id: z.string(),
  taskId: z.string(),
  about: z.enum(STOP_ABOUT).default('plan'),
  reason: z.enum(ASK_BEFORE),
  text: z.string()
})

const clock = z.string().regex(CLOCK_TIME)
const quietHours = z.object({ from: clock, to: clock }).nullable()

export const settingsShape = {
  autopilot: z.enum(AUTOPILOT_LEVELS),
  mergeOnItsOwn: z.boolean(),
  sendEachTask: z.boolean(),
  takesWorkFrom: z.enum(WORK_SOURCES),
  tasksAtOnce: z.union([z.literal('auto'), z.int().positive().nullable()]),
  decideQuestionsAfterMinutes: z.int().positive().nullable(),
  quietHours,
  alwaysAskBefore: z.array(z.enum(ASK_BEFORE)),
  planChecks: z.string().nullable(),
  taskChecks: z.string().nullable(),
  recheckAfterFixes: z.enum(RECHECK_AFTER_FIXES),
  whoBuilds,
  whoReviews: run.strict(),
  runAllTests: z.enum(RUN_ALL_TESTS),
  testsPerTask: z.enum(TESTS_PER_TASK),
  taskTestCommand: z.string().min(1).nullable(),
  fullRunCommand: z.string().min(1).nullable(),
  setupCommand: z.string().min(1).nullable(),
  showCost: z.boolean(),
  watchStalls: z.boolean(),
  selfUpdate: z.boolean(),
  fastMode: z.object({ until: time.nullable() }).nullable()
}

const linearLabel = z.string().trim().min(1)
const limitUsd = z.number().positive().nullable()
const settingsObject = z.object({
  ...settingsShape,
  mergeOnItsOwn: settingsShape.mergeOnItsOwn.default(false),
  sendEachTask: settingsShape.sendEachTask.default(false),
  quietHours: quietHours.default({ ...DEFAULT_QUIET_HOURS }),
  alwaysAskBefore: settingsShape.alwaysAskBefore.default([...ASK_BEFORE]),
  planChecks: settingsShape.planChecks.default(null),
  recheckAfterFixes: settingsShape.recheckAfterFixes.default(
    defaultOrchestratorSettings([]).recheckAfterFixes
  ),
  whoReviews: settingsShape.whoReviews.default(() => defaultOrchestratorSettings([]).whoReviews),
  linearLabel: linearLabel.default(READY_LABEL),
  goalLimitUsd: limitUsd.default(null),
  dayLimitUsd: limitUsd.default(null),
  runAllTests: settingsShape.runAllTests.default(defaultOrchestratorSettings([]).runAllTests),
  testsPerTask: settingsShape.testsPerTask.default(defaultOrchestratorSettings([]).testsPerTask),
  taskTestCommand: settingsShape.taskTestCommand.default(null),
  fullRunCommand: settingsShape.fullRunCommand.default(null),
  setupCommand: settingsShape.setupCommand.default(null),
  showCost: settingsShape.showCost.default(defaultOrchestratorSettings([]).showCost),
  watchStalls: settingsShape.watchStalls.default(defaultOrchestratorSettings([]).watchStalls),
  selfUpdate: settingsShape.selfUpdate.default(defaultOrchestratorSettings([]).selfUpdate),
  fastMode: settingsShape.fastMode.default(null)
})

const count = z.int().nonnegative()

// Summaries saved before landings were recorded told of main on this Mac.
const landing = z.enum(LANDED).default('main')

const goalSummary: z.ZodType<GoalSummary> = z.object({
  tasks: count,
  landing,
  minutes: count,
  answeredByAuthor: count,
  decidedByAgent: count,
  remarksFixed: count
})

const sinceSummary: z.ZodType<SinceSummary> = z.object({
  merged: z.array(z.string()),
  landing,
  stuck: z.array(z.string()),
  decidedByAgent: count,
  goalsFinished: count,
  needYou: count,
  working: count,
  asideForgotten: count.default(0),
  leftoversRemoved: z.record(z.enum(GOAL_DROP_REASONS), count).default({ ...NO_LEFTOVERS_REMOVED })
})

const lessonProposal: z.ZodType<LessonProposal> = z.object({
  id: z.string(),
  text: z.string(),
  why: z.string()
})

const stamped = { at: time }

const measuredStep = z.object({
  key: z.string().min(1),
  total: count.nullable(),
  durationMs: count
})

const ranStages = z
  .array(
    z.object({
      name: z.enum(TEST_STAGE_NAMES),
      counts: z.object({ passed: count, failed: count }).nullable()
    })
  )
  .optional()

// Events a file wrote while the backlog existed; they tell nothing the file still needs.
const retiredBacklogEvent = z.object({
  type: z.enum([
    'backlog-item-added',
    'backlog-item-edited',
    'backlog-item-moved',
    'backlog-item-removed',
    'backlog-item-ready-set'
  ])
})

// The tests lesson as boards kept it before a task ran only its own tests; a kept copy would keep
// telling builders to run the whole suite.
const WHOLE_SUITE_LESSON =
  "Run the project's tests before you say a task is built; on earlier work here they failed after the builder had stopped."

function withoutRetiredEvents(log: unknown): unknown {
  return Array.isArray(log)
    ? log.filter((logged) => !retiredBacklogEvent.safeParse(logged).success)
    : log
}

const savedWorkSource = z.enum([...WORK_SOURCES, 'whole-backlog'])
const loggedWorkSource = savedWorkSource.transform((source): WorkSource =>
  source === 'whole-backlog' ? 'only-given' : source
)

const loggedSettings = z
  .object({
    ...settingsShape,
    takesWorkFrom: loggedWorkSource,
    linearLabel,
    goalLimitUsd: limitUsd,
    dayLimitUsd: limitUsd
  })
  .partial()
  .refine((changes) => Object.values(changes).every((value) => value !== undefined))

const currentEvent = z.discriminatedUnion('type', [
  z.object({ ...stamped, type: z.literal('session-opened'), sessionId: z.string() }),
  z.object({ ...stamped, type: z.literal('tasks-at-once-auto-announced') }),
  z.object({ ...stamped, type: z.literal('fast-mode-lapsed'), until: time }),
  z.object({ ...stamped, type: z.literal('fast-mode-lapse-announced') }),
  z.object({
    ...stamped,
    type: z.literal('backlog-retired'),
    items: z.array(z.object({ title: z.string(), details: z.string() })),
    modeSwitched: z.boolean()
  }),
  z.object({ ...stamped, type: z.literal('goal-added'), goal }),
  z.object({
    ...stamped,
    type: z.literal('goal-urgency-set'),
    goalId: z.string(),
    urgent: z.boolean()
  }),
  z.object({
    ...stamped,
    type: z.literal('goal-moved'),
    goalId: z.string(),
    index: z.int().nonnegative()
  }),
  z.object({ ...stamped, type: z.literal('goal-held'), goalId: z.string() }),
  z.object({ ...stamped, type: z.literal('goal-resumed'), goalId: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('planner-started'),
    goalId: z.string(),
    sessionId: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('plan-proposed'),
    goalId: z.string(),
    tasks: z.array(plannedTask),
    plainSummary: planSummary.optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('plan-checking'),
    goalId: z.string(),
    tasks: z.array(plannedTask),
    priorItem: z.string().nullable(),
    plainSummary: planSummary.optional()
  }),
  z.object({ ...stamped, type: z.literal('plan-check-failed'), goalId: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('plan-held'),
    goalId: z.string(),
    why: z.enum(PLAN_HOLDS)
  }),
  z.object({
    ...stamped,
    type: z.literal('plan-task-dropped'),
    goalId: z.string(),
    taskId: z.string(),
    dropped: z.boolean()
  }),
  z.object({
    ...stamped,
    type: z.literal('plan-task-builder-set'),
    goalId: z.string(),
    taskId: z.string(),
    builder
  }),
  z.object({
    ...stamped,
    type: z.literal('plan-changes-asked'),
    goalId: z.string(),
    changes: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('plan-failed'),
    goalId: z.string(),
    reason: z.enum(PLAN_FAILURES)
  }),
  z.object({
    ...stamped,
    type: z.literal('tasks-planned'),
    goalId: z.string(),
    tasks: z.array(plannedTask),
    plainSummary: planSummary.optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-started'),
    taskId: z.string(),
    molyTaskId: z.string(),
    handedOver: z.literal(true).optional(),
    asBuilt: z.literal(true).optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-step-reached'),
    taskId: z.string(),
    step: z.enum(['checking', 'ready', 'merged']),
    untested: z.literal(true).optional(),
    tryAt: z.string().optional(),
    checkRemarksFixed: z.int().nonnegative().optional(),
    cost: sessionCost.optional(),
    noChange: z.literal(true).optional(),
    merge: taskMerge.optional(),
    pull: taskPull.optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-no-change-found'),
    taskId: z.string(),
    reason: z.string()
  }),
  z.object({ ...stamped, type: z.literal('task-accept-asked'), taskId: z.string() }),
  z.object({ ...stamped, type: z.literal('task-accept-dropped'), taskId: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('task-checking'),
    taskId: z.string(),
    phase: z.enum(CHECK_PHASES)
  }),
  z.object({
    ...stamped,
    type: z.literal('task-checks-covered'),
    taskId: z.string(),
    commit: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-room-wait'),
    taskId: z.string(),
    hold: z.enum(MACHINE_HOLDS).nullable()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-checks-reopened'),
    taskId: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-tests-ran'),
    taskId: z.string(),
    ran: taskTestsRan
  }),
  z.object({
    ...stamped,
    type: z.literal('task-set-up'),
    taskId: z.string(),
    lockfileHash: z.string().optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-round-failed'),
    taskId: z.string(),
    stuck: z.literal(true).optional(),
    failure: roundFailure.optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-retried'),
    taskId: z.string(),
    byAuthor: z.literal(true).optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-stop-noted'),
    taskId: z.string(),
    main: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-auto-retried'),
    taskId: z.string(),
    cause: z.enum(AUTO_RETRY_CAUSES),
    fromMain: z.enum(AUTO_RETRY_FROM_MAIN).optional(),
    resolving: z.object({ target: z.string(), commit: z.string() }).optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-updated-from-main'),
    taskId: z.string(),
    dependencyId: z.string(),
    conflict: z.boolean(),
    resolving: z.object({ target: z.string(), commit: z.string() }).optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-merge-conflict'),
    taskId: z.string(),
    target: z.string(),
    commit: z.string().optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-updated-for-merge'),
    taskId: z.string(),
    target: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('merge-batch-started'),
    taskIds: z.array(z.string()).min(1),
    target: z.string(),
    base: z.string()
  }),
  z.object({ ...stamped, type: z.literal('merge-batch-split') }),
  z.object({ ...stamped, type: z.literal('merge-batch-landed'), base: z.string() }),
  z.object({ ...stamped, type: z.literal('merge-batch-dropped') }),
  z.object({ ...stamped, type: z.literal('task-pull-opened'), taskId: z.string(), pull: taskPull }),
  z.object({
    ...stamped,
    type: z.literal('task-pull-pushed'),
    taskId: z.string(),
    head: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-pull-failed'),
    taskId: z.string(),
    fixes: z.array(z.enum(PULL_FIXES)),
    remarks: z.int().nonnegative()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-pull-remarks-resolved'),
    taskId: z.string(),
    remarks: z.int().nonnegative()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-pull-stopped'),
    taskId: z.string(),
    number: z.int().positive(),
    reason: z.enum(PULL_STOPS),
    detail: z.string().optional()
  }),
  z.object({ ...stamped, type: z.literal('group-sent'), group: sentGroup }),
  z.object({ ...stamped, type: z.literal('group-checks-passed'), number: z.int().positive() }),
  z.object({
    ...stamped,
    type: z.literal('group-remarks-resolved'),
    number: z.int().positive(),
    remarks: z.int().nonnegative()
  }),
  z.object({
    ...stamped,
    type: z.literal('group-failed'),
    number: z.int().positive(),
    fixes: z.array(z.enum(PULL_FIXES)),
    remarks: z.int().nonnegative(),
    forTask: z.string().nullable()
  }),
  z.object({
    ...stamped,
    type: z.literal('group-fix-started'),
    number: z.int().positive(),
    forTask: z.string(),
    molyTaskId: z.string(),
    from: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('group-pushed'),
    number: z.int().positive(),
    head: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('group-stopped'),
    number: z.int().positive(),
    reason: z.enum(SENT_ENDS),
    detail: z.string().optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('group-merged'),
    number: z.int().positive(),
    inProject: z.boolean()
  }),
  z.object({
    ...stamped,
    type: z.literal('ready-rebuilt'),
    merges: z.array(z.object({ taskId: z.string(), before: z.string(), commit: z.string() }))
  }),
  z.object({
    ...stamped,
    type: z.literal('merge-undone'),
    taskId: z.string(),
    how: z.enum(UNDO_STEPS),
    branch: z.string(),
    target: z.string()
  }),
  z.object({ ...stamped, type: z.literal('task-waits'), taskId: z.string(), until: time }),
  z.object({ ...stamped, type: z.literal('task-waits-connection'), taskId: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('task-builder-switched'),
    taskId: z.string(),
    from: builder,
    to: builder,
    runsE2e: z.literal(true).optional()
  }),
  z.object({ ...stamped, type: z.literal('task-resumed'), taskId: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('task-stuck'),
    taskId: z.string(),
    // Absent from an event logged before stops had kinds.
    kind: z.enum(STOP_KINDS).default('other'),
    reason: z.string().optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-put-aside'),
    taskId: z.string(),
    reason: z.enum(STALL_REMEDIES).optional()
  }),
  z.object({ ...stamped, type: z.literal('task-deleted'), taskId: z.string() }),
  z.object({ ...stamped, type: z.literal('aside-kept') }),
  z.object({
    ...stamped,
    type: z.literal('leftovers-removed'),
    reason: z.enum(GOAL_DROP_REASONS),
    tasks: z.array(z.object({ taskId: z.string(), title: z.string() }))
  }),
  z.object({ ...stamped, type: z.literal('goal-cancelled'), goalId: z.string() }),
  z.object({ ...stamped, type: z.literal('goal-replanned'), goalId: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('goal-deleted'),
    goalId: z.string(),
    title: z.string()
  }),
  z.object({
    ...stamped,
    type: z.literal('goal-dropped'),
    goalId: z.string(),
    ...goalDrop.shape
  }),
  z.object({
    ...stamped,
    type: z.literal('task-found-merged'),
    taskId: z.string(),
    checkRemarksFixed: z.int().nonnegative().optional(),
    cost: sessionCost.optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('task-found-lost'),
    taskId: z.string(),
    missing: z.enum(['worktree', 'branch'])
  }),
  z.object({ ...stamped, type: z.literal('task-found-builder-stopped'), taskId: z.string() }),
  z.object({ ...stamped, type: z.literal('task-found-tests-stopped'), taskId: z.string() }),
  z.object({ ...stamped, type: z.literal('task-found-checks-stopped'), taskId: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('task-stall-moved'),
    taskId: z.string(),
    action: z.enum(STALL_REMEDIES),
    minutes: z.int().positive()
  }),
  z.object({
    ...stamped,
    type: z.literal('queue-stopped'),
    waiting: z.array(z.string()),
    stalled: z.array(z.string())
  }),
  z.object({ ...stamped, type: z.literal('question-asked'), question }),
  z.object({
    ...stamped,
    type: z.literal('question-answered'),
    questionId: z.string(),
    answer: z.string(),
    by: z.enum(ANSWERED_BY)
  }),
  z.object({ ...stamped, type: z.literal('stop-raised'), stop }),
  z.object({
    ...stamped,
    type: z.literal('stop-resolved'),
    stopId: z.string(),
    approved: z.boolean()
  }),
  z.object({
    ...stamped,
    type: z.literal('settings-changed'),
    settings: loggedSettings,
    before: loggedSettings.optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('goal-finished'),
    goalId: z.string(),
    summary: goalSummary,
    lessons: z.array(lessonProposal)
  }),
  z.object({
    ...stamped,
    type: z.literal('lesson-decided'),
    lessonId: z.string(),
    kept: z.boolean()
  }),
  z.object({
    ...stamped,
    type: z.literal('since-summarised'),
    kind: z.enum(SINCE_KINDS),
    summary: sinceSummary
  }),
  z.object({ ...stamped, type: z.literal('repo-initialized') }),
  z.object({ ...stamped, type: z.literal('full-run-started'), commit: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('full-run-passed'),
    flaky: z.array(z.string()).optional(),
    stages: ranStages
  }),
  z.object({ ...stamped, type: z.literal('full-run-nothing-to-run') }),
  z.object({
    ...stamped,
    type: z.literal('full-run-failed'),
    failed: z.array(z.string()),
    notRun: z.literal(true).optional(),
    stages: ranStages
  }),
  z.object({ ...stamped, type: z.literal('full-run-stopped'), commit: z.string().optional() }),
  z.object({ ...stamped, type: z.literal('test-step-measured'), ...measuredStep.shape }),
  z.object({ ...stamped, type: z.literal('update-prepared'), commit: z.string() }),
  z.object({ ...stamped, type: z.literal('update-no-green-run') }),
  z.object({
    ...stamped,
    type: z.literal('update-not-prepared'),
    commit: z.string(),
    reason: z.enum(UPDATE_NOT_PREPARED),
    detail: z.string().optional()
  }),
  z.object({ ...stamped, type: z.literal('update-installed'), commit: z.string() }),
  z.object({
    ...stamped,
    type: z.literal('update-rolled-back'),
    commit: z.string(),
    reason: z.string().optional()
  }),
  z.object({
    ...stamped,
    type: z.literal('update-stuck'),
    commit: z.string(),
    reason: z.string()
  })
])

// The events a pause and a move to the backlog logged read as the task being put aside.
function asPutAsideEvent(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || !('type' in value)) return value
  return value.type === 'task-paused' || value.type === 'task-to-backlog'
    ? { ...value, type: 'task-put-aside' }
    : value
}

// A room wait logged as a flag read as the machine being busy.
function asRoomHoldEvent(value: unknown): unknown {
  if (!isRecord(value) || value.type !== 'task-room-wait' || typeof value.waits !== 'boolean')
    return value
  const { waits, ...rest } = value
  return { ...rest, hold: waits ? 'load' : null }
}

const event: z.ZodType<OrchestratorEvent> = z.preprocess(
  (value) => asRoomHoldEvent(asPutAsideEvent(value)),
  currentEvent
)

const fullRun: z.ZodType<FullRun, unknown> = z.object({
  running: z.object({ commit: z.string(), covers: z.array(z.string()) }).nullable(),
  last: z
    .object({
      result: z.enum(['green', 'red', 'nothing-to-run']),
      commit: z.string(),
      at: time,
      failed: z.array(z.string()),
      notRun: z.literal(true).optional(),
      flaky: z.array(z.string()).optional(),
      covered: count.optional(),
      stages: ranStages
    })
    .nullable(),
  mergedSinceGreen: z.array(z.string()),
  mergedSinceRun: z.array(z.string()),
  stopped: z.string().optional()
})

const archive: z.ZodType<EventArchive, unknown> = z.object({
  bytes: z.int().min(0),
  days: z.array(
    z.object({
      day: z.string().regex(DAY_PATTERN),
      events: z.int().min(0),
      messages: z.int().min(0),
      merged: z.int().min(0),
      stuck: z.int().min(0)
    })
  )
})

const mergeBatch = z.object({
  taskIds: z.array(z.string()).min(1),
  target: z.string(),
  base: z.string(),
  pending: z.array(z.array(z.string()).min(1))
})

const orchestrator: z.ZodType<BacklogFile> = z.object({
  version: z.literal(ORCHESTRATOR_VERSION),
  projectId: z.string(),
  sessionId: z.string().nullable(),
  tasksAtOnceMigrated: z.enum(['pending', 'done']).optional(),
  fastModeLapsed: time.optional(),
  backlog: z.array(backlogItem).default([]),
  goals: z.array(
    goal.extend({
      addedAt: time,
      plan: goalPlan.default({ state: 'planned' }),
      plainSummary: planSummary.optional(),
      finishedAt: time.optional(),
      dropped: z.object({ at: time, ...goalDrop.shape }).optional(),
      heldAt: time.optional()
    })
  ),
  cancelledTickets: z.array(z.string()).default([]),
  tasks: z.array(z.preprocess(asPutAside, task)),
  questions: z.array(
    question.extend({
      askedAt: time,
      answer: z.object({ text: z.string(), by: z.enum(ANSWERED_BY), at: time }).nullable()
    })
  ),
  stops: z.array(
    stop.extend({
      raisedAt: time,
      resolution: z.object({ approved: z.boolean(), at: time }).nullable()
    })
  ),
  lessons: z
    .array(
      lessonProposal
        .and(z.object({ goalId: z.string(), status: z.enum(LESSON_STATUSES) }))
        .transform((lesson) =>
          lesson.text === WHOLE_SUITE_LESSON
            ? { ...lesson, text: t('orchestrator.lesson.tests.text') }
            : lesson
        )
    )
    .default([]),
  summarisedAt: time.nullable().default(null),
  asideKeptAt: time.nullable().default(null),
  fullRun: fullRun.default(emptyFullRun),
  testHistory: z.array(measuredStep).default([]),
  sent: z.array(sentGroup).default([]),
  mergeBatch: mergeBatch.optional(),
  log: z.preprocess(withoutRetiredEvents, z.array(event)),
  archive: archive.default(emptyArchive),
  settings: settingsObject.extend({
    takesWorkFrom: savedWorkSource,
    whoBuilds: whoBuilds.default(() => defaultWhoBuilds([]))
  }),
  setAside: z.object({ path: z.string(), reason: z.string() }).optional()
})

// The event as the file will hold it, or null when the file could not hold it once applied.
export function parseEvent(value: unknown): OrchestratorEvent | null {
  const parsed = event.safeParse(value)
  return parsed.success ? parsed.data : null
}

type ParsedOrchestrator =
  | { ok: true; state: OrchestratorState; migrated: boolean; dropped: OrchestratorEvent[] }
  | { ok: false; reason: string }
  | { ok: false; newer: true }

// The orchestrator a file holds, why it is not one this build can use for the project, or that a
// newer build may have written it. A reason never quotes the file: it names the failing field and
// the kind of check, not the value it found.
// Field paths hold only schema keys and list indices while the schema has no z.record or z.map;
// adding one would let keys from the file into the reason.
export function parseOrchestrator(text: string, projectId: string): ParsedOrchestrator {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, reason: t('errors.orchestrator.rejected.notJson') }
  }
  // Zod drops the keys it does not know, so only the stamp tells that a build knew more than this one.
  if (writtenByNewer(data)) return { ok: false, newer: true }
  const parsed = orchestrator.safeParse(data)
  if (!parsed.success) {
    if (parsed.error.issues.some((issue) => fromNewerBuild(issue, data)))
      return { ok: false, newer: true }
    return { ok: false, reason: rejection(parsed.error.issues[0]) }
  }
  if (parsed.data.projectId !== projectId)
    return { ok: false, reason: t('errors.orchestrator.rejected.otherProject') }
  const raw = typeof data === 'object' && data !== null ? data : {}
  try {
    const { state: current, dropped } = withoutBacklog(parsed.data, new Date().toISOString())
    settleMergeBatch(current)
    const needsStamp = current.tasksAtOnceMigrated === undefined
    if (needsStamp) {
      current.tasksAtOnceMigrated = current.settings.tasksAtOnce === 3 ? 'pending' : 'done'
      if (current.settings.tasksAtOnce === 3) current.settings.tasksAtOnce = 'auto'
    }
    return {
      ok: true,
      state: 'summarisedAt' in raw ? current : withoutBackSummaries(current),
      migrated: 'backlog' in raw || needsStamp,
      dropped
    }
  } catch {
    return { ok: false, reason: t('errors.orchestrator.rejected.backlog') }
  }
}

function fromNewerBuild(issue: z.core.$ZodIssue, data: unknown): boolean {
  if (issue.code === 'invalid_union') return issue.discriminator !== undefined
  const version = isRecord(data) ? data['version'] : undefined
  return (
    issue.path.length === 1 &&
    issue.path[0] === 'version' &&
    typeof version === 'number' &&
    version > ORCHESTRATOR_VERSION
  )
}

function rejection(issue: z.core.$ZodIssue): string {
  if (issue.path.length === 1 && issue.path[0] === 'version')
    return t('errors.orchestrator.rejected.version')
  const field = issue.path.length
    ? issue.path.map(String).join('.')
    : t('errors.orchestrator.rejected.root')
  return t('errors.orchestrator.rejected.field', { field, check: check(issue) })
}

// Zod's own message can quote the value it received, so the check is told from the issue's code
// and the schema's side of it only.
function check(issue: z.core.$ZodIssue): string {
  switch (issue.code) {
    case 'invalid_type':
      return t('errors.orchestrator.rejected.expected', { expected: issue.expected })
    case 'invalid_value':
      return t('errors.orchestrator.rejected.oneOf', {
        values: issue.values.map((value) => JSON.stringify(value)).join(', ')
      })
    case 'invalid_format':
      return t('errors.orchestrator.rejected.format', { format: issue.format })
    case 'invalid_union':
      return issue.discriminator
        ? t('errors.orchestrator.rejected.unknownKind', { discriminator: issue.discriminator })
        : t('errors.orchestrator.rejected.noShape')
    case 'too_small':
    case 'too_big':
      return t('errors.orchestrator.rejected.range')
    default:
      return t('errors.orchestrator.rejected.rule')
  }
}

// A file from before summaries existed has no history to summarise: the goals already done and
// everything logged so far count as told.
function withoutBackSummaries(state: OrchestratorState): OrchestratorState {
  const told = state.log.at(-1)?.at ?? null
  return {
    ...state,
    summarisedAt: told,
    goals: state.goals.map((goal) =>
      finishedGoals(state).includes(goal) ? { ...goal, finishedAt: told ?? goal.addedAt } : goal
    )
  }
}
