import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parsePayload } from '../../../src/main/ipc-payload'
import type { GoalSource, OrchestratorTask } from '../../../src/shared/orchestrator/state'
import { byId } from '../../../src/shared/by-id'
import { t } from '../../../src/renderer/src/strings/t'
import { dayOf } from '../../../src/shared/day'
import { runGit } from '../../fixtures/git'
import { TASK_PLAN } from '../../fixtures/orchestrator'
import { sessionOf } from '../../fixtures/session'
import { PROCESS_STATE_TIMEOUT_MS } from '../../fixtures/timeouts.mts'
import { READY_BRANCH } from '../../../src/shared/orchestrator/landing'
import { MAX_MERGE_ATTEMPTS } from '../../../src/shared/orchestrator/merge-queue'
import {
  builder,
  builderCommits,
  builtTasks,
  deps,
  env,
  GIT_STEP,
  goal,
  goals,
  newWork,
  notice,
  orchestrators,
  promptsTo,
  readyTask,
  repo,
  resolved,
  reported,
  resumeQuitWork,
  sendPrompt,
  setWork,
  state,
  stopAdapters,
  task,
  tests,
  transcriptSnapshot,
  turn,
  unlock,
  withWorkHarness,
  withHome,
  work,
  worktree,
  restart
} from './work-harness'

withWorkHarness()

it('reconciling makes a task merged when its branch is already in main, without touching the builder', async () => {
  await goal()
  await builderCommits()
  await runGit(env, repo, 'merge', '--no-ff', '-m', 'Merge', 'add-hello')
  await work.reconcile('p')
  expect(task()).toMatchObject({ step: 'merged', status: 'idle' })
  const log = orchestrators.get('p').log.filter(({ type }) => !type.startsWith('full-run-'))
  expect(log.slice(-2)).toMatchObject([{ type: 'task-found-merged' }, { type: 'goal-finished' }])
  expect(promptsTo('builder')).toHaveLength(1)
  expect(resumeQuitWork).not.toHaveBeenCalled()
})

it('reconciling leaves a task that has not committed yet building, even though its branch is level with main', async () => {
  await goal()
  builder().status = 'running'
  await work.reconcile('p')
  expect(task()).toMatchObject({ step: 'building', status: 'running' })
  expect(orchestrators.get('p').log.map(({ type }) => type)).not.toContain('task-found-merged')
})

it('reconciling makes an unmerged task stuck when its worktree is gone', async () => {
  await goal()
  await rm(worktree(), { recursive: true })
  await work.reconcile('p')
  expect(task()).toMatchObject({ status: 'stuck' })
  expect(orchestrators.get('p').log.at(-1)).toMatchObject({
    type: 'task-found-lost',
    missing: 'worktree'
  })
})

it("an Accept given while the builder's ended turn is closing merges once it has closed", async () => {
  await readyTask()
  builder().status = 'running'
  const base = deps().sessions
  setWork(
    newWork({
      sessions: {
        ...base,
        endedTurnsClosed: async () => {
          builder().status = 'idle'
        },
        lockTask: (...args) => {
          if (builder().status === 'running') throw new Error(t('errors.taskRemovalBusy'))
          return base.lockTask(...args)
        }
      }
    })
  )
  await work.accept('p', task().id)
  expect(task().step).toBe('merged')
})

it('Accept merges the branch into main, removes its worktree and branch, and marks it merged', async () => {
  await readyTask()
  await work.accept('p', task().id)
  expect(task()).toMatchObject({ step: 'merged', status: 'idle' })
  expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
  expect(await runGit(env, repo, 'log', '-1', '--format=%s')).toBe("Merge branch 'add-hello'")
  expect(existsSync(worktree())).toBe(false)
  expect(await runGit(env, repo, 'branch', '--list', 'add-hello')).toBe('')
  expect(builtTasks()).toEqual([])
  expect(stopAdapters).toHaveBeenCalled()
  expect(unlock).toHaveBeenCalled()
})

describe('an accept the author asks for while an agent works in the task', () => {
  function helperAtWork(): void {
    state.sessions.push(sessionOf('helper', { taskId: 'moly-task', status: 'running' }))
  }

  function helperStops(): void {
    byId(state.sessions, 'helper', 'session').status = 'idle'
    work.sessionSettled('helper')
  }

  it('is kept across a restart and merges by the author once the agent stops, whatever the merge policy', async () => {
    await readyTask()
    state.settings.mergePolicy = 'manual'
    helperAtWork()
    expect(await work.acceptOrWait('p', task().id)).toBeNull()
    expect(task()).toMatchObject({ step: 'ready', acceptAskedAt: expect.any(String) })
    await restart()
    expect(task().acceptAskedAt).toEqual(expect.any(String))

    helperStops()
    await vi.waitFor(() => expect(task().step).toBe('merged'), GIT_STEP)
    expect(task().merge?.by).toBe('author')
    expect(task().acceptAskedAt).toBeUndefined()
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
  })

  it('merges nothing once the agent stops with uncommitted files, names them and forgets the accept', async () => {
    await readyTask()
    const { sessionId } = await work.openSession('p')
    helperAtWork()
    await work.acceptOrWait('p', task().id)
    await writeFile(join(worktree(), 'hello.txt'), 'changed\n')

    helperStops()
    const refused = t('orchestrator.acceptAskedRefused', {
      title: 'Add hello',
      reason: t('orchestrator.acceptRefused.worktreeDirty', { paths: 'hello.txt' })
    })
    await vi.waitFor(() => expect(notice).toHaveBeenCalledWith(sessionId, refused), GIT_STEP)
    expect(task()).toMatchObject({ step: 'ready' })
    expect(task().acceptAskedAt).toBeUndefined()
    expect(existsSync(join(repo, 'hello.txt'))).toBe(false)
  })

  it('waits again when an agent starts while the accept reads git', async () => {
    await readyTask()
    helperAtWork()
    byId(state.sessions, 'helper', 'session').status = 'idle'
    const base = deps().sessions
    let started = false
    await work.dispose()
    setWork(
      newWork({
        sessions: {
          ...base,
          lockTask: (...args) => {
            if (started) return base.lockTask(...args)
            started = true
            byId(state.sessions, 'helper', 'session').status = 'running'
            throw new Error(t('errors.taskRemovalBusy'))
          }
        }
      })
    )
    expect(await work.acceptOrWait('p', task().id)).toBeNull()
    expect(task()).toMatchObject({ step: 'ready', acceptAskedAt: expect.any(String) })

    helperStops()
    await vi.waitFor(() => expect(task().step).toBe('merged'), GIT_STEP)
  })

  it('says the task was not accepted when its merge conflicts and sends it back to its checks', async () => {
    await readyTask()
    const { sessionId } = await work.openSession('p')
    helperAtWork()
    await work.acceptOrWait('p', task().id)
    await writeFile(join(repo, 'hello.txt'), 'other\n')
    await runGit(env, repo, 'add', 'hello.txt')
    await runGit(env, repo, 'commit', '-m', 'Other hello')

    helperStops()
    const back = t('orchestrator.acceptAskedRefused', {
      title: 'Add hello',
      reason: t('orchestrator.acceptAskedBackToChecks')
    })
    await vi.waitFor(() => expect(notice).toHaveBeenCalledWith(sessionId, back), GIT_STEP)
    expect(task()).toMatchObject({ step: 'checking', check: { phase: 'fixing' } })
    expect(task().acceptAskedAt).toBeUndefined()
  })

  it('is forgotten once the task is put aside', async () => {
    await readyTask()
    helperAtWork()
    await work.acceptOrWait('p', task().id)
    await work.putAside('p', task().id)
    expect(task().acceptAskedAt).toBeUndefined()
  })

  it('merges at once when no agent works in the task', async () => {
    await readyTask()
    expect(await work.acceptOrWait('p', task().id)).toBeNull()
    expect(task()).toMatchObject({ step: 'merged', merge: { by: 'author' } })
  })
})

describe('finishing a goal', () => {
  const logged = (type: string): unknown[] =>
    orchestrators.get('p').log.filter((event) => event.type === type)

  afterEach(() => {
    vi.useRealTimers()
  })

  async function acceptedAfterAFailedRound(): Promise<void> {
    tests.run = { passed: false, code: 1, output: '1 failed' }
    await goal()
    await writeFile(
      join(worktree(), 'package.json'),
      JSON.stringify({ scripts: { test: 'vitest' } })
    )
    await runGit(env, worktree(), 'add', 'package.json')
    await builderCommits()
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
    tests.run = { passed: true, code: 0, output: '' }
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    await work.accept('p', task().id)
  }

  it('summarises the goal once its last task is in main, proposing no lesson for failed tests', async () => {
    await acceptedAfterAFailedRound()
    const [finished] = logged('goal-finished')
    expect(finished).toMatchObject({
      goalId: goals()[0].id,
      summary: { tasks: 1, answeredByAuthor: 0, decidedByAgent: 0, remarksFixed: 1 },
      lessons: []
    })
    expect(goals()[0].finishedAt).toBeDefined()
    await work.reconcile('p')
    expect(logged('goal-finished')).toHaveLength(1)
  })

  async function acceptedAfterAppliedRemarks(): Promise<void> {
    await readyTask()
    builder().work = {
      chain: 'builder',
      unchecked: [],
      items: [
        {
          id: 'W1',
          title: 'Add hello',
          state: 'done',
          steps: [],
          fixes: 'passed',
          counts: { found: 3, outside: 0, applied: 2, rejected: 1 },
          nudges: 0
        }
      ]
    }
    await work.accept('p', task().id)
  }

  it('counts the remarks of skill checks the builder applied, kept after its sessions are gone', async () => {
    await acceptedAfterAppliedRemarks()
    expect(task().checkRemarksFixed).toBe(2)
    expect(logged('goal-finished')).toMatchObject([{ summary: { remarksFixed: 2 } }])
  })

  it("records what the task's sessions cost on the task when it merges", async () => {
    await readyTask()
    const tokens = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 }
    const day = dayOf(new Date())
    builder().cost = { usd: 3, reported: 3, day, todayUsd: 3, tokens, model: 'm1', workMs: 7 }
    await work.accept('p', task().id)
    expect(task().cost).toEqual({
      usd: 3,
      reported: 0,
      day,
      todayUsd: 3,
      tokens,
      model: 'm1',
      workMs: 7
    })
  })

  it('keeps a lesson the author keeps, and a skipped one stays out', async () => {
    await acceptedAfterAppliedRemarks()
    const [lesson] = orchestrators.get('p').lessons
    expect(lesson.status).toBe('proposed')
    work.decideLesson('p', lesson.id, true)
    expect(orchestrators.get('p').lessons[0].status).toBe('kept')
    expect(() => work.decideLesson('p', lesson.id, false)).toThrow(
      t('errors.orchestrator.alreadyDecided')
    )
  })

  it('takes only a whole lesson decision at the IPC boundary', () => {
    expect(parsePayload('decideOrchestratorLesson', ['p', 'l1', true])).toEqual(['p', 'l1', true])
    expect(() => parsePayload('decideOrchestratorLesson', ['p', 'l1', 'yes'])).toThrow()
    expect(() => parsePayload('decideOrchestratorLesson', ['p', '', true])).toThrow()
  })

  it('says what happened at the end of the day once, and on the first open of the next morning', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 16, 10, 0))
    await readyTask()
    await work.accept('p', task().id)
    vi.setSystemTime(new Date(2026, 10, 16, 18, 30))
    await work.checkSources(['p'])
    await work.checkSources(['p'])
    expect(logged('since-summarised')).toMatchObject([
      { kind: 'evening', summary: { merged: [task().title], goalsFinished: 1 } }
    ])
  })

  it('gives the morning summary only when the author opens the orchestrator', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 16, 10, 0))
    await readyTask()
    await work.accept('p', task().id)
    vi.setSystemTime(new Date(2026, 10, 17, 9, 0))
    await work.checkSources(['p'])
    expect(logged('since-summarised')).toEqual([])
    await work.openSession('p')
    expect(logged('since-summarised')).toMatchObject([{ kind: 'morning' }])
  })
})

it('keeps the task merged and says so when its worktree cannot be removed', async () => {
  await readyTask()
  await runGit(env, repo, 'worktree', 'lock', worktree())
  const accepting = work.accept('p', task().id)
  await expect(accepting).rejects.toThrow(
    t('orchestrator.cleanupFailed', { target: 'main', message: '' })
  )
  expect(task().step).toBe('merged')
  expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
  expect(existsSync(worktree())).toBe(true)
  expect(builtTasks()).toHaveLength(1)
  expect(unlock).toHaveBeenCalled()
})

it('Accept refuses while main has uncommitted changes and changes nothing', async () => {
  await readyTask()
  await writeFile(join(repo, 'README.md'), 'edited\n')
  const head = await runGit(env, repo, 'rev-parse', 'HEAD')
  await expect(work.accept('p', task().id)).rejects.toThrow(
    t('orchestrator.acceptRefused.mainDirty')
  )
  expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)
  expect(task()).toMatchObject({ step: 'ready' })
  expect(existsSync(worktree())).toBe(true)
  expect(builtTasks()).toHaveLength(1)
  expect(unlock).toHaveBeenCalled()
})

it('Accept of a task that conflicts with main sends it back to its builder and changes nothing in main', async () => {
  await readyTask()
  await writeFile(join(repo, 'hello.txt'), 'other\n')
  await runGit(env, repo, 'add', 'hello.txt')
  await runGit(env, repo, 'commit', '-m', 'Other hello')
  const head = await runGit(env, repo, 'rev-parse', 'HEAD')
  await work.accept('p', task().id)
  expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)
  expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')
  expect(task()).toMatchObject({
    step: 'checking',
    status: 'running',
    check: { phase: 'fixing', resolving: { target: 'main', commit: head } }
  })
  expect(sendPrompt).toHaveBeenLastCalledWith(
    'builder',
    t('orchestrator.agent.mergeMain', {
      target: 'main',
      files: 'hello.txt',
      commits: await runGit(env, repo, 'log', '-1', '--format=%h %s')
    })
  )
  expect(existsSync(worktree())).toBe(true)
  expect(unlock).toHaveBeenCalled()
})

it('a conflict at the last merge try leaves the task waiting for the author with the reason, not its builder', async () => {
  await readyTask()
  await writeFile(join(repo, 'hello.txt'), 'other\n')
  await runGit(env, repo, 'add', 'hello.txt')
  await runGit(env, repo, 'commit', '-m', 'Other hello')
  const at = new Date().toISOString()
  for (let tries = 1; tries < MAX_MERGE_ATTEMPTS; tries += 1) {
    orchestrators.dispatch('p', {
      type: 'task-merge-conflict',
      taskId: task().id,
      target: 'main',
      at
    })
    orchestrators.dispatch('p', { type: 'task-step-reached', taskId: task().id, step: 'ready', at })
  }
  const prompts = promptsTo('builder').length
  await work.accept('p', task().id)
  expect(task()).toMatchObject({
    step: 'ready',
    status: 'stuck',
    mergeAttempts: { count: MAX_MERGE_ATTEMPTS, target: 'main' }
  })
  expect(promptsTo('builder')).toHaveLength(prompts)

  // Try once more starts the count again, so the task merges once main no longer conflicts.
  await runGit(env, repo, 'reset', '--hard', 'HEAD~1')
  await work.retry('p', task().id)
  expect(task()).toMatchObject({ step: 'ready', status: 'idle' })
  expect(task().mergeAttempts).toBeUndefined()
  await work.accept('p', task().id)
  expect(task()).toMatchObject({ step: 'merged' })
})

describe('a builder sent back to resolve a conflict', () => {
  async function conflicted(): Promise<string> {
    await readyTask()
    await writeFile(join(repo, 'hello.txt'), 'other\n')
    await runGit(env, repo, 'add', 'hello.txt')
    await runGit(env, repo, 'commit', '-m', 'Other hello')
    await work.accept('p', task().id)
    return runGit(env, repo, 'rev-parse', 'HEAD')
  }

  it('has only its resolution checked once it merged main in', async () => {
    const main = await conflicted()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await runGit(env, worktree(), 'merge', '-X', 'ours', '--no-edit', main)
    const merge = await runGit(env, worktree(), 'rev-parse', 'HEAD')
    await work.onTurnEnd(turn())
    expect(resolved).toHaveBeenCalledWith(
      'builder',
      expect.objectContaining({ title: 'Add hello' }),
      {
        commit: merge,
        remarks: [],
        merge: true
      }
    )
    expect(task()).toMatchObject({ step: 'checking', check: { phase: 'checks' } })
    expect(task().check?.resolving).toBeUndefined()
  })

  it('without a skill flow goes to its tests and is ready again once it merged main in', async () => {
    const main = await conflicted()
    await runGit(env, worktree(), 'merge', '-X', 'ours', '--no-edit', main)
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    await work.accept('p', task().id)
    expect(task()).toMatchObject({ step: 'merged', merge: { before: main } })
  })

  it('counts a merge left open when it stopped as unresolved: a failed try, and the conflict again', async () => {
    const main = await conflicted()
    await expect(runGit(env, worktree(), 'merge', main)).rejects.toThrow()
    await work.onTurnEnd(turn())
    expect(task()).toMatchObject({
      step: 'checking',
      check: { phase: 'fixing', resolving: { target: 'main', commit: main } },
      mergeAttempts: { count: 2, failure: 'conflict' }
    })
    expect(await runGit(env, worktree(), 'status', '--porcelain')).toBe('')
    expect(promptsTo('builder').slice(-2)).toEqual([
      ['builder', expect.stringContaining('conflict with this branch')],
      ['builder', expect.stringContaining('conflict with this branch')]
    ])
  })
})

it('Accept merges over a file outside git that equals what the task adds, which git then keeps', async () => {
  await readyTask()
  await writeFile(join(repo, 'hello.txt'), 'hello\n')
  await work.accept('p', task().id)
  expect(task()).toMatchObject({ step: 'merged' })
  expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
  expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')
})

describe('files outside git that differ from what the task adds', () => {
  const aside = (): string => `${repo}-before-merge-${dayOf(new Date())}`
  const told = (): string[] => [
    ...notice.mock.calls.map((call: unknown[]) => String(call[1])),
    ...reported
  ]

  it('Accept names them with the task and changes nothing', async () => {
    await readyTask()
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    const head = await runGit(env, repo, 'rev-parse', 'HEAD')
    expect(await work.accept('p', task().id)).toEqual({
      taskId: task().id,
      title: 'Add hello',
      files: ['hello.txt']
    })
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('mine\n')
    expect(existsSync(aside())).toBe(false)
    expect(task()).toMatchObject({ step: 'ready' })
    expect(unlock).toHaveBeenCalled()
  })

  it('Set copies aside moves them next to the project, merges, and says where they are', async () => {
    await readyTask()
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    await mkdir(aside())
    expect(await work.accept('p', task().id, task().id)).toBeNull()
    expect(task()).toMatchObject({ step: 'merged' })
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
    expect(await readFile(join(`${aside()}-2`, 'hello.txt'), 'utf8')).toBe('mine\n')
    expect(await runGit(env, repo, 'status', '--porcelain', '--untracked-files=all')).toBe('')
    expect(told()).toContain(
      t('orchestrator.copiesAside.done', { title: 'Add hello', path: `${aside()}-2` })
    )
  })

  it('Set copies aside puts them back when the merge conflicts, and says so', async () => {
    await goal()
    await writeFile(join(worktree(), 'README.md'), 'branch\n')
    await runGit(env, worktree(), 'commit', '-qam', 'Branch readme')
    await builderCommits()
    void work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    await writeFile(join(repo, 'README.md'), 'main\n')
    await runGit(env, repo, 'commit', '-qam', 'Main readme')
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    const head = await runGit(env, repo, 'rev-parse', 'HEAD')
    expect(await work.accept('p', task().id, task().id)).toBeNull()
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('mine\n')
    expect(existsSync(aside())).toBe(false)
    expect(task()).toMatchObject({ step: 'checking', check: { phase: 'fixing' } })
    expect(told()).toContain(
      t('orchestrator.copiesAside.conflict', { title: 'Add hello', target: 'main' })
    )
  })
})

it('Accept refuses a task that is not ready', async () => {
  await goal()
  await expect(work.accept('p', task().id)).rejects.toThrow(
    t('orchestrator.acceptRefused.notReady')
  )
})

describe('merging into main', () => {
  const head = (): Promise<string> => runGit(env, repo, 'rev-parse', 'HEAD')

  // A task whose builder commits hello.txt and a test script, so it is ready once its tests pass.
  async function testedReady(timerAnswered = false): Promise<void> {
    await goal()
    if (timerAnswered) {
      vi.useFakeTimers({
        now: new Date(2026, 10, 16, 10, 0),
        toFake: ['Date', 'setTimeout', 'clearTimeout']
      })
      work.questionAsked('builder', {
        id: 'q1',
        text: 'Greet in English?',
        options: ['Yes', 'No'],
        suggested: 'Yes'
      })
      await vi.advanceTimersByTimeAsync(4 * 60 * 60_000)
      expect(orchestrators.get('p').questions[0].answer).toMatchObject({
        by: 'timeout',
        text: 'Yes'
      })
      expect(notice).toHaveBeenCalledWith('builder', expect.stringContaining('Yes'))
      expect(
        notice.mock.calls.some((call) => String(call[1]).includes('waits for your Accept'))
      ).toBe(false)
      vi.useRealTimers()
    }
    await writeFile(join(worktree(), 'package.json'), JSON.stringify({ scripts: { test: 'x' } }))
    await runGit(env, worktree(), 'add', 'package.json')
    await builderCommits()
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(['ready', 'merged']).toContain(task().step), GIT_STEP)
  }

  function mergeOnItsOwn(): void {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { autopilot: 'full', mergeOnItsOwn: true }
    })
  }

  // A second ready task, b, that depends on the first, in a worktree of its own.
  async function dependentReady(dependsOn = [task().id]): Promise<OrchestratorTask> {
    await work.addGoal('p', { text: 'Add bye' })
    orchestrators.dispatch('p', {
      type: 'tasks-planned',
      at: new Date().toISOString(),
      goalId: goals()[1].id,
      tasks: [{ id: 'b', title: 'Add bye', dependsOn, ...TASK_PLAN }]
    })
    const { task: molyTask } = await deps().sessions.createTask(
      { projectId: 'p', title: 'Add bye', agent: 'claude', orchestrated: true },
      {}
    )
    await writeFile(join(molyTask.worktreePath, 'bye.txt'), 'bye\n')
    await runGit(env, molyTask.worktreePath, 'add', 'bye.txt')
    await runGit(env, molyTask.worktreePath, 'commit', '-m', 'Add bye')
    for (const event of [
      { type: 'task-started' as const, taskId: 'b', molyTaskId: molyTask.id },
      { type: 'task-step-reached' as const, taskId: 'b', step: 'ready' as const }
    ])
      orchestrators.dispatch('p', { ...event, at: new Date().toISOString() })
    return byId(orchestrators.get('p').tasks, 'b', 'orchestratorTask')
  }

  it('records main before the merge, the merge and the work it took in', async () => {
    await readyTask()
    const before = await head()
    const tip = await runGit(env, worktree(), 'rev-parse', 'HEAD')
    await work.accept('p', task().id)
    expect(task().merge).toEqual({
      branch: 'add-hello',
      target: 'main',
      before,
      commit: await head(),
      tip,
      by: 'author'
    })
    expect(await runGit(env, repo, 'branch', '--list', READY_BRANCH)).toBe('')
  })

  it('Accept merges the ready tasks a task depends on first; the task merges once it took them in and was tested again', async () => {
    let release = (): void => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    setWork(
      newWork({
        runTests: async () => {
          await held
          return { passed: true, code: 0, output: '' }
        }
      })
    )
    await readyTask()
    const a = task()
    await dependentReady()
    const b = (): OrchestratorTask => byId(orchestrators.get('p').tasks, 'b', 'orchestratorTask')
    const bWorktree = byId(state.tasks, b().molyTaskId ?? '', 'task').worktreePath
    await writeFile(join(bWorktree, 'package.json'), JSON.stringify({ scripts: { test: 'x' } }))
    await runGit(env, bWorktree, 'add', 'package.json')
    await runGit(env, bWorktree, 'commit', '-m', 'Add tests')

    await work.accept('p', 'b')
    expect(task().step).toBe('merged')
    expect(b()).toMatchObject({ step: 'checking', check: { phase: 'tests' } })
    release()
    await vi.waitFor(() => expect(b()).toMatchObject({ step: 'ready', status: 'idle' }), GIT_STEP)
    await work.accept('p', 'b')
    const merged = orchestrators
      .get('p')
      .log.flatMap((event) =>
        event.type === 'task-step-reached' && event.step === 'merged' ? [event.taskId] : []
      )
    expect(merged).toEqual([a.id, 'b'])
    expect(await runGit(env, repo, 'log', '--first-parent', '--format=%s', '-2')).toBe(
      "Merge branch 'add-hello-2'\nMerge branch 'add-hello'"
    )
  })

  async function moveMain(): Promise<string> {
    await writeFile(join(repo, 'README.md'), 'moved\n')
    await runGit(env, repo, 'commit', '-qam', 'Move main')
    return head()
  }

  // Test runs wait for the gate while it is closed.
  function gatedTests(): { close: () => void; open: () => void } {
    let gate: Promise<void> = Promise.resolve()
    let open = (): void => {}
    setWork(
      newWork({
        runTests: async (command, options) => {
          await gate
          return deps().runTests(command, options)
        }
      })
    )
    return {
      close: () => (gate = new Promise((resolve) => (open = resolve))),
      open: () => open()
    }
  }

  it('Accept of a task main moved past takes main in and tests it again first, then merges by the author', async () => {
    const gate = gatedTests()
    await testedReady()
    const moved = await moveMain()
    gate.close()
    expect(await work.accept('p', task().id)).toBeNull()
    expect(task()).toMatchObject({
      step: 'checking',
      status: 'running',
      check: { phase: 'tests', mergeRetest: { target: 'main' } }
    })
    expect(await head()).toBe(moved)
    await runGit(env, worktree(), 'merge-base', '--is-ancestor', moved, 'HEAD')

    gate.open()
    await vi.waitFor(
      () =>
        expect(task()).toMatchObject({ step: 'merged', merge: { by: 'author', before: moved } }),
      GIT_STEP
    )
  })

  it('a clean update with main that breaks the tests goes back to the builder with the failure, as a failed merge try', async () => {
    await testedReady()
    const moved = await moveMain()
    tests.queue.push({ passed: false, code: 1, output: 'broken by main' })
    await work.accept('p', task().id)
    await vi.waitFor(() =>
      expect(task()).toMatchObject({
        step: 'checking',
        check: { phase: 'fixing', fixingTests: true },
        mergeAttempts: { count: 1, target: 'main', failure: 'tests' }
      })
    )
    expect(sendPrompt).toHaveBeenLastCalledWith(
      'builder',
      expect.stringContaining('broken by main')
    )
    expect(task().acceptAskedAt).toBeUndefined()
    expect(await head()).toBe(moved)
  })

  it('merges nothing else while the head of the queue tests again after taking main in', async () => {
    const gate = gatedTests()
    await testedReady()
    await moveMain()
    gate.close()
    mergeOnItsOwn()
    await work.checkSources(['p'])
    expect(task().check?.mergeRetest).toEqual({ target: 'main' })
    await dependentReady([])
    const b = (): OrchestratorTask => byId(orchestrators.get('p').tasks, 'b', 'orchestratorTask')
    await work.checkSources(['p'])
    expect(b().step).toBe('ready')

    gate.open()
    await vi.waitFor(() => expect([task().step, b().step]).toEqual(['merged', 'merged']), GIT_STEP)
    expect(b().merge?.before).toBe(task().merge?.commit)
  })

  it('Accept names the dependency whose files are in the way, and Set copies aside applies to it alone', async () => {
    await readyTask()
    const a = task()
    await dependentReady()
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    await writeFile(join(repo, 'bye.txt'), 'mine\n')
    expect(await work.accept('p', 'b')).toEqual({
      taskId: a.id,
      title: 'Add hello',
      files: ['hello.txt']
    })
    await work.accept('p', 'b', a.id)
    expect(task().step).toBe('merged')
    // The merge sends b to take main in and test again, which may outlast that Accept.
    await vi.waitFor(
      () =>
        expect(byId(orchestrators.get('p').tasks, 'b', 'orchestratorTask')).toMatchObject({
          step: 'ready',
          status: 'idle'
        }),
      GIT_STEP
    )
    expect(await work.accept('p', 'b', a.id)).toEqual({
      taskId: 'b',
      title: 'Add bye',
      files: ['bye.txt']
    })
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
    expect(await readFile(join(repo, 'bye.txt'), 'utf8')).toBe('mine\n')
  })

  it('Accept refuses while a task it depends on is not ready, and merges nothing', async () => {
    await goal()
    const before = await head()
    await dependentReady()
    await expect(work.accept('p', 'b')).rejects.toThrow(
      t('orchestrator.acceptRefused.waitsFor', { title: 'Add bye', dependency: 'Add hello' })
    )
    expect(await head()).toBe(before)
  })

  it('a timer-answered tested task waits for Accept when merging on its own is off', async () => {
    await testedReady(true)
    await work.checkSources(['p'])
    expect(task().step).toBe('ready')
    await work.accept('p', task().id)
    expect(task().step).toBe('merged')
  })

  it('never merges an untested task on its own', async () => {
    mergeOnItsOwn()
    await readyTask()
    await work.checkSources(['p'])
    expect(task()).toMatchObject({ step: 'ready', untested: true })
  })

  it.each([false, true])(
    'a tested task merges on its own, timer answered: %s',
    async (timerAnswered) => {
      mergeOnItsOwn()
      await testedReady(timerAnswered)
      await vi.waitFor(() => expect(task().step).toBe('merged'), {
        timeout: PROCESS_STATE_TIMEOUT_MS
      })
      // Its turn, cleanup included, is done once a turn queued after it runs.
      await work.checkSources(['p'])
      expect(task().merge?.by).toBe('autopilot')
      expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
      expect(existsSync(worktree())).toBe(false)
    }
  )

  it('merges the queue one task at a time, then a task the last merge freed, once it is tested again', async () => {
    await testedReady()
    await dependentReady()
    const b = (): OrchestratorTask => byId(orchestrators.get('p').tasks, 'b', 'orchestratorTask')
    mergeOnItsOwn()
    await work.checkSources(['p'])
    await vi.waitFor(() => expect([task().step, b().step]).toEqual(['merged', 'merged']), GIT_STEP)
    expect(b().merge?.before).toBe(task().merge?.commit)
  })

  it('never moves files outside git on its own: it names them and waits for Accept', async () => {
    withHome()
    await work.openSession('p')
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    mergeOnItsOwn()
    await testedReady()
    await work.checkSources(['p'])
    const waits = t('orchestrator.autoMergeWaits', {
      title: 'Add hello',
      reason: t('orchestrator.inTheWay.autopilot', { paths: 'hello.txt' })
    })
    expect(notice.mock.calls.filter((call: unknown[]) => call[1] === waits)).toHaveLength(1)
    expect(task().step).toBe('ready')
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('mine\n')
    expect(existsSync(`${repo}-before-merge-${dayOf(new Date())}`)).toBe(false)
  })

  it('waits to merge on its own while main has uncommitted changes, says so once, then merges', async () => {
    withHome()
    await work.openSession('p')
    await writeFile(join(repo, 'README.md'), 'edited\n')
    mergeOnItsOwn()
    await testedReady()
    await work.checkSources(['p'])
    await work.checkSources(['p'])
    const waits = t('orchestrator.autoMergeWaits', {
      title: 'Add hello',
      reason: t('orchestrator.acceptRefused.mainDirty')
    })
    expect(notice.mock.calls.filter((call: unknown[]) => call[1] === waits)).toHaveLength(1)
    expect(task().step).toBe('ready')

    await runGit(env, repo, 'checkout', 'README.md')
    await work.checkSources(['p'])
    expect(task().step).toBe('merged')
  })

  it('leaves merging to the author where the merge policy is manual only', async () => {
    state.settings.mergePolicy = 'manual'
    mergeOnItsOwn()
    await testedReady()
    await work.checkSources(['p'])
    expect(task().step).toBe('ready')
  })

  // A task whose builder changed nothing. A real turn end would also settle it in the background;
  // dispatched, it stays ready until the test checks the sources.
  async function unchangedReady(): Promise<void> {
    await goal()
    orchestrators.dispatch('p', {
      type: 'task-step-reached',
      taskId: task().id,
      step: 'ready',
      at: new Date().toISOString()
    })
  }

  it('finishes a ready task with no new commits as done without Accept where merges wait for a person, and removes its worktree and branch', async () => {
    state.settings.mergePolicy = 'manual'
    const before = await head()
    await unchangedReady()
    await work.checkSources(['p'])
    expect(task()).toMatchObject({ step: 'merged', noChange: true })
    expect(task().merge).toBeUndefined()
    expect(goals()[0].finishedAt).toBeDefined()
    expect(await head()).toBe(before)
    expect(existsSync(worktree())).toBe(false)
    expect(await runGit(env, repo, 'branch', '--list', 'add-hello')).toBe('')
    expect(reported).toEqual([])
  })

  it('Accept merges what a task with no new commits depends on, then finishes it as done', async () => {
    await readyTask()
    const a = task()
    await work.addGoal('p', { text: 'Check bye' })
    orchestrators.dispatch('p', {
      type: 'tasks-planned',
      at: new Date().toISOString(),
      goalId: goals()[1].id,
      tasks: [{ id: 'b', title: 'Check bye', dependsOn: [a.id], ...TASK_PLAN }]
    })
    const { task: molyTask } = await deps().sessions.createTask(
      { projectId: 'p', title: 'Check bye', agent: 'claude', orchestrated: true },
      {}
    )
    for (const event of [
      { type: 'task-started' as const, taskId: 'b', molyTaskId: molyTask.id },
      { type: 'task-step-reached' as const, taskId: 'b', step: 'ready' as const }
    ])
      orchestrators.dispatch('p', { ...event, at: new Date().toISOString() })

    await work.accept('p', 'b')
    expect(task().merge?.target).toBe('main')
    // Merging a sends b to test again in the background; it closes as done once that passes.
    await vi.waitFor(() =>
      expect(byId(orchestrators.get('p').tasks, 'b', 'orchestratorTask')).toMatchObject({
        step: 'merged',
        noChange: true
      })
    )
    expect(existsSync(molyTask.worktreePath)).toBe(false)
  })

  it('starts a task that depends on a task finished with no code change', async () => {
    await unchangedReady()
    await work.addGoal('p', { text: 'Add bye' })
    orchestrators.dispatch('p', {
      type: 'tasks-planned',
      at: new Date().toISOString(),
      goalId: goals()[1].id,
      tasks: [{ id: 'b', title: 'Add bye', dependsOn: [task().id], ...TASK_PLAN }]
    })
    await work.checkSources(['p'])
    expect(task().noChange).toBe(true)
    expect(byId(orchestrators.get('p').tasks, 'b', 'orchestratorTask').step).toBe('building')
  })

  it('keeps a ready task with uncommitted work and no commits in Ready, refused as before', async () => {
    await unchangedReady()
    await writeFile(join(worktree(), 'hello.txt'), 'hello\n')
    await work.checkSources(['p'])
    expect(task().step).toBe('ready')
    expect(existsSync(worktree())).toBe(true)
    await expect(work.accept('p', task().id)).rejects.toThrow(
      t('orchestrator.acceptRefused.worktreeDirty', { paths: 'hello.txt' })
    )
  })

  const notRemoved = t('orchestrator.noChangeNotRemoved', { title: 'Add hello', reason: '' })
  const saidTimes = (line: string): number =>
    notice.mock.calls.filter((call: unknown[]) => String(call[1]).includes(line)).length

  it('keeps a task with no code change in Ready with its worktree and branch when a file written into it stops the removal, and says so once', async () => {
    withHome()
    await work.openSession('p')
    await unchangedReady()
    const file = join(worktree(), 'notes.txt')
    stopAdapters.mockImplementationOnce(() => writeFile(file, 'notes\n'))
    await work.checkSources(['p'])
    await work.checkSources(['p'])
    expect(task().step).toBe('ready')
    expect(task().noChange).toBeUndefined()
    expect(await readFile(file, 'utf8')).toBe('notes\n')
    expect(await runGit(env, repo, 'branch', '--list', 'add-hello')).not.toBe('')
    expect(goals()[0].finishedAt).toBeUndefined()
    expect(saidTimes(notRemoved)).toBe(1)
    expect(reported).toEqual([])
  })

  it('finishes a task with no code change once its worktree is gone even when its branch stays, and says which branch was left', async () => {
    withHome()
    await work.openSession('p')
    await unchangedReady()
    const path = worktree()
    // A lock git finds on the ref makes it refuse to delete the branch.
    stopAdapters.mockImplementationOnce(() =>
      writeFile(join(repo, '.git', 'refs', 'heads', 'add-hello.lock'), '')
    )
    await work.checkSources(['p'])
    await work.checkSources(['p'])
    expect(task()).toMatchObject({ step: 'merged', noChange: true })
    expect(existsSync(path)).toBe(false)
    expect(await runGit(env, repo, 'branch', '--list', 'add-hello')).not.toBe('')
    const left = t('orchestrator.noChangeBranchLeft', {
      title: 'Add hello',
      branch: 'add-hello',
      reason: ''
    })
    expect(saidTimes(left)).toBe(1)
    expect(reported).toEqual([])
  })

  it('finishes a ready task with no code change whose worktree is already gone, after reconciling', async () => {
    await unchangedReady()
    await runGit(env, repo, 'worktree', 'remove', worktree())
    await work.reconcile('p')
    await work.checkSources(['p'])
    expect(task()).toMatchObject({ step: 'merged', noChange: true })
    expect(await runGit(env, repo, 'branch', '--list', 'add-hello')).toBe('')
    expect(reported).toEqual([])
  })

  describe('in a goal from a tracker ticket', () => {
    const ticket: GoalSource = {
      kind: 'ticket',
      ticket: { provider: 'linear', id: 'ENG-1', title: 'Add hello', url: 'u' }
    }
    const flags = (): unknown[] =>
      orchestrators.get('p').log.filter(({ type }) => type === 'task-no-change-found')

    // Its builder changed nothing and said so; once its turn ends the task is ready and waits.
    async function unchangedTicketReady(): Promise<void> {
      transcriptSnapshot.mockReturnValue([
        {
          kind: 'agent',
          id: 'm1',
          turnId: 'turn',
          content: [{ type: 'text', text: 'Hello is already there.' }]
        }
      ])
      await goal('Add hello', { source: ticket })
      await work.onTurnEnd(turn())
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
      await vi.waitFor(() => expect(task().noChangeFound).toBeDefined(), GIT_STEP)
    }

    it('keeps a ready task with no new commits waiting for the author with what its builder said, raised once', async () => {
      await unchangedTicketReady()
      await work.checkSources(['p'])
      await work.checkSources(['p'])
      expect(task()).toMatchObject({
        step: 'ready',
        noChangeFound: { reason: 'Hello is already there.' }
      })
      expect(flags()).toHaveLength(1)
      expect(transcriptSnapshot).toHaveBeenCalledWith('builder')
      expect(existsSync(worktree())).toBe(true)
      expect(goals()[0].finishedAt).toBeUndefined()
    })

    it('leaves it waiting on full autopilot after the clock decided its question', async () => {
      mergeOnItsOwn()
      await goal('Add hello', { source: ticket })
      vi.useFakeTimers({
        now: new Date(2026, 10, 16, 10, 0),
        toFake: ['Date', 'setTimeout', 'clearTimeout']
      })
      work.questionAsked('builder', {
        id: 'q1',
        text: 'Greet in English?',
        options: ['Yes', 'No'],
        suggested: 'Yes'
      })
      await vi.advanceTimersByTimeAsync(4 * 60 * 60_000)
      expect(orchestrators.get('p').questions[0].answer).toMatchObject({ by: 'timeout' })
      await work.onTurnEnd(turn())
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
      await work.checkSources(['p'])
      await vi.advanceTimersByTimeAsync(24 * 60 * 60_000)
      await work.checkSources(['p'])
      expect(task()).toMatchObject({ step: 'ready', noChangeFound: expect.anything() })
      expect(flags()).toHaveLength(1)
    })

    it.each([
      ['Close as done', (id: string) => work.closeUnchanged('p', id)],
      ['Accept', (id: string) => work.accept('p', id)]
    ])('%s finishes it as done with no code change', async (_, close) => {
      await unchangedTicketReady()
      await close(task().id)
      expect(task()).toMatchObject({ step: 'merged', noChange: true })
      expect(existsSync(worktree())).toBe(false)
      expect(goals()[0].finishedAt).toBeDefined()
    })

    it('Close as done keeps it waiting for the author, with why on its card, when a file written into its worktree stops the removal', async () => {
      await unchangedTicketReady()
      const file = join(worktree(), 'notes.txt')
      stopAdapters.mockImplementationOnce(() => writeFile(file, 'notes\n'))
      await expect(work.closeUnchanged('p', task().id)).rejects.toThrow(notRemoved)
      expect(task()).toMatchObject({
        step: 'ready',
        noChangeFound: { reason: 'Hello is already there.' }
      })
      expect(await readFile(file, 'utf8')).toBe('notes\n')
      expect(goals()[0].finishedAt).toBeUndefined()
      expect(reported).toEqual([])
    })

    it('finishes it on the next pass when Close as done stopped after removing its worktree', async () => {
      await unchangedTicketReady()
      await runGit(env, repo, 'worktree', 'remove', worktree())
      await work.checkSources(['p'])
      expect(task()).toMatchObject({ step: 'merged', noChange: true })
      expect(await runGit(env, repo, 'branch', '--list', 'add-hello')).toBe('')
      expect(goals()[0].finishedAt).toBeDefined()
      expect(reported).toEqual([])
    })

    it('moves its ticket to done saying why it closed with no code change', async () => {
      const moves: unknown[][] = []
      setWork(
        newWork({
          linear: {
            readyIssues: async () => [],
            ticketStates: async () => new Map(),
            moveIssue: async (...move) => {
              moves.push(move)
            }
          }
        })
      )
      await unchangedTicketReady()
      await work.closeUnchanged('p', task().id)
      await vi.waitFor(() =>
        expect(moves.at(-1)).toEqual([
          'p',
          'ENG-1',
          'merged',
          'Add hello',
          t('orchestrator.linear.comment.closedUnchanged', { reason: 'Hello is already there.' })
        ])
      )
    })

    it('Close as done sends a commit that landed since through its checks instead', async () => {
      await unchangedTicketReady()
      await work.checkSources(['p'])
      await builderCommits()
      await work.closeUnchanged('p', task().id)
      expect(orchestrators.get('p').log).toContainEqual(
        expect.objectContaining({ type: 'task-checking', phase: 'fixing' })
      )
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
      expect(task().noChange).toBeUndefined()
      expect(task().noChangeFound).toBeUndefined()
      expect(existsSync(worktree())).toBe(true)
    })

    it('Send back gives its builder another turn, and what it commits then goes through checks', async () => {
      await unchangedTicketReady()
      await work.checkSources(['p'])
      await work.sendBackUnchanged('p', task().id)
      expect(sendPrompt).toHaveBeenLastCalledWith(
        'builder',
        t('orchestrator.agent.noChangeSentBack')
      )
      expect(task()).toMatchObject({ step: 'checking', status: 'running' })
      expect(task().noChangeFound).toBeUndefined()
      await builderCommits()
      await work.onTurnEnd(turn())
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
      await work.checkSources(['p'])
      expect(task().noChangeFound).toBeUndefined()
      await work.accept('p', task().id)
      expect(task().merge?.target).toBe('main')
    })

    it('Close as done and Send back refuse a task that does not wait for them', async () => {
      await readyTask()
      const refusal = t('errors.orchestrator.noChangeNotWaiting', { title: 'Add hello' })
      await expect(work.closeUnchanged('p', task().id)).rejects.toThrow(refusal)
      await expect(work.sendBackUnchanged('p', task().id)).rejects.toThrow(refusal)
      expect(task().step).toBe('ready')
    })

    it('starts a task that depends on it while it waits', async () => {
      await unchangedTicketReady()
      await work.addGoal('p', { text: 'Add bye' })
      orchestrators.dispatch('p', {
        type: 'tasks-planned',
        at: new Date().toISOString(),
        goalId: goals()[1].id,
        tasks: [{ id: 'b', title: 'Add bye', dependsOn: [task().id], ...TASK_PLAN }]
      })
      await work.checkSources(['p'])
      expect(task().noChangeFound).toBeDefined()
      expect(byId(orchestrators.get('p').tasks, 'b', 'orchestratorTask').step).toBe('building')
    })
  })

  it('Undo this merge restores main while nothing landed after it, and keeps the work on its branch', async () => {
    await readyTask()
    const before = await head()
    const tip = await runGit(env, worktree(), 'rev-parse', 'HEAD')
    await work.accept('p', task().id)
    expect(await work.undoMerge('p', task().id, false)).toBe('undone')
    expect(await head()).toBe(before)
    expect(existsSync(join(repo, 'hello.txt'))).toBe(false)
    expect(await runGit(env, repo, 'rev-parse', 'refs/heads/add-hello')).toBe(tip)
    expect(task()).toMatchObject({ step: 'planning', status: 'put-aside', molyTaskId: null })
    const log = orchestrators.get('p').log.filter(({ type }) => !type.startsWith('full-run-'))
    expect(log.at(-1)).toMatchObject({
      type: 'merge-undone',
      how: 'restore',
      branch: 'add-hello',
      target: 'main'
    })
  })

  it('Undo this merge asks before a revert commit once something landed after it', async () => {
    await readyTask()
    await work.accept('p', task().id)
    await writeFile(join(repo, 'later.txt'), 'later\n')
    await runGit(env, repo, 'add', 'later.txt')
    await runGit(env, repo, 'commit', '-m', 'Later')
    const later = await head()
    expect(await work.undoMerge('p', task().id, false)).toBe('needs-revert')
    expect(await head()).toBe(later)
    expect(task().step).toBe('merged')

    expect(await work.undoMerge('p', task().id, true)).toBe('undone')
    expect(await runGit(env, repo, 'rev-parse', 'HEAD^')).toBe(later)
    expect(existsSync(join(repo, 'hello.txt'))).toBe(false)
    expect(orchestrators.get('p').log.at(-1)).toMatchObject({ how: 'revert' })
  })

  it('Undo this merge refuses once a task that depends on it has started, and changes nothing', async () => {
    await readyTask()
    const a = task()
    await work.accept('p', a.id)
    const merged = await head()
    await dependentReady()
    await expect(work.undoMerge('p', a.id, true)).rejects.toThrow(
      t('orchestrator.undo.refused.builtOn', { title: 'Add hello', dependent: 'Add bye' })
    )
    expect(await head()).toBe(merged)
  })

  it('takes only well-formed undo requests at the IPC boundary', () => {
    expect(parsePayload('undoOrchestratorMerge', ['p', 't', true])).toEqual(['p', 't', true])
    expect(() => parsePayload('undoOrchestratorMerge', ['p', 't', 'yes'])).toThrow()
  })
})
