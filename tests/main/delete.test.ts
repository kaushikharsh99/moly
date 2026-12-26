import { existsSync } from 'node:fs'
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readlink,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { t } from '../../src/renderer/src/strings/t'
import * as gitModule from '../../src/main/git'
import * as busyFile from '../../src/main/busy-file'
import { deleteTarget, deletionPreview } from '../../src/main/deletion'
import { SessionManager, type SessionManagerDeps } from '../../src/main/agents/session-manager'
import { PromptImageStash } from '../../src/main/agents/prompt-images'
import { StateStore } from '../../src/main/store'
import { setOwnedSecretStore } from '../../src/main/secrets/owned'
import { ProjectSecrets, projectSecretService } from '../../src/main/secrets/project-secrets'
import { memorySecretStore } from '../fixtures/memory-secret-store'
import { createSpace } from '../../src/main/spaces'
import { paths } from '../../src/main/paths'
import { connect } from '../../src/main/outside-apps/connections'
import type { DeletionPreview, DeletionTarget, Task } from '../../src/shared/types'
import type { Platform } from '../../src/shared/platform'
import { ControlledAgent } from '../fixtures/controlled-agent'
import { crlfGitEnv, fixtureGitEnv, runGit } from '../fixtures/git'
import { sessionOf, taskOf } from '../fixtures/session'

vi.mock('electron', () => ({ app: { getPath: () => '/app/data' } }))

vi.mock('../../src/main/agents/acp-session', async () => ({
  AcpSession: (await import('../fixtures/controlled-agent')).ControlledAgent
}))

const logId = '12345678-1234-1234-1234-123456789abc'
let root: string
let repo: string
let env: NodeJS.ProcessEnv
let store: StateStore
let sessions: SessionManager
let logs: SessionManagerDeps['agentLogs']
let platform: Platform
const deps = (): Parameters<typeof deleteTarget>[0] => ({
  store,
  sessions,
  gitEnv: async () => env,
  platform,
  secrets: new ProjectSecrets({ store, refreshIdentities: () => {} }),
  tests: { keepOutOf: (_taskIds, work) => work() }
})
const look = (target: DeletionTarget): Promise<DeletionPreview> => deletionPreview(deps(), target)
const remove = async (target: DeletionTarget): Promise<void> => {
  expect(await deleteTarget(deps(), target, (await look(target)).fingerprint)).toBeNull()
}
const branchRef = async (branch: string): Promise<string> =>
  runGit(env, repo, 'for-each-ref', '--format=%(objectname)', `refs/heads/${branch}`)
const task = (id: string): Task | undefined => store.get().tasks.find((item) => item.id === id)

async function addTask(
  id: string,
  projectId = 'project',
  adopted = false,
  worktree = join(root, 'worktrees', id)
): Promise<string> {
  await runGit(env, repo, 'worktree', 'add', '-b', `moly/${id}`, worktree)
  store.update((draft) => {
    draft.tasks.push(
      taskOf(id, { projectId, worktreePath: worktree, adopted, title: `Task ${id}` })
    )
    draft.sessions.push(sessionOf(`s-${id}`, { taskId: id, acpSessionId: logId }))
  })
  return worktree
}

async function intact(id: string, worktree: string): Promise<void> {
  expect(task(id)).toBeDefined()
  expect(existsSync(worktree)).toBe(true)
  expect(await branchRef(`moly/${id}`)).not.toBe('')
}

beforeEach(async () => {
  platform = 'mac'
  root = await mkdtemp(join(tmpdir(), 'moly-delete-'))
  repo = join(root, 'repo')
  await mkdir(repo)
  env = fixtureGitEnv(root)
  await runGit(env, repo, 'init', '-b', 'main')
  await writeFile(join(repo, 'README.md'), 'fixture\n')
  await runGit(env, repo, 'add', '.')
  await runGit(env, repo, 'commit', '-m', 'initial')
  vi.stubEnv('MOLY_HOME', join(root, 'moly'))
  vi.stubEnv('MOLY_CLAUDE_BASE', join(root, 'claude'))
  vi.stubEnv('MOLY_WORKTREE_ROOT', join(root, 'worktrees'))
  vi.stubEnv('MOLY_USER_DATA', join(root, 'user-data'))
  store = new StateStore(join(root, 'state.json'))
  store.update((draft) => {
    draft.projects.push({
      id: 'project',
      spaceId: draft.spaces[0].id,
      name: 'Repo',
      slug: 'repo',
      repoPath: repo,
      secrets: [],
      overrides: {}
    })
  })
  ControlledAgent.reset()
  logs = {
    target: vi.fn<SessionManagerDeps['agentLogs']['target']>(async (_state, session) =>
      session.acpSessionId ? { agent: 'claude', id: session.acpSessionId, historyBase: root } : null
    ),
    remove: vi.fn<SessionManagerDeps['agentLogs']['remove']>(async (_target, options) => {
      options.deleted()
    })
  }
  sessions = new SessionManager({
    nodeRunner: process.execPath,
    agentLogs: logs,
    store,
    images: new PromptImageStash(join(root, 'images')),
    worktreeRoot: join(root, 'worktrees'),
    handoffsDir: join(root, 'handoffs'),
    pathValue: async () => '',
    notifier: { notify: () => {} },
    emit: () => {},
    gitEnv: async () => env,
    isOnline: () => true,
    memoryUsedPct: async () => 0,
    launchDeps: { baseEnv: env, provision: async () => {} }
  })
})
afterEach(async () => {
  setOwnedSecretStore(null)
  await sessions.shutdown()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

it('previews what a task loses: uncommitted files and commits that only its branch holds', async () => {
  const worktree = await addTask('a')
  await addTask('b')
  await writeFile(join(worktree, 'README.md'), 'changed\n')
  await writeFile(join(worktree, 'new.txt'), 'new\n')
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'pushed')
  await runGit(env, repo, 'update-ref', 'refs/remotes/origin/moly/a', 'refs/heads/moly/a')
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'local one')
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'local two')
  expect(await deletionPreview(deps(), { kind: 'task', id: 'a' })).toMatchObject({
    losses: [{ taskId: 'a', uncommitted: 2, commits: 2 }],
    missingRepos: []
  })
  expect(await deletionPreview(deps(), { kind: 'project', id: 'project' })).toMatchObject({
    losses: [
      { taskId: 'a', uncommitted: 2, commits: 2 },
      { taskId: 'b', uncommitted: 0, commits: 0 }
    ],
    missingRepos: []
  })
})

it('previews the same loss when git answers in CRLF', async () => {
  const worktree = await addTask('a')
  await writeFile(join(worktree, 'new.txt'), 'new\n')
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'local')
  env = await crlfGitEnv(env, root)
  expect(await deletionPreview(deps(), { kind: 'task', id: 'a' })).toMatchObject({
    losses: [{ taskId: 'a', uncommitted: 1, commits: 1 }],
    missingRepos: []
  })
})

it('counts commits held only by branches that go in the same deletion as lost', async () => {
  const worktree = await addTask('a')
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'local')
  await runGit(env, repo, 'branch', 'moly/b', 'moly/a')
  store.update((draft) => {
    draft.tasks.push(taskOf('b', { worktreePath: join(root, 'worktrees', 'b'), title: 'Task b' }))
  })
  expect((await deletionPreview(deps(), { kind: 'task', id: 'a' })).losses).toEqual([
    { taskId: 'a', uncommitted: 0, commits: 0 }
  ])
  expect((await deletionPreview(deps(), { kind: 'project', id: 'project' })).losses).toEqual([
    { taskId: 'a', uncommitted: 0, commits: 1 },
    { taskId: 'b', uncommitted: 0, commits: 1 }
  ])
})

it('previews a task without its worktree folder and reports a check that fails', async () => {
  const worktree = await addTask('a')
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'local')
  await rm(worktree, { recursive: true })
  expect((await deletionPreview(deps(), { kind: 'task', id: 'a' })).losses).toEqual([
    { taskId: 'a', uncommitted: 0, commits: 1 }
  ])
  vi.spyOn(gitModule, 'git').mockRejectedValue(new Error('git broke'))
  expect((await deletionPreview(deps(), { kind: 'task', id: 'a' })).losses).toEqual([
    { taskId: 'a', error: 'git broke' }
  ])
})

const kinds = ['task', 'project', 'space'] as const

async function targetOf(kind: DeletionTarget['kind']): Promise<DeletionTarget> {
  if (kind === 'space') return { kind, id: (await isolatedSpace()).spaceId }
  return { kind, id: kind === 'task' ? 'a' : 'project' }
}

it.each(
  kinds.flatMap((kind) =>
    (
      [
        ['file', { uncommitted: 2, commits: 0 }],
        ['commit', { uncommitted: 1, commits: 1 }],
        ['replacement file', { uncommitted: 1, commits: 0 }]
      ] as const
    ).map(([change, counts]) => [kind, change, counts] as const)
  )
)(
  'a %s with a late %s is kept and previewed again; a second confirmation deletes it',
  async (kind, change, counts) => {
    const target = await targetOf(kind)
    const worktree = await addTask('a')
    await writeFile(join(worktree, 'seen.txt'), 'seen\n')
    const seen = await look(target)
    if (change === 'commit') {
      await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'late')
    } else {
      if (change === 'replacement file') await rm(join(worktree, 'seen.txt'))
      await writeFile(join(worktree, 'late.txt'), 'late\n')
    }
    const changed = await deleteTarget(deps(), target, seen.fingerprint)
    expect(changed?.losses).toEqual([{ taskId: 'a', ...counts }])
    await intact('a', worktree)
    expect(store.get().sessions).toHaveLength(1)
    expect(logs.remove).not.toHaveBeenCalled()
    expect(await deleteTarget(deps(), target, changed?.fingerprint ?? '')).toBeNull()
    expect(task('a')).toBeUndefined()
    expect(existsSync(worktree)).toBe(false)
    expect(await branchRef('moly/a')).toBe('')
  }
)

it.each(['project', 'space'] as const)(
  'a %s that gained a worktree after its preview is kept whole',
  async (kind) => {
    const target = await targetOf(kind)
    const a = await addTask('a')
    const seen = await look(target)
    const late = await addTask('late')
    const changed = await deleteTarget(deps(), target, seen.fingerprint)
    expect(changed?.losses.map(({ taskId }) => taskId)).toEqual(['a', 'late'])
    await intact('a', a)
    await intact('late', late)
  }
)

it('a late commit on a detached HEAD is kept until it is confirmed', async () => {
  const worktree = await addTask('a')
  await runGit(env, worktree, 'checkout', '--detach')
  const target = await targetOf('task')
  const seen = await look(target)
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'late')
  const changed = await deleteTarget(deps(), target, seen.fingerprint)
  expect(changed?.losses).toEqual([{ taskId: 'a', uncommitted: 0, commits: 1 }])
  await intact('a', worktree)
  expect(await deleteTarget(deps(), target, changed?.fingerprint ?? '')).toBeNull()
  expect(existsSync(worktree)).toBe(false)
})

it('commits on the detached HEAD of a worktree missing with its parent folders count as lost', async () => {
  await mkdir(join(root, 'real'))
  await symlink(join(root, 'real'), join(root, 'linked'))
  const worktree = await addTask('a', 'project', false, join(root, 'linked', 'space', 'repo', 'a'))
  await runGit(env, worktree, 'checkout', '--detach')
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'detached')
  await rm(join(root, 'real', 'space'), { recursive: true })
  expect((await look({ kind: 'task', id: 'a' })).losses).toEqual([
    { taskId: 'a', uncommitted: 0, commits: 1 }
  ])
})

it('reordering the sidebar after the preview does not ask again', async () => {
  const target = await targetOf('project')
  await addTask('a')
  await addTask('b')
  const seen = await look(target)
  store.update((draft) => {
    draft.tasks.reverse()
  })
  expect(await deleteTarget(deps(), target, seen.fingerprint)).toBeNull()
})

it('a space that gained an empty project after its preview is kept', async () => {
  const target = await targetOf('space')
  const seen = await look(target)
  store.update((draft) => {
    draft.projects.push({ ...draft.projects[0], id: 'late', name: 'Late', slug: 'late' })
  })
  expect(await deleteTarget(deps(), target, seen.fingerprint)).not.toBeNull()
  expect(store.get().projects.map(({ id }) => id)).toEqual(['project', 'late'])
})

it('a repository folder that goes after the preview asks again', async () => {
  await addTask('a')
  const target = await targetOf('task')
  const seen = await look(target)
  await rm(repo, { recursive: true })
  const changed = await deleteTarget(deps(), target, seen.fingerprint)
  expect(changed?.missingRepos).toEqual(['project'])
  expect(store.get().sessions).toHaveLength(1)
  expect(task('a')).toBeDefined()
})

it.each(kinds)(
  'a %s that cannot be checked is kept with its sessions, even when its preview failed too',
  async (kind) => {
    const target = await targetOf(kind)
    const worktree = await addTask('a')
    const original = gitModule.git
    const spy = vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
      if (args[0] === 'status') throw new Error('git broke')
      return original(cwd, args, gitEnv)
    })
    const seen = await look(target)
    await expect(deleteTarget(deps(), target, seen.fingerprint)).rejects.toThrow(
      t('errors.delete.checkFailed', { task: 'Task a', reason: 'git broke' })
    )
    await intact('a', worktree)
    expect(store.get().sessions).toHaveLength(1)
    spy.mockRestore()
    const changed = await deleteTarget(deps(), target, seen.fingerprint)
    expect(changed?.losses).toEqual([{ taskId: 'a', uncommitted: 0, commits: 0 }])
    await intact('a', worktree)
  }
)

it('on Windows a removal cut short after .git went lists what is left; deleting again finishes', async () => {
  platform = 'windows'
  const worktree = await addTask('a')
  const original = gitModule.git
  vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
    if (args[0] === 'worktree' && args[1] === 'remove') {
      await rm(join(worktree, '.git'), { force: true })
      throw new Error('Permission denied')
    }
    return original(cwd, args, gitEnv)
  })
  const held = vi
    .spyOn(busyFile, 'removeFolder')
    .mockRejectedValueOnce(Object.assign(new Error('EBUSY: busy'), { code: 'EBUSY' }))
  await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow()
  expect(held).toHaveBeenCalled()
  expect((await look({ kind: 'task', id: 'a' })).losses).toEqual([
    { taskId: 'a', uncommitted: 1, commits: 0 }
  ])
  await remove({ kind: 'task', id: 'a' })
  expect(task('a')).toBeUndefined()
  expect(existsSync(worktree)).toBe(false)
})

it.each([false, true])(
  'deletes a task (adopted %s): sessions as Remove does, then worktree and local branch; remote ref and repository stay',
  async (adopted) => {
    const worktree = await addTask('a', 'project', adopted)
    await addTask('b')
    await writeFile(join(worktree, 'unsaved.txt'), 'gone\n')
    await runGit(env, repo, 'update-ref', 'refs/remotes/origin/moly/a', 'refs/heads/moly/a')
    await runGit(env, repo, 'config', 'branch.moly/a.remote', 'origin')
    await mkdir(join(root, 'handoffs'))
    const handover = join(root, 'handoffs', 's-a-1.md')
    await writeFile(handover, 'handover')
    vi.mocked(logs.remove).mockImplementation(async (_target, options) => {
      expect(existsSync(worktree)).toBe(true)
      options.deleted()
    })
    store.update((draft) => {
      draft.settings.openedSessions = ['s-a', 's-b']
    })
    await remove({ kind: 'task', id: 'a' })
    expect(store.get().settings.openedSessions).toEqual(['s-b'])
    expect(logs.remove).toHaveBeenCalledTimes(1)
    expect(existsSync(handover)).toBe(false)
    expect(existsSync(worktree)).toBe(false)
    expect(await branchRef('moly/a')).toBe('')
    expect(await runGit(env, repo, 'rev-parse', 'refs/remotes/origin/moly/a')).not.toBe('')
    await expect(
      runGit(env, repo, 'config', '--get-regexp', '^branch\\.moly/a\\.')
    ).rejects.toThrow()
    expect(await readFile(join(repo, 'README.md'), 'utf8')).toBe('fixture\n')
    expect(store.get().tasks.map(({ id }) => id)).toEqual(['b'])
    expect(store.get().sessions.map(({ id }) => id)).toEqual(['s-b'])
  }
)

it('refuses a task with a running turn and deletes nothing', async () => {
  const worktree = await addTask('a')
  await sessions.sendPrompt('s-a', 'HOLD')
  const agent = ControlledAgent.instances[0]
  await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(
    t('errors.delete.refused', { task: 'Task a', reason: t('errors.taskRemovalBusy') })
  )
  await intact('a', worktree)
  expect(store.get().sessions).toHaveLength(1)
  expect(logs.remove).not.toHaveBeenCalled()
  const ended = new Promise<void>((resolve) => {
    const off = sessions.onTurnEnd(() => {
      off()
      resolve()
    })
  })
  agent.release()
  await ended
})

it('deletes a task whose agent is still starting: the start is stopped, then the worktree goes', async () => {
  const worktree = await addTask('a')
  const gate = ControlledAgent.hold('session/load')
  const opening = expect(sessions.openSession('s-a')).rejects.toThrow()
  await gate.reached.promise
  const dispose = vi.spyOn(ControlledAgent.instances[0], 'dispose')
  await remove({ kind: 'task', id: 'a' })
  await opening
  expect(dispose).toHaveBeenCalled()
  expect(store.get().sessions).toEqual([])
  expect(task('a')).toBeUndefined()
  expect(existsSync(worktree)).toBe(false)
  expect(await branchRef('moly/a')).toBe('')
})

it('a lock for other work still refuses a task whose agent is starting', async () => {
  await addTask('a')
  const gate = ControlledAgent.hold('session/load')
  const opening = sessions.openSession('s-a')
  await gate.reached.promise
  expect(() => sessions.lockTask('a', 'localMerge.locked')).toThrow(t('errors.taskRemovalBusy'))
  gate.release.resolve()
  await opening
})

it('refuses a second deletion and a new session while a task is being deleted', async () => {
  await addTask('a')
  vi.mocked(logs.remove).mockImplementationOnce(async (_target, options) => {
    await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(t('errors.delete.another'))
    await expect(sessions.createSession('a', 'claude')).rejects.toThrow(
      t('errors.delete.inProgress')
    )
    options.deleted()
  })
  await remove({ kind: 'task', id: 'a' })
  expect(store.get().tasks).toEqual([])
})

it('a session removal that fails part way keeps the worktree, branch and task; deleting again finishes', async () => {
  const worktree = await addTask('a')
  vi.mocked(logs.remove).mockImplementationOnce(async (_target, options) => {
    options.deleted()
    throw new Error('log locked')
  })
  await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(
    t('errors.delete.sessionsFailed', { task: 'Task a', message: 'log locked' })
  )
  await intact('a', worktree)
  expect(store.get().sessions[0].removing).toBe(true)
  await remove({ kind: 'task', id: 'a' })
  expect(store.get().tasks).toEqual([])
  expect(store.get().sessions).toEqual([])
  expect(existsSync(worktree)).toBe(false)
})

it('never deletes a folder that is not a worktree of the repository; once it is gone, deleting again finishes', async () => {
  const folder = join(root, 'elsewhere')
  await mkdir(folder)
  await runGit(env, folder, 'init')
  await writeFile(join(folder, 'keep.txt'), 'keep')
  await runGit(env, repo, 'branch', 'moly/a')
  store.update((draft) => {
    draft.tasks.push(taskOf('a', { worktreePath: folder, title: 'Task a' }))
    draft.sessions.push(sessionOf('s-a', { taskId: 'a', acpSessionId: logId }))
  })
  await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(
    t('errors.delete.notWorktree', { path: folder, repo, task: 'Task a' })
  )
  expect(await readFile(join(folder, 'keep.txt'), 'utf8')).toBe('keep')
  expect(store.get().sessions).toHaveLength(1)
  expect(task('a')).toBeDefined()
  expect(await branchRef('moly/a')).not.toBe('')
  await rm(folder, { recursive: true })
  await remove({ kind: 'task', id: 'a' })
  expect(store.get().tasks).toEqual([])
  expect(await branchRef('moly/a')).toBe('')
})

it('a worktree that git cannot remove keeps the task without its sessions; deleting again finishes', async () => {
  const worktree = await addTask('a')
  const original = gitModule.git
  const spy = vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
    if (args[0] === 'worktree' && args[1] === 'remove') throw new Error('index locked')
    return original(cwd, args, gitEnv)
  })
  await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(
    t('errors.delete.worktreeFailed', { task: 'Task a', path: worktree, message: 'index locked' })
  )
  await intact('a', worktree)
  expect(store.get().sessions).toEqual([])
  spy.mockRestore()
  await remove({ kind: 'task', id: 'a' })
  expect(store.get().tasks).toEqual([])
  expect(existsSync(worktree)).toBe(false)
})

it('on Windows a worktree git cannot remove is removed directly and pruned from git', async () => {
  platform = 'windows'
  const worktree = await addTask('a')
  const original = gitModule.git
  const calls: string[] = []
  vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
    calls.push(args.slice(0, 2).join(' '))
    if (args[0] === 'worktree' && args[1] === 'remove') throw new Error('Permission denied')
    return original(cwd, args, gitEnv)
  })
  await remove({ kind: 'task', id: 'a' })
  expect(calls).toContain('worktree prune')
  expect(existsSync(worktree)).toBe(false)
  expect(await runGit(env, repo, 'worktree', 'list', '--porcelain')).not.toContain(worktree)
  expect(store.get().tasks).toEqual([])
  expect(await branchRef('moly/a')).toBe('')
})

it("on Windows a direct removal that fails for another reason reports git's own reason", async () => {
  platform = 'windows'
  const worktree = await addTask('a')
  const original = gitModule.git
  vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
    if (args[0] === 'worktree' && args[1] === 'remove') throw new Error('Permission denied')
    return original(cwd, args, gitEnv)
  })
  vi.spyOn(busyFile, 'removeFolder').mockRejectedValue(
    Object.assign(new Error('EIO: i/o error'), { code: 'EIO' })
  )
  await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(
    t('errors.delete.worktreeFailed', {
      task: 'Task a',
      path: worktree,
      message: 'Permission denied'
    })
  )
  await intact('a', worktree)
})

it("drops the worktree's node_modules link before git removes the worktree; the main folder's packages stay", async () => {
  const worktree = await addTask('a')
  await mkdir(join(repo, 'node_modules', 'left-pad'), { recursive: true })
  await writeFile(join(repo, 'node_modules', 'left-pad', 'index.js'), 'pad\n')
  await symlink(join(repo, 'node_modules'), join(worktree, 'node_modules'))
  const original = gitModule.git
  const linkAtRemove: boolean[] = []
  vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
    if (args[0] === 'worktree' && args[1] === 'remove') {
      linkAtRemove.push(existsSync(join(worktree, 'node_modules')))
    }
    return original(cwd, args, gitEnv)
  })
  await remove({ kind: 'task', id: 'a' })
  expect(linkAtRemove).toEqual([false])
  expect(existsSync(worktree)).toBe(false)
  expect(await readFile(join(repo, 'node_modules', 'left-pad', 'index.js'), 'utf8')).toBe('pad\n')
})

it('a branch that cannot be deleted stays and is named; the task is dropped with its worktree', async () => {
  const worktree = await addTask('a')
  const original = gitModule.git
  vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
    if (args[0] === 'branch' && args[1] === '-D') throw new Error('ref locked')
    return original(cwd, args, gitEnv)
  })
  await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(
    t('errors.delete.branchKept', { task: 'Task a', branch: 'moly/a', message: 'ref locked' })
  )
  expect(store.get().tasks).toEqual([])
  expect(existsSync(worktree)).toBe(false)
  expect(await branchRef('moly/a')).not.toBe('')
})

it('deletes a project: each of its tasks, then the project; its repository folder and other projects stay', async () => {
  store.update((draft) => {
    draft.projects.push({ ...draft.projects[0], id: 'other', name: 'Other', slug: 'other' })
  })
  const a = await addTask('a')
  const b = await addTask('b')
  await addTask('c', 'other')
  await remove({ kind: 'project', id: 'project' })
  expect(existsSync(a) || existsSync(b)).toBe(false)
  expect(await branchRef('moly/a')).toBe('')
  expect(await branchRef('moly/b')).toBe('')
  expect(store.get().projects.map(({ id }) => id)).toEqual(['other'])
  expect(store.get().tasks.map(({ id }) => id)).toEqual(['c'])
  expect(existsSync(join(repo, '.git'))).toBe(true)
  expect(await readFile(join(repo, 'README.md'), 'utf8')).toBe('fixture\n')
})

it('deletes the secret values of a deleted project; one it cannot delete keeps the project and its name', async () => {
  const secrets = memorySecretStore()
  setOwnedSecretStore(secrets.store)
  const service = projectSecretService('project')
  secrets.values.set(`${service}|A_KEY`, 'a')
  secrets.values.set(`${service}|B_KEY`, 'b')
  store.update((draft) => {
    draft.projects[0].secrets = [
      { name: 'A_KEY', revision: 1 },
      { name: 'B_KEY', revision: 1 }
    ]
  })
  secrets.failRemove.add('B_KEY')
  await expect(remove({ kind: 'project', id: 'project' })).rejects.toThrow(
    t('errors.delete.secretFailed', { project: 'Repo', name: 'B_KEY', reason: 'locked' })
  )
  expect(store.get().projects[0].secrets).toEqual([{ name: 'B_KEY', revision: 1 }])
  expect([...secrets.values.keys()]).toEqual([`${service}|B_KEY`])

  secrets.failRemove.clear()
  await remove({ kind: 'project', id: 'project' })
  expect(store.get().projects).toEqual([])
  expect(secrets.values.size).toBe(0)
})

it('a project whose second task fails stays with that task and the next; the first is gone', async () => {
  const a = await addTask('a')
  const b = await addTask('b')
  const c = await addTask('c')
  const original = gitModule.git
  vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
    if (args[0] === 'worktree' && args[1] === 'remove' && args.at(-1)?.endsWith('/b'))
      throw new Error('index locked')
    return original(cwd, args, gitEnv)
  })
  await expect(remove({ kind: 'project', id: 'project' })).rejects.toThrow(
    t('errors.delete.worktreeFailed', { task: 'Task b', path: b, message: 'index locked' })
  )
  expect(task('a')).toBeUndefined()
  expect(existsSync(a)).toBe(false)
  await intact('b', b)
  await intact('c', c)
  expect(store.get().sessions.map(({ id }) => id)).toEqual(['s-c'])
  expect(store.get().projects.map(({ id }) => id)).toEqual(['project'])
})

it.each(['project', 'space'] as const)(
  'refuses a %s with a running task and deletes none of its tasks',
  async (kind) => {
    let spaceId = ''
    store.update((draft) => {
      spaceId = createSpace(draft, 'Pet').id
      draft.projects[0].spaceId = spaceId
    })
    const a = await addTask('a')
    const b = await addTask('b')
    await sessions.sendPrompt('s-b', 'HOLD')
    const agent = ControlledAgent.instances[0]
    await expect(remove({ kind, id: kind === 'project' ? 'project' : spaceId })).rejects.toThrow(
      t('errors.delete.refused', { task: 'Task b', reason: t('errors.taskRemovalBusy') })
    )
    await intact('a', a)
    await intact('b', b)
    expect(store.get().projects).toHaveLength(1)
    expect(store.get().spaces).toHaveLength(2)
    expect(logs.remove).not.toHaveBeenCalled()
    await remove({ kind: 'task', id: 'a' })
    expect(task('a')).toBeUndefined()
    const ended = new Promise<void>((resolve) => {
      const off = sessions.onTurnEnd(() => {
        off()
        resolve()
      })
    })
    agent.release()
    await ended
  }
)

it('a project that gains a task while it is being deleted stays and says so', async () => {
  await addTask('a')
  vi.mocked(logs.remove).mockImplementationOnce(async (_target, options) => {
    options.deleted()
    store.update((draft) => {
      draft.tasks.push(taskOf('late', { worktreePath: join(root, 'late') }))
    })
  })
  await expect(remove({ kind: 'project', id: 'project' })).rejects.toThrow(
    t('errors.delete.addedDuring', { name: 'Repo' })
  )
  expect(store.get().projects).toHaveLength(1)
  expect(store.get().tasks.map(({ id }) => id)).toEqual(['late'])
})

it('a space that gains a project while it is being deleted keeps its folders and says so', async () => {
  const space = await isolatedSpace()
  await addTask('a')
  vi.mocked(logs.remove).mockImplementationOnce(async (_target, options) => {
    options.deleted()
    store.update((draft) => {
      draft.projects.push({ ...draft.projects[0], id: 'late', name: 'Late', slug: 'late' })
    })
  })
  await expect(remove({ kind: 'space', id: space.spaceId })).rejects.toThrow(
    t('errors.delete.addedDuring', { name: 'Pet' })
  )
  expect(store.get().spaces).toHaveLength(2)
  expect(store.get().projects.map(({ id }) => id)).toEqual(['late'])
  expect(existsSync(space.strictHome)).toBe(true)
  expect(existsSync(space.config)).toBe(true)
  expect((await lstat(join(space.account, 'skills'))).isSymbolicLink()).toBe(true)
})

it('refuses to delete the last space', async () => {
  const [space] = store.get().spaces
  await expect(remove({ kind: 'space', id: space.id })).rejects.toThrow(t('delete.lastSpace'))
  expect(store.get().spaces).toHaveLength(1)
  expect(store.get().projects).toHaveLength(1)
})

async function isolatedSpace(): Promise<{
  spaceId: string
  strictHome: string
  config: string
  history: string
  account: string
  outside: string
}> {
  let spaceId = ''
  store.update((draft) => {
    const space = createSpace(draft, 'Pet')
    spaceId = space.id
    draft.projects[0].spaceId = space.id
  })
  const strictHome = paths.strictHome(spaceId)
  const config = paths.spaceConfigRoot(spaceId)
  const history = paths.spaceHistoryBase(spaceId)
  const account = join(root, 'accounts', 'claude', 'pet')
  const outside = join(root, 'real-home', '.gitconfig')
  await mkdir(join(root, 'real-home'), { recursive: true })
  await writeFile(outside, 'real')
  await mkdir(strictHome, { recursive: true })
  await symlink(outside, join(strictHome, '.gitconfig'))
  await mkdir(join(config, 'claude', 'skills'), { recursive: true })
  await mkdir(join(history, 'projects'), { recursive: true })
  await mkdir(account, { recursive: true })
  await writeFile(join(account, '.credentials.json'), 'signed in')
  await symlink(join(config, 'claude', 'skills'), join(account, 'skills'))
  await symlink(outside, join(account, 'CLAUDE.md'))
  store.update((draft) => {
    const space = draft.spaces.find(({ id }) => id === spaceId)
    if (!space) throw new Error('space missing')
    space.configMode = 'own'
    space.ownConfigDir = config
    space.strictMode = true
    space.identity.claudeAccountIds = ['pet']
    draft.aiAccounts.push({
      id: 'pet',
      vendor: 'claude',
      label: 'Pet',
      email: null,
      configDir: account,
      createdAt: ''
    })
  })
  return { spaceId, strictHome, config, history, account, outside }
}

it("deletes a space: its projects' tasks, its strict home and own config; accounts, history and the other space stay", async () => {
  const space = await isolatedSpace()
  const a = await addTask('a')
  const [kept] = store.get().spaces
  store.update((draft) => {
    let connections = draft.outsideApps.connections
    for (const spaceId of [space.spaceId, kept.id]) {
      connections = connect(
        connections,
        { id: spaceId, label: 'Claude', spaceId },
        new Uint8Array(32).fill(spaceId === kept.id ? 1 : 2),
        new Date('2026-12-10T09:00:00Z')
      ).connections
    }
    draft.outsideApps = { enabled: true, connections }
  })
  store.rememberSelection({ spaceId: space.spaceId, taskId: 'a', sessionId: 's-a' })
  await remove({ kind: 'space', id: space.spaceId })
  expect(store.get().settings.openedSessions).toEqual([])
  expect(store.get().spaces.map(({ id }) => id)).toEqual([kept.id])
  expect(store.get().outsideApps.connections.map(({ spaceId }) => spaceId)).toEqual([kept.id])
  expect(store.get().projects).toEqual([])
  expect(store.get().tasks).toEqual([])
  expect(existsSync(a)).toBe(false)
  expect(existsSync(space.strictHome)).toBe(false)
  expect(existsSync(space.config)).toBe(false)
  expect(await readFile(space.outside, 'utf8')).toBe('real')
  expect(existsSync(join(space.history, 'projects'))).toBe(true)
  expect(await readFile(join(space.account, '.credentials.json'), 'utf8')).toBe('signed in')
  await expect(lstat(join(space.account, 'skills'))).rejects.toThrow()
  expect(await readlink(join(space.account, 'CLAUDE.md'))).toBe(space.outside)
  expect(store.get().aiAccounts.map(({ id }) => id)).toEqual(['pet'])
  expect(existsSync(join(repo, 'README.md'))).toBe(true)
})

it("deleting a space removes its browser data and keeps the other space's", async () => {
  const space = await isolatedSpace()
  const [kept] = store.get().spaces
  const partitions = join(root, 'user-data', 'Partitions')
  for (const id of [space.spaceId, kept.id])
    await mkdir(join(partitions, `space-${id}`), { recursive: true })
  await remove({ kind: 'space', id: space.spaceId })
  expect(existsSync(join(partitions, `space-${space.spaceId}`))).toBe(false)
  expect(existsSync(join(partitions, `space-${kept.id}`))).toBe(true)
})

it('a space folder that cannot be deleted keeps the space, now empty; deleting again finishes', async () => {
  const space = await isolatedSpace()
  await addTask('a')
  const homes = join(root, 'moly', 'homes')
  await chmod(homes, 0o555)
  try {
    await expect(remove({ kind: 'space', id: space.spaceId })).rejects.toThrow(
      t('errors.delete.folderFailed', { path: space.strictHome, message: '' }).split(':')[0]
    )
    expect(store.get().spaces).toHaveLength(2)
    expect(store.get().projects).toEqual([])
    expect(store.get().tasks).toEqual([])
  } finally {
    await chmod(homes, 0o755)
  }
  await remove({ kind: 'space', id: space.spaceId })
  expect(store.get().spaces).toHaveLength(1)
  expect(existsSync(space.strictHome)).toBe(false)
})

it('an account link that cannot be removed keeps the space and its folders; deleting again finishes', async () => {
  const space = await isolatedSpace()
  await addTask('a')
  await chmod(space.account, 0o555)
  try {
    await expect(remove({ kind: 'space', id: space.spaceId })).rejects.toThrow(
      t('errors.delete.linkFailed', { account: 'Pet', message: '' }).split(':')[0]
    )
    expect(store.get().spaces).toHaveLength(2)
    expect(store.get().projects).toEqual([])
    expect(existsSync(space.config)).toBe(true)
  } finally {
    await chmod(space.account, 0o755)
  }
  await remove({ kind: 'space', id: space.spaceId })
  expect(store.get().spaces).toHaveLength(1)
  await expect(lstat(join(space.account, 'skills'))).rejects.toThrow()
  expect(await readFile(join(space.account, '.credentials.json'), 'utf8')).toBe('signed in')
})

const spaceWorktrees = (spaceId: string): string =>
  join(root, 'worktrees', store.get().spaces.find(({ id }) => id === spaceId)?.slug ?? '')

it.each(['project', 'space'] as const)(
  "a %s whose repository folder is gone: the preview says so; deleting drops its tasks, sessions and only Moly Lab's own worktree folders",
  async (kind) => {
    const space = await isolatedSpace()
    const own = await addTask(
      'a',
      'project',
      false,
      join(spaceWorktrees(space.spaceId), 'repo', 'a')
    )
    await writeFile(join(own, 'draft.txt'), 'unsaved\n')
    const outside = join(root, 'elsewhere')
    await mkdir(outside)
    await writeFile(join(outside, 'keep.txt'), 'keep')
    const sibling = join(spaceWorktrees(space.spaceId), 'other', 'x', 'keep.txt')
    await mkdir(dirname(sibling), { recursive: true })
    await writeFile(sibling, 'keep')
    store.update((draft) => {
      draft.tasks.push(
        taskOf('b', { worktreePath: outside, title: 'Task b' }),
        taskOf('c', { worktreePath: join(dirname(own), 'gone'), title: 'Task c' }),
        taskOf('d', { worktreePath: spaceWorktrees(space.spaceId), title: 'Task d' }),
        taskOf('e', { worktreePath: join(root, 'worktrees'), title: 'Task e' })
      )
      draft.sessions.push(sessionOf('s-b', { taskId: 'b', acpSessionId: logId }))
    })
    await rm(repo, { recursive: true })
    const target = { kind, id: kind === 'project' ? 'project' : space.spaceId }
    expect(await deletionPreview(deps(), target)).toMatchObject({
      losses: [],
      missingRepos: ['project']
    })
    expect(await deletionPreview(deps(), { kind: 'task', id: 'a' })).toMatchObject({
      losses: [],
      missingRepos: ['project']
    })
    await remove(target)
    expect(store.get().projects).toEqual([])
    expect(store.get().tasks).toEqual([])
    expect(store.get().sessions).toEqual([])
    expect(logs.remove).toHaveBeenCalledTimes(2)
    expect(existsSync(own)).toBe(false)
    expect(await readFile(join(outside, 'keep.txt'), 'utf8')).toBe('keep')
    expect(await readFile(sibling, 'utf8')).toBe('keep')
    expect(store.get().spaces).toHaveLength(kind === 'project' ? 2 : 1)
  }
)

it('a worktree folder that cannot be removed without its repository keeps the task; deleting again finishes', async () => {
  const space = await isolatedSpace()
  const own = await addTask('a', 'project', false, join(spaceWorktrees(space.spaceId), 'repo', 'a'))
  await rm(repo, { recursive: true })
  await chmod(dirname(own), 0o555)
  try {
    await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(
      t('errors.delete.worktreeFailed', { task: 'Task a', path: own, message: '' }).split(':')[0]
    )
    expect(task('a')).toBeDefined()
  } finally {
    await chmod(dirname(own), 0o755)
  }
  await remove({ kind: 'task', id: 'a' })
  expect(store.get().tasks).toEqual([])
  expect(existsSync(own)).toBe(false)
})

it('a repository path that is a file counts as gone; one that cannot be read counts as present', async () => {
  await addTask('a')
  const file = join(root, 'file')
  await writeFile(file, '')
  const locked = join(root, 'locked')
  await mkdir(locked)
  const repoPathIs = (repoPath: string): void => {
    store.update((draft) => {
      draft.projects[0].repoPath = repoPath
    })
  }
  repoPathIs(file)
  expect((await deletionPreview(deps(), { kind: 'task', id: 'a' })).missingRepos).toEqual([
    'project'
  ])
  repoPathIs(join(locked, 'repo'))
  await chmod(locked, 0o000)
  try {
    const preview = await deletionPreview(deps(), { kind: 'task', id: 'a' })
    expect(preview.missingRepos).toEqual([])
    expect(preview.losses).toEqual([{ taskId: 'a', error: expect.any(String) }])
  } finally {
    await chmod(locked, 0o755)
  }
})

it('a repository folder that goes during deletion is named as the repository folder; deleting again finishes', async () => {
  const worktree = await addTask(
    'a',
    'project',
    false,
    join(spaceWorktrees(store.get().spaces[0].id), 'repo', 'a')
  )
  const original = gitModule.git
  vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, gitEnv) => {
    if (args[0] === 'worktree' && args[1] === 'remove') await rm(repo, { recursive: true })
    return original(cwd, args, gitEnv)
  })
  await expect(remove({ kind: 'task', id: 'a' })).rejects.toThrow(
    t('errors.delete.worktreeFailed', {
      task: 'Task a',
      path: worktree,
      message: t('errors.delete.repoMissing', { path: repo })
    })
  )
  expect(task('a')).toBeDefined()
  await remove({ kind: 'task', id: 'a' })
  expect(store.get().tasks).toEqual([])
  expect(existsSync(worktree)).toBe(false)
})

it('refuses a deletion while another one runs, even of something else', async () => {
  store.update((draft) => {
    draft.projects.push({ ...draft.projects[0], id: 'other', name: 'Other', slug: 'other' })
  })
  await addTask('a')
  const c = await addTask('c', 'other')
  vi.mocked(logs.remove).mockImplementationOnce(async (_target, options) => {
    await expect(remove({ kind: 'task', id: 'c' })).rejects.toThrow(t('errors.delete.another'))
    options.deleted()
  })
  await remove({ kind: 'project', id: 'project' })
  expect(store.get().projects.map(({ id }) => id)).toEqual(['other'])
  await intact('c', c)
  await remove({ kind: 'task', id: 'c' })
  expect(store.get().tasks).toEqual([])
})

it("deleting a space removes Moly Lab's empty per-space folders and no other space's", async () => {
  const space = await isolatedSpace()
  const worktrees = spaceWorktrees(space.spaceId)
  await addTask('a', 'project', false, join(worktrees, 'repo', 'a'))
  await mkdir(join(worktrees, 'moved'))
  await rm(join(space.history, 'projects'), { recursive: true })
  const [kept] = store.get().spaces
  const keptWorktrees = join(root, 'worktrees', kept.slug)
  await mkdir(keptWorktrees, { recursive: true })
  await remove({ kind: 'space', id: space.spaceId })
  expect(existsSync(worktrees)).toBe(false)
  expect(existsSync(join(root, 'moly', 'spaces', space.spaceId))).toBe(false)
  expect(existsSync(keptWorktrees)).toBe(true)
  expect(existsSync(join(root, 'worktrees'))).toBe(true)
})

it('a per-space folder that still holds something stays', async () => {
  const space = await isolatedSpace()
  const leftover = join(spaceWorktrees(space.spaceId), 'repo', 'notes.txt')
  await addTask('a', 'project', false, join(spaceWorktrees(space.spaceId), 'repo', 'a'))
  await writeFile(leftover, 'keep')
  await remove({ kind: 'space', id: space.spaceId })
  expect(await readFile(leftover, 'utf8')).toBe('keep')
  expect(existsSync(join(space.history, 'projects'))).toBe(true)
})

it.each([
  ['listed', 0o000, (worktrees: string) => worktrees],
  ['removed', 0o555, (worktrees: string) => join(worktrees, 'repo')]
])(
  'a per-space worktree folder that cannot be %s keeps the space, now empty; deleting again finishes',
  async (_, mode, failedOf) => {
    const space = await isolatedSpace()
    const worktrees = spaceWorktrees(space.spaceId)
    await addTask('a', 'project', false, join(worktrees, 'repo', 'a'))
    await remove({ kind: 'project', id: 'project' })
    await chmod(worktrees, mode)
    try {
      await expect(remove({ kind: 'space', id: space.spaceId })).rejects.toThrow(
        t('errors.delete.folderFailed', { path: failedOf(worktrees), message: '' }).split(':')[0]
      )
      expect(store.get().spaces).toHaveLength(2)
    } finally {
      await chmod(worktrees, 0o755)
    }
    await remove({ kind: 'space', id: space.spaceId })
    expect(store.get().spaces).toHaveLength(1)
    expect(existsSync(worktrees)).toBe(false)
  }
)

it('deletes a space without touching the Higgsfield connection it used', async () => {
  let id = ''
  const connection = { id: 'higgsfield', label: 'Higgsfield', signedOut: false, createdAt: '' }
  store.update((draft) => {
    const space = createSpace(draft, 'Connected')
    id = space.id
    space.identity.higgsfieldAccountId = connection.id
    draft.higgsfieldAccounts.push(connection)
  })
  await remove({ kind: 'space', id })
  expect(store.get().spaces.some((space) => space.id === id)).toBe(false)
  expect(store.get().higgsfieldAccounts).toEqual([connection])
})
