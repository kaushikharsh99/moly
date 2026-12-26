import { runFile } from '../process/spawn'
import { existsSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { z } from 'zod'
import type { Task } from '../../shared/types'
import { held } from '../../shared/comparison'
import { messageOf } from '../../shared/errors'
import { taskSessions } from '../../shared/sessions'
import { t } from '../../renderer/src/strings/t'
import type { SessionManager, TaskLock } from '../agents/session-manager'
import { byId } from '../../shared/by-id'
import { unlessCode } from '../errno'
import { branchTip, git, gitFailureReason, listWorktrees, stderrOf } from '../git'
import { isSamePath } from '../path-check'
import { effectiveMergePolicy } from './merge-policy'
import type { StateStore } from '../store'
import { splitLines } from '../../shared/lines'
import { removeWorktreeFolder } from '../orchestrator/project-setup'

const prSchema = z.object({
  state: z.enum(['OPEN', 'MERGED', 'CLOSED']),
  headRefOid: z.string().regex(/^[a-f0-9]{40}([a-f0-9]{24})?$/),
  url: z.string().url()
})
export type PrStatus = z.infer<typeof prSchema>

export async function readPr(
  task: Task,
  env: NodeJS.ProcessEnv,
  repoPath: string
): Promise<PrStatus | null> {
  try {
    const { stdout } = await runFile(
      'gh',
      ['pr', 'view', task.branch, '--json', 'state,headRefOid,url'],
      {
        cwd: existsSync(task.worktreePath) ? task.worktreePath : repoPath,
        env,
        timeout: 10_000
      }
    )
    return prSchema.parse(JSON.parse(stdout))
  } catch (error) {
    const stderr = stderrOf(error)
    if (/no pull requests found/i.test(stderr)) return null
    if (error instanceof SyntaxError || error instanceof z.ZodError)
      throw new Error(t('cleanup.prUnreadable', { branch: task.branch }), { cause: error })
    throw new Error(
      t('cleanup.prFailed', { branch: task.branch, message: stderr || messageOf(error) }),
      { cause: error }
    )
  }
}

interface CleanupDeps {
  store: StateStore
  sessions: SessionManager
  gitEnv: (projectId: string) => Promise<NodeJS.ProcessEnv>
}

export async function cleanupTask(
  d: CleanupDeps,
  taskId: string
): Promise<{ removed: boolean; reason?: string }> {
  let task: Task
  let lock: TaskLock
  try {
    task = byId(d.store.get().tasks, taskId, 'task')
    if (task.adopted) {
      await d.sessions.removeTask(taskId)
      return { removed: true }
    }
    if (held(d.store.get(), taskId)) return { removed: false, reason: t('compare.held') }
    const policy = effectiveMergePolicy(d.store.get(), taskId)
    if (policy !== 'pr' && policy !== 'pr-auto')
      return { removed: false, reason: t('cleanup.needsPrPolicy') }
    lock = d.sessions.lockTask(taskId, 'cleanup.locked')
  } catch (error) {
    return { removed: false, reason: messageOf(error) }
  }
  try {
    return await cleanLocked(d, task, lock)
  } catch (error) {
    return { removed: false, reason: t('cleanup.failed', { message: messageOf(error) }) }
  } finally {
    lock.unlock()
  }
}

export async function dropBranchConfig(
  repoPath: string,
  branch: string,
  env: NodeJS.ProcessEnv
): Promise<void> {
  const keys = await git(repoPath, ['config', '--list', '--name-only'], env)
  if (splitLines(keys).some((key) => key.startsWith(`branch.${branch}.`)))
    await git(repoPath, ['config', '--remove-section', `branch.${branch}`], env)
}

async function cleanLocked(
  d: CleanupDeps,
  task: Task,
  lock: TaskLock
): Promise<{ removed: boolean; reason?: string }> {
  await lock.stopAdapters()
  const project = byId(d.store.get().projects, task.projectId, 'project')
  const env = await d.gitEnv(task.projectId)
  // Without GH_TOKEN, gh would use the Mac-wide active login.
  if (!env['GH_TOKEN'])
    return { removed: false, reason: t('cleanup.noGithubLogin', { branch: task.branch }) }
  const pr = await readPr(task, env, project.repoPath)
  if (!pr) return { removed: false, reason: t('cleanup.noPr', { branch: task.branch }) }
  if (pr.state !== 'MERGED')
    return { removed: false, reason: t('cleanup.notMerged', { state: pr.state }) }
  const ref = `refs/heads/${task.branch}`
  const tip = await branchTip(project.repoPath, task.branch, env)
  const worktrees = (await listWorktrees(project.repoPath, env)).filter((w) => !w.prunable)
  const path = await unlessCode('ENOENT', null, realpath(task.worktreePath))
  if (path === null) {
    if (worktrees.some((w) => w.branch === task.branch))
      return { removed: false, reason: t('cleanup.worktreeChanged', { branch: task.branch }) }
    // Without its worktree the task cannot run again, so it is dropped; a branch that no longer
    // matches the merged head is kept.
    await git(project.repoPath, ['worktree', 'prune'], env)
  } else {
    if (!tip) return { removed: false, reason: t('cleanup.branchMissing', { branch: task.branch }) }
    if (!worktrees.some((w) => isSamePath(w.worktreePath, path) && w.branch === task.branch))
      return { removed: false, reason: t('cleanup.worktreeChanged', { branch: task.branch }) }
    if (tip !== pr.headRefOid)
      return { removed: false, reason: t('cleanup.branchAhead', { branch: task.branch }) }
    if (
      (await git(task.worktreePath, ['status', '--porcelain', '--untracked-files=all'], env)).trim()
    )
      return { removed: false, reason: t('cleanup.dirty') }
    await removeWorktreeFolder(project.repoPath, task.worktreePath, [], env)
  }
  if (tip === pr.headRefOid) {
    try {
      await git(project.repoPath, ['update-ref', '-d', ref, pr.headRefOid], env)
    } catch (error) {
      const reason = t('cleanup.branchKept', {
        branch: task.branch,
        message: gitFailureReason(error)
      })
      for (const session of taskSessions(d.store.get().sessions, task.id))
        d.sessions.notice(session.id, reason)
      return { removed: false, reason }
    }
    await dropBranchConfig(project.repoPath, task.branch, env)
  }
  await lock.forget()
  return { removed: true }
}
