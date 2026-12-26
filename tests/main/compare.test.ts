import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  finishComparison,
  pickComparison,
  rejectComparison,
  removeComparison
} from '../../src/main/compare/decide'
import type { CompareDeps } from '../../src/main/compare/deps'
import { recoverComparisons } from '../../src/main/compare/recover'
import { refreshComparison } from '../../src/main/compare/results'
import { startComparison } from '../../src/main/compare/start'
import { CompareTests, type CompareTestsDeps } from '../../src/main/compare/tests'
import { comparedTurnEnded } from '../../src/main/compare/turns'
import { deleteTarget, deletionPreview } from '../../src/main/deletion'
import { pullIdleBranches } from '../../src/main/finish/idle-pull'
import {
  handToOrchestrator,
  localMergeAtTurnEnd,
  mergeIntoLocal,
  readLocalMerge,
  undoLocalMerge,
  type LocalMergeDeps
} from '../../src/main/finish/local-merge'
import { createTaskWorktree } from '../../src/main/git'
import { KeyedQueue } from '../../src/main/keyed-queue'
import { runProjectTests } from '../../src/main/orchestrator/project-tests'
import { defaultState } from '../../src/main/store'
import {
  forgetComparedTask,
  held,
  linkMember,
  type Comparison,
  type ComparisonInput
} from '../../src/shared/comparison'
import { newOrchestrator } from '../../src/shared/orchestrator/state'
import type { AgentKind, AppState, DeletionTarget, Task, TurnEnd } from '../../src/shared/types'
import { t, tEnglish } from '../../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../fixtures/git'
import { PROCESS_STATE_TIMEOUT_MS } from '../fixtures/timeouts.mts'
import { sessionOf, taskOf } from '../fixtures/session'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp/moly' } }))

const AGENTS: AgentKind[] = ['claude', 'codex', 'grok']
let root: string
let repo: string
let env: NodeJS.ProcessEnv
let state: AppState
let d: CompareDeps
let compareTests: CompareTests
let base: string
const sent: [string, string][] = []
const refuseStart = new Set<AgentKind>()
const locked = new Set<string>()
const report = vi.fn<(message: string) => void>()
const flush = vi.fn(async () => undefined)
const runTests = vi.fn<CompareTestsDeps['runTests']>()
const handOver = vi.fn<LocalMergeDeps['handOver']>(async () => null)

const git = (...args: string[]): Promise<string> => runGit(env, repo, ...args)
const main = (): Promise<string> => git('rev-parse', 'main')
const branches = async (): Promise<string[]> =>
  (await git('for-each-ref', '--format=%(refname:short)', 'refs/heads')).split('\n')
const worktrees = async (): Promise<number> =>
  (await git('worktree', 'list')).split('\n').length - 1
const only = (): Comparison => state.comparisons[0]

const createTask: CompareDeps['sessions']['createTask'] = async (input) => {
  if (refuseStart.has(input.agent)) throw new Error(`${input.agent} cannot start`)
  const worktree = await createTaskWorktree({
    repoPath: repo,
    root: join(root, 'worktrees'),
    spaceSlug: 'space',
    projectSlug: 'repo',
    title: input.title,
    startAt: input.startAt,
    env
  })
  const task: Task = taskOf(input.agent, { ...worktree, title: input.title })
  const session = sessionOf(input.agent, { taskId: task.id, agent: input.agent })
  state.tasks.push(task)
  state.sessions.push(session)
  if (input.comparisonId)
    linkMember(state, input.comparisonId, input.agent, {
      taskId: task.id,
      sessionId: session.id,
      branch: task.branch
    })
  return { task, session }
}

const lockTask: CompareDeps['sessions']['lockTask'] = (taskId) => {
  if (locked.has(taskId)) throw new Error('busy')
  locked.add(taskId)
  return {
    stopAdapters: async () => undefined,
    removeSessions: async () => {
      state.sessions = state.sessions.filter((session) => session.taskId !== taskId)
    },
    forget: async () => {
      forgetComparedTask(state, taskId)
      state.tasks = state.tasks.filter(({ id }) => id !== taskId)
    },
    unlock: () => void locked.delete(taskId)
  }
}

function ended(agent: AgentKind, patch: Partial<TurnEnd> = {}): TurnEnd {
  return {
    started: true,
    sessionId: agent,
    origins: ['user'],
    stopReason: 'end_turn',
    error: null,
    finalMessage: `${agent} is done`,
    ...patch
  }
}

async function finish(agent: AgentKind, file = 'tags.txt', text = `${agent}\n`): Promise<void> {
  const task = state.tasks.find(({ id }) => id === agent)
  if (!task) throw new Error(`No task for ${agent}`)
  await writeFile(join(task.worktreePath, file), text)
  await runGit(env, task.worktreePath, 'add', file)
  await runGit(env, task.worktreePath, 'commit', '-qm', `Write ${file}`)
  Object.assign(state.sessions.find(({ id }) => id === agent) ?? {}, {
    hasRunTurn: true,
    status: 'idle'
  })
  await comparedTurnEnded(d, ended(agent))
}

const input = (patch: Partial<ComparisonInput> = {}): ComparisonInput => ({
  projectId: 'project',
  title: 'Add tags',
  text: 'Add tags to notes',
  skillFlowId: 'review',
  agents: AGENTS.map((agent) => ({ agent, accountId: `${agent}-account` })),
  ...patch
})

async function ready(): Promise<string> {
  const id = await startComparison(d, input())
  for (const agent of AGENTS) await finish(agent)
  return id
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'moly-compare-'))
  repo = join(root, 'repo')
  env = fixtureGitEnv(root)
  await runGit(env, root, 'init', '-q', '-b', 'main', repo)
  await writeFile(join(repo, 'README.md'), 'fixture\n')
  await git('add', '.')
  await git('commit', '-qm', 'Initial fixture')
  base = await main()
  state = defaultState()
  state.projects.push({
    id: 'project',
    spaceId: state.spaces[0].id,
    repoPath: repo,
    name: 'repo',
    slug: 'repo',
    secrets: [],
    overrides: {}
  })
  sent.length = 0
  refuseStart.clear()
  locked.clear()
  vi.clearAllMocks()
  const store = {
    get: () => state,
    update: (change: (draft: AppState) => void) => {
      change(state)
      return state
    },
    flush
  }
  const sessions = {
    createTask,
    lockTask,
    sendPrompt: async (id: string, text: string) => {
      sent.push([id, text])
      return {}
    },
    cancel: async (id: string) => {
      const session = state.sessions.find((session) => session.id === id)
      if (session) session.status = 'idle'
    },
    transition: async <T>(_: string, step: () => T | Promise<T>): Promise<T> => step(),
    transcriptSnapshot: () => [],
    notice: vi.fn()
  }
  runTests.mockResolvedValue({ passed: true, code: 0, output: '' })
  const common = { store, gitEnv: async () => env, report }
  compareTests = new CompareTests({
    ...common,
    runTests,
    testEnv: async () => env,
    commandShell: async () => ({ platform: 'mac', bash: null }),
    heavyWork: {
      enter: async () => ({ admitted: true, release: () => undefined }),
      whenRoom: () => () => undefined,
      share: () => 2
    }
  })
  d = {
    store,
    sessions,
    localMerge: {
      store,
      sessions,
      orchestrators: { get: () => newOrchestrator('project', []) },
      handOver,
      gitEnv: async () => env,
      report,
      queue: new KeyedQueue()
    },
    tests: compareTests,
    startOptions: ({ accountId, skillFlowId }) => ({ accountId, skillFlowId }),
    dropLimitWait: vi.fn(),
    gitEnv: async () => env,
    report,
    queue: new KeyedQueue()
  }
})

afterEach(async () => {
  await compareTests.dispose()
  // Windows keeps a folder while a git started in it still runs.
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
})

describe('starting a comparison', () => {
  it('makes one worktree per agent from one commit and sends each the same text', async () => {
    await startComparison(d, input())
    expect(state.tasks.map(({ baseCommit }) => baseCommit)).toEqual([base, base, base])
    expect(sent).toEqual(AGENTS.map((agent) => [agent, 'Add tags to notes']))
    expect(only()).toMatchObject({
      baseCommit: base,
      decision: null,
      members: AGENTS.map((agent) => ({ agent, taskId: agent, sent: true }))
    })
    expect(await branches()).toHaveLength(4)
  })

  it('takes a title from the first line of the text when none is given', async () => {
    await startComparison(d, input({ title: ' ', text: 'Fix the login\nand more' }))
    expect(only().title).toBe('Fix the login')
  })

  it('goes on without an agent that cannot start, and keeps nothing when none can', async () => {
    refuseStart.add('codex')
    await startComparison(d, input())
    expect(only().members[1]).toMatchObject({ taskId: null, notStarted: 'codex cannot start' })
    expect(sent.map(([id]) => id)).toEqual(['claude', 'grok'])

    state.comparisons = []
    for (const agent of AGENTS) refuseStart.add(agent)
    await expect(startComparison(d, input())).rejects.toThrow('claude cannot start')
    expect(state.comparisons).toEqual([])
  })

  it('refuses more accounts than the author allows, and no preset where one is required', async () => {
    state.settings.compare.maxAccounts = 2
    await expect(startComparison(d, input())).rejects.toThrow(t('compare.overLimit', { limit: 2 }))
    state.settings.compare.maxAccounts = 3
    state.settings.compare.needsPreset = true
    await expect(startComparison(d, input({ skillFlowId: null }))).rejects.toThrow(
      t('compare.needsPreset')
    )
    expect([state.comparisons, state.tasks]).toEqual([[], []])
  })
})

describe('work that is still being compared', () => {
  it('is never merged, pulled or handed over, whatever ends, reads or asks', async () => {
    await ready()
    const local = d.localMerge
    expect(state.projects[0].overrides.localMerge).toBeUndefined()
    await localMergeAtTurnEnd(local, ended('claude'))
    expect(await readLocalMerge(local, 'claude')).toEqual({ kind: 'none' })
    await expect(mergeIntoLocal(local, 'claude', false)).rejects.toThrow(t('localMerge.notOffered'))
    await handToOrchestrator(local, 'claude', 'branch', true)
    expect(state.tasks[0].localMerge?.given).toBeUndefined()
    expect(await main()).toBe(base)

    const tip = await git('rev-parse', state.tasks[0].branch)
    await writeFile(join(repo, 'other.txt'), 'by hand\n')
    await git('add', '.')
    await git('commit', '-qm', 'By hand')
    await pullIdleBranches(local, report, () => false)
    expect(await git('rev-parse', state.tasks[0].branch)).toBe(tip)
    expect(report).not.toHaveBeenCalled()
  })

  it('leaves an ordinary task of the project to merge on its own', async () => {
    await ready()
    const { task } = await createTask({ projectId: 'project', title: 'Own', agent: 'claude' })
    task.id = 'own'
    Object.assign(state.sessions[3], { id: 'own', taskId: 'own' })
    await writeFile(join(task.worktreePath, 'own.txt'), 'own\n')
    await runGit(env, task.worktreePath, 'add', '.')
    await runGit(env, task.worktreePath, 'commit', '-qm', 'Own')
    await localMergeAtTurnEnd(d.localMerge, { ...ended('claude'), sessionId: 'own' })
    expect(existsSync(join(repo, 'own.txt'))).toBe(true)
    expect(existsSync(join(repo, 'tags.txt'))).toBe(false)
  })
})

describe('picking a result', () => {
  it('merges it once, however often it is asked for, and deletes the others', async () => {
    const id = await ready()
    const picks = await Promise.all([
      pickComparison(d, id, 'codex'),
      pickComparison(d, id, 'codex')
    ])
    expect(picks).toEqual([{ kind: 'merged' }, { kind: 'merged' }])
    expect(await git('rev-list', '--count', '--merges', 'main')).toBe('1')
    expect(await git('show', 'main:tags.txt')).toBe('codex')
    expect(state.tasks.map(({ id }) => id)).toEqual(['codex'])
    expect(await branches()).toHaveLength(2)
    expect(await worktrees()).toBe(1)
    expect(only()).toMatchObject({
      decision: { kind: 'pick', agent: 'codex', step: 'done', commit: await main() },
      members: AGENTS.map((agent) => ({
        taskId: agent === 'codex' ? 'codex' : null,
        ended: { message: `${agent} is done` }
      }))
    })
    await expect(pickComparison(d, id, 'claude')).rejects.toThrow(t('compare.decided'))
    await expect(rejectComparison(d, id)).rejects.toThrow(t('compare.decided'))
  })

  it('deletes nothing when the merge is refused, and another result can be picked', async () => {
    const id = await ready()
    const loose = join(state.tasks[0].worktreePath, 'loose.txt')
    await writeFile(loose, 'loose\n')
    expect(await pickComparison(d, id, 'claude')).toEqual({
      kind: 'refused',
      reason: 'uncommitted',
      files: ['loose.txt']
    })
    expect(only().decision).toBeNull()
    expect(await main()).toBe(base)
    expect(await worktrees()).toBe(3)
    expect(await pickComparison(d, id, 'grok')).toEqual({ kind: 'merged' })
    expect(state.tasks.map(({ id }) => id)).toEqual(['grok'])
  })

  it('says so when the agent committed nothing, or still works', async () => {
    const id = await startComparison(d, input())
    await expect(pickComparison(d, id, 'claude')).rejects.toThrow(
      t('compare.notReady', { agent: t('vendor.claude') })
    )
    state.sessions[0].hasRunTurn = true
    await comparedTurnEnded(d, ended('claude'))
    await expect(pickComparison(d, id, 'claude')).rejects.toThrow(
      t('compare.nothingToMerge', { agent: t('vendor.claude') })
    )
    expect(only().decision).toBeNull()
    expect(await worktrees()).toBe(3)
  })

  it('stops the agents that still work before it deletes their worktrees', async () => {
    const id = await startComparison(d, input())
    await finish('claude')
    state.sessions[1].status = 'running'
    expect(await pickComparison(d, id, 'claude')).toEqual({ kind: 'merged' })
    expect(state.sessions.map(({ id }) => id)).toEqual(['claude'])
  })

  it('keeps going past a worktree it cannot delete and finishes when asked again', async () => {
    const id = await ready()
    locked.add('claude')
    await expect(pickComparison(d, id, 'codex')).rejects.toThrow(
      t('compare.discardFailed', { agent: t('vendor.claude'), message: 'busy' })
    )
    expect(only().decision).toMatchObject({ step: 'discarding', commit: await main() })
    expect(state.tasks.map(({ id }) => id)).toEqual(['claude', 'codex'])
    await expect(removeComparison(d, id)).rejects.toThrow(t('compare.undecided'))
    locked.clear()
    await finishComparison(d, id)
    expect(only().decision?.step).toBe('done')
    expect(await worktrees()).toBe(1)
    expect(await git('rev-list', '--count', '--merges', 'main')).toBe('1')
    await removeComparison(d, id)
    expect(state.comparisons).toEqual([])
  })

  it('never says merged for a pick that was cut short before git merged it', async () => {
    const id = await ready()
    flush.mockRejectedValueOnce(new Error('disk full'))
    await expect(pickComparison(d, id, 'codex')).rejects.toThrow('disk full')
    expect(only().decision).toMatchObject({ kind: 'pick', step: 'merging' })
    expect(await main()).toBe(base)
    expect(await pickComparison(d, id, 'codex')).toEqual({ kind: 'merged' })
    expect(await git('show', 'main:tags.txt')).toBe('codex')
    expect(only().decision).toMatchObject({ step: 'done', commit: await main() })
    expect(await worktrees()).toBe(1)
  })

  it('finds the merge git made for a pick that was cut short, and makes no second one', async () => {
    const id = await ready()
    only().decision = { kind: 'pick', agent: 'codex', step: 'merging' }
    await git('merge', '-q', '--no-ff', '-m', 'Merge', state.tasks[1].branch)
    const merge = await main()
    expect(await pickComparison(d, id, 'codex')).toEqual({ kind: 'merged' })
    expect(await main()).toBe(merge)
    expect(only().decision).toMatchObject({ step: 'done', commit: merge })
  })

  it('counts as merged when the folder moved on right after the merge', async () => {
    const id = await ready()
    const { update } = d.store
    const saved = (): boolean => state.tasks.some(({ localMerge }) => localMerge?.merge)
    vi.spyOn(d.store, 'update').mockImplementation((change) => {
      const before = saved()
      const after = update(change)
      if (saved() && !before)
        execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'Meanwhile'], {
          cwd: repo,
          env
        })
      return after
    })
    expect(await pickComparison(d, id, 'codex')).toEqual({ kind: 'merged' })
    expect(only().decision).toMatchObject({ kind: 'pick', agent: 'codex', step: 'done' })
    expect(state.tasks.map(({ id }) => id)).toEqual(['codex'])
  })

  it('shows as merged in the chat the work went on in', async () => {
    const id = await ready()
    const [started] = state.sessions
    state.sessions.push({ ...started, id: 'claude-next' })
    started.supersededBy = 'claude-next'
    await pickComparison(d, id, 'claude')
    expect(await readLocalMerge(d.localMerge, 'claude-next')).toEqual({ kind: 'merged' })
  })

  it('tells of a clash when the chat of the agent is archived', async () => {
    const id = await ready()
    await writeFile(join(repo, 'tags.txt'), 'by hand\n')
    await git('add', '.')
    await git('commit', '-qm', 'By hand')
    state.sessions[0].archivedAt = '2026-12-25T12:00:00.000Z'
    expect(await pickComparison(d, id, 'claude')).toMatchObject({ kind: 'clash' })
    expect(only().decision).toBeNull()
  })

  it('can be undone, which puts the folder back and brings no deleted result back', async () => {
    const id = await ready()
    await pickComparison(d, id, 'codex')
    await undoLocalMerge(d.localMerge, 'codex')
    expect(await main()).toBe(base)
    expect(existsSync(join(repo, 'tags.txt'))).toBe(false)
    expect(only().decision).toMatchObject({ kind: 'pick', undone: true })
    expect(await worktrees()).toBe(1)
  })
})

describe('in a project with a remote', () => {
  const origin = (...args: string[]): Promise<string> =>
    runGit(env, join(root, 'origin.git'), ...args)

  beforeEach(async () => {
    await runGit(env, root, 'init', '-q', '--bare', '-b', 'main', join(root, 'origin.git'))
    await git('remote', 'add', 'origin', join(root, 'origin.git'))
    await git('push', '-q', '-u', 'origin', 'main')
    sent.length = 0
  })

  it('keeps the picked branch, deletes the others and asks its agent to go on by the policy, once', async () => {
    const id = await ready()
    sent.length = 0
    const { branch } = state.tasks[1]
    const tip = await git('rev-parse', branch)
    const picks = await Promise.all([
      pickComparison(d, id, 'codex'),
      pickComparison(d, id, 'codex')
    ])
    expect(picks).toEqual([{ kind: 'kept' }, { kind: 'kept' }])
    expect(await main()).toBe(base)
    expect(await origin('for-each-ref', '--format=%(refname:short)')).toBe('main')
    expect(await git('rev-parse', branch)).toBe(tip)
    expect(await branches()).toEqual(['main', branch])
    expect(await worktrees()).toBe(1)
    expect(only().decision).toEqual({ kind: 'keep', agent: 'codex', step: 'done' })
    expect(held(state, 'codex')).toBe(false)
    expect(sent).toEqual([['codex', expect.stringContaining('gh pr create')]])
    await expect(pickComparison(d, id, 'claude')).rejects.toThrow(t('compare.decided'))
    await expect(rejectComparison(d, id)).rejects.toThrow(t('compare.decided'))
  })

  it.each(['manual', 'pr-auto', 'direct'] as const)(
    'follows the %s policy of the project',
    async (policy) => {
      state.projects[0].overrides.mergePolicy = policy
      const id = await ready()
      sent.length = 0
      await pickComparison(d, id, 'claude')
      const rule = tEnglish(`mergeGuards.${policy}`, { branch: 'main' })
      expect(sent).toEqual(policy === 'manual' ? [] : [['claude', expect.stringContaining(rule)]])
      expect(only().decision?.step).toBe('done')
    }
  )

  it('starts from the newest commit of the remote when the folder is only behind it', async () => {
    await writeFile(join(repo, 'newer.txt'), 'newer\n')
    await git('add', '.')
    await git('commit', '-qm', 'Newer')
    const newer = await main()
    await git('push', '-q', 'origin', 'main')
    await git('reset', '-q', '--hard', base)
    await startComparison(d, input())
    expect(only()).toMatchObject({ baseCommit: newer, remote: true })
    expect(state.tasks.map(({ baseCommit }) => baseCommit)).toEqual([newer, newer, newer])
    expect(await main()).toBe(base)
  })

  it('keeps nothing of an agent that changed nothing, and still lets another be picked', async () => {
    const id = await ready()
    await runGit(env, state.tasks[0].worktreePath, 'reset', '-q', '--hard', base)
    await expect(pickComparison(d, id, 'claude')).rejects.toThrow(
      t('compare.nothingToKeep', { agent: t('vendor.claude') })
    )
    expect(only().decision).toBeNull()
    expect(await worktrees()).toBe(3)
    expect(await pickComparison(d, id, 'grok')).toEqual({ kind: 'kept' })
  })

  it('keeps every result when the worktree of the picked one is gone', async () => {
    const id = await ready()
    const { worktreePath } = state.tasks[1]
    await rm(worktreePath, { recursive: true })
    const goOnTesting = vi.spyOn(d.tests, 'run')
    await expect(pickComparison(d, id, 'codex')).rejects.toThrow(
      t('errors.taskFolderMissing', { path: worktreePath })
    )
    expect(only().decision).toBeNull()
    expect(state.tasks.map(({ id }) => id)).toEqual(AGENTS)
    expect(goOnTesting).toHaveBeenCalledWith(id)
  })

  it('asks again before a pick that would do something else, once the remote is gone', async () => {
    const id = await ready()
    await git('remote', 'remove', 'origin')
    await expect(pickComparison(d, id, 'codex')).rejects.toThrow(t('compare.remoteChanged'))
    expect(only()).toMatchObject({ decision: null })
    expect(only().remote).toBeUndefined()
    expect(await worktrees()).toBe(3)
    expect(await pickComparison(d, id, 'codex')).toEqual({ kind: 'merged' })
  })

  it('stays with the pick when its agent could not be asked, and asks on another try', async () => {
    const id = await ready()
    sent.length = 0
    vi.spyOn(d.sessions, 'sendPrompt').mockRejectedValueOnce(new Error('signed out'))
    await expect(pickComparison(d, id, 'codex')).rejects.toThrow('signed out')
    expect(only().decision).toEqual({ kind: 'keep', agent: 'codex', step: 'asking' })
    await finishComparison(d, id)
    expect(only().decision?.step).toBe('done')
    expect(sent.map(([id]) => id)).toEqual(['codex'])
  })

  it('after a restart goes on deleting, then asks the agent that was kept', async () => {
    await ready()
    sent.length = 0
    only().decision = { kind: 'keep', agent: 'codex', step: 'discarding' }
    await recoverComparisons(d)
    await recoverComparisons(d)
    expect(only().decision?.step).toBe('done')
    expect(await worktrees()).toBe(1)
    expect(sent.map(([id]) => id)).toEqual(['codex'])
  })
})

it('rejecting deletes every result and merges none', async () => {
  const id = await ready()
  await Promise.all([rejectComparison(d, id), rejectComparison(d, id)])
  expect(await main()).toBe(base)
  expect(await branches()).toEqual(['main'])
  expect(await worktrees()).toBe(0)
  expect(state.tasks).toEqual([])
  expect(only()).toMatchObject({ decision: { kind: 'reject', step: 'done' } })
})

describe('after a restart', () => {
  it('finishes a pick whose merge git made before Moly saved it', async () => {
    await ready()
    const { branch } = state.tasks[1]
    only().decision = { kind: 'pick', agent: 'codex', step: 'merging' }
    await git('merge', '-q', '--no-ff', '-m', 'Merge', branch)
    const merge = await main()
    await recoverComparisons(d)
    await recoverComparisons(d)
    expect(await main()).toBe(merge)
    expect(only().decision).toMatchObject({ step: 'done', commit: merge })
    expect(state.tasks.map(({ id }) => id)).toEqual(['codex'])
    await undoLocalMerge(d.localMerge, 'codex')
    expect(await main()).toBe(base)
  })

  it('takes back a pick git never merged and keeps every result', async () => {
    await ready()
    only().decision = { kind: 'pick', agent: 'codex', step: 'merging' }
    await recoverComparisons(d)
    expect(only().decision).toBeNull()
    expect(await worktrees()).toBe(3)
  })

  it('goes on deleting where a half-done deletion stopped', async () => {
    await ready()
    only().decision = { kind: 'reject', step: 'discarding' }
    await git('worktree', 'remove', '--force', state.tasks[0].worktreePath)
    await recoverComparisons(d)
    expect(only().decision?.step).toBe('done')
    expect(await branches()).toEqual(['main'])
  })

  it('marks an agent it had no time to start and sends a text that never went, once', async () => {
    await startComparison(d, input())
    const [claude, codex] = only().members
    delete claude.sent
    Object.assign(codex, { taskId: null, sessionId: null, branch: null })
    sent.length = 0
    await recoverComparisons(d)
    await recoverComparisons(d)
    expect(codex.notStarted).toBe(t('compare.cutOff'))
    expect(sent).toEqual([['claude', 'Add tags to notes']])
  })
})

it('keeps the last turn of each agent, not one that is retried, cut off or of another session', async () => {
  await startComparison(d, input())
  const kept = (): unknown => only().members[0].ended
  await comparedTurnEnded(d, ended('claude', { retrying: true }))
  await comparedTurnEnded(d, ended('claude', { shutdown: true }))
  state.sessions.push(sessionOf('check', { taskId: 'claude', checker: checkerOf('claude') }))
  await comparedTurnEnded(d, { ...ended('claude'), sessionId: 'check' })
  expect(kept()).toBeUndefined()
  await comparedTurnEnded(d, ended('claude', { started: false, error: new Error('No sign-in') }))
  expect(kept()).toMatchObject({ outcome: 'failed', error: 'No sign-in' })
})

describe('what each result changes', () => {
  const line = (added: number, removed: number, path: string): string =>
    `${added}\t${removed}\t${path}`

  it('is counted by git against the shared commit, whatever main does meanwhile', async () => {
    await startComparison(d, input())
    await finish('claude', 'README.md', 'one\ntwo\n')
    await finish('claude', 'with space.txt', 'a\nb\nc\n')
    await writeFile(join(repo, 'README.md'), 'moved on\n')
    await git('commit', '-qam', 'Main moves')
    await writeFile(join(state.tasks[0].worktreePath, 'loose.txt'), 'x\n')
    await comparedTurnEnded(d, ended('claude'))

    const { changes } = only().members[0]
    expect(
      changes?.files.map(({ path, added, removed }) => line(added ?? 0, removed ?? 0, path))
    ).toEqual((await git('diff', '--numstat', base, state.tasks[0].branch)).split('\n'))
    expect(changes).toMatchObject({
      commit: await git('rev-parse', state.tasks[0].branch),
      total: { files: 2, added: 5, removed: 1 },
      uncommitted: 1
    })
  })

  it('stays in the record with the review once the result is discarded', async () => {
    const id = await ready()
    state.sessions[0].work = {
      chain: 'claude',
      unchecked: [],
      items: [
        {
          id: 'W1',
          title: 'Tags',
          state: 'done',
          steps: [{ skill: 'review', status: 'passed', findings: 2 }],
          fixes: 'passed',
          counts: { found: 2, outside: 0, applied: 1, rejected: 1 },
          nudges: 0
        }
      ]
    }
    await rejectComparison(d, id)
    expect(only().members[0]).toMatchObject({
      taskId: null,
      review: { steps: [{ skill: 'review', status: 'passed' }], stuck: false, fixed: 1, left: 1 },
      changes: { total: { files: 1, added: 1, removed: 0 } }
    })
    expect(only().members[1].review).toBeUndefined()
  })
})

describe("the project's own tests", () => {
  const testsOf = (): unknown[] => only().members.map(({ tests }) => tests)
  const useScript = async (): Promise<void> => {
    await writeFile(join(repo, 'package.json'), '{"scripts":{"test":"vitest run"}}')
    await git('add', '.')
    await git('commit', '-qm', 'Tests')
  }
  const everyResultTested = (): Promise<void> =>
    vi.waitFor(() => expect(testsOf().every(Boolean)).toBe(true), {
      timeout: PROCESS_STATE_TIMEOUT_MS
    })
  const firstRunStarted = (): Promise<void> =>
    vi.waitFor(() => expect(runTests).toHaveBeenCalled(), { timeout: PROCESS_STATE_TIMEOUT_MS })
  // Every run asked for so far has ended.
  const settled = async (): Promise<void> => {
    await Promise.all(vi.mocked(d.tests.run).mock.results.map(({ value }) => value))
  }
  // Per run that was stopped, whether its worktree still stood.
  let stoppedInPlace: boolean[]
  const untilAborted: CompareTestsDeps['runTests'] = (_, { cwd, signal }) =>
    new Promise((_, reject) => {
      signal.addEventListener('abort', () => {
        stoppedInPlace.push(existsSync(cwd))
        reject(signal.reason)
      })
    })
  // Makes the edit in the agent's worktree during the first run of its tests.
  const editDuringRun = (agent: AgentKind, edit: (cwd: string) => Promise<void>): void => {
    let edited = false
    runTests.mockImplementation(async (_, { cwd }) => {
      if (!edited && cwd === state.tasks.find(({ id }) => id === agent)?.worktreePath) {
        edited = true
        await edit(cwd)
      }
      return { passed: true, code: 0, output: '' }
    })
  }

  beforeEach(() => {
    stoppedInPlace = []
    vi.spyOn(d.tests, 'run')
  })

  it('run on one result at a time once every agent is at rest, and say what they counted', async () => {
    await useScript()
    let running = 0
    runTests.mockImplementation(async (_, { cwd, onLine }) => {
      expect(++running).toBe(1)
      const failed = cwd === state.tasks[1].worktreePath
      onLine?.(' RUN  v5.0.0 /repo')
      onLine?.(failed ? '      Tests  1 failed | 6 passed (7)' : '      Tests  7 passed (7)')
      await flush()
      running--
      return { passed: !failed, code: failed ? 1 : 0, output: '' }
    })
    await startComparison(d, input())
    await finish('claude')
    await finish('codex')
    expect(runTests).not.toHaveBeenCalled()
    await finish('grok')
    await everyResultTested()
    expect(testsOf()).toMatchObject([
      { result: 'passed', passed: 7, failed: 0 },
      { result: 'failed', passed: 6, failed: 1 },
      { result: 'passed' }
    ])
    expect(runTests).toHaveBeenCalledTimes(3)
    await refreshComparison(d, only().id)
    expect(runTests).toHaveBeenCalledTimes(3)
  })

  it('are never taken as passed when they did not run', async () => {
    await ready()
    await everyResultTested()
    expect(testsOf()).toMatchObject(AGENTS.map(() => ({ result: 'none', why: 'noCommand' })))
    expect(runTests).not.toHaveBeenCalled()
  })

  it.each([
    [{ passed: false, code: null, output: '' }, 'timedOut'],
    [{ passed: false, code: 127, output: 'sh: vitest: command not found' }, 'dependencies']
  ])('say why a run that proves nothing did not count: %j', async (run, why) => {
    await useScript()
    runTests.mockResolvedValue(run)
    await ready()
    await everyResultTested()
    expect(testsOf()[0]).toMatchObject({ result: 'none', why })
  })

  it.each([
    ['too large', ['Tests  99999999999999999999 passed (1)']],
    ['below zero', ['❯ a.test.ts (1 test | 3 failed) 5ms', '✓ b.test.ts (1 test) 5ms']]
  ])('save no count that is %s, as the next start could not read it', async (_, lines) => {
    await useScript()
    runTests.mockImplementation(async (_, { onLine }) => {
      for (const line of ['RUN  v5.0.0 /repo', ...lines]) onLine?.(` ${line}`)
      return { passed: true, code: 0, output: '' }
    })
    await ready()
    await settled()
    expect(testsOf()[0]).toEqual({ result: 'passed', commit: expect.any(String) })
  })

  it('install nothing in a worktree without its packages', async () => {
    await useScript()
    await writeFile(join(repo, 'package-lock.json'), '{}')
    await git('add', '.')
    await git('commit', '-qm', 'Lock')
    await ready()
    await everyResultTested()
    expect(testsOf()[0]).toMatchObject({ result: 'none', why: 'dependencies' })
    expect(runTests).not.toHaveBeenCalled()
  })

  it('run again once the missing packages are there, and not when they already ran', async () => {
    await useScript()
    runTests.mockResolvedValue({ passed: false, code: 127, output: '' })
    const id = await ready()
    await everyResultTested()
    expect(testsOf()[0]).toMatchObject({ result: 'none', why: 'dependencies' })
    runTests.mockClear()
    runTests.mockResolvedValue({ passed: true, code: 0, output: '' })
    await refreshComparison(d, id)
    await settled()
    expect(testsOf()).toMatchObject(AGENTS.map(() => ({ result: 'passed' })))
    await refreshComparison(d, id)
    await settled()
    expect(runTests).toHaveBeenCalledTimes(3)
  })

  it('run on a commit made while they were running, never on the older one alone', async () => {
    await useScript()
    editDuringRun('claude', async (cwd) => {
      await writeFile(join(cwd, 'later.txt'), 'later')
      await runGit(env, cwd, 'add', '.')
      await runGit(env, cwd, 'commit', '-qm', 'Later')
      await refreshComparison(d, only().id)
    })
    await ready()
    await settled()
    const { worktreePath } = state.tasks[0]
    expect(testsOf()[0]).toEqual({
      result: 'passed',
      commit: await runGit(env, worktreePath, 'rev-parse', 'HEAD')
    })
    expect(runTests.mock.calls.filter(([, { cwd }]) => cwd === worktreePath)).toHaveLength(2)
  })

  it('count for nothing when files changed while they were running', async () => {
    await useScript()
    editDuringRun('claude', (cwd) => writeFile(join(cwd, 'tags.txt'), 'edited'))
    const id = await ready()
    await settled()
    expect(testsOf()[0]).toBeUndefined()
    expect(only().members[0].changes?.uncommitted).toBe(1)
    expect(testsOf()[1]).toMatchObject({ result: 'passed' })
    await runGit(env, state.tasks[0].worktreePath, 'commit', '-qam', 'Edited')
    await refreshComparison(d, id)
    await settled()
    expect(testsOf()[0]).toMatchObject({ result: 'passed' })
  })

  it('never use a link to packages that no longer suit the worktree', async () => {
    await useScript()
    await writeFile(join(repo, 'package-lock.json'), '{}')
    await writeFile(join(repo, '.gitignore'), 'node_modules\n')
    await git('add', '.')
    await git('commit', '-qm', 'Lock')
    await mkdir(join(repo, 'node_modules'))
    const id = await ready()
    await settled()
    expect(testsOf()).toMatchObject(AGENTS.map(() => ({ result: 'passed' })))
    runTests.mockClear()
    const { worktreePath } = state.tasks[0]
    await writeFile(join(worktreePath, 'package-lock.json'), '{"changed":true}')
    await runGit(env, worktreePath, 'commit', '-qam', 'Another lockfile')
    await refreshComparison(d, id)
    await settled()
    expect(testsOf()[0]).toMatchObject({ result: 'none', why: 'dependencies' })
    expect(runTests).not.toHaveBeenCalled()
  })

  it('stop when a result is picked', async () => {
    await useScript()
    runTests.mockImplementation(untilAborted)
    const id = await ready()
    await firstRunStarted()
    expect(await pickComparison(d, id, 'claude')).toEqual({ kind: 'merged' })
    expect(testsOf()).toEqual([undefined, undefined, undefined])
    expect(report).not.toHaveBeenCalled()
  })

  it('stop before the other results go, also when a deletion that ended during the pick started them again', async () => {
    await useScript()
    runTests.mockImplementation(untilAborted)
    const id = await ready()
    await firstRunStarted()
    const stop = vi.spyOn(compareTests, 'stop')
    stop.mockImplementationOnce(async (id) => {
      await CompareTests.prototype.stop.call(compareTests, id)
      void compareTests.run(id)
      await vi.waitFor(() => expect(runTests).toHaveBeenCalledTimes(2), {
        timeout: PROCESS_STATE_TIMEOUT_MS
      })
    })
    expect(await pickComparison(d, id, 'codex')).toEqual({ kind: 'merged' })
    expect(stoppedInPlace).toEqual([true, true])
  })

  it('leave a result that is deleted, and go on with the others', async () => {
    await useScript()
    runTests.mockImplementationOnce(untilAborted)
    await ready()
    await firstRunStarted()
    const { store, sessions } = d
    const deps: Parameters<typeof deleteTarget>[0] = {
      store,
      sessions,
      gitEnv: async () => env,
      platform: 'mac',
      secrets: { forgetProjects: vi.fn() },
      tests: compareTests
    }
    const target: DeletionTarget = { kind: 'task', id: 'claude' }
    const { fingerprint } = await deletionPreview(deps, target)
    expect(await deleteTarget(deps, target, fingerprint)).toBeNull()
    expect(stoppedInPlace).toEqual([true])
    await settled()
    expect(testsOf()).toMatchObject([undefined, { result: 'passed' }, { result: 'passed' }])
  })

  it('do not start in a worktree that is being deleted', async () => {
    await useScript()
    await startComparison(d, input())
    await finish('claude')
    await finish('codex')
    await compareTests.keepOutOf(['claude'], async () => {
      await finish('grok')
      await settled()
      const [, codex, grok] = state.tasks
      expect(runTests.mock.calls.map(([, { cwd }]) => cwd)).toEqual([
        codex.worktreePath,
        grok.worktreePath
      ])
    })
  })

  it('do not start once Moly quits', async () => {
    await useScript()
    await startComparison(d, input())
    await finish('claude')
    await finish('codex')
    await compareTests.dispose()
    await finish('grok')
    await settled()
    expect(runTests).not.toHaveBeenCalled()
  })

  it('are gone from a worktree before it is deleted', async () => {
    await useScript()
    const { promise: writing, resolve: startedWriting } = Promise.withResolvers<string>()
    // Told to stop, it goes on writing for a moment.
    const script = `
      const { mkdirSync, writeFileSync } = require('node:fs')
      const folder = process.cwd()
      process.on('SIGTERM', () => setTimeout(process.exit, 200))
      setInterval(() => {
        mkdirSync(folder, { recursive: true })
        writeFileSync(folder + '/' + performance.now(), '')
      }, 1)
      console.log('writing')`
    runTests.mockImplementation((_, o) =>
      runProjectTests([process.execPath, '-e', script], { ...o, onLine: startedWriting })
    )
    const id = await ready()
    await writing
    const { worktreePath } = state.tasks[0]
    await rejectComparison(d, id)
    expect(existsSync(worktreePath)).toBe(false)
    expect(only().decision?.step).toBe('done')
  })
})

function checkerOf(chain: string): NonNullable<AppState['sessions'][number]['checker']> {
  return { chain, item: 'item', step: 'review', reminders: 0 }
}
