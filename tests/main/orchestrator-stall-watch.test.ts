import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Orchestrators } from '../../src/main/orchestrator/orchestrators'
import { StallWatch } from '../../src/main/orchestrator/stall-watch'
import { OrchestratorWork, type WorkDeps } from '../../src/main/orchestrator/work'
import { defaultState } from '../../src/main/store'
import type {
  CheckPhase,
  OrchestratorEvent,
  OrchestratorTask
} from '../../src/shared/orchestrator/state'
import type { AppState, Session, TurnEnd, WorkItem } from '../../src/shared/types'
import { byId } from '../../src/shared/by-id'
import { t } from '../../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../fixtures/git'
import { TASK_PLAN } from '../fixtures/orchestrator'
import { PROCESS_STATE_TIMEOUT_MS } from '../fixtures/timeouts.mts'
import { sessionOf, taskOf } from '../fixtures/session'

const START = new Date('2026-11-18T01:00:00.000Z')
const at = (): string => new Date().toISOString()

let root: string
let env: NodeJS.ProcessEnv
let state: AppState
let orchestrators: Orchestrators
let work: OrchestratorWork
let reported: string[]
const sendPrompt = vi.fn<(sessionId: string, text: string) => Promise<object>>(async () => ({}))
const resumeQuitWork = vi.fn(async () => {})
const notify = vi.fn()
const cancel = vi.fn(async () => {})
const createTask = vi.fn(async (input: { projectId: string; title: string }) => {
  const id = `m-${state.tasks.length}`
  const task = taskOf(id, { projectId: input.projectId, title: input.title, worktreePath: root })
  const session = sessionOf(`builder-${id}`, { taskId: id, status: 'running' })
  task.builderSessionId = session.id
  state.tasks.push(task)
  state.sessions.push(session)
  return { task, session }
})

const item = (patch: Partial<WorkItem> = {}): WorkItem => ({
  id: 'w1',
  title: 'Stall rules',
  state: 'building',
  steps: [],
  fixes: 'waiting',
  counts: { found: 0, outside: 0, applied: 0, rejected: 0 },
  nudges: 0,
  ...patch
})

beforeEach(async () => {
  vi.clearAllMocks()
  root = await mkdtemp(join(tmpdir(), 'moly-stall-watch-'))
  env = fixtureGitEnv(root)
  await runGit(env, root, 'init', '-b', 'main')
  await runGit(env, root, 'commit', '--allow-empty', '-m', 'Initial')
  vi.useFakeTimers({
    now: START,
    toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval']
  })
  reported = []
  state = defaultState()
  state.projects.push({
    id: 'p',
    spaceId: state.spaces[0].id,
    name: 'Repo',
    slug: 'repo',
    repoPath: root,
    secrets: [],
    overrides: {}
  })
  state.tasks.push(
    taskOf('m', { projectId: 'p', title: 'Stall rules', worktreePath: root, builderSessionId: 'b' })
  )
  orchestrators = new Orchestrators({
    agentsOf: () => [],
    dir: join(root, 'orchestrators'),
    linearConnected: () => true,
    report: (message) => reported.push(message),
    changed: () => {}
  })
  orchestrators.reconcile(['p'])
  work = new OrchestratorWork(deps())
})

function deps(): WorkDeps {
  return {
    orchestrators,
    state: () => state,
    sessions: {
      sendPrompt,
      resumeQuitWork,
      cancel,
      createTask,
      notice: () => {},
      markBuilder: () => {},
      quitSignal: new AbortController().signal
    } as unknown as WorkDeps['sessions'],
    limits: { snapshot: () => null, exhaustedUntil: () => null },
    startOptions: () => ({ accountId: null, startInBackground: true }),
    gitEnv: async () => env,
    testEnv: async () => ({}),
    commandShell: async () => ({ platform: 'mac', bash: null }),
    runTests: async () => ({ passed: true, code: 0, output: '' }),
    runFullRun: async () => ({ kind: 'passed' as const }),
    report: (message) => reported.push(message),
    log: () => {},
    dropLimitWait: () => {},
    skillFlows: async () => [],
    checks: {
      built: async () => {},
      round: async () => ({ remarks: [], canRecheck: false }),
      testsFixed: () => {},
      resolved: async () => {}
    },
    pullRequests: async () => null,
    readPulls: () => {},
    notify,
    heavyWork: {
      enter: async () => ({ admitted: true, release: () => {} }),
      whenRoom: () => () => {},
      share: () => 1,
      autoCeiling: () => 6
    },
    reportMachineHeld: () => {},
    publishTestProgress: () => {}
  }
}

afterEach(async () => {
  await work.dispose()
  vi.useRealTimers()
  await orchestrators.flush()
  await rm(root, { recursive: true, force: true })
})

// "Stall rules" runs with builder b; "Wait for stall rules" needs it, "Other work" does not.
function running(step: 'building' | CheckPhase, builder: Partial<Session> = {}): void {
  state.sessions.push(sessionOf('b', { taskId: 'm', lastActiveAt: at(), ...builder }))
  const events: OrchestratorEvent[] = [
    { type: 'settings-changed', at: at(), settings: { tasksAtOnce: 1 } },
    {
      type: 'goal-added',
      at: at(),
      goal: { id: 'g', text: 'g', source: { kind: 'words' }, urgent: false }
    },
    {
      type: 'tasks-planned',
      at: at(),
      goalId: 'g',
      tasks: [
        { id: 't', title: 'Stall rules', dependsOn: [], ...TASK_PLAN },
        { id: 'next', title: 'Wait for stall rules', dependsOn: ['t'], ...TASK_PLAN },
        { id: 'other', title: 'Other work', dependsOn: [], ...TASK_PLAN }
      ]
    },
    { type: 'task-started', at: at(), taskId: 't', molyTaskId: 'm' }
  ]
  if (step !== 'building')
    events.push(
      { type: 'task-step-reached', at: at(), taskId: 't', step: 'checking' },
      { type: 'task-checking', at: at(), taskId: 't', phase: step }
    )
  for (const event of events) orchestrators.dispatch('p', event)
}

async function watch(): Promise<void> {
  await work.reconcileAll([])
}

async function minutes(count: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(count * 60_000)
}
const stalled = (): OrchestratorTask => orchestrators.get('p').tasks[0]
const builder = (): Session => byId(state.sessions, 'b', 'session')
const moved = (): unknown[] =>
  orchestrators
    .get('p')
    .log.filter(({ type }) => type === 'task-stall-moved' || type === 'task-put-aside')
const promptsToBuilder = (): unknown[] =>
  sendPrompt.mock.calls.filter(([sessionId]) => sessionId === 'b').map(([, text]) => text)

// The work behind these waits runs git, which is slow under the full suite's load.
const GIT_STEP = { timeout: PROCESS_STATE_TIMEOUT_MS }

it('looks every 20 minutes and moves on a task whose builder stood still for 20 minutes', async () => {
  running('building', { work: { chain: 'b', items: [item()], unchecked: [] } })
  await watch()
  await minutes(19)
  expect(sendPrompt).not.toHaveBeenCalled()
  await minutes(1)
  expect(promptsToBuilder()).toEqual([t('orchestrator.agent.carryOn')])
  expect(moved()).toMatchObject([
    { type: 'task-stall-moved', taskId: 't', action: 'continue-builder', minutes: 20 }
  ])
})

it('notices a builder that stopped just after a round at the round after next', async () => {
  running('building', { work: { chain: 'b', items: [item()], unchecked: [] } })
  await watch()
  await minutes(1)
  builder().lastActiveAt = new Date().toISOString()
  await minutes(19)
  expect(sendPrompt).not.toHaveBeenCalled()
  await minutes(20)
  expect(moved()).toMatchObject([{ action: 'continue-builder', minutes: 39 }])
})

it('leaves a task whose builder works', async () => {
  running('building', { status: 'running' })
  await watch()
  await minutes(60)
  expect(sendPrompt).not.toHaveBeenCalled()
  expect(moved()).toEqual([])
})

it('reminds the builder of undecided remarks, naming the work item', async () => {
  const remarks = item({
    state: 'checking',
    counts: { found: 2, outside: 0, applied: 0, rejected: 0 }
  })
  running('checks', { work: { chain: 'b', items: [remarks], unchecked: [] } })
  await watch()
  await minutes(20)
  expect(promptsToBuilder()).toEqual([
    t('orchestrator.agent.stall.remindRemarks', { item: 'Stall rules' })
  ])
})

it('moves on a builder that decided one of two matching sets of remarks with one reminder', async () => {
  // The builder decided one of two matching sets of remarks, and every check had come in.
  const half = item({
    state: 'checking',
    steps: [
      { skill: 'lean-review', status: 'passed', findings: 2 },
      { skill: 'clarity-review', status: 'passed', findings: 2 }
    ],
    counts: { found: 4, outside: 0, applied: 2, rejected: 0 }
  })
  running('checks', { work: { chain: 'b', items: [half], unchecked: [] } })
  await watch()
  await minutes(20)
  expect(promptsToBuilder()).toHaveLength(1)
  Object.assign(half, { state: 'done', counts: { found: 4, outside: 0, applied: 2, rejected: 2 } })
  const end: TurnEnd = {
    started: true,
    retrying: false,
    sessionId: 'b',
    origins: ['user'],
    stopReason: 'end_turn',
    error: null,
    finalMessage: 'Decided'
  }
  await work.onTurnEnd(end)
  await vi.waitFor(() => expect(stalled().step).toBe('ready'), GIT_STEP)
  await minutes(60)
  expect(promptsToBuilder()).toHaveLength(1)
  expect(moved()).toHaveLength(1)
})

it.each(['restart-checks', 'replace-checkers'] as const)(
  'starts the checks again for %s',
  async (remedy) => {
    const built = vi.fn(async () => {})
    running('checks', { work: { chain: 'b', items: [item({ state: 'checking' })], unchecked: [] } })
    if (remedy === 'replace-checkers')
      state.sessions.push(
        sessionOf('checker', {
          taskId: 'm',
          status: 'error',
          lastActiveAt: at(),
          checker: { chain: 'b', item: 'w1', step: 'lean-review', reminders: 0 }
        })
      )
    await work.dispose()
    work = new OrchestratorWork({
      ...deps(),
      checks: {
        built,
        round: async () => ({ remarks: [], canRecheck: false }),
        testsFixed: () => {},
        resolved: async () => {}
      }
    })
    await watch()
    await minutes(20)
    expect(moved()).toMatchObject([{ action: remedy }])
    expect(built).toHaveBeenCalledWith(
      'b',
      { title: 'Stall rules', changesOnlyTests: expect.any(Function) },
      undefined
    )
    if (remedy === 'replace-checkers') {
      await minutes(40)
      expect(stalled()).toMatchObject({ status: 'put-aside', putAside: { reason: remedy } })
      expect(notify).toHaveBeenCalledWith(
        t('orchestrator.putAside.label', { title: 'Stall rules' }),
        t('orchestrator.putAside.body', { reason: 'its checkers stopped with an error' })
      )
    }
  }
)

it('runs the tests again when they did not start or broke off', async () => {
  running('tests')
  await watch()
  await minutes(20)
  expect(moved()).toMatchObject([{ action: 'rerun-tests' }])
  // The project has no tests, so the round that ran ends with the task ready.
  await vi.waitFor(() => expect(stalled().step).toBe('ready'), GIT_STEP)
})

it('resumes a builder held after a quit before it reminds it', async () => {
  const remarks = item({
    state: 'checking',
    counts: { found: 1, outside: 0, applied: 0, rejected: 0 }
  })
  running('checks', { quitWork: [], work: { chain: 'b', items: [remarks], unchecked: [] } })
  await watch()
  await minutes(20)
  expect(resumeQuitWork).toHaveBeenCalledWith('b')
  expect(promptsToBuilder()).toHaveLength(1)
})

it('asks the builder once what is left when no rule explains the stall', async () => {
  running('building')
  await watch()
  await minutes(20)
  expect(promptsToBuilder()).toEqual([t('orchestrator.agent.stall.askWhy')])
})

it('puts aside a task two tries did not move, starts the next independent task and tells the author', async () => {
  running('building', { work: { chain: 'b', items: [item()], unchecked: [] } })
  await watch()
  await minutes(40)
  expect(promptsToBuilder()).toHaveLength(2)
  await minutes(20)
  expect(stalled()).toMatchObject({
    step: 'building',
    status: 'put-aside',
    putAside: { reason: 'continue-builder' }
  })
  expect(cancel).toHaveBeenCalledWith('b')
  await vi.waitFor(() => expect(createTask).toHaveBeenCalledTimes(1), GIT_STEP)
  expect(createTask.mock.calls[0][0]).toMatchObject({ title: 'Other work' })
  const reason = t('orchestrator.stall.reason.continue-builder')
  expect(notify).toHaveBeenCalledWith(
    t('orchestrator.putAside.label', { title: 'Stall rules' }),
    t('orchestrator.putAside.body', { reason })
  )
  await minutes(60)
  expect(promptsToBuilder()).toHaveLength(2)
})

it('tells the author once that work has stopped, with the titles', async () => {
  running('building', { work: { chain: 'b', items: [item()], unchecked: [] } })
  await watch()
  await minutes(20)
  expect(orchestrators.get('p').log.some(({ type }) => type === 'queue-stopped')).toBe(false)
  await minutes(20)
  const title = 'Work has stopped: 1 task waits for 1 stalled one'
  expect(notify).toHaveBeenCalledWith(
    title,
    t('orchestrator.queueStopped.body', {
      stalled: 'Stall rules',
      waiting: 'Wait for stall rules'
    })
  )
  expect(orchestrators.get('p').log.filter(({ type }) => type === 'queue-stopped')).toMatchObject([
    { waiting: ['Wait for stall rules'], stalled: ['Stall rules'] }
  ])
  await minutes(60)
  expect(notify.mock.calls.filter(([said]) => said === title)).toHaveLength(1)
})

it('does nothing for a project with the setting Off, and stops its timer on dispose', async () => {
  running('building', { work: { chain: 'b', items: [item()], unchecked: [] } })
  await watch()
  await work.changeSettings('p', { watchStalls: false })
  await minutes(120)
  expect(sendPrompt).not.toHaveBeenCalled()
  expect(notify).not.toHaveBeenCalled()
  await work.dispose()
  expect(vi.getTimerCount()).toBe(0)
})

it('does nothing once disposed while its round waited for the turn', async () => {
  running('building', { work: { chain: 'b', items: [item()], unchecked: [] } })
  let turnFree = (): void => {}
  const turn = new Promise<void>((resolve) => (turnFree = resolve))
  const carryOn = vi.fn(async () => {})
  const stalls = new StallWatch({
    orchestrators,
    state: () => state,
    autoCeiling: () => 3,
    busy: () => new Set(),
    inTurn: async (_job, _projectId, work) => {
      await turn
      return work()
    },
    follow: carryOn,
    carryOn,
    slotFreed: async () => {},
    stopBuilder: async () => {},
    notify,
    report: (message) => reported.push(message),
    mainTip: async () => '',
    limitLifted: () => false,
    autoRetry: carryOn
  })
  stalls.start()
  await minutes(20)
  const disposed = stalls.dispose()
  turnFree()
  await disposed
  expect(carryOn).not.toHaveBeenCalled()
  expect(moved()).toEqual([])
})

describe('a held goal', () => {
  // Goal g runs "Stall rules", questions run out after 5 minutes; goal h waits with "Up next".
  async function holdG(asked: OrchestratorEvent[] = []): Promise<void> {
    running('building', { work: { chain: 'b', items: [item()], unchecked: [] } })
    for (const event of [
      { type: 'settings-changed', at: at(), settings: { decideQuestionsAfterMinutes: 5 } },
      {
        type: 'goal-added',
        at: at(),
        goal: { id: 'h', text: 'h', source: { kind: 'words' }, urgent: false }
      },
      {
        type: 'tasks-planned',
        at: at(),
        goalId: 'h',
        tasks: [{ id: 'u', title: 'Up next', dependsOn: [], ...TASK_PLAN }]
      },
      ...asked
    ] satisfies OrchestratorEvent[])
      orchestrators.dispatch('p', event)
    await watch()
    await work.holdGoal('p', 'g')
  }
  const up = (): OrchestratorTask => byId(orchestrators.get('p').tasks, 'u', 'task')

  it('stops its builder, keeps its worktree, gives the slot to the next goal and fires no timer', async () => {
    await holdG([
      {
        type: 'question-asked',
        at: at(),
        question: { id: 'q', taskId: 't', text: '?', options: ['yes'], suggested: 'yes' }
      }
    ])
    expect(cancel).toHaveBeenCalledWith('b')
    expect(stalled()).toMatchObject({ status: 'put-aside', putAside: 'held', molyTaskId: 'm' })
    expect(state.tasks.some(({ id }) => id === 'm')).toBe(true)
    expect(createTask.mock.calls.map(([input]) => input.title)).toEqual(['Up next'])
    expect(up().status).toBe('running')
    await minutes(120)
    expect(promptsToBuilder()).toEqual([])
    expect(moved()).toEqual([])
    expect(orchestrators.get('p').questions[0].answer).toBeNull()
    expect(stalled()).toMatchObject({ status: 'put-aside', putAside: 'held' })
  })

  it('goes on once resumed and a slot frees, its builder told to continue', async () => {
    await holdG()
    await work.resumeGoal('p', 'g')
    expect(stalled()).toMatchObject({ status: 'put-aside', putAside: 'held' })
    expect(promptsToBuilder()).toEqual([])
    await work.putAside('p', 'u')
    expect(stalled()).toMatchObject({ step: 'building', status: 'running' })
    expect(stalled().putAside).toBeUndefined()
    expect(promptsToBuilder()).toEqual([t('orchestrator.agent.continueHeld')])
    expect(createTask).toHaveBeenCalledTimes(1)
  })

  it('waits for room on the Mac before a resumed task goes on', async () => {
    await holdG()
    await work.dispose()
    work = new OrchestratorWork({
      ...deps(),
      heavyWork: { ...deps().heavyWork, enter: async () => ({ admitted: false, hold: 'memory' }) }
    })
    await work.putAside('p', 'u')
    await work.resumeGoal('p', 'g')
    expect(stalled()).toMatchObject({ status: 'put-aside', putAside: 'held' })
    expect(promptsToBuilder()).toEqual([])
  })

  it('resume all brings the held goals back in their old order', async () => {
    await holdG()
    await work.holdGoal('p', 'h')
    expect(cancel).toHaveBeenCalledWith('builder-m-1')
    await work.resumeAllGoals('p')
    expect(orchestrators.get('p').goals.map(({ heldAt }) => heldAt)).toEqual([undefined, undefined])
    expect(stalled().status).toBe('running')
    expect(up()).toMatchObject({ status: 'put-aside', putAside: 'held' })
    expect(promptsToBuilder()).toEqual([t('orchestrator.agent.continueHeld')])
  })
})
