import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { runGit } from '../../fixtures/git'
import {
  commitPackage,
  draft,
  env,
  GIT_STEP,
  goal,
  plannerOf,
  promptsTo,
  repo,
  sendPrompt,
  summary,
  task,
  tests,
  turn,
  withHome,
  withWorkHarness,
  work,
  worktree
} from './work-harness'

withWorkHarness()

const FAILING = { passed: false, code: 1, output: '1 failed' }
const PASSING = { passed: true, code: 0, output: '' }

async function commitOnMain(file: string): Promise<void> {
  await writeFile(join(repo, file), `${file}\n`)
  await runGit(env, repo, 'add', file)
  await runGit(env, repo, 'commit', '-m', `Add ${file}`)
}

// The builder's turn ends and its round of tests fails.
async function roundFails(): Promise<void> {
  const failed = (task().check?.failedRounds ?? 0) + 1
  await work.onTurnEnd(turn())
  await vi.waitFor(() => expect(task().check?.failedRounds).toBe(failed), GIT_STEP)
}

// Stuck after its three rounds, with main's tip noted by the next sources check.
async function stuckOnTests(): Promise<void> {
  tests.run = FAILING
  await goal()
  await commitPackage(worktree(), { scripts: { test: 'vitest' } })
  for (let round = 0; round < 3; round++) await roundFails()
  expect(task()).toMatchObject({ status: 'stuck', stop: { kind: 'tests-failed' } })
  await work.checkSources(['p'])
  expect(task().stop?.main).toEqual(expect.any(String))
}

describe('a task stuck on its tests', () => {
  it('tries again once main has a new commit, taking main in first, and merges once its tests pass', async () => {
    await stuckOnTests()
    await work.checkSources(['p'])
    expect(task().status).toBe('stuck')

    await commitOnMain('upstream.txt')
    sendPrompt.mockClear()
    await work.checkSources(['p'])
    expect(task()).toMatchObject({
      status: 'running',
      autoTries: 1,
      lastAutoTry: { cause: 'main-moved' },
      check: { phase: 'fixing' }
    })
    expect(existsSync(join(worktree(), 'upstream.txt'))).toBe(true)
    expect(promptsTo('builder')).toHaveLength(1)

    tests.run = PASSING
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    await work.accept('p', task().id)
    expect(task().step).toBe('merged')
  })

  it('waits for the author after its second automatic try fails, until Try once more', async () => {
    await stuckOnTests()
    for (const file of ['one.txt', 'two.txt']) {
      await commitOnMain(file)
      await work.checkSources(['p'])
      expect(task().status).toBe('running')
      await roundFails()
      expect(task().status).toBe('stuck')
      await work.checkSources(['p'])
    }
    expect(task().autoTries).toBe(2)

    await commitOnMain('three.txt')
    await work.checkSources(['p'])
    expect(task()).toMatchObject({ status: 'stuck', autoTries: 2 })
    expect(existsSync(join(worktree(), 'three.txt'))).toBe(false)

    await work.retry('p', task().id, true)
    expect(task().status).toBe('running')
    expect(task().autoTries).toBeUndefined()
  })

  it('takes a conflict with main to its builder to merge', async () => {
    await stuckOnTests()
    await writeFile(join(repo, 'package.json'), '{"name":"main"}')
    await runGit(env, repo, 'add', 'package.json')
    await runGit(env, repo, 'commit', '-m', 'Name the package')
    sendPrompt.mockClear()
    await work.checkSources(['p'])
    const main = await runGit(env, repo, 'rev-parse', 'HEAD')
    expect(task()).toMatchObject({
      status: 'running',
      autoTries: 1,
      check: { phase: 'fixing', resolving: { target: 'main', commit: main } }
    })
    const [[, prompt]] = promptsTo('builder') as [string, string][]
    expect(prompt).toContain('package.json')
    expect(prompt).not.toMatch(/account|limit/i)
  })

  it('leaves it to the author while Watch stalls is off', async () => {
    await stuckOnTests()
    await work.changeSettings('p', { watchStalls: false })
    await commitOnMain('upstream.txt')
    await work.checkSources(['p'])
    expect(task().status).toBe('stuck')
  })
})

describe('a task whose start failed', () => {
  const LOST = new Error("Can't reach the API server (ENOTFOUND)")

  async function stuckAtStart(error: Error = LOST, kind = 'connection'): Promise<void> {
    withHome()
    await work.addGoal('p', { text: 'Add hello' })
    sendPrompt.mockRejectedValueOnce(error)
    await work.submitPlan('p', plannerOf(), [draft('Add hello')], summary())
    expect(task()).toMatchObject({ status: 'stuck', stop: { kind } })
  }

  it('tries again when the connection is back', async () => {
    await stuckAtStart()
    await work.checkSources(['p'])
    expect(task().status).toBe('stuck')

    await work.connectionBack(['p'])
    expect(task()).toMatchObject({
      status: 'running',
      autoTries: 1,
      lastAutoTry: { cause: 'cleared' }
    })
    expect(sendPrompt).toHaveBeenLastCalledWith(
      'builder',
      expect.stringContaining('You see Add hello')
    )
  })

  it.each([
    ['connection', LOST],
    ['no-room', Object.assign(new Error('no space left on device'), { code: 'ENOSPC' })]
  ])('tries again by itself 30 minutes after a %s stop', async (kind, error) => {
    await stuckAtStart(error, kind)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 29 * 60_000)
      await work.checkSources(['p'])
      expect(task().status).toBe('stuck')
      vi.setSystemTime(Date.now() + 2 * 60_000)
      await work.checkSources(['p'])
      expect(task()).toMatchObject({ status: 'running', lastAutoTry: { cause: 'waited' } })
    } finally {
      vi.useRealTimers()
    }
  })

  it('waits for the author once two automatic tries lost the connection too', async () => {
    await stuckAtStart()
    for (let tries = 1; tries <= 2; tries++) {
      sendPrompt.mockRejectedValueOnce(LOST)
      await work.connectionBack(['p'])
      await vi.waitFor(() => expect(task()).toMatchObject({ status: 'stuck', autoTries: tries }))
    }
    sendPrompt.mockClear()
    await work.connectionBack(['p'])
    expect(task()).toMatchObject({ status: 'stuck', autoTries: 2 })
    expect(sendPrompt).not.toHaveBeenCalled()
  })
})
