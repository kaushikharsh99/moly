import { createHash } from 'node:crypto'
import { readdir, realpath, rmdir, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type {
  AiAccount,
  AppState,
  DeletionPreview,
  DeletionTarget,
  Project,
  Space,
  Task,
  TaskLoss
} from '../shared/types'
import { dropBrokenComparisons } from '../shared/comparison'
import { deletionProjects, deletionRefusal, deletionTasks } from '../shared/deletion'
import { messageOf } from '../shared/errors'
import { t } from '../renderer/src/strings/t'
import type { SessionManager, TaskLock } from './agents/session-manager'
import type { CompareTests } from './compare/tests'
import { byId } from '../shared/by-id'
import { linksIntoSet } from './config/own-set'
import type { Platform } from '../shared/platform'
import { removeFolder } from './busy-file'
import { recordExit } from './exit-log'
import { removeSpacePartition } from './space-partitions'
import { exists, fileFailed, hasCode, isHeld, unlessCode } from './errno'
import { branchTip, git, gitBytes, gitFailureReason, listWorktrees, type Worktree } from './git'
import { paths } from './paths'
import type { StateStore } from './store'
import type { ProjectSecrets } from './secrets/project-secrets'
import { below, isPlainName } from './path-check'
import { splitLines } from '../shared/lines'
import { removeWorktreeFolder } from './orchestrator/project-setup'
import { unlinkShared } from './shared-link'

interface DeletionDeps {
  store: Pick<StateStore, 'get' | 'update'>
  sessions: Pick<SessionManager, 'lockTask'>
  gitEnv: (projectId: string) => Promise<NodeJS.ProcessEnv>
  platform: Platform
}

const branchRef = (task: Task): string => `refs/heads/${task.branch}`

// Other stat failures count as present, so the git step that follows reports them.
async function repoGone(repoPath: string): Promise<boolean> {
  try {
    return !(await stat(repoPath)).isDirectory()
  } catch (error) {
    return hasCode(error, 'ENOENT') || hasCode(error, 'ENOTDIR')
  }
}

async function repoFailureReason(repoPath: string, error: unknown): Promise<string> {
  return (await repoGone(repoPath))
    ? t('errors.delete.repoMissing', { path: repoPath })
    : gitFailureReason(error)
}

interface LostWork {
  files: string[]
  commits: string[]
}

async function taskLoss(
  repoPath: string,
  task: Task,
  deleted: ReadonlySet<string>,
  env: NodeJS.ProcessEnv
): Promise<LostWork> {
  const path = await unlessCode('ENOENT', null, realpath(task.worktreePath))
  const linked = await linkedWorktree(repoPath, task.worktreePath, env)
  if (path !== null && !linked) throw notWorktree(repoPath, task)
  return {
    files: path === null ? [] : await unsavedFiles(path, env),
    commits: await onlyInTask(repoPath, task, linked?.head ?? '', deleted, env)
  }
}

async function unsavedFiles(worktree: string, env: NodeJS.ProcessEnv): Promise<string[]> {
  // A removal cut short can take .git first; git cannot check what is left, so every file counts.
  if (!(await exists(join(worktree, '.git'))))
    return (await readdir(worktree, { recursive: true, withFileTypes: true }))
      .filter((entry) => !entry.isDirectory())
      .map((entry) => join(entry.parentPath, entry.name))
  return splitLines(
    await git(worktree, ['status', '--porcelain', '--untracked-files=all'], env)
  ).filter(Boolean)
}

// Commits another branch, tag or remote also holds survive, unless that branch goes in the same
// deletion. The worktree's HEAD counts too: detached, it can hold commits no branch does.
async function onlyInTask(
  repoPath: string,
  task: Task,
  head: string,
  deleted: ReadonlySet<string>,
  env: NodeJS.ProcessEnv
): Promise<string[]> {
  const ref = branchRef(task)
  const names = splitLines(
    await git(
      repoPath,
      ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/tags', 'refs/remotes'],
      env
    )
  ).filter(Boolean)
  const tips = names.includes(ref) ? [ref] : []
  if (!/^0*$/.test(head)) tips.push(head)
  if (tips.length === 0) return []
  const kept = names.filter((name) => name !== ref && !deleted.has(name))
  const input = [...tips, ...kept.map((name) => `^${name}`)].map((line) => `${line}\n`).join('')
  return splitLines(
    (await gitBytes(repoPath, ['rev-list', '--stdin'], env, input)).toString()
  ).filter(Boolean)
}

const inIdOrder = <T extends { id: string }>(items: T[]): T[] =>
  items.toSorted((a, b) => (a.id < b.id ? -1 : 1))

export async function deletionPreview(
  d: DeletionDeps,
  target: DeletionTarget
): Promise<DeletionPreview> {
  const state = d.store.get()
  // The sidebar can be reordered between two looks, which must not change the fingerprint.
  const tasks = inIdOrder(deletionTasks(state, target))
  const projectIds = new Set([
    ...deletionProjects(state, target).map(({ id }) => id),
    ...tasks.map(({ projectId }) => projectId)
  ])
  const projects = inIdOrder(state.projects.filter(({ id }) => projectIds.has(id)))
  const gone = await Promise.all(projects.map(({ repoPath }) => repoGone(repoPath)))
  const missingRepos = projects.filter((_, index) => gone[index]).map(({ id }) => id)
  const deleted = new Set(tasks.map(branchRef))
  const checks = await Promise.all(
    tasks
      .filter(({ projectId }) => !missingRepos.includes(projectId))
      .map(async (task): Promise<{ loss: TaskLoss; lost: LostWork | null }> => {
        try {
          const { repoPath } = byId(state.projects, task.projectId, 'project')
          const lost = await taskLoss(repoPath, task, deleted, await d.gitEnv(task.projectId))
          return {
            loss: { taskId: task.id, uncommitted: lost.files.length, commits: lost.commits.length },
            lost
          }
        } catch (error) {
          return { loss: { taskId: task.id, error: gitFailureReason(error) }, lost: null }
        }
      })
  )
  return {
    losses: checks.map(({ loss }) => loss),
    missingRepos,
    fingerprint: createHash('sha256')
      .update(
        JSON.stringify([
          projects.map(({ id }) => id),
          missingRepos,
          tasks.map(({ id }) => id),
          checks.map(({ lost }) => lost)
        ])
      )
      .digest('hex')
  }
}

const worktreeFailed = (task: Task, message: string, cause: unknown): Error =>
  new Error(
    t('errors.delete.worktreeFailed', { task: task.title, path: task.worktreePath, message }),
    {
      cause
    }
  )

// Every task is locked before anything is deleted, so one busy task refuses the whole deletion.
function lockAll(d: DeletionDeps, tasks: Task[]): Array<[Task, TaskLock]> {
  const locks: Array<[Task, TaskLock]> = []
  for (const task of tasks) {
    try {
      locks.push([
        task,
        d.sessions.lockTask(task.id, 'errors.delete.inProgress', { removesSessions: true })
      ])
    } catch (error) {
      for (const [, lock] of locks) lock.unlock()
      throw new Error(t('errors.delete.refused', { task: task.title, reason: messageOf(error) }), {
        cause: error
      })
    }
  }
  return locks
}

// A file Windows holds is named with the program holding it; any other failure keeps its own words.
const removalMessage = (path: string, error: unknown, platform: Platform): string =>
  messageOf(isHeld(error, platform) ? fileFailed(path, error, platform) : error)

// Git lists a missing worktree under its real path, so its nearest existing ancestor is resolved.
async function canonical(path: string): Promise<string> {
  const real = await unlessCode('ENOENT', null, realpath(path))
  if (real !== null) return real
  const parent = dirname(path)
  return parent === path ? path : join(await canonical(parent), basename(path))
}

async function linkedWorktree(
  repoPath: string,
  path: string,
  env: NodeJS.ProcessEnv
): Promise<Worktree | undefined> {
  const [, ...linked] = await listWorktrees(repoPath, env)
  const linkedPaths = await Promise.all(linked.map(({ worktreePath }) => canonical(worktreePath)))
  return linked[linkedPaths.indexOf(await canonical(path))]
}

const notWorktree = (repoPath: string, task: Task): Error =>
  new Error(
    t('errors.delete.notWorktree', { path: task.worktreePath, repo: repoPath, task: task.title })
  )

// Only a folder git lists as a linked worktree of the project is deleted; a missing one is pruned.
async function removeWorktree(
  repoPath: string,
  task: Task,
  env: NodeJS.ProcessEnv,
  platform: Platform
): Promise<void> {
  const guard = <T>(work: Promise<T>): Promise<T> =>
    work.catch(async (error: unknown) => {
      throw worktreeFailed(task, await repoFailureReason(repoPath, error), error)
    })
  const path = await unlessCode('ENOENT', null, realpath(task.worktreePath))
  if (path === null) {
    await guard(git(repoPath, ['worktree', 'prune'], env))
    return
  }
  if (!(await guard(linkedWorktree(repoPath, path, env)))) throw notWorktree(repoPath, task)
  try {
    await removeWorktreeFolder(repoPath, path, ['--force', '--force'], env)
  } catch (gitError) {
    const gitFailed = async (): Promise<Error> =>
      worktreeFailed(task, await repoFailureReason(repoPath, gitError), gitError)
    if (platform !== 'windows' || !(await exists(path))) throw await gitFailed()
    // Git stops at a file Windows holds open and cannot be told to wait; the folder was proven above
    // to be this project's linked worktree, so it is removed directly and git's record pruned.
    try {
      await removeFolder(path, { platform })
    } catch (error) {
      if (!isHeld(error, platform)) throw await gitFailed()
      throw worktreeFailed(task, fileFailed(path, error, platform).message, error)
    }
    await guard(git(repoPath, ['worktree', 'prune'], env))
  }
}

// Without its repository a worktree holds nothing git can recover. Only a folder where Moly Lab
// creates this project's worktrees (<root>/<space slug>/<project slug>/<name>) goes, so a path
// pointing higher up never takes sibling worktrees with it.
async function removeOrphanWorktree(
  task: Task,
  project: Project,
  space: Space,
  platform: Platform
): Promise<void> {
  const path = await unlessCode('ENOENT', null, realpath(task.worktreePath))
  const root = await unlessCode('ENOENT', null, realpath(paths.worktreeRoot()))
  if (path === null || root === null || !below(path, root)) return
  if (dirname(path) !== join(root, space.slug, project.slug)) return
  try {
    await removeFolder(path, { platform })
  } catch (error) {
    throw worktreeFailed(task, removalMessage(path, error, platform), error)
  }
}

async function deleteLocked(d: DeletionDeps, task: Task, lock: TaskLock): Promise<void> {
  try {
    await lock.removeSessions()
  } catch (error) {
    throw new Error(
      t('errors.delete.sessionsFailed', { task: task.title, message: messageOf(error) }),
      { cause: error }
    )
  }
  const state = d.store.get()
  const project = byId(state.projects, task.projectId, 'project')
  const { repoPath } = project
  if (await repoGone(repoPath)) {
    await removeOrphanWorktree(
      task,
      project,
      byId(state.spaces, project.spaceId, 'space'),
      d.platform
    )
    await lock.forget()
    return
  }
  const env = await d.gitEnv(task.projectId)
  await removeWorktree(repoPath, task, env, d.platform)
  // Without its worktree the task cannot run again, so it is dropped even if its branch stays.
  try {
    if ((await branchTip(repoPath, task.branch, env)) !== '')
      await git(repoPath, ['branch', '-D', task.branch], env)
  } catch (error) {
    throw new Error(
      t('errors.delete.branchKept', {
        task: task.title,
        branch: task.branch,
        message: await repoFailureReason(repoPath, error)
      }),
      { cause: error }
    )
  } finally {
    await lock.forget()
  }
}

function assertNotGrown(state: AppState, projects: Project[]): void {
  const grown = projects.find(({ id }) => state.tasks.some((task) => task.projectId === id))
  if (grown) throw new Error(t('errors.delete.addedDuring', { name: grown.name }))
}

function dropProjects(d: DeletionDeps, projects: Project[]): void {
  const ids = new Set(projects.map(({ id }) => id))
  d.store.update((draft) => {
    assertNotGrown(draft, projects)
    draft.projects = draft.projects.filter(({ id }) => !ids.has(id))
    dropBrokenComparisons(draft)
  })
}

function assertSpaceEmpty(state: AppState, spaceId: string): void {
  const space = byId(state.spaces, spaceId, 'space')
  const refusal = deletionRefusal(state, { kind: 'space', id: spaceId })
  if (refusal) throw new Error(refusal)
  if (state.projects.some((project) => project.spaceId === spaceId))
    throw new Error(t('errors.delete.addedDuring', { name: space.name }))
}

// Accounts keep their folders; only the links an Own-config launch placed into this space's set go.
async function unlinkAccounts(accounts: AiAccount[], ownConfigDir: string | null): Promise<void> {
  if (ownConfigDir === null) return
  for (const account of accounts) {
    try {
      for (const name of await unlessCode('ENOENT', [], linksIntoSet(account, ownConfigDir)))
        await unlinkShared(join(account.configDir, name))
    } catch (error) {
      throw new Error(
        t('errors.delete.linkFailed', { account: account.label, message: messageOf(error) }),
        { cause: error }
      )
    }
  }
}

const folderFailed = (path: string, error: unknown, platform: Platform): Error =>
  new Error(
    t('errors.delete.folderFailed', {
      path,
      message: removalMessage(path, error, platform)
    }),
    { cause: error }
  )

// rmdir deletes only an empty folder, so anything left inside stays with its folder.
async function removeIfEmpty(path: string, platform: Platform): Promise<void> {
  try {
    await rmdir(path)
  } catch (error) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST', 'ENOTDIR'].some((code) => hasCode(error, code)))
      throw folderFailed(path, error, platform)
  }
}

// The strict home and own config are named by the space id under Moly's own home and go whole;
// history stays with the accounts. Worktree folders named by the space's slug go only when empty.
async function removeSpaceFolders(space: Space, platform: Platform): Promise<void> {
  if (!isPlainName(space.id)) throw new Error(t('errors.unknown.space', { id: space.id }))
  for (const path of [paths.strictHome(space.id), paths.spaceConfigRoot(space.id)]) {
    try {
      await removeFolder(path, { platform })
    } catch (error) {
      throw folderFailed(path, error, platform)
    }
  }
  const history = paths.spaceHistoryBase(space.id)
  const empties = [history, dirname(history)]
  if (isPlainName(space.slug)) {
    const worktrees = join(paths.worktreeRoot(), space.slug)
    const children = await readdir(worktrees).catch((error: unknown) => {
      if (hasCode(error, 'ENOENT') || hasCode(error, 'ENOTDIR')) return []
      throw folderFailed(worktrees, error, platform)
    })
    empties.unshift(...children.map((name) => join(worktrees, name)), worktrees)
  }
  for (const path of empties) await removeIfEmpty(path, platform)
}

async function deleteSpace(d: DeletionDeps, spaceId: string): Promise<void> {
  const state = d.store.get()
  assertSpaceEmpty(state, spaceId)
  const space = byId(state.spaces, spaceId, 'space')
  await unlinkAccounts(state.aiAccounts, space.ownConfigDir)
  await removeSpaceFolders(space, d.platform)
  d.store.update((draft) => {
    assertSpaceEmpty(draft, spaceId)
    draft.spaces = draft.spaces.filter(({ id }) => id !== spaceId)
    draft.outsideApps.connections = draft.outsideApps.connections.filter(
      (connection) => connection.spaceId !== spaceId
    )
  })
  // Electron can hold the folder of a session this run opened; the next start's sweep removes it.
  await removeSpacePartition(spaceId, d.platform).catch((error: unknown) => {
    recordExit(`Could not delete the browser data of space ${spaceId}`, error)
  })
}

function assertTarget(state: AppState, target: DeletionTarget): void {
  const items = { task: state.tasks, project: state.projects, space: state.spaces }[target.kind]
  byId<{ id: string }>(items, target.id, target.kind)
  const refusal = deletionRefusal(state, target)
  if (refusal) throw new Error(refusal)
}

function assertChecked(state: AppState, { losses }: DeletionPreview): void {
  const failed = losses.find((loss) => 'error' in loss)
  if (!failed) return
  const { title } = byId(state.tasks, failed.taskId, 'task')
  throw new Error(t('errors.delete.checkFailed', { task: title, reason: failed.error }))
}

let deleting = false

export async function deleteTarget(
  d: DeletionDeps & {
    secrets: Pick<ProjectSecrets, 'forgetProjects'>
    tests: Pick<CompareTests, 'keepOutOf'>
  },
  target: DeletionTarget,
  seenFingerprint: string
): Promise<DeletionPreview | null> {
  const state = d.store.get()
  assertTarget(state, target)
  if (deleting) throw new Error(t('errors.delete.another'))
  deleting = true
  let locks: Array<[Task, TaskLock]> = []
  try {
    const tasks = deletionTasks(state, target)
    locks = lockAll(d, tasks)
    const changed = await d.tests.keepOutOf(
      tasks.map(({ id }) => id),
      async () => {
        const preview = await deletionPreview(d, target)
        assertChecked(state, preview)
        if (preview.fingerprint !== seenFingerprint) return preview
        for (const [task, lock] of locks) await deleteLocked(d, task, lock)
        return null
      }
    )
    if (changed || target.kind === 'task') return changed
    const projects = deletionProjects(state, target)
    // Checked before any value is deleted, so a project that already gained a task keeps its secrets.
    assertNotGrown(d.store.get(), projects)
    await d.secrets.forgetProjects(new Set(projects.map(({ id }) => id)), () =>
      dropProjects(d, projects)
    )
    if (target.kind === 'space') await deleteSpace(d, target.id)
    return null
  } finally {
    for (const [, lock] of locks) lock.unlock()
    deleting = false
  }
}
