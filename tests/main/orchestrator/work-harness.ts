import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest'
import type { CreateTaskInput } from '../../../src/main/agents/session-manager'
import type { FullRunResult, FullRunWatch } from '../../../src/main/orchestrator/full-run'
import { Orchestrators } from '../../../src/main/orchestrator/orchestrators'
import type { TestRun } from '../../../src/main/orchestrator/project-tests'
import { HeavyWork } from '../../../src/main/heavy-work'
import { OrchestratorWork, type WorkDeps } from '../../../src/main/orchestrator/work'
import { defaultState } from '../../../src/main/store'
import { emptyChecks, markBuilt, startWork } from '../../../src/main/work/work-items'
import { t } from '../../../src/renderer/src/strings/t'
import { byId } from '../../../src/shared/by-id'
import { splitLines } from '../../../src/shared/lines'
import type { MachineHold } from '../../../src/shared/core-budget'
import type { DraftTask } from '../../../src/shared/orchestrator/plan'
import type {
  GoalSource,
  OrchestratorGoal,
  OrchestratorTask,
  PlanSummary
} from '../../../src/shared/orchestrator/state'
import type {
  AgentKind,
  AppState,
  ChatItem,
  CreateSessionOptions,
  SessionSkillFlow,
  TurnEnd
} from '../../../src/shared/types'
import { fixtureGitEnv, runGit } from '../../fixtures/git'
import { sessionOf, taskOf } from '../../fixtures/session'
import { PROCESS_STATE_TIMEOUT_MS } from '../../fixtures/timeouts.mts'
import { turnFlowOff } from '../../../src/main/work/flow-edit'

export let root: string
export let repo: string
export let env: NodeJS.ProcessEnv
export let state: AppState
export let orchestrators: Orchestrators
export let reported: string[]
// Runs in queue are given out first, then run for every command after them.
export let tests: {
  run: TestRun | Error
  queue: TestRun[]
  commands: string[][]
  priorities: (boolean | undefined)[]
  hold?: (command: string[], signal: AbortSignal) => Promise<TestRun>
}
// The full runs started, by commit, and what the next one gives back.
export let fullRuns: {
  commits: string[]
  setups: (string | null)[]
  commands: (string | null)[]
  next: (signal: AbortSignal, watch: FullRunWatch) => Promise<FullRunResult>
}
export let work: OrchestratorWork
export const OWN_TESTS = t('orchestrator.agent.builder.ownTests')
export const unlock = vi.fn()
export const stopAdapters = vi.fn(async () => {})
export const notice = vi.fn()
export const sendPrompt = vi.fn(async () => ({}))
export const answerQuestion = vi.fn(async () => ({}))
export const dropLimitWait = vi.fn()
export const resumeQuitWork = vi.fn(async () => {})
export let quit: AbortController
export const cancel = vi.fn(async () => {})
export const transcriptSnapshot = vi.fn((): ChatItem[] => [])
export const savedSummary = vi.fn(async () => '')
export const enqueue = vi.fn(async () => ({ queued: true }))
// Gives the session the flow, or turns its flow off when none is given, as the real one does.
export const takeSkillFlow = vi.fn(async (sessionId: string, flow: SessionSkillFlow | null) => {
  const session = byId(state.sessions, sessionId, 'session')
  if (flow) session.skillFlow = flow
  else turnFlowOff(session)
})
export const setOfferedOption = vi.fn<
  (sessionId: string, configId: string, value: string) => Promise<void>
>(async () => {})
export const removeAfterTurn = vi.fn(async (sessionId: string) => {
  Object.assign(state.sessions.find(({ id }) => id === sessionId) ?? {}, { removing: true })
})
export const archiveSession = vi.fn(async (sessionId: string) => {
  Object.assign(state.sessions.find(({ id }) => id === sessionId) ?? {}, {
    archivedAt: '2026-11-17T10:00:00.000Z'
  })
})
// Accounts at their limit, until the time each resets.
export let exhausted: Map<string, number>
// A 10-core Mac, idle until a test loads it.
export const machine = {
  cores: 10,
  totalMemory: 32 * 1024 ** 3,
  load: 0,
  busyCores: 0,
  memoryUsedPct: 0
}
export let heavyWork: HeavyWork
export let machineHolds: { projectId: string; hold: MachineHold | null }[]
export let created: { input: CreateTaskInput; options: CreateSessionOptions }[]
export let sessionsCreated: { taskId: string; agent: AgentKind; options: CreateSessionOptions }[]

export function newWork(patch: Partial<WorkDeps> = {}): OrchestratorWork {
  return new OrchestratorWork({ ...deps(), ...patch })
}

export function deps(): WorkDeps {
  return {
    orchestrators,
    state: () => state,
    sessions: {
      markBuilder: (sessionId) => {
        const taskId = byId(state.sessions, sessionId, 'session').taskId
        byId(state.tasks, taskId, 'task').builderSessionId = sessionId
      },
      archiveSession,
      answerQuestion,
      createTask: async (input, options = {}) => {
        created.push({ input, options })
        const suffix = created.length === 1 ? '' : `-${created.length}`
        const branch = `add-hello${suffix}`
        const worktreePath = join(root, 'worktrees', branch)
        const base = await runGit(env, repo, 'symbolic-ref', 'HEAD')
        await runGit(
          env,
          repo,
          'worktree',
          'add',
          '-b',
          branch,
          worktreePath,
          input.startAt ?? 'HEAD'
        )
        const sessionId = `${input.orchestrated ? 'builder' : 'session'}${suffix}`
        const task = taskOf(`moly-task${suffix}`, {
          projectId: input.projectId,
          title: input.title,
          branch,
          worktreePath,
          baseRef: base,
          baseCommit: await runGit(env, repo, 'rev-parse', 'HEAD'),
          ...(input.orchestrated ? { builderSessionId: sessionId } : {}),
          ...(input.orchestratorHome ? { orchestratorHome: true } : {})
        })
        const session = sessionOf(sessionId, {
          taskId: task.id,
          agent: input.agent,
          ...(options.planner ? { planner: true as const } : {})
        })
        state.tasks.push(task)
        state.sessions.push(session)
        return { task, session }
      },
      createSession: async (taskId, agent, options = {}) => {
        sessionsCreated.push({ taskId, agent, options })
        const n = sessionsCreated.length
        const session = sessionOf(`session-in-${taskId}${n === 1 ? '' : `-${n}`}`, {
          taskId,
          agent,
          ...(options.planner ? { planner: true as const } : {})
        })
        state.sessions.push(session)
        return { session }
      },
      renameSession: (sessionId, name) => {
        Object.assign(state.sessions.find(({ id }) => id === sessionId) ?? {}, {
          name,
          nameSetByHand: true
        })
        return state
      },
      cancel,
      sendPrompt,
      lockTask: () => ({
        stopAdapters,
        removeSessions: async () => {},
        forget: async () => {
          state.tasks = state.tasks.filter(({ id }) => id !== 'moly-task')
        },
        unlock
      }),
      taskBusy: (taskId) =>
        state.sessions.some((session) => session.taskId === taskId && session.status === 'running'),
      endedTurnsClosed: async () => {},
      notice,
      resumeQuitWork,
      removeAfterTurn,
      transcriptSnapshot,
      savedSummary,
      enqueue,
      setOfferedOption,
      takeSkillFlow,
      quitSignal: quit.signal
    },
    dropLimitWait,
    limits: { snapshot: () => null, exhaustedUntil: (id) => exhausted.get(id) ?? null },
    startOptions: () => ({ accountId: null, startInBackground: true }),
    gitEnv: async () => env,
    testEnv: async () => env,
    commandShell: async () => ({ platform: 'mac', bash: null }),
    runTests: async (command, { onLine, lowPriority, signal }) => {
      tests.commands.push(command)
      tests.priorities.push(lowPriority)
      if (tests.hold) return tests.hold(command, signal)
      const run = tests.queue.shift() ?? tests.run
      if (run instanceof Error) throw run
      // The output streams line by line, as a real run's does.
      for (const line of splitLines(run.output)) onLine?.(line)
      return run
    },
    runFullRun: async ({ commit, setupCommand, fullRunCommand, signal, watch }) => {
      fullRuns.commits.push(commit)
      fullRuns.setups.push(setupCommand)
      fullRuns.commands.push(fullRunCommand)
      return fullRuns.next(signal, watch)
    },
    report: (message) => reported.push(message),
    log: () => {},
    skillFlows: async () => [
      { id: 'flow', name: 'Build flow', skills: ['alpha', 'beta'], kind: 'code' as const },
      { id: 'plan-flow', name: 'Plan review', skills: ['alpha', 'beta'], kind: 'plan' as const }
    ],
    checks: { built, round, testsFixed, resolved },
    pullRequests: async () => null,
    readPulls: () => {},
    notify: () => {},
    heavyWork,
    reportMachineHeld: (projectId, hold) => machineHolds.push({ projectId, hold }),
    publishTestProgress: () => {}
  }
}

export const round = vi.fn(async () => ({
  commit: undefined as string | undefined,
  remarks: [] as { id: string; where: string; finding: string; severity: 'major' }[],
  canRecheck: true
}))

// Gives the builder one work item being checked and a checker on each of its steps, as the real
// checks do.
export const built = vi.fn(
  async (
    builderId: string,
    { changesOnlyTests, ...input }: { title: string; changesOnlyTests?: () => Promise<boolean> }
  ) => {
    const session = state.sessions.find(({ id }) => id === builderId)
    if (!session?.skillFlow) return
    const { work, item } = startWork(session.work, builderId, session.skillFlow, input)
    const checking = markBuilt(item, emptyChecks(), (await changesOnlyTests?.()) === true)
    session.work = { ...work, items: [checking] }
    for (const { skill: step } of checking.steps)
      if (!state.sessions.some(({ id }) => id === `checker-${step}`))
        state.sessions.push(
          sessionOf(`checker-${step}`, {
            status: 'running',
            taskId: session.taskId,
            checker: { chain: builderId, item: item.id, step, reminders: 0 }
          })
        )
  }
)

export const testsFixed = vi.fn<(builderId: string) => void>()

// Opens the check of a conflict resolution as the real checks do: one item, checked.
export const resolved = vi.fn(async (builderId: string, task: { title: string }): Promise<void> =>
  built(builderId, task)
)

export const turn = (patch: Partial<TurnEnd> = {}): TurnEnd => ({
  started: true,
  retrying: false,
  sessionId: 'builder',
  origins: ['user'],
  stopReason: 'end_turn',
  error: null,
  finalMessage: 'Done',
  ...patch
})
export const task = (): OrchestratorTask => orchestrators.get('p').tasks[0]
export const worktree = (): string => join(root, 'worktrees', 'add-hello')
export const goals = (): OrchestratorGoal[] => orchestrators.get('p').goals
export const builder = (): AppState['sessions'][number] =>
  byId(state.sessions, 'builder', 'session')
export const builtTasks = (): AppState['tasks'] =>
  state.tasks.filter((one) => !one.orchestratorHome)
export const promptsTo = (sessionId: string): unknown[][] =>
  sendPrompt.mock.calls.filter((call: unknown[]) => call[0] === sessionId)

export const summary = (line = 'You see it'): PlanSummary => ({
  line,
  details: 'Here is what you will see, and why.'
})

export const draft = (title: string, patch: Partial<DraftTask> = {}): DraftTask => ({
  id: title,
  title,
  outcome: `You see ${title}`,
  approach: 'Plainly',
  risks: [],
  complexity: 3,
  after: [],
  ...patch
})

export function withHome(): void {
  if (!state.tasks.some((one) => one.orchestratorHome))
    state.tasks.push(taskOf('home', { projectId: 'p', orchestratorHome: true, worktreePath: repo }))
}

// A second project on the same repository.
export function withProjectQ(): void {
  state.projects.push({ ...state.projects[0], id: 'q', slug: 'q' })
  orchestrators.reconcile(['q'])
  state.tasks.push(taskOf('home-q', { projectId: 'q', orchestratorHome: true, worktreePath: repo }))
}

// The planner of the project's latest goal.
export function plannerOf(projectId = 'p'): string {
  const plan = orchestrators.get(projectId).goals.at(-1)?.plan
  if (plan?.state !== 'planning' || plan.plannerSessionId === null) throw new Error('No planner')
  return plan.plannerSessionId
}

// A goal its planner plans as one task titled by its first line.
export async function goal(
  text = 'Add hello',
  more: { source?: GoalSource; urgent?: boolean } = {}
): Promise<void> {
  withHome()
  await work.addGoal('p', { text, ...more })
  await work.submitPlan('p', plannerOf(), [draft(text.split('\n', 1)[0])], summary())
}

// Every goal whose planner is at work, planned as one task titled by its first line.
export async function planWaiting(): Promise<void> {
  for (const { text, plan } of goals())
    if (plan.state === 'planning' && plan.plannerSessionId !== null)
      await work.submitPlan('p', plan.plannerSessionId, [draft(text.split('\n', 1)[0])], summary())
}

export async function builderCommits(): Promise<void> {
  await writeFile(join(worktree(), 'hello.txt'), 'hello\n')
  await runGit(env, worktree(), 'add', 'hello.txt')
  await runGit(env, worktree(), 'commit', '-m', 'Add hello')
}

export async function commitPackage(dir: string, pkg: object): Promise<void> {
  await writeFile(join(dir, 'package.json'), JSON.stringify(pkg))
  await runGit(env, dir, 'add', 'package.json')
  await runGit(env, dir, 'commit', '-m', 'Add package')
}

// A repository a task has to install for.
export async function lockedRepo(): Promise<void> {
  await commitPackage(repo, { scripts: { test: 'vitest' } })
  await writeFile(join(repo, 'package-lock.json'), '{}')
  await runGit(env, repo, 'add', 'package-lock.json')
  await runGit(env, repo, 'commit', '-m', 'Add lockfile')
}

// A step that commits, merges or pushes with real git takes close to a second alone, longer under load.
export const GIT_STEP = { timeout: PROCESS_STATE_TIMEOUT_MS }

export async function readyTask(): Promise<void> {
  await goal()
  await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1), GIT_STEP)
  await builderCommits()
  work.onTurnEnd(turn())
  await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
}

export function setWork(next: OrchestratorWork): void {
  work = next
}

// Opens the orchestrators from what they saved, as after a restart.
export function openOrchestrators(): Orchestrators {
  const opened = new Orchestrators({
    agentsOf: () => [],
    dir: join(root, 'orchestrators'),
    linearConnected: () => true,
    report: (message) => reported.push(message),
    changed: () => {}
  })
  opened.reconcile(['p'])
  return opened
}

export function reopenOrchestrators(): void {
  orchestrators = openOrchestrators()
}

// Moly Lab quits and opens again: the engine stops, the boards are saved and read back.
export async function restart(): Promise<void> {
  await work.dispose()
  await orchestrators.flush()
  reopenOrchestrators()
  setWork(newWork())
}

// Each test copies a repository with one commit on main, built with git once per file; a fresh
// `git init` holds no absolute paths, so the copy works on its own.
export function withWorkHarness(): void {
  let template: string

  beforeAll(async () => {
    template = await mkdtemp(join(tmpdir(), 'moly-orchestrator-template-'))
    const repo = join(template, 'repo')
    const env = fixtureGitEnv(template)
    await mkdir(repo)
    await runGit(env, repo, 'init', '-b', 'main')
    await writeFile(join(repo, 'README.md'), 'fixture\n')
    await runGit(env, repo, 'add', '.')
    await runGit(env, repo, 'commit', '-m', 'Initial')
  })

  afterAll(async () => {
    await rm(template, { recursive: true, force: true })
  })

  beforeEach(async () => {
    Object.assign(machine, { cores: 10, load: 0, busyCores: 0, memoryUsedPct: 0 })
    heavyWork = new HeavyWork(machine, {
      load: () => machine.load,
      busyCores: () => machine.busyCores,
      memoryUsedPct: async () => machine.memoryUsedPct
    })
    machineHolds = []
    vi.clearAllMocks()
    transcriptSnapshot.mockReturnValue([])
    savedSummary.mockResolvedValue('')
    root = await mkdtemp(join(tmpdir(), 'moly-orchestrator-work-'))
    repo = join(root, 'repo')
    env = fixtureGitEnv(root)
    await cp(join(template, 'repo'), repo, { recursive: true })
    state = defaultState()
    state.projects.push({
      id: 'p',
      spaceId: state.spaces[0].id,
      name: 'Repo',
      slug: 'repo',
      repoPath: repo,
      secrets: [],
      overrides: {}
    })
    reported = []
    quit = new AbortController()
    exhausted = new Map()
    created = []
    sessionsCreated = []
    tests = { run: { passed: true, code: 0, output: '' }, queue: [], commands: [], priorities: [] }
    fullRuns = { commits: [], setups: [], commands: [], next: async () => ({ kind: 'passed' }) }
    reopenOrchestrators()
    round.mockResolvedValue({ commit: undefined, remarks: [], canRecheck: true })
    work = newWork()
  })

  afterEach(async () => {
    await work.dispose()
    await orchestrators.flush()
    await rm(root, { recursive: true, force: true })
  })
}
