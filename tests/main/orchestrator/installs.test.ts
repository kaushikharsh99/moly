import { existsSync } from 'node:fs'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handOn } from '../../../src/main/agents/hand-on'
import { SETUP_FAILED } from '../../../src/main/orchestrator/dependency-setup'
import type { FullRunResult } from '../../../src/main/orchestrator/full-run'
import type { TestRun } from '../../../src/main/orchestrator/project-tests'
import { byId } from '../../../src/shared/by-id'
import type { PendingPrompt } from '../../../src/shared/types'
import { runGit } from '../../fixtures/git'
import { sessionOf, taskOf } from '../../fixtures/session'
import {
  builder,
  draft,
  env,
  exhausted,
  GIT_STEP,
  goal,
  goals,
  heavyWork,
  fullRuns,
  lockedRepo,
  orchestrators,
  plannerOf,
  promptsTo,
  readyTask,
  repo,
  reported,
  restart,
  sendPrompt,
  state,
  stopAdapters,
  summary,
  task,
  tests,
  turn,
  withHome,
  withProjectQ,
  withWorkHarness,
  work,
  worktree
} from './work-harness'

withWorkHarness()

describe('a task that needs an install while the full run is going', () => {
  it.each([
    ['of the same project', 'p'],
    ['of another project', 'q']
  ])('gets its room once the run ends, for a task %s', async (_, projectId) => {
    let finish: (result: FullRunResult) => void = () => {}
    fullRuns.next = () => new Promise((resolve) => (finish = resolve))
    await lockedRepo()
    await readyTask()
    if (projectId === 'q') withProjectQ()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fullRuns.commits).toHaveLength(1), GIT_STEP)
    tests.commands.length = 0

    const waits = vi.spyOn(heavyWork, 'whenRoom')
    await work.addGoal(projectId, { text: 'Add bye' })
    const planned = work.submitPlan(projectId, plannerOf(projectId), [draft('Add bye')], summary())
    await vi.waitFor(
      () => expect(waits.mock.calls.map(([, kind]) => kind)).toContain('testRound'),
      GIT_STEP
    )
    const queued = work.addGoal(projectId, { text: 'Add more' })
    finish({ kind: 'passed' })

    await vi.waitFor(() => {
      heavyWork.sampled({ load: 0, busyCores: 0, memoryUsedPct: 0 })
      expect(orchestrators.get('p').fullRun.last?.result).toBe('green')
    }, GIT_STEP)
    await planned
    await vi.waitFor(() => expect(promptsTo('builder-2')).toHaveLength(1), GIT_STEP)
    expect(tests.commands).toEqual([['npm', 'ci']])
    await queued
  })
})

describe("while a task's install runs", () => {
  const PASSED: TestRun = { passed: true, code: 0, output: '' }
  interface HeldInstall {
    signal: AbortSignal
    pass: () => void
    // The process tree is gone after a stop.
    end: () => void
  }
  let installs: HeldInstall[]

  beforeEach(async () => {
    installs = []
    await lockedRepo()
  })

  const holdInstalls = (): void => {
    tests.hold = (_command, signal) =>
      new Promise((resolve, reject) =>
        installs.push({ signal, pass: () => resolve(PASSED), end: () => reject(signal.reason) })
      )
  }

  async function installing(): Promise<void> {
    holdInstalls()
    await goal()
    await vi.waitFor(() => expect(installs).toHaveLength(1), GIT_STEP)
  }

  async function fullBrief(): Promise<void> {
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1), GIT_STEP)
    expect(promptsTo('builder')[0][1]).toContain('You see Add hello')
    expect(task().setUpFrom).not.toBe(SETUP_FAILED)
  }

  it("plans a goal and accepts another project's task", async () => {
    await readyTask()
    withProjectQ()
    holdInstalls()
    await work.addGoal('q', { text: 'Add bye' })
    await work.submitPlan('q', plannerOf('q'), [draft('Add bye')], summary())
    await vi.waitFor(() => expect(installs).toHaveLength(1), GIT_STEP)

    await work.addGoal('q', { text: 'Add more' })
    expect(plannerOf('q')).toBeDefined()
    await work.accept('p', task().id)
    expect(task().step).toBe('merged')

    installs[0].pass()
    await vi.waitFor(() => expect(promptsTo('builder-2')).toHaveLength(1), GIT_STEP)
  })

  it('a task paused then resumed waits for the old install to end, installs again and is briefed once', async () => {
    await installing()
    await work.putAside('p', task().id)
    expect(installs[0].signal.aborted).toBe(true)
    await work.resume('p', task().id)
    expect(installs).toHaveLength(1)

    installs[0].end()
    await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
    expect(promptsTo('builder')).toEqual([])
    installs[1].pass()
    await fullBrief()
  })

  it('a pause that lands as the install passes wins, and the resumed task gets its full brief', async () => {
    await installing()
    const paused = work.putAside('p', task().id)
    installs[0].pass()
    await paused
    // A later turn, so the install's own has ended.
    await work.addGoal('p', { text: 'Add more' })
    expect(promptsTo('builder')).toEqual([])
    expect(task()).toMatchObject({ status: 'put-aside', setUpFrom: SETUP_FAILED })

    await work.resume('p', task().id)
    await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
    installs[1].pass()
    await fullBrief()
  })

  it('cancelling the goal removes the worktree only once the install has ended', async () => {
    await installing()
    const cancelled = work.cancelGoal('p', goals()[0].id)
    await vi.waitFor(() => expect(installs[0].signal.aborted).toBe(true), GIT_STEP)
    expect(stopAdapters).not.toHaveBeenCalled()
    expect(existsSync(worktree())).toBe(true)
    installs[0].end()
    await cancelled
    expect(existsSync(worktree())).toBe(false)
    expect(promptsTo('builder')).toEqual([])
    expect(reported).toEqual([])
  })

  it('a stopped install gives its room back', async () => {
    const enter = heavyWork.enter.bind(heavyWork)
    const release = vi.fn()
    vi.spyOn(heavyWork, 'enter').mockImplementation(async (kind) =>
      kind === 'testRound' ? { admitted: true, release } : enter(kind)
    )
    await installing()
    await work.putAside('p', task().id)
    expect(release).not.toHaveBeenCalled()
    installs[0].end()
    await vi.waitFor(() => expect(release).toHaveBeenCalledOnce(), GIT_STEP)
  })

  it('a reconcile leaves its idle builder alone', async () => {
    await installing()
    await work.reconcile('p')
    expect(promptsTo('builder')).toEqual([])
    installs[0].pass()
    await fullBrief()
  })

  it('a stall round leaves its idle builder alone', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    try {
      await installing()
      await work.reconcileAll(['p'])
      await vi.advanceTimersByTimeAsync(60 * 60_000)
      await work.addGoal('p', { text: 'Add more' })
      expect(promptsTo('builder')).toEqual([])
      expect(task().status).toBe('running')
    } finally {
      vi.useRealTimers()
      installs[0].pass()
    }
  })

  it('quitting stops it, and the task sets up again after the restart', async () => {
    await installing()
    const restarted = restart()
    await vi.waitFor(() => expect(installs[0].signal.aborted).toBe(true), GIT_STEP)
    installs[0].end()
    await restarted
    expect(task()).toMatchObject({ status: 'running', step: 'building' })
    expect(reported).toEqual([])

    await work.reconcile('p')
    await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
    expect(promptsTo('builder')).toEqual([])
    installs[1].pass()
    await fullBrief()
  })

  it('a test round resumed while the paused one still stops waits for it and is not stopped by it', async () => {
    await installing()
    installs[0].pass()
    await fullBrief()
    await writeFile(join(worktree(), 'greet.ts'), 'export const greet = 1\n')
    await runGit(env, worktree(), 'add', 'greet.ts')
    await runGit(env, worktree(), 'commit', '-m', 'Add greet')
    work.onTurnEnd(turn())
    // The first install left no folder, so the round installs again.
    await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
    await work.putAside('p', task().id)
    await work.resume('p', task().id)
    expect(installs).toHaveLength(2)
    installs[1].end()
    await vi.waitFor(() => expect(installs).toHaveLength(3), GIT_STEP)
    expect(task()).toMatchObject({ status: 'running', step: 'checking' })
    tests.hold = undefined
    installs[2].pass()
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
  })

  it("a turn the author gives the idle builder does not count as the task's work", async () => {
    await installing()
    await work.onTurnEnd(turn())
    expect(task().step).toBe('building')
    installs[0].pass()
    await fullBrief()
    expect(task().step).toBe('building')
  })

  it("a retry after the author's own turn failed stops the install it replaces", async () => {
    await installing()
    await work.onTurnEnd(turn({ stopReason: 'error', error: new Error('boom') }))
    expect(task().status).toBe('stuck')
    await work.retry('p', task().id)
    expect(installs[0].signal.aborted).toBe(true)
    expect(installs).toHaveLength(1)
    installs[0].end()
    await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
    installs[1].pass()
    await fullBrief()
  })

  it.each([
    ['still runs', false],
    ['has ended', true]
  ])(
    'a builder that takes over at a limit gets the task once, when the install %s',
    async (_, ended) => {
      await installing()
      builder().pausedUntil = '2099-01-01T00:00:00.000Z'
      await work.onTurnEnd(turn({ error: 'You have hit your limit' }))
      expect(task().status).toBe('waits-until')
      if (ended) {
        installs[0].pass()
        // A later turn, so the install's own has ended.
        await work.addGoal('p', { text: 'Add more' })
      }
      exhausted.set('default:codex', Date.now() + 60 * 60_000)
      await work.checkSources(['p'])
      const successor = byId(state.tasks, 'moly-task', 'task').builderSessionId ?? ''
      expect(successor).not.toBe('builder')
      if (ended) await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
      expect(promptsTo(successor)).toEqual([])
      installs[installs.length - 1].pass()
      await vi.waitFor(() => expect(promptsTo(successor)).toHaveLength(1), GIT_STEP)
      expect(task().setUpFrom).not.toBe(SETUP_FAILED)
      expect(installs).toHaveLength(ended ? 2 : 1)
    }
  )

  it('a turn that ends with the brief still queued behind it does not count either', async () => {
    await installing()
    installs[0].pass()
    await fullBrief()
    state.pendingPrompts.push({
      sessionId: 'builder',
      status: 'queued',
      startsTurn: true
    } as PendingPrompt)
    await work.onTurnEnd(turn())
    expect(task().step).toBe('building')
  })

  it('the brief goes to the session the builder was handed on to', async () => {
    await installing()
    state.sessions.push(sessionOf('successor', { taskId: 'moly-task' }))
    handOn(state, 'builder', 'successor')
    installs[0].pass()
    await vi.waitFor(() => expect(promptsTo('successor')).toHaveLength(1), GIT_STEP)
    expect(promptsTo('builder')).toEqual([])
  })

  it('a brief that could not be sent is given in full on the next try', async () => {
    await installing()
    sendPrompt.mockRejectedValueOnce(new Error('refused'))
    installs[0].pass()
    await vi.waitFor(() => expect(task().status).toBe('stuck'), GIT_STEP)
    sendPrompt.mockClear()
    await work.retry('p', task().id)
    await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
    installs[1].pass()
    await fullBrief()
  })

  it('work handed over as built still goes to its checks after a restart', async () => {
    holdInstalls()
    state.tasks.push(taskOf('notes', { projectId: 'p', branch: 'main', worktreePath: repo }))
    state.sessions.push(sessionOf('handed', { taskId: 'notes', name: 'Notes' }))
    await work.give('handed', 'session', true)
    await vi.waitFor(() => expect(installs).toHaveLength(1), GIT_STEP)
    const restarted = restart()
    await vi.waitFor(() => expect(installs[0].signal.aborted).toBe(true), GIT_STEP)
    installs[0].end()
    await restarted
    await work.reconcile('p')
    await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
    installs[1].pass()
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(promptsTo('builder')).toEqual([])
  })

  it('a setup command taken away after it failed leaves nothing to set up', async () => {
    await installing()
    installs[0].end()
    await vi.waitFor(() => expect(task().status).toBe('stuck'), GIT_STEP)
    await rm(join(worktree(), 'package-lock.json'))
    await work.retry('p', task().id)
    expect(promptsTo('builder')).toHaveLength(1)
    expect(task().setUpFrom).toBeUndefined()
  })

  it('a failed install frees its slot for the next task', async () => {
    await work.changeSettings('p', { tasksAtOnce: 1 })
    withHome()
    await work.addGoal('p', { text: 'Two' })
    holdInstalls()
    await work.submitPlan('p', plannerOf(), [draft('One'), draft('Two')], summary())
    await vi.waitFor(() => expect(installs).toHaveLength(1), GIT_STEP)
    installs[0].end()
    await vi.waitFor(() => expect(installs).toHaveLength(2), GIT_STEP)
    expect(task().status).toBe('stuck')
    installs[1].pass()
    await vi.waitFor(() => expect(promptsTo('builder-2')).toHaveLength(1), GIT_STEP)
  })
})
