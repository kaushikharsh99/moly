import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdir, readlink, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { handOn } from '../../../src/main/agents/hand-on'
import { builderPrompt } from '../../../src/main/orchestrator/flow'
import type { TurnEnd } from '../../../src/shared/types'
import { t } from '../../../src/renderer/src/strings/t'
import { runGit } from '../../fixtures/git'
import { sessionOf, taskOf } from '../../fixtures/session'
import {
  builder,
  commitPackage,
  created,
  deps,
  env,
  GIT_STEP,
  goal,
  goals,
  newWork,
  notice,
  orchestrators,
  OWN_TESTS,
  promptsTo,
  reopenOrchestrators,
  repo,
  reported,
  root,
  sendPrompt,
  setWork,
  state,
  task,
  tests,
  turn,
  withWorkHarness,
  work,
  worktree,
  lockedRepo
} from './work-harness'

withWorkHarness()

it('starts a planned task in a worktree with a builder that gets the goal and the task', async () => {
  await goal('Add hello\n\nPrint it once.')
  expect(task()).toMatchObject({
    title: 'Add hello',
    molyTaskId: 'moly-task',
    step: 'building',
    status: 'running'
  })
  expect(builder().agent).toBe('codex')
  expect(sendPrompt).toHaveBeenCalledWith(
    'builder',
    builderPrompt(
      { text: 'Add hello\n\nPrint it once.', source: { kind: 'words' } },
      task(),
      [OWN_TESTS, t('orchestrator.agent.builder.e2eUnavailable')],
      { ready: false, linkedInstall: null }
    )
  )
  expect(existsSync(worktree())).toBe(true)
  expect(orchestrators.get('p').log.map(({ type }) => type)).not.toContain('repo-initialized')
})

it.each([
  ['codex', false],
  ['codex', true],
  ['claude', false],
  ['claude', true],
  ['grok', false],
  ['grok', true]
] as const)(
  'gives %s the correct e2e guidance with strict isolation %s',
  async (agent, strictMode) => {
    state.spaces[0].strictMode = strictMode
    await work.changeSettings('p', {
      whoBuilds: {
        levels: [{ agent, model: null, effort: null, upTo: 10 }],
        planner: { agent, model: null, effort: null }
      }
    })
    await goal()
    expect(builder().agent).toBe(agent)
    const prompt = promptsTo('builder')[0][1]
    const warning = t('orchestrator.agent.builder.e2eUnavailable')
    if (agent === 'codex') expect(prompt).toContain(warning)
    else expect(prompt).not.toContain(warning)
  }
)

it('tells a builder to leave the whole suite to Moly Lab when the batch run has scripts to run', async () => {
  await commitPackage(repo, { scripts: { test: 'vitest run' } })
  await goal('Add hello\n\nPrint it once.')
  expect(sendPrompt).toHaveBeenCalledWith(
    'builder',
    builderPrompt(
      { text: 'Add hello\n\nPrint it once.', source: { kind: 'words' } },
      task(),
      [
        OWN_TESTS,
        t('orchestrator.agent.builder.e2eUnavailable'),
        t('orchestrator.agent.builder.e2eBatchRun'),
        t('orchestrator.agent.builder.notWholeSuite')
      ],
      { ready: false, linkedInstall: null }
    )
  )
})

it("tells a builder to leave the whole suite to Moly Lab when the author's own command runs it", async () => {
  orchestrators.dispatch('p', {
    type: 'settings-changed',
    at: new Date().toISOString(),
    settings: { fullRunCommand: 'pytest' }
  })
  await goal('Add hello\n\nPrint it once.')
  expect(sendPrompt).toHaveBeenCalledWith(
    'builder',
    builderPrompt(
      { text: 'Add hello\n\nPrint it once.', source: { kind: 'words' } },
      task(),
      [
        OWN_TESTS,
        t('orchestrator.agent.builder.e2eUnavailable'),
        t('orchestrator.agent.builder.e2eBatchRun'),
        t('orchestrator.agent.builder.notWholeSuite')
      ],
      { ready: false, linkedInstall: null }
    )
  )
})

it('reads the scripts from main, not from edits in the project folder that main does not have', async () => {
  await writeFile(join(repo, 'package.json'), JSON.stringify({ scripts: { test: 'vitest run' } }))
  await goal('Add hello\n\nPrint it once.')
  expect(sendPrompt).toHaveBeenCalledWith(
    'builder',
    builderPrompt(
      { text: 'Add hello\n\nPrint it once.', source: { kind: 'words' } },
      task(),
      [OWN_TESTS, t('orchestrator.agent.builder.e2eUnavailable')],
      { ready: false, linkedInstall: null }
    )
  )
})

it('keeps the whole suite with the builder when the batch run only builds', async () => {
  await commitPackage(repo, { scripts: { build: 'tsc' } })
  await goal('Add hello\n\nPrint it once.')
  expect(sendPrompt).toHaveBeenCalledWith(
    'builder',
    builderPrompt(
      { text: 'Add hello\n\nPrint it once.', source: { kind: 'words' } },
      task(),
      [OWN_TESTS, t('orchestrator.agent.builder.e2eUnavailable')],
      { ready: false, linkedInstall: null }
    )
  )
})

it('runs git init first in a project folder that is not a repository, and says so', async () => {
  await rm(join(repo, '.git'), { recursive: true })
  await goal()
  expect(existsSync(join(repo, '.git'))).toBe(true)
  expect(orchestrators.get('p').log.map(({ type }) => type)).toContain('repo-initialized')
  expect(task().step).toBe('building')
})

it('puts the task aside as stuck when its builder cannot start', async () => {
  state.projects[0].repoPath = join(root, 'missing')
  await goal()
  expect(task()).toMatchObject({
    step: 'planning',
    status: 'stuck',
    stuckReason: t('errors.projectFolderMissing', { path: join(root, 'missing') }),
    stop: { kind: 'other' }
  })
  expect(reported).toEqual([
    t('orchestrator.startFailed', {
      title: 'Add hello',
      message: t('errors.projectFolderMissing', { path: join(root, 'missing') })
    })
  ])
})

describe('openSession', () => {
  function handOver(): void {
    state.sessions[0].supersededBy = 'successor'
    state.sessions.push(sessionOf('successor', { taskId: 'moly-task' }))
  }

  it('opens the existing conversation of a board from a newer build and writes nothing', async () => {
    await work.openSession('p')
    await orchestrators.flush()
    const file = join(root, 'orchestrators', 'p.json')
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    const text = JSON.stringify({ ...saved, writtenBy: { builtAt: '2099-01-01T00:00:00.000Z' } })
    writeFileSync(file, text)
    reopenOrchestrators()
    setWork(newWork())
    expect(await work.openSession('p')).toEqual({ sessionId: 'session', created: false })
    expect(created).toHaveLength(1)
    expect(readFileSync(file, 'utf8')).toBe(text)
  })

  it("creates the orchestrator's conversation on Opus in a home worktree once, without a skill flow", async () => {
    expect(await work.openSession('p')).toEqual({ sessionId: 'session', created: true })
    expect(created).toEqual([
      {
        input: {
          projectId: 'p',
          title: 'Repo',
          agent: 'claude',
          orchestratorHome: true
        },
        options: { accountId: null, startInBackground: true, skillFlowId: null, model: 'opus' }
      }
    ])
    expect(state.tasks[0].orchestratorHome).toBe(true)
    expect(state.sessions[0]).toMatchObject({ name: t('orchestrator.title'), nameSetByHand: true })
    expect(orchestrators.get('p').sessionId).toBe('session')
    expect(await work.openSession('p')).toEqual({ sessionId: 'session', created: false })
    expect(created).toHaveLength(1)
  })

  it('opens a new conversation in the home worktree once the last one was archived', async () => {
    await work.openSession('p')
    state.sessions[0].archivedAt = new Date().toISOString()
    expect(await work.openSession('p')).toEqual({
      sessionId: 'session-in-moly-task',
      created: true
    })
    expect(created).toHaveLength(1)
    expect(orchestrators.get('p').sessionId).toBe('session-in-moly-task')
    expect(state.sessions[1].name).toBe(t('orchestrator.title'))
  })

  it('carries on in the session a handover left, not in another session of the home worktree', async () => {
    await work.openSession('p')
    handOver()
    state.sessions.push(sessionOf('helper', { taskId: 'moly-task' }))
    expect(await work.openSession('p')).toEqual({ sessionId: 'successor', created: false })
    expect(orchestrators.get('p').sessionId).toBe('successor')
  })

  it('opens live and handed-over conversations of any project while a job holds the queue', async () => {
    state.projects.push({ ...state.projects[0], id: 'q', slug: 'q' })
    orchestrators.reconcile(['q'])
    state.tasks.push(
      taskOf('home-q', { projectId: 'q', orchestratorHome: true, worktreePath: repo })
    )
    await work.openSession('p')
    await work.openSession('q')
    const held = Promise.withResolvers<void>()
    const { sessions } = deps()
    setWork(
      newWork({
        sessions: {
          ...sessions,
          createSession: async (...args) => {
            await held.promise
            return sessions.createSession(...args)
          }
        }
      })
    )
    const planning = work.addGoal('p', { text: 'Add hello' })
    try {
      expect(await work.openSession('p')).toEqual({ sessionId: 'session', created: false })
      expect(await work.openSession('q')).toEqual({
        sessionId: 'session-in-home-q',
        created: false
      })
      handOver()
      expect(await work.openSession('p')).toEqual({ sessionId: 'successor', created: false })
      expect(orchestrators.get('p').sessionId).toBe('successor')
    } finally {
      held.resolve()
      await planning
    }
  })

  it('creates one conversation for two opens at once', async () => {
    expect(await Promise.all([work.openSession('p'), work.openSession('p')])).toEqual([
      { sessionId: 'session', created: true },
      { sessionId: 'session', created: false }
    ])
    expect(created).toHaveLength(1)
  })

  it('opens a live conversation that it cannot record, and says why', async () => {
    await work.openSession('p')
    handOver()
    vi.spyOn(orchestrators, 'dispatch').mockImplementationOnce(() => {
      throw new Error('Cannot record')
    })
    expect(await work.openSession('p')).toEqual({ sessionId: 'successor', created: false })
    expect(reported).toEqual(['Cannot record'])
  })
})

describe("a task's dependencies", () => {
  const INSTALL = ['npm', 'ci']
  const TESTED = expect.arrayContaining(['vitest'])

  async function commitSource(): Promise<void> {
    await writeFile(join(worktree(), 'greet.ts'), 'export const greet = 1\n')
    await runGit(env, worktree(), 'add', 'greet.ts')
    await runGit(env, worktree(), 'commit', '-m', 'Add greet')
  }

  it('installs them in the new worktree before the builder gets its prompt', async () => {
    await lockedRepo()
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    expect(tests.commands).toEqual([INSTALL])
    expect(task().setUpFrom).toBeDefined()
  })

  it('stops the task with the failure instead of sending it to the builder', async () => {
    await lockedRepo()
    tests.run = { passed: false, code: 1, output: 'npm ERR! network' }
    await goal()
    await vi.waitFor(() => expect(task().status).toBe('stuck'))
    expect(promptsTo('builder')).toEqual([])
    expect(reported[0]).toContain(
      t('orchestrator.setupFailed', { command: 'npm ci', output: 'npm ERR! network' })
    )
  })

  it('sets up again and then briefs the builder when Try once more follows a failed setup', async () => {
    await lockedRepo()
    tests.run = { passed: false, code: 1, output: 'npm ERR! network' }
    await goal()
    await vi.waitFor(() => expect(task().status).toBe('stuck'))
    tests.run = { passed: true, code: 0, output: '' }
    await work.retry('p', task().id)
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    expect(tests.commands).toEqual([INSTALL, INSTALL])
    expect(promptsTo('builder')[0][1]).toBe(
      builderPrompt(
        goals()[0],
        task(),
        [
          OWN_TESTS,
          t('orchestrator.agent.builder.e2eUnavailable'),
          t('orchestrator.agent.builder.e2eBatchRun'),
          t('orchestrator.agent.builder.notWholeSuite')
        ],
        { ready: true, linkedInstall: null }
      )
    )
  })

  it('installs again before the tests when the dependency folder links to a deleted folder', async () => {
    await lockedRepo()
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    await symlink(join(root, 'removed-worktree', 'node_modules'), join(worktree(), 'node_modules'))
    await commitSource()
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'))
    expect(tests.commands).toEqual([INSTALL, INSTALL, TESTED])
    expect(notice).toHaveBeenCalledWith('builder', t('orchestrator.setupAgain.folder'))
  })

  it('installs again before the tests when the lockfile changed', async () => {
    await lockedRepo()
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    await mkdir(join(worktree(), 'node_modules'))
    await writeFile(join(worktree(), 'package-lock.json'), '{"changed":true}')
    await runGit(env, worktree(), 'commit', '-am', 'Change lockfile')
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'))
    expect(tests.commands).toEqual([INSTALL, INSTALL, ['npm', 'test', '--', '--maxWorkers=3']])
    expect(notice).toHaveBeenCalledWith('builder', t('orchestrator.setupAgain.lockfile'))
  })

  async function mainInstalled(ignore: string): Promise<string> {
    await lockedRepo()
    await writeFile(join(repo, '.gitignore'), `${ignore}\n`)
    await runGit(env, repo, 'add', '.gitignore')
    await runGit(env, repo, 'commit', '-m', 'Ignore packages')
    const modules = join(repo, 'node_modules')
    await mkdir(modules)
    await writeFile(join(modules, 'kept.js'), '')
    return modules
  }

  it("links the main folder's packages for the same lockfile, then installs its own once the lockfile changes", async () => {
    const modules = await mainInstalled('node_modules')
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    expect(tests.commands).toEqual([])
    expect(await readlink(join(worktree(), 'node_modules'))).toBe(modules)
    expect(promptsTo('builder')[0][1]).toBe(
      builderPrompt(
        goals()[0],
        task(),
        [
          OWN_TESTS,
          t('orchestrator.agent.builder.e2eUnavailable'),
          t('orchestrator.agent.builder.e2eBatchRun'),
          t('orchestrator.agent.builder.notWholeSuite')
        ],
        { ready: true, linkedInstall: 'npm ci' }
      )
    )
    await writeFile(join(worktree(), 'package-lock.json'), '{"changed":true}')
    await runGit(env, worktree(), 'commit', '-am', 'Change lockfile')
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([INSTALL, ['npm', 'test', '--', '--maxWorkers=3']])
    expect(existsSync(join(worktree(), 'node_modules'))).toBe(false)
    expect(existsSync(join(modules, 'kept.js'))).toBe(true)
  })

  it.each([
    ['git would not ignore the link', 'node_modules/', false],
    ["the main folder's packages link elsewhere", 'node_modules', true]
  ])('installs instead of linking when %s', async (_, ignore, mainLinks) => {
    const modules = await mainInstalled(ignore)
    if (mainLinks) {
      await rm(modules, { recursive: true })
      await mkdir(join(root, 'other-task-modules'))
      await symlink(join(root, 'other-task-modules'), modules)
    }
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    expect(tests.commands).toEqual([INSTALL])
    expect(existsSync(join(worktree(), 'node_modules'))).toBe(false)
    expect(promptsTo('builder')[0][1]).toBe(
      builderPrompt(
        goals()[0],
        task(),
        [
          OWN_TESTS,
          t('orchestrator.agent.builder.e2eUnavailable'),
          t('orchestrator.agent.builder.e2eBatchRun'),
          t('orchestrator.agent.builder.notWholeSuite')
        ],
        { ready: true, linkedInstall: null }
      )
    )
  })

  it("installs the task's own packages once the main folder's lockfile no longer matches", async () => {
    const modules = await mainInstalled('node_modules')
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    await writeFile(join(repo, 'package-lock.json'), '{"main":"moved on"}')
    await commitSource()
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'), GIT_STEP)
    expect(tests.commands).toEqual([INSTALL, TESTED])
    expect(notice).toHaveBeenCalledWith('builder', t('orchestrator.setupAgain.main'))
    expect(existsSync(join(worktree(), 'node_modules'))).toBe(false)
    expect(existsSync(join(modules, 'kept.js'))).toBe(true)
  })

  it('never links when the author set their own setup command', async () => {
    await mainInstalled('node_modules')
    await work.changeSettings('p', { setupCommand: 'npm install' })
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    expect(tests.commands).toEqual([['npm', 'install']])
    expect(existsSync(join(worktree(), 'node_modules'))).toBe(false)
  })

  const MISSING = { passed: false, code: 127, output: 'sh: vitest: command not found' }
  const PASSED = { passed: true, code: 0, output: '' }

  async function builtWithModules(): Promise<void> {
    await lockedRepo()
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    await mkdir(join(worktree(), 'node_modules'))
    await commitSource()
  }

  it('installs once more and runs the round again when a check cannot find a command', async () => {
    await builtWithModules()
    tests.queue = [MISSING, PASSED]
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'))
    expect(tests.commands).toEqual([INSTALL, TESTED, INSTALL, TESTED])
    expect(task().check?.failedRounds ?? 0).toBe(0)
    expect(promptsTo('builder')).toHaveLength(1)
    expect(notice).toHaveBeenCalledWith('builder', t('orchestrator.setupAgain.missingCommand'))
  })

  it('stops the task with a setup message when the command is still missing', async () => {
    await builtWithModules()
    tests.queue = [MISSING, PASSED]
    tests.run = MISSING
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().status).toBe('stuck'))
    expect(tests.commands).toEqual([INSTALL, TESTED, INSTALL, TESTED])
    expect(task().check?.failedRounds ?? 0).toBe(0)
    expect(promptsTo('builder')).toHaveLength(1)
    expect(notice).toHaveBeenCalledWith(
      'builder',
      t('orchestrator.commandNotFound', { output: MISSING.output })
    )
    expect(task().stop?.kind).toBe('check-could-not-run')
  })

  it("installs the task's own packages instead of linking again when a check cannot find a command", async () => {
    const modules = await mainInstalled('node_modules')
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    await commitSource()
    tests.queue = [MISSING, PASSED]
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'))
    expect(tests.commands).toEqual([TESTED, INSTALL, TESTED])
    expect(existsSync(join(worktree(), 'node_modules'))).toBe(false)
    expect(existsSync(join(modules, 'kept.js'))).toBe(true)
  })

  it('sends a missing command to the builder when the project has no setup to run', async () => {
    await commitPackage(repo, { scripts: { test: 'vitest' } })
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    await commitSource()
    tests.run = MISSING
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().check?.phase).toBe('fixing'))
    expect(tests.commands).toEqual([TESTED])
    expect(sendPrompt).toHaveBeenLastCalledWith(
      'builder',
      t('orchestrator.agent.fixTests', { output: MISSING.output })
    )
  })

  it('does not install again when the lockfile and the folder stand', async () => {
    await lockedRepo()
    await goal()
    await vi.waitFor(() => expect(promptsTo('builder')).toHaveLength(1))
    await mkdir(join(worktree(), 'node_modules'))
    await commitSource()
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().step).toBe('ready'))
    expect(tests.commands).toEqual([INSTALL, TESTED])
  })
})

describe('a builder whose session cannot start', () => {
  const NOT_FOUND = new Error('codex not found on PATH\n    at spawn (launch.js:1)')
  const failedStart = (patch: Partial<TurnEnd> = {}): TurnEnd =>
    turn({ started: false, stopReason: 'error', error: NOT_FOUND, finalMessage: '', ...patch })
  const stuckEvents = (): unknown[] =>
    orchestrators.get('p').log.filter(({ type }) => type === 'task-stuck')

  it('puts its task in stuck with the agent and the first line of the error, said once', async () => {
    await goal()
    await work.onTurnEnd(failedStart())
    await work.onTurnEnd(failedStart())
    expect(task().status).toBe('stuck')
    expect(stuckEvents()).toMatchObject([
      { taskId: task().id, reason: 'Codex could not start: codex not found on PATH' }
    ])
    expect(reported).toEqual([])
  })

  it('waits when the start is paused until a limit resets', async () => {
    await goal()
    builder().pausedUntil = '2099-01-01T00:00:00.000Z'
    await work.onTurnEnd(failedStart({ error: new Error('You have hit your limit') }))
    expect(task().status).toBe('waits-until')
    expect(stuckEvents()).toEqual([])
  })

  it('starts the builder again when the task is retried', async () => {
    await goal()
    await work.onTurnEnd(failedStart())
    sendPrompt.mockClear()
    await work.retry('p', task().id)
    expect(task()).toMatchObject({ step: 'building', status: 'running' })
    expect(promptsTo('builder')).toHaveLength(1)
  })

  it('briefs the session a handover left when the task is retried', async () => {
    await goal()
    await work.onTurnEnd(failedStart())
    state.sessions.push(sessionOf('successor', { taskId: builder().taskId }))
    handOn(state, 'builder', 'successor')
    sendPrompt.mockClear()
    await work.retry('p', task().id)
    expect(promptsTo('successor')).toHaveLength(1)
    expect(promptsTo('builder')).toEqual([])
  })
})
