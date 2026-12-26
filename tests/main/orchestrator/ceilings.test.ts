import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { parsePayload } from '../../../src/main/ipc-payload'
import type { DraftTask } from '../../../src/shared/orchestrator/plan'
import { findTask } from '../../../src/main/orchestrator/views'
import { runGit } from '../../fixtures/git'
import { PROCESS_STATE_TIMEOUT_MS } from '../../fixtures/timeouts.mts'
import {
  builderCommits,
  created,
  draft,
  env,
  GIT_STEP,
  goal,
  heavyWork,
  goals,
  orchestrators,
  plannerOf,
  repo,
  state,
  summary,
  task,
  turn,
  withWorkHarness,
  withHome,
  withProjectQ,
  work,
  worktree
} from './work-harness'

withWorkHarness()

describe('the ceiling shared across the Mac', () => {
  it('starts no more tasks than the Mac allows, and the next one once a slot frees', async () => {
    state.settings.tasksOnThisMac = 1
    await goal()
    await goal('Add bye')
    expect(orchestrators.get('p').tasks.map(({ status }) => status)).toEqual(['running', 'queued'])
    await builderCommits()
    await work.onTurnEnd(turn())
    // The next start reads main's scripts through git, which takes longer under parallel load.
    await vi.waitFor(
      () =>
        expect(orchestrators.get('p').tasks.map(({ step }) => step)).toEqual(['ready', 'building']),
      { timeout: PROCESS_STATE_TIMEOUT_MS }
    )
  })

  it('uses the live project Auto ceiling even when the Mac limit is unlimited', async () => {
    vi.spyOn(heavyWork, 'autoCeiling').mockReturnValue(1)
    state.settings.tasksOnThisMac = null
    expect(orchestrators.get('p').settings.tasksAtOnce).toBe('auto')
    await goal()
    await goal('Add bye')
    expect(orchestrators.get('p').tasks.map(({ status }) => status)).toEqual(['running', 'queued'])
  })

  it('starts a queued task of another project once a task goes back to the backlog', async () => {
    state.settings.tasksOnThisMac = 1
    withProjectQ()
    await goal()
    await work.addGoal('q', { text: 'Add bye' })
    await work.submitPlan('q', plannerOf('q'), [draft('Add bye')], summary())
    expect(orchestrators.get('q').tasks[0].status).toBe('queued')
    await work.putAside('p', task().id)
    expect(orchestrators.get('q').tasks[0].status).toBe('running')
  })
})

describe('stops Moly enforces on full autopilot', () => {
  const migration = (): DraftTask =>
    draft('Archive notes', { approach: 'Add db/migrations/0002_archived.sql' })

  it('stops a planned task that adds a migration, and starts it once the author approves', async () => {
    withHome()
    await work.addGoal('p', { text: 'Archive notes' })
    await work.submitPlan('p', plannerOf(), [migration(), draft('Say hello')], summary())
    const [archive, hello] = orchestrators.get('p').tasks
    expect(archive).toMatchObject({ status: 'needs-you', molyTaskId: null })
    expect(hello.status).not.toBe('needs-you')
    const [stop] = orchestrators.get('p').stops
    expect(stop).toMatchObject({
      taskId: archive.id,
      about: 'plan',
      reason: 'database-changes',
      text: 'This plan changes the database (db/migrations/0002_archived.sql).',
      resolution: null
    })

    await work.resolveStop('p', stop.id, true)
    expect(findTask(orchestrators.get('p'), archive.id)).toMatchObject({ step: 'building' })
  })

  it('puts the task aside when the author keeps them', async () => {
    withHome()
    await work.addGoal('p', { text: 'Archive notes' })
    await work.submitPlan('p', plannerOf(), [migration()], summary())
    await work.resolveStop('p', orchestrators.get('p').stops[0].id, false)
    expect(task()).toMatchObject({ step: 'planning', status: 'put-aside', molyTaskId: null })
    expect(created).toEqual([])
  })

  it('asks nothing about a plan the author approved in Ask me', async () => {
    withHome()
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { autopilot: 'ask-me' }
    })
    await work.addGoal('p', { text: 'Archive notes' })
    await work.submitPlan('p', plannerOf(), [migration()], summary())
    await work.approvePlan('p', goals()[0].id)
    expect(orchestrators.get('p').stops).toEqual([])
    expect(task().step).toBe('building')
  })

  it.each([
    ['My App/.env', 'false'],
    ['конфиг/.env', 'false'],
    ['.env', 'true']
  ])('stops a task that changes %s with diff.noprefix=%s', async (file, noprefix) => {
    await runGit(env, repo, 'config', 'diff.noprefix', noprefix)
    await goal()
    await mkdir(dirname(join(worktree(), file)), { recursive: true })
    await writeFile(join(worktree(), file), 'TOKEN=x\n')
    await runGit(env, worktree(), 'add', file)
    await runGit(env, worktree(), 'commit', '-m', 'Add env')
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(orchestrators.get('p').stops).toMatchObject([
      { about: 'changes', reason: 'secrets', text: `This task touches secrets (${file}).` }
    ])
  })

  it('stops a task whose changes touch secrets once it is ready, and only on full autopilot', async () => {
    await goal()
    await writeFile(join(worktree(), '.env'), 'TOKEN=x\n')
    await runGit(env, worktree(), 'add', '.env')
    await runGit(env, worktree(), 'commit', '-m', 'Add env')
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(task().status).toBe('needs-you')
    expect(orchestrators.get('p').stops).toMatchObject([
      { about: 'changes', reason: 'secrets', text: 'This task touches secrets (.env).' }
    ])
    await work.resolveStop('p', orchestrators.get('p').stops[0].id, true)
    expect(task()).toMatchObject({ step: 'ready', status: 'idle' })

    const testAgain = async (): Promise<void> => {
      orchestrators.dispatch('p', {
        type: 'task-checking',
        taskId: task().id,
        phase: 'tests',
        at: new Date().toISOString()
      })
      await work.reconcile('p')
      await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    }
    await testAgain()
    expect(task().status).toBe('idle')
    expect(orchestrators.get('p').stops).toHaveLength(1)
    // The ready task's merge try reads its worktree in the background; git there waits for it.
    await work.checkSources(['p'])
    await writeFile(join(worktree(), 'billing.ts'), 'export {}\n')
    await runGit(env, worktree(), 'add', 'billing.ts')
    await runGit(env, worktree(), 'commit', '-m', 'Add billing')
    await testAgain()
    expect(task().status).toBe('needs-you')
    expect(orchestrators.get('p').stops).toHaveLength(2)
  })

  it('takes a stop decision at the IPC boundary only as a yes or no', () => {
    expect(parsePayload('resolveOrchestratorStop', ['p', 's', true])).toEqual(['p', 's', true])
    expect(() => parsePayload('resolveOrchestratorStop', ['p', 's', 'yes'])).toThrow()
  })

  it('lets a ready task in Ask me through without a stop', async () => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { autopilot: 'ask-me' }
    })
    withHome()
    await work.addGoal('p', { text: 'Add hello' })
    await work.submitPlan('p', plannerOf(), [draft('Add hello')], summary())
    await work.approvePlan('p', goals()[0].id)
    await writeFile(join(worktree(), '.env'), 'TOKEN=x\n')
    await runGit(env, worktree(), 'add', '.env')
    await runGit(env, worktree(), 'commit', '-m', 'Add env')
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(task().status).toBe('idle')
    expect(orchestrators.get('p').stops).toEqual([])
  })
})
