import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Orchestrators } from '../../src/main/orchestrator/orchestrators'
import { OrchestratorWork, type WorkDeps } from '../../src/main/orchestrator/work'
import { defaultState } from '../../src/main/store'
import type { OrchestratorTask } from '../../src/shared/orchestrator/state'
import type { AppState, TurnEnd } from '../../src/shared/types'
import { fixtureGitEnv, runGit } from '../fixtures/git'
import { sessionOf, taskOf } from '../fixtures/session'

let root: string
let state: AppState
let orchestrators: Orchestrators
let work: OrchestratorWork
const sendPrompt = vi.fn(async () => ({}))
const markBuilder = vi.fn((sessionId: string) => {
  const task = state.tasks.find(({ id }) => id === 'w')
  if (task) task.builderSessionId = sessionId
})

beforeEach(async () => {
  vi.clearAllMocks()
  root = await mkdtemp(join(tmpdir(), 'moly-hand-over-'))
  const env = fixtureGitEnv(root)
  await runGit(env, root, 'init', '-b', 'main')
  await runGit(env, root, 'commit', '--allow-empty', '-m', 'Initial')
  state = defaultState()
  state.projects.push({
    id: 'p',
    spaceId: state.spaces[0].id,
    name: 'Repo',
    slug: 'repo',
    repoPath: join(root, 'repo'),
    secrets: [],
    overrides: {}
  })
  state.tasks.push(taskOf('w', { projectId: 'p', title: 'Dashboard', worktreePath: root }))
  state.sessions.push(sessionOf('s', { taskId: 'w' }))
  orchestrators = new Orchestrators({
    agentsOf: () => [],
    dir: join(root, 'orchestrators'),
    linearConnected: () => true,
    report: () => {},
    changed: () => {}
  })
  orchestrators.reconcile(['p'])
  work = new OrchestratorWork({
    orchestrators,
    state: () => state,
    sessions: {
      sendPrompt,
      markBuilder,
      takeSkillFlow: async () => {},
      quitSignal: new AbortController().signal
    } as unknown as WorkDeps['sessions'],
    limits: { snapshot: () => null, exhaustedUntil: () => null },
    startOptions: () => ({ accountId: null, startInBackground: true }),
    gitEnv: async () => env,
    testEnv: async () => ({}),
    commandShell: async () => ({ platform: 'mac', bash: null }),
    runTests: async () => ({ passed: true, code: 0, output: '' }),
    runFullRun: async () => ({ kind: 'passed' as const }),
    report: () => {},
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
    notify: () => {},
    heavyWork: {
      enter: async () => ({ admitted: true, release: () => {} }),
      whenRoom: () => () => {},
      share: () => 1,
      autoCeiling: () => 6
    },
    reportMachineHeld: () => {},
    publishTestProgress: () => {}
  })
})

afterEach(async () => {
  await work.dispose()
  await orchestrators.flush()
  await rm(root, { recursive: true, force: true })
})

const led = (): OrchestratorTask => orchestrators.get('p').tasks[0]

it('leads an idle worktree as a building task and tells its session to carry on', async () => {
  await work.handOver('w', false)
  expect(led()).toMatchObject({ title: 'Dashboard', molyTaskId: 'w', step: 'building' })
  expect(state.tasks[0].builderSessionId).toBe('s')
  expect(sendPrompt).toHaveBeenCalledTimes(1)
})

it('checks a worktree the author says is built, then it is ready', async () => {
  await work.handOver('w', true)
  await vi.waitFor(() => expect(led().step).toBe('ready'))
  expect(sendPrompt).not.toHaveBeenCalled()
})

it('lets a running turn finish first, then moves the task on', async () => {
  state.sessions[0].status = 'running'
  await work.handOver('w', true)
  expect(led().step).toBe('building')
  expect(sendPrompt).not.toHaveBeenCalled()
  const end: TurnEnd = {
    started: true,
    retrying: false,
    sessionId: 's',
    origins: ['user'],
    stopReason: 'end_turn',
    error: null,
    finalMessage: 'Done'
  }
  await work.onTurnEnd(end)
  await vi.waitFor(() => expect(led().step).toBe('ready'))
})

it('refuses a worktree already led', async () => {
  await work.handOver('w', false)
  await expect(work.handOver('w', false)).rejects.toThrow()
})
