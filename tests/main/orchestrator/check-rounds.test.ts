import { EventEmitter } from 'node:events'
import { constants } from 'node:os'
import { PassThrough, type Readable } from 'node:stream'
import { runProjectTests } from '../../../src/main/orchestrator/project-tests'
import type { ChildProcessByStdio } from '../../../src/main/process/spawn'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { FullRunResult } from '../../../src/main/orchestrator/full-run'
import type {
  GoalSource,
  OrchestratorGoal,
  OrchestratorState,
  OrchestratorTask
} from '../../../src/shared/orchestrator/state'
import { byId } from '../../../src/shared/by-id'
import { t } from '../../../src/renderer/src/strings/t'
import { runGit } from '../../fixtures/git'
import { CheckSessions } from '../../../src/main/work/check-sessions'
import { ChecksFiles } from '../../../src/main/work/checks-files'
import { SkillStats } from '../../../src/main/work/skill-stats'
import { TaskChecks } from '../../../src/main/work/task-checks'
import { emptyChecks, reportCheck, startWork } from '../../../src/main/work/work-items'
import { TESTS_ONLY_STEP } from '../../../src/shared/work-step'
import { sessionOf } from '../../fixtures/session'
import type { StateStore } from '../../../src/main/store'
import { MAX_NUDGES } from '../../../src/shared/work-step-state'
import { TASK_PLAN } from '../../fixtures/orchestrator'
import { PROCESS_STATE_TIMEOUT_MS } from '../../fixtures/timeouts.mts'
import {
  promptsTo,
  builder,
  builderCommits,
  built,
  cancel,
  commitPackage,
  created,
  deps,
  env,
  fullRuns,
  GIT_STEP,
  goal,
  goals,
  heavyWork,
  machine,
  newWork,
  notice,
  orchestrators,
  readyTask,
  repo,
  reported,
  round,
  sendPrompt,
  setWork,
  state,
  task,
  tests,
  testsFixed,
  turn,
  withWorkHarness,
  work,
  worktree
} from './work-harness'

withWorkHarness()

// Each test round on the harness's 10-core Mac gets three workers.
const SUITE = ['npm', 'test', '--', '--maxWorkers=3']

it('marks the task ready but untested once the builder finishes, when the project has no tests', async () => {
  await readyTask()
  expect(task().untested).toBe(true)
  expect(tests.commands).toEqual([])
  expect(orchestrators.get('p').log.map(({ type }) => type)).not.toContain('task-checking')
})

it("runs the project's tests before the task is ready", async () => {
  await goal()
  await commitPackage(worktree(), { scripts: { test: 'vitest' } })
  work.onTurnEnd(turn())
  await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
  expect(tests.commands).toEqual([SUITE])
  expect(orchestrators.get('p').log).toContainEqual(
    expect.objectContaining({ type: 'task-checking', phase: 'tests' })
  )
})

it.each([
  [10, 3, 3],
  [8, 2, 3],
  [2, 1, 1]
])(
  'on %i cores runs %i task checks at once with %i workers and holds the next',
  async (cores, places, workers) => {
    machine.cores = cores
    vi.spyOn(heavyWork, 'autoCeiling').mockReturnValue(places + 1)
    const pending: (() => void)[] = []
    tests.hold = (_command, signal) =>
      new Promise((resolve, reject) => {
        pending.push(() => resolve({ passed: true, code: 0, output: '' }))
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
    await commitPackage(repo, { scripts: { test: 'vitest run', typecheck: 'tsc' } })
    // Build first so the admission test does not depend on builder CPU reservations.
    for (let i = 0; i <= places; i++) await goal(`Task ${i}`)
    await vi.waitFor(() => expect(created).toHaveLength(places + 1), GIT_STEP)
    for (const builtTask of state.tasks.filter((one) => !one.orchestratorHome)) {
      await writeFile(join(builtTask.worktreePath, 'greet.ts'), 'export const greet = 1\n')
      await runGit(env, builtTask.worktreePath, 'add', 'greet.ts')
      await runGit(env, builtTask.worktreePath, 'commit', '-m', 'Add greeting')
    }
    machine.busyCores = cores
    machine.load = 30
    for (const builtTask of state.tasks.filter((one) => !one.orchestratorHome)) {
      if (!builtTask.builderSessionId) throw new Error('Missing builder')
      work.onTurnEnd(turn({ sessionId: builtTask.builderSessionId }))
    }
    await vi.waitFor(() => {
      expect(tests.commands).toHaveLength(places)
      expect(
        orchestrators.get('p').tasks.filter((one) => one.check?.waitsForRoom === 'load')
      ).toHaveLength(1)
    }, GIT_STEP)
    expect(tests.commands.every((command) => command.join(' ') === 'npm run typecheck')).toBe(true)
    pending[0]()
    await vi.waitFor(() => expect(tests.commands).toHaveLength(places + 1), GIT_STEP)
    expect(tests.commands.at(-1)).toContain(`--maxWorkers=${workers}`)
    heavyWork.sampled({ load: 0, busyCores: 0, memoryUsedPct: 0 })
    expect(tests.commands).toHaveLength(places + 1)
    expect(
      orchestrators.get('p').tasks.filter((one) => one.check?.waitsForRoom === 'load')
    ).toHaveLength(1)
    pending[places]()
    await vi.waitFor(
      () =>
        expect(orchestrators.get('p').tasks.filter((one) => one.step === 'ready')).toHaveLength(1),
      GIT_STEP
    )
    heavyWork.sampled({ load: 30, busyCores: cores, memoryUsedPct: 0 })
    await vi.waitFor(() => expect(tests.commands).toHaveLength(places + 2), GIT_STEP)
    expect(tests.commands.at(-1)).toEqual(['npm', 'run', 'typecheck'])
    expect(tests.priorities.every((priority) => priority === true)).toBe(true)
  }
)

describe("a task's own tests", () => {
  const TYPECHECK = ['npm', 'run', 'typecheck']
  const RELATED = [
    'npm',
    'exec',
    '--',
    'vitest',
    'related',
    '--run',
    '--passWithNoTests',
    'greet.ts',
    '--maxWorkers=3'
  ]

  async function built(
    scripts: Record<string, string>,
    file = 'greet.ts',
    busy = false
  ): Promise<() => void> {
    let release = (): void => {}
    await commitPackage(repo, { scripts })
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1), GIT_STEP)
    if (busy) {
      const releases: (() => void)[] = []
      for (let i = 0; i < 3; i++) {
        const entry = await heavyWork.enter('testRound')
        expect(entry.admitted).toBe(true)
        if (entry.admitted) releases.push(entry.release)
      }
      release = () => releases.forEach((free) => free())
    }
    await writeFile(join(worktree(), file), 'export const greet = 1\n')
    await runGit(env, worktree(), 'add', file)
    await runGit(env, worktree(), 'commit', '-m', 'Add file')
    work.onTurnEnd(turn())
    return release
  }

  it('runs the typecheck, then only the tests related to what the task changed', async () => {
    await built({ test: 'vitest run', typecheck: 'tsc' })
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([TYPECHECK, RELATED])
    expect(task().tests).toEqual({ typecheck: true, tests: 'related', passed: true })
    expect(task().untested).toBeUndefined()
  })

  it('starts dependency setup, typecheck and related tests below normal priority through the injected setter', async () => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { setupCommand: 'npm ci' }
    })
    const setPriority = vi.fn()
    const commands: string[][] = []
    setWork(
      newWork({
        runTests: (command, options) =>
          runProjectTests(command, options, {
            platform: 'windows',
            setPriority,
            stop: vi.fn(async () => {}),
            spawn: (bin, args) => {
              commands.push([bin, ...args])
              const child = Object.assign(new EventEmitter(), {
                pid: 4242,
                stdout: new PassThrough(),
                stderr: new PassThrough()
              }) as unknown as ChildProcessByStdio<null, Readable, Readable>
              queueMicrotask(() => child.emit('close', 0))
              return child
            }
          })
      })
    )
    await built({ test: 'vitest run', typecheck: 'tsc' })
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(commands).toEqual([['npm', 'ci'], TYPECHECK, RELATED])
    expect(setPriority.mock.calls).toEqual([
      [4242, constants.priority.PRIORITY_BELOW_NORMAL],
      [4242, constants.priority.PRIORITY_BELOW_NORMAL],
      [4242, constants.priority.PRIORITY_BELOW_NORMAL]
    ])
  })

  it('sends a failed typecheck to the builder with its output, without running any tests', async () => {
    tests.run = { passed: false, code: 1, output: 'TS2322' }
    await built({ test: 'vitest run', typecheck: 'tsc' })
    await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
    expect(tests.commands).toEqual([TYPECHECK])
    expect(sendPrompt).toHaveBeenLastCalledWith(
      'builder',
      t('orchestrator.agent.fixTests', { output: 'TS2322' })
    )
    expect(task().tests).toEqual({ typecheck: true, tests: 'none', passed: false })
    expect(task().check?.failure).toEqual({ failed: 0, total: null, tests: [] })
  })

  it('keeps how many of the round failed and their names for the task to show', async () => {
    const output = await readFile('tests/fixtures/test-output/vitest-default-failing.txt', 'utf8')
    tests.run = { passed: false, code: 1, output }
    await built({ test: 'vitest run' })
    await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
    expect(task().check?.failure).toEqual({
      failed: 2,
      total: 9,
      tests: [
        'tests/board.test.ts > board > reads a number',
        'tests/merge.test.ts > merge > conflicts > stops on a conflict'
      ]
    })
  })

  describe('a red vitest round', () => {
    const FIRST = 'tests/board.test.ts > board > reads a number'
    const SECOND = 'tests/merge.test.ts > merge > conflicts > stops on a conflict'
    const FIRST_COMMAND = "npm run test -- tests/board.test.ts -t '^board reads a number$'"
    const SECOND_COMMAND =
      "npm run test -- tests/merge.test.ts -t '^merge conflicts stops on a conflict$'"
    const SEE_PASS = 'see each of them pass before you commit'

    function promptHas(...parts: string[]): void {
      for (const part of parts)
        expect(sendPrompt).toHaveBeenLastCalledWith('builder', expect.stringContaining(part))
    }

    async function failedRound(output?: string): Promise<void> {
      tests.run = {
        passed: false,
        code: 1,
        output:
          output ??
          (await readFile('tests/fixtures/test-output/vitest-default-failing.txt', 'utf8'))
      }
      await built({ test: 'vitest run' })
      await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
    }

    it('names each failing test with its error and the command to run it, and asks to see them pass', async () => {
      await failedRound()
      promptHas(
        FIRST,
        SECOND,
        'Expected: "b"',
        'Received: "a"',
        FIRST_COMMAND,
        SECOND_COMMAND,
        SEE_PASS
      )
    })

    it('adds the end of the output for a failing test whose details it does not hold', async () => {
      await failedRound(' FAIL  tests/a.test.ts > suite > one\nTests  1 failed (1)\n')
      promptHas(
        'tests/a.test.ts > suite > one',
        'The end of the test output:',
        'Tests  1 failed (1)'
      )
    })

    it('adds the end of the output when the round counts more failures than it names', async () => {
      const output = await readFile('tests/fixtures/test-output/vitest-default-failing.txt', 'utf8')
      await failedRound(output.replace(/2 failed(?=.*7)/, '3 failed'))
      promptHas(FIRST, SECOND, 'The end of the test output:')
    })

    it('names the last round’s failing tests when Try once more follows three failed rounds', async () => {
      await failedRound()
      await work.onTurnEnd(turn())
      await vi.waitFor(() => expect(task().check?.failedRounds).toBe(2))
      await work.onTurnEnd(turn())
      await vi.waitFor(() => expect(task().status).toBe('stuck'))
      await work.retry('p', task().id)
      promptHas(FIRST, SECOND_COMMAND, SEE_PASS)
    })
  })

  it('sends a failed related round back to the builder without running the whole suite', async () => {
    tests.run = { passed: false, code: 1, output: '1 failed' }
    await built({ test: 'vitest run' })
    await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
    expect(tests.commands).toEqual([RELATED])
  })

  it('runs the whole suite through the queue when the task changes what every test depends on', async () => {
    await built({ test: 'vitest run' }, 'vitest.config.ts')
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([SUITE])
    expect(task().tests).toEqual({
      typecheck: false,
      tests: 'all',
      reason: { kind: 'shared-file', file: 'vitest.config.ts' },
      passed: true
    })
  })

  describe("after its own tests, a fix goal's task", () => {
    const failed = '[development] › linear.spec.ts:12:3 › links a ticket'
    const E2E = ['npm', 'run', 'e2e', '--', 'linear\\.spec\\.ts']
    const scripts = { test: 'vitest run', e2e: 'npm run build && playwright test' }

    async function fixing(
      source: GoalSource,
      o: { scripts?: Record<string, string>; file?: string } = {}
    ): Promise<void> {
      const file = o.file ?? 'greet.ts'
      await commitPackage(repo, { scripts: o.scripts ?? scripts })
      await goal('Fix the tests', { source })
      await writeFile(join(worktree(), file), 'export const greet = 1\n')
      await runGit(env, worktree(), 'add', file)
      await runGit(env, worktree(), 'commit', '-m', 'Fix')
      work.onTurnEnd(turn())
    }

    it('runs the tests the red run failed and is ready once they pass', async () => {
      await fixing({ kind: 'full-run', failure: { step: 'e2e', script: 'e2e', tests: [failed] } })
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
      expect(tests.commands).toEqual([RELATED, E2E])
      expect(task().tests).toEqual({
        typecheck: false,
        tests: 'related',
        rerun: 'failed',
        passed: true
      })
    })

    it('goes back to its builder with the output when they still fail', async () => {
      tests.queue = [{ passed: true, code: 0, output: '' }]
      tests.run = { passed: false, code: 1, output: '1 failed' }
      await fixing({ kind: 'full-run', failure: { step: 'e2e', script: 'e2e', tests: [failed] } })
      await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
      expect(tests.commands).toEqual([RELATED, E2E])
      expect(sendPrompt).toHaveBeenLastCalledWith(
        'builder',
        t('orchestrator.agent.fixTests', { output: '1 failed' })
      )
      expect(task().tests).toMatchObject({ rerun: 'failed', passed: false })
    })

    it('runs them, after the build the e2e script leaves out, when the fix changes no source file', async () => {
      await fixing(
        { kind: 'full-run', failure: { step: 'e2e', script: 'e2e', tests: [failed] } },
        { scripts: { build: 'vite build', e2e: 'playwright test' }, file: 'notes.md' }
      )
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
      expect(tests.commands).toEqual([['npm', 'run', 'build'], E2E])
      expect(task().tests).toEqual({
        typecheck: false,
        tests: 'none',
        rerun: 'failed',
        passed: true
      })
    })

    it('judges a build before a steady e2e test by its exit code, and the test by its output', async () => {
      tests.queue = [{ passed: true, code: 0, output: 'built' }]
      tests.run = { passed: true, code: 0, output: '  5 passed (9s)' }
      await fixing(
        { kind: 'steady-test', test: failed },
        { scripts: { build: 'vite build', e2e: 'playwright test' }, file: 'notes.md' }
      )
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
      expect(tests.commands.map((command) => command.slice(0, 3))).toEqual([
        ['npm', 'run', 'build'],
        ['npm', 'run', 'e2e']
      ])
      expect(task().tests).toMatchObject({ rerun: 'steady', passed: true })
    })

    it('makes the task stuck when its steady test can no longer run on its own', async () => {
      await fixing({ kind: 'steady-test', test: failed }, { scripts: { test: 'vitest run' } })
      await vi.waitFor(() => expect(task().status).toBe('stuck'), GIT_STEP)
      expect(tests.commands).toEqual([])
      expect(notice).toHaveBeenCalledWith(
        'builder',
        t('orchestrator.testsNotRun', {
          message: t('orchestrator.steadyTestNotRunnable', { test: failed })
        })
      )
    })

    it('fails a steady run that exits cleanly without running the test', async () => {
      tests.run = { passed: true, code: 0, output: 'Tests  1 skipped' }
      await fixing({ kind: 'steady-test', test: 'tests/a.test.ts > suite > one' })
      await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
      expect(tests.commands).toHaveLength(2)
      expect(sendPrompt).toHaveBeenLastCalledWith(
        'builder',
        expect.stringContaining(
          t('orchestrator.ranNoTest', {
            command: 'npm run test -- tests/a.test.ts -t ^suite one$ --retry=0'
          })
        )
      )
    })

    it('is ready once its steady test passed 5 times in a row', async () => {
      tests.run = { passed: true, code: 0, output: 'Tests  1 passed (1)' }
      await fixing({ kind: 'steady-test', test: 'tests/a.test.ts > suite > one' })
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
      expect(tests.commands).toHaveLength(6)
      expect(task().tests).toMatchObject({ rerun: 'steady', passed: true })
    })
  })

  it('runs the whole suite on every task when the setting is All', async () => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { testsPerTask: 'all' }
    })
    await built({ test: 'vitest run' })
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([SUITE])
    expect(task().tests).toMatchObject({ tests: 'all', reason: { kind: 'setting' } })
  })

  it("runs the author's command with the changed files", async () => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { taskTestCommand: 'make check {files}' }
    })
    await built({ test: 'vitest run' })
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([['make', 'check', 'greet.ts']])
  })

  it('waits for room before a test round, says so on the card, and runs it at the first sample with room', async () => {
    const release = await built({ test: 'vitest run' }, 'greet.ts', true)
    await vi.waitFor(() => expect(task().check?.waitsForRoom).toBe('load'), GIT_STEP)
    expect(tests.commands).toEqual([])
    release()
    machine.busyCores = 0
    heavyWork.sampled({ load: 0, busyCores: 0, memoryUsedPct: 0 })
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([RELATED])
    expect(task().check?.waitsForRoom).toBeUndefined()
  })

  it('names what the machine lacks while a round waits, as it changes between samples', async () => {
    const release = await built({ test: 'vitest run' }, 'greet.ts', true)
    await vi.waitFor(() => expect(task().check?.waitsForRoom).toBe('load'), GIT_STEP)
    heavyWork.sampled({ load: 0, busyCores: 10, memoryUsedPct: 99 })
    expect(task().check?.waitsForRoom).toBe('memory')
    heavyWork.sampled({ load: 0, busyCores: 10, memoryUsedPct: 0 })
    expect(task().check?.waitsForRoom).toBe('load')
    release()
    machine.busyCores = 0
    heavyWork.sampled({ load: 0, busyCores: 0, memoryUsedPct: 0 })
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
  })

  it('waits for room like any test round before a runner that takes no workers', async () => {
    const release = await built({ test: 'mocha' }, 'vitest.config.ts', true)
    await vi.waitFor(() => expect(task().check?.waitsForRoom).toBe('load'), GIT_STEP)
    release()
    machine.busyCores = 0
    heavyWork.sampled({ load: 0, busyCores: 0, memoryUsedPct: 0 })
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([['npm', 'test']])
  })

  it('stops waiting for room when the task is put aside, and clears the card', async () => {
    const release = await built({ test: 'vitest run' }, 'greet.ts', true)
    await vi.waitFor(() => expect(task().check?.waitsForRoom).toBe('load'), GIT_STEP)
    await work.putAside('p', task().id)
    await vi.waitFor(() => expect(task().check?.waitsForRoom).toBeUndefined())
    release()
    machine.busyCores = 0
    heavyWork.sampled({ load: 0, busyCores: 0, memoryUsedPct: 0 })
    await work.dispose()
    expect(tests.commands).toEqual([])
    expect(task().status).toBe('put-aside')
  })

  it('clears the card when the app quits while a round waits for room', async () => {
    const release = await built({ test: 'vitest run' }, 'greet.ts', true)
    await vi.waitFor(() => expect(task().check?.waitsForRoom).toBe('load'), GIT_STEP)
    await work.dispose()
    release()
    expect(task()).toMatchObject({ step: 'checking', status: 'running' })
    expect(task().check?.waitsForRoom).toBeUndefined()
  })

  it('keeps its room from the typecheck through the related tests, waiting for room once', async () => {
    let finish = (): void => {}
    setWork(
      newWork({
        runTests: (command) => {
          tests.commands.push(command)
          return new Promise((resolve) => {
            finish = () => resolve({ passed: true, code: 0, output: '' })
          })
        }
      })
    )
    await built({ test: 'vitest run', typecheck: 'tsc' })
    await vi.waitFor(() => expect(tests.commands).toEqual([TYPECHECK]))
    machine.busyCores = 10
    finish()
    await vi.waitFor(() => expect(tests.commands).toEqual([TYPECHECK, RELATED]))
    expect(task().check?.waitsForRoom).toBeUndefined()
    finish()
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
  })

  it('leaves the task as it is when it stops being the one running during the typecheck', async () => {
    let finish = (): void => {}
    setWork(
      newWork({
        runTests: (command) => {
          tests.commands.push(command)
          return new Promise((resolve) => {
            finish = () => resolve({ passed: true, code: 0, output: '' })
          })
        }
      })
    )
    await built({ test: 'vitest run', typecheck: 'tsc' })
    await vi.waitFor(() => expect(tests.commands).toEqual([TYPECHECK]))
    orchestrators.dispatch('p', {
      type: 'task-stuck',
      kind: 'other',
      taskId: task().id,
      at: new Date().toISOString()
    })
    finish()
    await work.dispose()
    await orchestrators.flush()
    expect(tests.commands).toEqual([TYPECHECK])
    expect(task()).toMatchObject({ step: 'checking', status: 'stuck' })
    expect(orchestrators.get('p').log.map(({ type }) => type)).not.toContain('task-tests-ran')
  })

  it('is ready as tested when the change names no test and the batch run covers the rest', async () => {
    await built({ test: 'vitest run' }, 'notes.md')
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([])
    expect(task().untested).toBeUndefined()
  })

  it('runs the Go packages the task changed', async () => {
    await writeFile(join(repo, 'go.mod'), 'module x\n')
    await mkdir(join(repo, 'pkg'))
    await writeFile(join(repo, 'pkg', 'a.go'), 'package pkg\n')
    await runGit(env, repo, 'add', '.')
    await runGit(env, repo, 'commit', '-m', 'Go module')
    await goal()
    await writeFile(join(worktree(), 'pkg', 'a.go'), 'package pkg // changed\n')
    await runGit(env, worktree(), 'add', '.')
    await runGit(env, worktree(), 'commit', '-m', 'Change a')
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([['go', 'test', './pkg']])
  })

  it('follows the same rules in the round after a failed one', async () => {
    tests.run = { passed: false, code: 1, output: '1 failed' }
    await built({ test: 'vitest run' })
    await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
    tests.run = { passed: true, code: 0, output: '' }
    tests.commands.length = 0
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([RELATED])
  })
})

describe('fix rounds', () => {
  const failing = { passed: false, code: 1, output: '1 failed' }
  async function tested(): Promise<void> {
    await goal()
    await commitPackage(worktree(), { scripts: { test: 'vitest' } })
  }
  async function roundEnds(phase: 'fixing' | 'stuck'): Promise<void> {
    await work.onTurnEnd(turn())
    if (phase === 'stuck') await vi.waitFor(() => expect(task().status).toBe('stuck'))
    else await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
  }

  it('sends a failed round back to the builder, and the task is ready once round 2 passes', async () => {
    tests.run = failing
    await tested()
    await roundEnds('fixing')
    expect(task()).toMatchObject({ step: 'checking', status: 'running' })
    expect(task().check?.failedRounds).toBe(1)
    expect(sendPrompt).toHaveBeenLastCalledWith(
      'builder',
      t('orchestrator.agent.fixTests', { output: '1 failed' })
    )
    tests.run = { passed: true, code: 0, output: '' }
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(task().untested).toBeUndefined()
    expect(tests.commands).toHaveLength(2)
  })

  it('makes the task stuck after three failed rounds, and Try once more gives it a fourth', async () => {
    tests.run = failing
    await tested()
    await roundEnds('fixing')
    await roundEnds('fixing')
    await roundEnds('stuck')
    expect(task()).toMatchObject({
      step: 'checking',
      check: { failedRounds: 3 },
      stop: { kind: 'tests-failed' }
    })
    expect(notice).toHaveBeenCalledWith(
      'builder',
      t('orchestrator.roundsFailed', { count: 3, output: '1 failed' })
    )

    await work.retry('p', task().id)
    expect(task()).toMatchObject({ status: 'running', check: { phase: 'fixing', extraRounds: 1 } })
    expect(task().stop).toBeUndefined()
    expect(sendPrompt).toHaveBeenLastCalledWith('builder', t('orchestrator.agent.tryAgain'))
    await roundEnds('stuck')
    expect(task().check?.failedRounds).toBe(4)
    await expect(work.retry('p', 'missing')).rejects.toThrow()
  })

  it('refuses Try once more for a task that is not stuck', async () => {
    await goal()
    await expect(work.retry('p', task().id)).rejects.toThrow(
      t('orchestrator.agent.refused.retry', { title: 'Add hello', state: 'building' })
    )
  })
})

describe('the skill flow for checking tasks', () => {
  const checkTasks = (): void => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { taskChecks: 'Build flow' }
    })
  }
  const checkerEnds = (): Promise<void> => work.onTurnEnd(turn({ sessionId: 'checker-alpha' }))

  it('gives the builder the flow it names, its checks run in fresh sessions', async () => {
    checkTasks()
    await goal()
    expect(created[0].options).toMatchObject({ skillFlowId: 'flow', freshChecks: {} })
  })

  it('gives the builder no skill flow when it names none', async () => {
    await goal()
    expect(created[0].options).toMatchObject({ skillFlowId: null })
    expect(created[0].options.freshChecks).toBeUndefined()
  })

  it('makes the task stuck when the flow it names is gone', async () => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { taskChecks: 'Gone' }
    })
    await goal()
    expect(task()).toMatchObject({ step: 'planning', status: 'stuck' })
    expect(reported).toEqual([
      t('orchestrator.startFailed', {
        title: 'Add hello',
        message: t('orchestrator.checksFlowGone', { name: 'Gone' })
      })
    ])
  })

  it('makes the task stuck when the flow it names is a plan preset', async () => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { taskChecks: 'Plan review' }
    })
    await goal()
    expect(task()).toMatchObject({ step: 'planning', status: 'stuck' })
    expect(reported).toEqual([
      t('orchestrator.startFailed', {
        title: 'Add hello',
        message: t('orchestrator.checksFlowWrongKind', { name: 'Plan review' })
      })
    ])
  })

  it('runs the checks after building and the tests once they are done', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha', 'beta'], fresh: {} }
    await commitPackage(worktree(), { scripts: { test: 'x' } })
    await work.onTurnEnd(turn())
    expect(built).toHaveBeenCalledWith(
      'builder',
      { title: 'Add hello', changesOnlyTests: expect.any(Function) },
      undefined
    )
    expect(task()).toMatchObject({ step: 'checking', check: { phase: 'checks' } })

    await checkerEnds()
    expect(task().check?.phase).toBe('checks')
    expect(tests.commands).toEqual([])

    const [item] = builder().work?.items ?? []
    item.state = 'done'
    round.mockResolvedValue({ commit: 'round-commit', remarks: [], canRecheck: true })
    await checkerEnds()
    expect(task().check?.covered).toBe('round-commit')
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([['npm', 'test']])
  })

  it('runs exactly one round when the builder already checked its item at head', async () => {
    checkTasks()
    await goal()
    const flow = { name: 'Build flow', skills: ['alpha', 'beta'], fresh: {} }
    builder().skillFlow = flow
    await commitPackage(worktree(), { scripts: { test: 'x' } })
    const store: Pick<StateStore, 'read' | 'update'> = {
      read: (read) => read(state),
      update: (update) => {
        update(state)
        return state
      }
    }
    const head = (await runGit(env, worktree(), 'rev-parse', 'HEAD')).trim()
    const start = vi.fn(async () => {})
    const checks = new TaskChecks({
      store,
      checks: new ChecksFiles(join(worktree(), 'checks')),
      stats: new SkillStats(join(worktree(), 'checks')),
      checkers: { start },
      head: async () => head
    })
    setWork(newWork({ checks }))
    builder().work = startWork(undefined, 'builder', flow, { title: 'Builder work' }).work
    await checks.built('builder', { title: 'Builder work' })
    let item = builder().work?.items[0]
    if (!item) throw new Error('Missing builder item')
    let reports = emptyChecks()
    for (const step of flow.skills) {
      const changed = reportCheck(item, reports, { step, fresh: true, findings: [] }, [])
      item = changed.item
      reports = changed.checks
    }
    item.checkedAt = head
    builder().work = { chain: 'builder', items: [item], unchecked: [] }

    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(builder().work?.items).toEqual([item])
    expect(start).toHaveBeenCalledExactlyOnceWith('builder', 'W1')
    expect(orchestrators.get('p').log).toContainEqual(
      expect.objectContaining({ type: 'task-checks-covered', commit: head })
    )
    expect(tests.commands).toEqual([['npm', 'test']])
  })

  it('runs only the tests after the builder fixed failed tests, closing the work it opened for the fix', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await commitPackage(worktree(), { scripts: { test: 'x' } })
    tests.run = { passed: false, code: 1, output: '1 failed' }
    await work.onTurnEnd(turn())
    const items = builder().work?.items ?? []
    items[0].state = 'done'
    await checkerEnds()
    await vi.waitFor(() =>
      expect(task().check).toMatchObject({ phase: 'fixing', fixingTests: true })
    )

    items.push({ ...items[0], id: 'W2', title: 'Fix the tests', state: 'building' })
    built.mockClear()
    tests.run = { passed: true, code: 0, output: '' }
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'))
    expect(built).not.toHaveBeenCalled()
    expect(testsFixed).toHaveBeenCalledWith('builder')
    expect(tests.commands).toEqual([
      ['npm', 'test'],
      ['npm', 'test']
    ])
  })

  describe('a task that changes only tests', () => {
    const steps = (): string[] =>
      builder()
        .work?.items.at(-1)
        ?.steps.map(({ skill }) => skill) ?? []

    async function change(file: string, commit = true): Promise<void> {
      await mkdir(join(worktree(), file, '..'), { recursive: true })
      await writeFile(join(worktree(), file), 'export const greet = 2\n')
      if (!commit) return
      await runGit(env, worktree(), 'add', file)
      await runGit(env, worktree(), 'commit', '-m', `Change ${file}`)
    }

    async function builds(changes: () => Promise<void>): Promise<void> {
      checkTasks()
      await commitPackage(repo, { scripts: { test: 'x' } })
      await goal()
      builder().skillFlow = { name: 'Build flow', skills: ['alpha', 'beta'], fresh: {} }
      await changes()
      await work.onTurnEnd(turn())
    }

    it('gets the tests-only check in place of the skill checks', async () => {
      await builds(async () => {
        await change('tests/greet.test.ts')
        await change('pkg/greet_test.go', false)
      })
      expect(built).toHaveBeenCalledWith(
        'builder',
        { title: 'Add hello', changesOnlyTests: expect.any(Function) },
        undefined
      )
      expect(steps()).toEqual([TESTS_ONLY_STEP])
    })

    it.each([
      ['a committed', (): Promise<void> => change('src/greet.ts')],
      ['an uncommitted', (): Promise<void> => change('package.json', false)],
      ['an untracked', (): Promise<void> => change('src/greet.ts', false)]
    ])('gets the skill checks when it also has %s code change', async (_, code) => {
      await builds(async () => {
        await change('tests/greet.test.ts')
        await code()
      })
      expect(built).toHaveBeenCalledWith(
        'builder',
        { title: 'Add hello', changesOnlyTests: expect.any(Function) },
        undefined
      )
      expect(steps()).toEqual(['alpha', 'beta'])
    })

    it('reports a git failure and starts no checks', async () => {
      await builds(async () => {
        await change('tests/greet.test.ts')
        byId(state.tasks, 'moly-task', 'task').baseRef = 'refs/heads/gone'
      })
      expect(reported).toEqual([expect.stringContaining('gone')])
      expect(builder().work).toBeUndefined()
    })

    it('gets the skill checks in a full round after fixes that changed code', async () => {
      orchestrators.dispatch('p', {
        type: 'settings-changed',
        at: new Date().toISOString(),
        settings: { recheckAfterFixes: 'full' }
      })
      await builds(() => change('tests/greet.test.ts'))
      expect(steps()).toEqual([TESTS_ONLY_STEP])
      await change('src/greet.ts')
      round.mockResolvedValue({
        commit: 'c1',
        remarks: [{ id: 'F1', where: 'a.ts', finding: 'Wrong', severity: 'major' }],
        canRecheck: true
      })
      const [item] = builder().work?.items ?? []
      item.state = 'done'
      await work.onTurnEnd(turn({ sessionId: `checker-${TESTS_ONLY_STEP}` }))
      expect(built).toHaveBeenLastCalledWith(
        'builder',
        { title: 'Add hello', changesOnlyTests: expect.any(Function) },
        'full'
      )
      expect(steps()).toEqual(['alpha', 'beta'])
    })
  })

  describe('the round after fixes', () => {
    const fixed = { id: 'F1', where: 'a.ts', finding: 'Wrong', severity: 'major' as const }

    async function checksDone(setting: 'changes' | 'full' | 'off'): Promise<void> {
      checkTasks()
      orchestrators.dispatch('p', {
        type: 'settings-changed',
        at: new Date().toISOString(),
        settings: { recheckAfterFixes: setting }
      })
      await goal()
      builder().skillFlow = { name: 'Build flow', skills: ['alpha', 'beta'], fresh: {} }
      await commitPackage(worktree(), { scripts: { test: 'x' } })
      await work.onTurnEnd(turn())
      built.mockClear()
      round.mockResolvedValue({ commit: 'c1', remarks: [fixed], canRecheck: true })
      const [item] = builder().work?.items ?? []
      item.state = 'done'
      await checkerEnds()
    }

    it('re-checks the fixes over the changes since the covered commit', async () => {
      await checksDone('changes')
      expect(built).toHaveBeenCalledWith(
        'builder',
        { title: 'Add hello', changesOnlyTests: expect.any(Function) },
        {
          commit: 'c1',
          remarks: [fixed]
        }
      )
      expect(task().check).toMatchObject({ phase: 'checks', covered: 'c1', rechecked: true })
      expect(tests.commands).toEqual([])
    })

    it('runs every check again on Full', async () => {
      await checksDone('full')
      expect(built).toHaveBeenCalledWith(
        'builder',
        { title: 'Add hello', changesOnlyTests: expect.any(Function) },
        'full'
      )
      expect(tests.commands).toEqual([])
    })

    it('runs the tests straight after the fixes on Off', async () => {
      await checksDone('off')
      expect(built).not.toHaveBeenCalled()
      await vi.waitFor(() => expect(tests.commands).toEqual([['npm', 'test']]))
    })

    it('does not chain: after the re-check the tests run', async () => {
      await checksDone('changes')
      const [item] = builder().work?.items ?? []
      item.state = 'done'
      built.mockClear()
      await checkerEnds()
      expect(built).not.toHaveBeenCalled()
      await vi.waitFor(() => expect(tests.commands).toEqual([['npm', 'test']]))
    })
  })

  it('put aside while its checks run cancels the builder and the running checkers', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha', 'beta'], fresh: {} }
    await work.onTurnEnd(turn())
    byId(state.sessions, 'checker-alpha', 'session').status = 'running'
    byId(state.sessions, 'checker-beta', 'session').status = 'idle'

    await work.putAside('p', task().id)
    expect(cancel.mock.calls.map((call: unknown[]) => call[0]).sort()).toEqual([
      'builder',
      'checker-alpha'
    ])
    expect(task()).toMatchObject({
      step: 'checking',
      status: 'put-aside',
      check: { phase: 'checks' }
    })
  })

  it('makes the task stuck when its checks got stuck', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await work.onTurnEnd(turn())
    const [item] = builder().work?.items ?? []
    item.state = 'stuck'
    item.stuckReason = 'the alpha check could not run: no such skill'
    item.stuckKind = 'check-could-not-run'
    await checkerEnds()
    expect(task()).toMatchObject({
      step: 'checking',
      status: 'stuck',
      stuckReason: 'the alpha check could not run: no such skill',
      stop: { kind: 'check-could-not-run' }
    })
    expect(notice).toHaveBeenCalledWith('builder', t('orchestrator.checksStuck'))
  })

  it('makes the task stuck when the builder ran out of reminders after its turn ended', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await work.onTurnEnd(turn())
    expect(task().status).toBe('running')
    const [item] = builder().work?.items ?? []
    item.state = 'stuck'
    await work.itemChanged('builder')
    expect(task()).toMatchObject({ step: 'checking', status: 'stuck', stop: { kind: 'other' } })
    expect(notice).toHaveBeenCalledWith('builder', t('orchestrator.checksStuck'))
  })

  it('makes the task stuck when one of two items is answered and the other ran out of reminders', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await work.onTurnEnd(turn())
    const items = builder().work?.items ?? []
    items.push({ ...items[0], id: 'W2', title: 'Second' })
    items[0].state = 'done'
    items[1].state = 'stuck'
    await work.itemChanged('builder')
    expect(task()).toMatchObject({ step: 'checking', status: 'stuck' })
  })

  it('leaves the task alone when the session with a stuck item is not its builder or the task is not running', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await work.onTurnEnd(turn())
    const [item] = builder().work?.items ?? []
    item.state = 'stuck'
    await work.itemChanged('checker-alpha')
    expect(task().status).toBe('running')
    orchestrators.dispatch('p', {
      type: 'task-stuck',
      kind: 'other',
      taskId: task().id,
      at: new Date().toISOString()
    })
    notice.mockClear()
    await work.itemChanged('builder')
    expect(notice).not.toHaveBeenCalled()
  })

  it('keeps a restart from resetting an item that ran out of reminders', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await builderCommits()
    await work.onTurnEnd(turn())
    const [item] = builder().work?.items ?? []
    item.state = 'stuck'
    built.mockClear()
    byId(state.sessions, 'checker-alpha', 'session').status = 'idle'
    await work.reconcile('p')
    expect(built).not.toHaveBeenCalled()
    expect(task()).toMatchObject({ step: 'checking', status: 'stuck' })
  })

  it('makes the task stuck when a checker gave up on its check', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await work.onTurnEnd(turn())
    await checkerEnds()
    expect(task()).toMatchObject({ status: 'running', check: { phase: 'checks' } })

    const role = state.sessions.find(({ id }) => id === 'checker-alpha')?.checker
    if (role) role.reminders = MAX_NUDGES + 1
    await checkerEnds()
    expect(task()).toMatchObject({
      step: 'checking',
      status: 'stuck',
      stop: { kind: 'check-could-not-run' }
    })
    expect(notice).toHaveBeenCalledWith('builder', t('orchestrator.checksStuck'))
  })

  it('leaves the builder alone when Try once more finds the checks done and runs the tests', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await commitPackage(worktree(), { scripts: { test: 'x' } })
    await work.onTurnEnd(turn())
    const [item] = builder().work?.items ?? []
    item.state = 'done'
    await work.onTurnEnd(turn({ error: new Error('crash'), stopReason: null }))
    expect(task()).toMatchObject({ status: 'stuck', check: { phase: 'checks' } })
    sendPrompt.mockClear()

    await work.retry('p', task().id)
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(sendPrompt).not.toHaveBeenCalled()
  })

  it.each([
    ['resume', 'error'],
    ['restart', 'error'],
    ['resume', 'idle'],
    ['restart', 'idle'],
    ['failure', 'error']
  ] as const)(
    'replaces three abandoned checkers on %s with status %s and finishes the checks',
    async (recovery, status) => {
      checkTasks()
      await goal()
      builder().skillFlow = { name: 'Build flow', skills: ['alpha', 'beta', 'gamma'], fresh: {} }
      await builderCommits()
      await work.onTurnEnd(turn())
      const old = state.sessions.filter((session) => session.checker)
      expect(old).toHaveLength(3)
      for (const checker of old) {
        checker.status = status
        expect(checker.hasRunTurn).toBe(false)
      }
      if (recovery === 'resume') await work.putAside('p', task().id)

      const store: Pick<StateStore, 'read' | 'update'> = {
        read: (read) => read(state),
        update: (update) => {
          update(state)
          return state
        }
      }
      const removed: string[] = []
      let finishRemoval: (() => void) | undefined
      const fresh: string[] = []
      const checkers = new CheckSessions({
        store,
        sessions: {
          ...deps().sessions,
          enqueue: vi.fn(async () => ({ queued: true as const })),
          removeAfterTurn: async (id) => {
            byId(state.sessions, id, 'session').removing = true
            await new Promise<void>((resolve) => {
              finishRemoval = resolve
            })
            removed.push(id)
            state.sessions = state.sessions.filter((session) => session.id !== id)
          },
          removeSession: async (id) => {
            removed.push(id)
            state.sessions = state.sessions.filter((session) => session.id !== id)
          },
          createSession: async (taskId, agent, options) => {
            const session = sessionOf(`fresh-${fresh.length}`, {
              status: 'running',
              taskId,
              agent,
              checker: options?.checker
            })
            fresh.push(session.id)
            state.sessions.push(session)
            return { session }
          }
        },
        startOptions: () => ({}),
        continuing: () => false,
        fixingTests: () => false,
        whoReviews: () => null,
        startableAgents: () => ['claude'],
        agentsSeeing: async (_projectId, skills) =>
          new Map(skills.map((skill) => [skill, ['claude']]))
      })
      const checks = new TaskChecks({
        store,
        head: async () => null,
        checkers,
        checks: new ChecksFiles(join(worktree(), 'checks')),
        stats: new SkillStats(join(worktree(), 'checks'))
      })
      setWork(newWork({ checks }))
      if (recovery === 'resume') await work.resume('p', task().id)
      else if (recovery === 'restart') await work.reconcile('p')
      else {
        const ended = turn({ sessionId: old[0].id, error: new Error('Failed'), stopReason: null })
        await checkers.turnEnded(ended)
        await work.onTurnEnd(ended)
        expect(task()).toMatchObject({ status: 'running', check: { phase: 'checks' } })
        finishRemoval?.()
        await vi.waitFor(() =>
          expect(state.sessions.some(({ id }) => id === old[0].id)).toBe(false)
        )
      }
      expect(removed.sort()).toEqual(old.map(({ id }) => id).sort())
      expect(fresh).toHaveLength(3)
      expect(
        state.sessions.filter((session) => session.checker).map((session) => session.checker?.step)
      ).toEqual(['alpha', 'beta', 'gamma'])
      let reports = emptyChecks()
      for (const id of fresh) {
        const checker = byId(state.sessions, id, 'session')
        const role = checker.checker
        const item = builder().work?.items[0]
        if (!role || !item) throw new Error('Missing check')
        const changed = reportCheck(
          item,
          reports,
          { step: role.step, fresh: true, findings: [] },
          []
        )
        reports = changed.checks
        store.update((draft) => {
          const work = draft.sessions.find((session) => session.id === 'builder')?.work
          if (work) work.items[0] = changed.item
        })
        await checkers.reported(id, 'builder', changed)
        await work.onTurnEnd(turn({ sessionId: id }))
      }
      expect(builder().work?.items[0].state).toBe('done')
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    }
  )

  it('starts the checks again after a restart found nothing at work on them', async () => {
    checkTasks()
    await goal()
    builder().skillFlow = { name: 'Build flow', skills: ['alpha'], fresh: {} }
    await builderCommits()
    await work.onTurnEnd(turn())
    built.mockClear()
    byId(state.sessions, 'checker-alpha', 'session').status = 'idle'
    await work.reconcile('p')
    expect(orchestrators.get('p').log.map(({ type }) => type)).toContain(
      'task-found-checks-stopped'
    )
    expect(built).toHaveBeenCalledWith(
      'builder',
      { title: 'Add hello', changesOnlyTests: expect.any(Function) },
      undefined
    )
  })
})

describe('a retest after a task it depends on merged', () => {
  // A ready task b that depends on the building task a, each in a worktree of its own.
  async function dependentReady(bFile: string): Promise<string> {
    await goal()
    const a = task()
    await work.addGoal('p', { text: 'Add bye' })
    orchestrators.dispatch('p', {
      type: 'tasks-planned',
      at: new Date().toISOString(),
      goalId: goals()[1].id,
      tasks: [{ id: 'b', title: 'Add bye', dependsOn: [a.id], ...TASK_PLAN }]
    })
    const { task: molyTask } = await deps().sessions.createTask(
      { projectId: 'p', title: 'Add bye', agent: 'claude', orchestrated: true },
      {}
    )
    await writeFile(join(molyTask.worktreePath, bFile), 'bye\n')
    await runGit(env, molyTask.worktreePath, 'add', bFile)
    await runGit(env, molyTask.worktreePath, 'commit', '-m', 'Add bye')
    for (const event of [
      { type: 'task-started' as const, taskId: 'b', molyTaskId: molyTask.id },
      {
        type: 'task-step-reached' as const,
        taskId: 'b',
        step: 'ready' as const,
        untested: true as const
      }
    ])
      orchestrators.dispatch('p', { ...event, at: new Date().toISOString() })
    return molyTask.worktreePath
  }
  const b = (): OrchestratorTask => orchestrators.get('p').tasks[1]

  it('takes main into a ready dependent and runs its tests again before it is ready', async () => {
    const bWorktree = await dependentReady('bye.txt')
    await commitPackage(bWorktree, { scripts: { test: 'x' } })
    await builderCommits()
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    tests.commands = []

    await work.accept('p', task().id)
    await vi.waitFor(() => expect(tests.commands).toEqual([['npm', 'test']]))
    await vi.waitFor(() => expect(b()).toMatchObject({ step: 'ready', status: 'idle' }))
    expect(b().untested).toBeUndefined()
    expect(existsSync(join(bWorktree, 'hello.txt'))).toBe(true)
    expect(orchestrators.get('p').log).toContainEqual(
      expect.objectContaining({ type: 'task-updated-from-main', taskId: 'b', conflict: false })
    )
  })

  it('sends a dependent that conflicts with main to its builder to merge it in', async () => {
    const bWorktree = await dependentReady('hello.txt')
    await builderCommits()
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)

    await work.accept('p', task().id)
    expect(b()).toMatchObject({
      step: 'checking',
      status: 'running',
      check: {
        phase: 'fixing',
        resolving: { target: 'main', commit: await runGit(env, repo, 'rev-parse', 'main') }
      }
    })
    expect(sendPrompt).toHaveBeenLastCalledWith(
      'builder-2',
      t('orchestrator.agent.mergeMain', {
        target: 'main',
        files: 'hello.txt',
        commits: await runGit(env, repo, 'log', '-1', '--format=%h %s', 'main^2')
      })
    )
    expect(await runGit(env, bWorktree, 'status', '--porcelain')).toBe('')
  })
})

it('makes the task stuck and says why when the tests cannot run', async () => {
  tests.run = new Error('spawn npm ENOENT')
  await goal()
  await commitPackage(worktree(), { scripts: { test: 'vitest' } })
  work.onTurnEnd(turn())
  await vi.waitFor(() =>
    expect(task()).toMatchObject({ status: 'stuck', stop: { kind: 'check-could-not-run' } })
  )
  expect(notice).toHaveBeenCalledWith(
    'builder',
    t('orchestrator.testsNotRun', { message: 'spawn npm ENOENT' })
  )
})

it('records tests that could not run on a full disk as a stop for want of room', async () => {
  tests.run = Object.assign(new Error('no space left on device'), { code: 'ENOSPC' })
  await goal()
  await commitPackage(worktree(), { scripts: { test: 'vitest' } })
  work.onTurnEnd(turn())
  await vi.waitFor(() =>
    expect(task()).toMatchObject({ status: 'stuck', stop: { kind: 'no-room' } })
  )
})

it('leaves the task checking when the app quits during its tests, and runs them again after the restart', async () => {
  let started = (): void => {}
  const running = new Promise<void>((resolve) => (started = resolve))
  setWork(
    newWork({
      runTests: (_command, { signal }) => {
        started()
        return new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        )
      }
    })
  )
  await goal()
  await commitPackage(worktree(), { scripts: { test: 'vitest' } })
  work.onTurnEnd(turn())
  await running
  await work.dispose()
  expect(task()).toMatchObject({ step: 'checking', status: 'running' })
  expect(notice).not.toHaveBeenCalled()

  setWork(newWork())
  await work.reconcileAll(['p'])
  await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
  expect(tests.commands).toEqual([SUITE])
  expect(orchestrators.get('p').log.map(({ type }) => type)).toContain('task-found-tests-stopped')
})

it('put aside stops a running test round at once, frees its slot and leaves the task put aside when the run ends', async () => {
  let started = (): void => {}
  let aborted = false
  const running = new Promise<void>((resolve) => (started = resolve))
  setWork(
    newWork({
      runTests: (_command, { signal }) => {
        started()
        return new Promise((_resolve, reject) =>
          signal.addEventListener(
            'abort',
            () => {
              aborted = true
              reject(signal.reason)
            },
            { once: true }
          )
        )
      }
    })
  )
  await goal()
  await commitPackage(worktree(), { scripts: { test: 'vitest' } })
  work.onTurnEnd(turn())
  await running
  expect(task()).toMatchObject({ step: 'checking', status: 'running', check: { phase: 'tests' } })

  await work.putAside('p', task().id)
  await vi.waitFor(() => expect(aborted).toBe(true))
  await work.dispose()
  expect(task()).toMatchObject({ step: 'checking', status: 'put-aside', check: { phase: 'tests' } })
  expect(notice).not.toHaveBeenCalled()
  expect(orchestrators.get('p').log.map(({ type }) => type)).not.toContain('task-stuck')
})

describe('the full test run', () => {
  const fullRun = (): OrchestratorState['fullRun'] => orchestrators.get('p').fullRun
  const fixGoals = (): OrchestratorGoal[] =>
    goals().filter(({ source }) => source.kind === 'full-run')
  // The next run goes on until the test ends it, or is stopped.
  const held = (): ((result: FullRunResult) => void) => {
    let finish: (result: FullRunResult) => void = () => {}
    fullRuns.next = (signal) =>
      new Promise((resolve, reject) => {
        finish = resolve
        signal.addEventListener('abort', () => reject(signal.reason))
      })
    return (result) => finish(result)
  }

  it('runs once on the tip of main when the work stops, and records a green run', async () => {
    await readyTask()
    expect(fullRuns.commits).toEqual([])
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fullRun().last?.result).toBe('green'), GIT_STEP)
    const main = await runGit(env, repo, 'rev-parse', 'main')
    expect(fullRuns.commits).toEqual([main])
    expect(fullRun().last?.commit).toBe(main)
  })

  it('waits for room while the Mac is busy, and starts at the first sample with room', async () => {
    await readyTask()
    machine.busyCores = 10
    await work.accept('p', task().id)
    expect(fullRuns.commits).toEqual([])
    machine.busyCores = 0
    heavyWork.sampled({ load: 0, busyCores: 0, memoryUsedPct: 0 })
    await vi.waitFor(() => expect(fullRun().last?.result).toBe('green'), GIT_STEP)
    expect(fullRuns.commits).toHaveLength(1)
  })

  it('starts one run when triggers come together, and takes Run again only once it ends', async () => {
    const finish = held()
    await readyTask()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fullRuns.commits).toHaveLength(1), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    await Promise.all([work.checkSources(['p']), work.checkSources(['p'])])
    expect(fullRuns.commits).toHaveLength(1)
    await expect(work.runAllTests('p')).rejects.toThrow(t('errors.orchestrator.fullRunGoing'))

    finish({ kind: 'passed' })
    await vi.waitFor(() => expect(fullRun().running).toBeNull(), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    fullRuns.next = async () => ({ kind: 'passed' })
    await work.runAllTests('p')
    expect(fullRuns.commits).toHaveLength(2)
  })

  it('takes a run whose failures pass on the second try as green, with one steady-test task per test', async () => {
    const test = 'tests/a.test.ts > adds'
    fullRuns.next = async () => ({ kind: 'passed', flaky: [test] })
    const steadyGoals = (): OrchestratorGoal[] =>
      goals().filter(({ source }) => source.kind === 'steady-test')
    await readyTask()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fullRun().last?.flaky).toEqual([test]), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    expect(fullRun().last?.result).toBe('green')
    expect(fixGoals()).toEqual([])
    expect(steadyGoals()).toMatchObject([
      {
        source: { kind: 'steady-test', test },
        urgent: false,
        text: t('orchestrator.fullRun.steadyGoal', { test })
      }
    ])

    await work.runAllTests('p')
    await vi.waitFor(() => expect(fullRuns.commits).toHaveLength(2), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    await vi.waitFor(() => expect(fullRun().running).toBeNull(), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    expect(steadyGoals()).toHaveLength(1)
  })

  it('opens one urgent fix task naming the failed tests and the tasks since the last green run', async () => {
    fullRuns.next = async () => ({
      kind: 'failed',
      step: 'test',
      script: 'test',
      output: ' FAIL  tests/a.test.ts > adds\nAssertionError: expected 1 to be 2\n'
    })
    await readyTask()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fixGoals()).toHaveLength(1), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    expect(fullRun().last).toMatchObject({ result: 'red', failed: ['tests/a.test.ts > adds'] })
    expect(fixGoals()[0]).toMatchObject({
      urgent: true,
      text: t('orchestrator.fullRun.fixGoal', {
        failed: '- tests/a.test.ts > adds\n    AssertionError: expected 1 to be 2',
        tasks: '- Add hello'
      })
    })
    const source = {
      kind: 'full-run',
      failure: { step: 'test', script: 'test', tests: ['tests/a.test.ts > adds'] }
    }
    expect(fixGoals()[0].source).toEqual(source)

    fullRuns.next = async () => ({ kind: 'failed', step: 'build', script: 'build', output: '' })
    await work.runAllTests('p')
    await vi.waitFor(() => expect(fullRuns.commits).toHaveLength(2), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    await vi.waitFor(() => expect(fullRun().running).toBeNull(), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    expect(fixGoals()).toHaveLength(1)
    expect(fixGoals()[0].source).toEqual(source)
  })

  it('records a project with nothing to run as such, with no pass and no fix task', async () => {
    fullRuns.next = async () => ({ kind: 'nothing-to-run' })
    await readyTask()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fullRun().last?.result).toBe('nothing-to-run'), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    expect(fullRun().mergedSinceGreen).toEqual([])
    expect(fixGoals()).toEqual([])
    await work.checkSources(['p'])
    expect(fullRuns.commits).toHaveLength(1)
  })

  it('takes a run that could not run as red, with a fix task so sends are not held for good', async () => {
    fullRuns.next = async () => {
      throw new Error('no copy')
    }
    await readyTask()
    await work.accept('p', task().id)
    const message = t('orchestrator.fullRun.notRun', { message: 'no copy' })
    await vi.waitFor(() =>
      expect(fullRun().last).toMatchObject({ failed: [message], notRun: true })
    )
    expect(reported).toContain(message)
    await vi.waitFor(() => expect(fixGoals()).toHaveLength(1), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
  })

  it('marks a run going at quit as stopped, and runs again after the restart', async () => {
    held()
    await readyTask()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fullRuns.commits).toHaveLength(1), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
    await work.dispose()
    expect(fullRun().running).not.toBeNull()

    fullRuns.next = async () => ({ kind: 'passed' })
    setWork(newWork())
    await work.reconcileAll(['p'])
    expect(orchestrators.get('p').log.map(({ type }) => type)).toContain('full-run-stopped')
    await vi.waitFor(() => expect(fullRun().last?.result).toBe('green'), GIT_STEP)
    expect(fullRuns.commits).toHaveLength(2)
  })

  it('shows a run on the board while it goes and drops it as it stops, keeping no step of it', async () => {
    // A stopped run still removes its copy before it ends.
    const removed = Promise.withResolvers<void>()
    fullRuns.next = (signal, watch) =>
      new Promise((_, reject) => {
        watch.planned(['setup', 'test'])
        watch.started()
        signal.addEventListener(
          'abort',
          () => void removed.promise.then(() => reject(signal.reason))
        )
      })
    await readyTask()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(work.testProgress().fullRuns.p).toBeDefined(), GIT_STEP)
    expect(work.testProgress().fullRuns.p.stages[0]).toMatchObject({
      name: 'setup',
      status: 'running'
    })
    const stopped = work.stopFullRun('p')
    expect(work.testProgress().fullRuns).toEqual({})
    removed.resolve()
    await stopped
    expect(orchestrators.get('p').testHistory).toEqual([])
  })

  it('keeps what each stage of a finished run counted, and leaves out the stages it never began', async () => {
    fullRuns.next = async (_, watch) => {
      watch.planned(['setup', 'test', 'e2e'])
      watch.started()
      watch.ended({ passed: true, code: 0 })
      watch.started()
      for (const line of [' RUN  v4.0.0 /p', ' Tests  1 failed | 4 passed (5)']) watch.line(line)
      watch.ended({ passed: false, code: 1 })
      return { kind: 'failed', step: 'test', script: 'test', output: '', failedTests: ['a > b'] }
    }
    await readyTask()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fullRun().last?.result).toBe('red'), GIT_STEP)
    expect(fullRun().last?.stages).toEqual([
      { name: 'setup', counts: null },
      { name: 'test', counts: { passed: 4, failed: 1 } }
    ])
  })

  it('records a stopped run as stopped, opens no fix task, and waits for Run again', async () => {
    held()
    await readyTask()
    await work.accept('p', task().id)
    await vi.waitFor(() => expect(fullRuns.commits).toHaveLength(1), GIT_STEP)
    await work.stopFullRun('p')
    expect(fullRun().running).toBeNull()
    expect(fullRun().stopped).toBe(fullRuns.commits[0])
    expect(fullRun().last).toBeNull()
    expect(fixGoals()).toEqual([])
    await work.checkSources(['p'])
    expect(fullRuns.commits).toHaveLength(1)

    fullRuns.next = async () => ({ kind: 'passed' })
    await work.runAllTests('p')
    await vi.waitFor(() => expect(fullRun().last?.result).toBe('green'), GIT_STEP)
    expect(fullRuns.commits).toHaveLength(2)
  })

  it('runs nothing while the setting is off', async () => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { runAllTests: 'off' }
    })
    await readyTask()
    await work.accept('p', task().id)
    await work.checkSources(['p'])
    expect(fullRuns.commits).toEqual([])
  })
})
