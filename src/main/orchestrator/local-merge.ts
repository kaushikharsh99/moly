import { existsSync } from 'node:fs'
import { lstat, mkdir, mkdtemp, rename, rm, rmdir, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { READY_BRANCH } from '../../shared/orchestrator/landing'
import { folderRefusal, type UndoFacts } from '../../shared/orchestrator/merging'
import type { OrchestratorTask, TaskMerge, UndoStep } from '../../shared/orchestrator/state'
import type { Task } from '../../shared/types'
import { t, tEnglish } from '../../renderer/src/strings/t'
import { dropBranchConfig } from '../finish/cleanup'
import { defaultBranchOf } from '../finish/merge-policy'
import { messageOf } from '../../shared/errors'
import { branchTip, exitedWith, findRepoRoot, git, gitFailureReason, gitOutputOf } from '../git'
import { porcelainPaths } from '../../shared/git-paths'
import type { AcceptFacts } from './flow'
import { splitLines } from '../../shared/lines'
import { dayOf } from '../../shared/day'
import { removeFolder } from '../busy-file'
import { atPath, hasCode } from '../errno'
import { isSamePath, realPathOf } from '../path-check'
import { paths } from '../paths'
import { removeWorktreeFolder } from './project-setup'
import type { TaskLock } from '../agents/session-manager'

// Git on this Mac only: nothing here fetches, pushes or reads a remote.

// from: the commit the task would merge onto, where the target branch is not that commit yet.
export async function readAcceptFacts(
  repoPath: string,
  task: Pick<Task, 'branch' | 'worktreePath'>,
  target: string,
  env: NodeJS.ProcessEnv,
  from?: string
): Promise<AcceptFacts & { tip: string; targetTip: string }> {
  const { current, mainDirty } = await readMain(repoPath, env)
  const work = await readBranchWork(repoPath, task, [from ?? `refs/heads/${target}`], env)
  return {
    branch: task.branch,
    target,
    current,
    mainDirty,
    ...work,
    targetTip: from ?? (await branchTip(repoPath, target, env))
  }
}

// What a task's branch carries: uncommitted work, and commits none of the given revisions has. Its
// tip is '' once the branch is gone.
export async function readBranchWork(
  repoPath: string,
  task: Pick<Task, 'branch' | 'worktreePath'>,
  revisions: readonly string[],
  env: NodeJS.ProcessEnv
): Promise<BranchWork> {
  const uncommitted = await uncommittedPaths(task.worktreePath, env)
  return {
    ...(await readBranchAhead(repoPath, task.branch, revisions, env)),
    uncommitted
  }
}

export async function uncommittedPaths(
  worktree: string,
  env: NodeJS.ProcessEnv
): Promise<string[]> {
  return porcelainPaths(
    await git(
      worktree,
      ['--no-optional-locks', 'status', '--porcelain', '-z', '--untracked-files=all'],
      env
    )
  )
}

// What a task that may need no code change is read against: main, and what its dependencies merged
// rather than the ready-to-send branch, whose history may keep work it took out. A worktree that a
// close cut short already removed holds nothing uncommitted.
export async function readUnchangedWork(
  repoPath: string,
  molyTask: Pick<Task, 'branch' | 'worktreePath' | 'baseRef'>,
  task: Pick<OrchestratorTask, 'dependsOn'>,
  tasks: readonly Pick<OrchestratorTask, 'id' | 'merge'>[],
  env: NodeJS.ProcessEnv
): Promise<BranchWork> {
  const merges = tasks.flatMap(({ id, merge }) =>
    merge && task.dependsOn.includes(id) ? [merge.commit] : []
  )
  const revisions = [`refs/heads/${defaultBranchOf(molyTask.baseRef)}`, ...merges]
  if (existsSync(molyTask.worktreePath)) return readBranchWork(repoPath, molyTask, revisions, env)
  return {
    ...(await readBranchAhead(repoPath, molyTask.branch, revisions, env)),
    uncommitted: []
  }
}

type BranchWork = Pick<AcceptFacts, 'uncommitted' | 'ahead'> & { tip: string }

async function readBranchAhead(
  repoPath: string,
  branch: string,
  revisions: readonly string[],
  env: NodeJS.ProcessEnv
): Promise<{ tip: string; ahead: number }> {
  const tip = await branchTip(repoPath, branch, env)
  const exclude = revisions.map((revision) => `^${revision}`)
  const ahead = tip ? Number(await git(repoPath, ['rev-list', '--count', tip, ...exclude], env)) : 0
  return { tip, ahead }
}

async function readMain(
  repoPath: string,
  env: NodeJS.ProcessEnv
): Promise<{ current: string | null; mainDirty: boolean }> {
  // Untracked files stay out: a merge or a reset refuses on its own to overwrite one.
  const main = await git(
    repoPath,
    ['--no-optional-locks', 'status', '--porcelain', '--untracked-files=no'],
    env
  )
  const head = (await git(repoPath, ['rev-parse', '--abbrev-ref', 'HEAD'], env)).trim()
  return { current: head === 'HEAD' ? null : head, mainDirty: main.trim() !== '' }
}

export type FolderMerge =
  // setAsideIn: the folder next to the project that keeps the files set aside, when there were any.
  | { kind: 'merged'; commit: string; setAsideIn: string | null }
  | { kind: 'conflict' }
  | { kind: 'in-the-way'; differing: string[] }

// Merges into the branch the project folder is on; on a conflict the merge is undone. Files outside
// git that the merge adds and that equal the merged ones byte for byte and mode for mode are set
// aside under the git dir while it runs, so they only start being kept in git. When any of them
// differs, nothing is touched and they are named, unless setAsideOn, the author's choice: the
// differing ones then move into a folder next to the project, named after it and that day, and stay
// there. On a conflict or a failed merge every file moves back. Once the merge is made, what goes
// wrong putting the equal ones back is reported, so the merge is still recorded.
export async function mergeIntoFolder(
  repoPath: string,
  branch: string,
  target: string,
  env: NodeJS.ProcessEnv,
  report: (message: string) => void,
  setAsideOn?: Date
): Promise<FolderMerge> {
  return intoFolder(
    repoPath,
    branch,
    `refs/heads/${branch}`,
    () => mergeInto(repoPath, branch, target, env),
    env,
    report,
    setAsideOn
  )
}

// take: what moves the folder's branch to revision, giving the new tip, or null when it cannot with
// nothing changed, which is given back as a conflict. branch names the work in messages, a list of
// branches for a batch.
async function intoFolder(
  repoPath: string,
  branch: string,
  revision: string,
  take: () => Promise<string | null>,
  env: NodeJS.ProcessEnv,
  report: (message: string) => void,
  setAsideOn?: Date
): Promise<FolderMerge> {
  const { exact, blockers } = await untrackedInTheWay(repoPath, revision, env)
  const differing = [...blockers, ...(await differingFiles(repoPath, exact, env))]
  if (differing.length > 0 && !setAsideOn) return { kind: 'in-the-way', differing }
  const equal = exact.filter(({ onDisk }) => !differing.includes(onDisk))
  const kept =
    setAsideOn && differing.length > 0
      ? { folder: await makeSiblingFolder(repoPath, setAsideOn), paths: differing }
      : null
  let asides: Aside[]
  try {
    asides = [
      ...(equal.length > 0 ? [await gitDirAside(repoPath, equal, env)] : []),
      ...(kept ? [kept] : [])
    ]
  } catch (error) {
    if (kept) await rmdir(kept.folder).catch(() => undefined)
    throw error
  }
  let commit: string | null
  try {
    for (const { folder, paths } of asides) await moveAll(repoPath, folder, paths)
    commit = await take()
  } catch (error) {
    await putBack(repoPath, branch, asides, error)
    throw kept
      ? new Error(t('orchestrator.copiesAside.putBack', { reason: messageOf(error) }), {
          cause: error
        })
      : error
  }
  if (commit === null) {
    await putBack(repoPath, branch, asides)
    return { kind: 'conflict' }
  }
  const merged = { kind: 'merged' as const, commit, setAsideIn: kept?.folder ?? null }
  if (equal.length === 0) return merged
  // After the merge each equal file goes back over git's copy, so its bytes stay as they were where
  // git checks files out through eol or smudge filters.
  try {
    await putBack(
      repoPath,
      branch,
      asides.filter((aside) => aside !== kept)
    )
  } catch (error) {
    report(messageOf(error))
    return merged
  }
  // The index holds git's own copy of each file; added again, they show as the same content.
  try {
    await git(repoPath, ['add', '--', ...equal.map(({ file }) => `:(literal)${file.path}`)], env)
  } catch (error) {
    report(t('orchestrator.asideNotAdded', { branch, reason: gitFailureReason(error) }))
  }
  return merged
}

// Files moved out of the project folder for a merge, by their paths there.
interface Aside {
  folder: string
  paths: string[]
}

async function gitDirAside(
  repoPath: string,
  equal: readonly InTheWay[],
  env: NodeJS.ProcessEnv
): Promise<Aside> {
  const prefix = (await git(repoPath, ['rev-parse', '--git-path', 'moly-aside-'], env)).trim()
  return {
    folder: await mkdtemp(resolve(repoPath, prefix)),
    paths: equal.map(({ onDisk }) => onDisk)
  }
}

// Moves every aside back, each tried even when another fails, and removes the folders emptied; a
// failure names the folders the files stay in, with stopped, what went wrong before, kept beside it.
async function putBack(
  repoPath: string,
  branch: string,
  asides: readonly Aside[],
  stopped?: unknown
): Promise<void> {
  const failed: { folder: string; error: unknown }[] = []
  for (const { folder, paths } of asides) {
    try {
      await moveAll(folder, repoPath, paths)
    } catch (error) {
      failed.push({ folder, error })
      continue
    }
    // An empty folder left behind harms nothing; a merge already made must not fail over it.
    await rm(folder, { recursive: true, force: true }).catch(() => undefined)
  }
  if (failed.length === 0) return
  const errors = failed.map(({ error }) => error)
  const message = t('orchestrator.asideNotPutBack', {
    branch,
    reason: messageOf(errors[0]),
    path: failed.map(({ folder }) => folder).join(', ')
  })
  throw stopped === undefined && errors.length === 1
    ? new Error(message, { cause: errors[0] })
    : new AggregateError(stopped === undefined ? errors : [stopped, ...errors], message, {
        cause: errors[0]
      })
}

// <project>-before-merge-<day>, then -2, -3 while taken. Refused before anything moves where the
// folder cannot be made or would sit on another volume, where a move is a copy that can stop halfway.
async function makeSiblingFolder(repoPath: string, day: Date): Promise<string> {
  const base = `${resolve(repoPath)}-before-merge-${dayOf(day)}`
  for (let n = 1; ; n++) {
    const folder = n === 1 ? base : `${base}-${n}`
    let made = false
    let sameVolume: boolean
    try {
      await mkdir(folder)
      made = true
      sameVolume = (await stat(folder)).dev === (await stat(repoPath)).dev
    } catch (error) {
      if (hasCode(error, 'EEXIST')) continue
      if (made) await rmdir(folder).catch(() => undefined)
      throw new Error(
        t('orchestrator.copiesAside.noFolder', { path: folder, reason: messageOf(error) }),
        { cause: error }
      )
    }
    if (sameVolume) return folder
    await rmdir(folder).catch(() => undefined)
    throw new Error(t('orchestrator.copiesAside.otherVolume', { path: folder }))
  }
}

interface AddedFile {
  mode: string
  blob: string
  path: string
}

// An added file and the path of the untracked file in its way, which on a folder that ignores case
// may differ from git's.
interface InTheWay {
  file: AddedFile
  onDisk: string
}

function* parentPaths(path: string): Generator<string> {
  for (let at = path.indexOf('/'); at !== -1; at = path.indexOf('/', at + 1))
    yield path.slice(0, at)
}

// Git may overwrite an ignored file without warning, so include it in the comparison.
async function untrackedInTheWay(
  repoPath: string,
  commit: string,
  env: NodeJS.ProcessEnv
): Promise<{ exact: InTheWay[]; blockers: string[] }> {
  const exact: InTheWay[] = []
  const blockers: string[] = []
  const added = await filesMergeAdds(repoPath, commit, env)
  if (added.length === 0) return { exact, blockers }
  const icase = await ignoresCase(repoPath, env)
  const key = (path: string): string => (icase ? path.toLowerCase() : path)
  const magic = icase ? ':(literal,icase)' : ':(literal)'
  // A pathspec for a/b misses a file at a. Limit the search to the affected top-level names.
  const roots = new Set(added.map(({ path }) => magic + path.split('/')[0]))
  const listed = await git(repoPath, ['ls-files', '-z', '--others', '--', ...roots], env)
  const byKey = new Map(added.map((file) => [key(file.path), file]))
  const directories = new Set<string>()
  for (const file of added)
    for (const parent of parentPaths(file.path)) directories.add(key(parent))
  for (const onDisk of listed.split('\0')) {
    if (!onDisk) continue
    const path = key(onDisk)
    const file = byKey.get(path)
    if (file) exact.push({ file, onDisk })
    else if (directories.has(path) || [...parentPaths(path)].some((parent) => byKey.has(parent)))
      blockers.push(onDisk)
  }
  return { exact, blockers }
}

// The files in the tree git would write for the merge that HEAD does not have.
async function filesMergeAdds(
  repoPath: string,
  commit: string,
  env: NodeJS.ProcessEnv
): Promise<AddedFile[]> {
  let merged: string
  try {
    merged = await git(repoPath, ['merge-tree', '--write-tree', 'HEAD', commit], env)
  } catch (error) {
    // Exit 1 is a conflict; the tree, with the clashing files marked, still comes first.
    if (!exitedWith(error, 1)) throw error
    merged = gitOutputOf(error)
  }
  const tree = splitLines(merged)[0]
  // Raw -z output: ":<old mode> <new mode> <old blob> <new blob> A", then the path.
  const fields = (
    await git(repoPath, ['diff-tree', '-r', '-z', '--diff-filter=A', 'HEAD', tree], env)
  ).split('\0')
  const added: AddedFile[] = []
  for (let at = 0; at + 1 < fields.length; at += 2) {
    const [, mode, , blob] = fields[at].split(' ')
    added.push({ mode, blob, path: fields[at + 1] })
  }
  return added
}

async function ignoresCase(repoPath: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  const value = await git(
    repoPath,
    ['config', '--type=bool', '--default', 'false', '--get', 'core.ignorecase'],
    env
  )
  return value.trim() === 'true'
}

// The files on disk, in the order given, that are not the merged file: other bytes, another
// executable bit, or anything but a regular file, symlinks included.
async function differingFiles(
  repoPath: string,
  inTheWay: readonly InTheWay[],
  env: NodeJS.ProcessEnv
): Promise<string[]> {
  const sameMode: InTheWay[] = []
  for (const entry of inTheWay) {
    const stats = await lstat(join(repoPath, entry.onDisk))
    const mode = stats.isFile() ? (stats.mode & 0o100 ? '100755' : '100644') : null
    if (mode === entry.file.mode) sameMode.push(entry)
  }
  const blobs =
    sameMode.length > 0
      ? splitLines(
          await git(
            repoPath,
            ['hash-object', '--no-filters', '--', ...sameMode.map(({ onDisk }) => onDisk)],
            env
          )
        )
      : []
  const equal = new Set(sameMode.filter(({ file }, at) => blobs[at] === file.blob))
  return inTheWay.filter((entry) => !equal.has(entry)).map(({ onDisk }) => onDisk)
}

// Paths not there are skipped, so moving back after a move that stopped partway takes what it reached.
async function moveAll(from: string, to: string, paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    if (!existsSync(join(from, path))) continue
    await mkdir(dirname(join(to, path)), { recursive: true })
    await rename(join(from, path), join(to, path))
  }
}

// The merge itself, in any folder; null when the branch conflicts, with the merge undone.
async function mergeInto(
  repoPath: string,
  branch: string,
  target: string,
  env: NodeJS.ProcessEnv,
  commit = `refs/heads/${branch}`
): Promise<string | null> {
  try {
    await git(
      repoPath,
      ['merge', '--no-ff', '-m', tEnglish('orchestrator.mergeMessage', { branch }), commit],
      env
    )
    return (await git(repoPath, ['rev-parse', 'HEAD'], env)).trim()
  } catch (error) {
    if (await undoStoppedMerge(repoPath, env)) return null
    throw new Error(
      t('orchestrator.acceptRefused.mergeFailed', {
        branch,
        target,
        reason: gitFailureReason(error)
      }),
      { cause: error }
    )
  }
}

export type TargetUpdate =
  | { kind: 'updated' }
  // commits: '<short hash> <subject>' of the target's commits since the branch left it that changed
  // the clashing files.
  | { kind: 'conflict'; files: string[]; commits: string[] }

// Takes revision, the target's tip, into the task's branch. On a conflict the merge is undone, and
// what clashed is given back.
export async function updateFrom(
  worktree: string,
  revision: string,
  env: NodeJS.ProcessEnv
): Promise<TargetUpdate> {
  try {
    await git(worktree, ['merge', '--no-edit', revision], env)
    return { kind: 'updated' }
  } catch (error) {
    // Read before the abort, which takes the unmerged entries away; none while no merge is open.
    let files: string[]
    try {
      files = splitLines(
        await git(worktree, ['diff', '--name-only', '--diff-filter=U'], env)
      ).filter(Boolean)
    } catch (readError) {
      await undoStoppedMerge(worktree, env)
      throw readError
    }
    if (!(await undoStoppedMerge(worktree, env))) throw error
    const commits =
      files.length > 0
        ? splitLines(
            await git(
              worktree,
              [
                'log',
                '--format=%h %s',
                `HEAD..${revision}`,
                '--',
                ...files.map((file) => `:(literal)${file}`)
              ],
              env
            )
          ).filter(Boolean)
        : []
    return { kind: 'conflict', files, commits }
  }
}

// Where a builder sent to resolve a conflict with commit left its branch: unresolved while a merge
// is still open or commit is not in it; otherwise the merge that took commit in, null when the
// branch took it in without one, such as by a rebase.
export async function readResolution(
  worktree: string,
  commit: string,
  env: NodeJS.ProcessEnv
): Promise<{ resolved: false } | { resolved: true; merge: string | null }> {
  if (await gitPathExists(worktree, 'MERGE_HEAD', env)) return { resolved: false }
  if (!(await isAncestor(worktree, commit, 'HEAD', env))) return { resolved: false }
  const merges = await git(
    worktree,
    ['rev-list', '--merges', '--ancestry-path', '--reverse', `${commit}..HEAD`],
    env
  )
  return { resolved: true, merge: splitLines(merges).find(Boolean) ?? null }
}

export async function undoStoppedMerge(cwd: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  if (!(await gitPathExists(cwd, 'MERGE_HEAD', env))) return false
  await git(cwd, ['merge', '--abort'], env)
  return true
}

export async function gitPathExists(
  cwd: string,
  name: string,
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  const path = (await git(cwd, ['rev-parse', '--git-path', name], env)).trim()
  return existsSync(resolve(cwd, path))
}

export interface ReadyStart {
  // The commit the next task merges onto, and the branch to name to a builder whose task conflicts.
  commit: string
  name: string
  // The ready-to-send branch now; '' while there is none.
  tip: string
}

// Where the next accepted task joins the ready-to-send branch: the branch while it holds work GitHub
// does not have yet; otherwise GitHub's main, just fetched, so the branch is made again from it once
// GitHub took its work in, however GitHub merged it.
export async function readyStart(
  repoPath: string,
  main: string,
  env: NodeJS.ProcessEnv
): Promise<ReadyStart> {
  const github = (
    await git(repoPath, ['rev-parse', '--verify', `refs/remotes/origin/${main}^{commit}`], env)
  ).trim()
  const tip = await branchTip(repoPath, READY_BRANCH, env)
  if (tip === '' || (await githubHasAll(repoPath, tip, github, env)))
    return { commit: github, name: `origin/${main}`, tip }
  return { commit: tip, name: READY_BRANCH, tip }
}

// Taking tip into github would change nothing: true after a merge, a squash or a rebase on GitHub.
async function githubHasAll(
  repoPath: string,
  tip: string,
  github: string,
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  let merged: string
  try {
    merged = await git(repoPath, ['merge-tree', '--write-tree', github, tip], env)
  } catch (error) {
    // Exit 1 is a conflict: the branch holds work GitHub does not have.
    if (exitedWith(error, 1)) return false
    throw error
  }
  const tree = (await git(repoPath, ['rev-parse', `${github}^{tree}`], env)).trim()
  return splitLines(merged)[0] === tree
}

// Merges the task onto the start and moves the ready-to-send branch to the merge; null when it
// conflicts, with the branch unchanged.
export async function mergeIntoReady(
  repoPath: string,
  branch: string,
  start: ReadyStart,
  env: NodeJS.ProcessEnv
): Promise<string | null> {
  const commit = await inScratchWorktree(repoPath, start.commit, env, (cwd) =>
    mergeInto(cwd, branch, READY_BRANCH, env)
  )
  if (commit !== null) await moveReady(repoPath, commit, start.tip, env)
  return commit
}

// The ready-to-send branch and a pull request's branch are never checked out: their merges and undos
// run in a worktree of their own, so the project folder stays as GitHub has it.
async function inScratchWorktree<T>(
  repoPath: string,
  start: string,
  env: NodeJS.ProcessEnv,
  work: (cwd: string) => Promise<T>
): Promise<T> {
  const cwd = await mkdtemp(join(tmpdir(), 'moly-ready-'))
  const cleanUp = async (): Promise<void> => {
    await removeFolder(cwd)
    // With its folder gone, git drops the worktree's record.
    await git(repoPath, ['worktree', 'prune'], env)
  }
  let result: T
  try {
    await git(repoPath, ['worktree', 'add', '--detach', cwd, start], env)
    result = await work(cwd)
  } catch (error) {
    // The work's own error is the one to tell; a cleanup failing after it would only hide it.
    await cleanUp().catch(() => undefined)
    throw error
  }
  await cleanUp()
  return result
}

// Moves the branch only from the tip read before, so nothing that landed meanwhile is lost, and
// never under a folder that has it checked out.
async function moveReady(
  repoPath: string,
  to: string,
  from: string,
  env: NodeJS.ProcessEnv
): Promise<void> {
  await assertReadyFree(repoPath, env)
  await git(repoPath, ['update-ref', `refs/heads/${READY_BRANCH}`, to, from], env)
}

async function assertReadyFree(repoPath: string, env: NodeJS.ProcessEnv): Promise<void> {
  const worktrees = await git(repoPath, ['worktree', 'list', '--porcelain'], env)
  if (splitLines(worktrees).includes(`branch refs/heads/${READY_BRANCH}`))
    throw new Error(t('orchestrator.readyCheckedOut', { branch: READY_BRANCH }))
}

// For each task, the other tasks whose branch tip its own tip holds beyond base.
export async function heldTips(
  repoPath: string,
  tasks: readonly { id: string; tip: string }[],
  base: string,
  env: NodeJS.ProcessEnv
): Promise<Map<string, string[]>> {
  const held = new Map<string, string[]>()
  for (const task of tasks) {
    const commits = new Set(
      splitLines(await git(repoPath, ['rev-list', task.tip, `^${base}`], env))
    )
    held.set(
      task.id,
      tasks.filter((other) => other !== task && commits.has(other.tip)).map(({ id }) => id)
    )
  }
  return held
}

export interface TipMerge {
  taskId: string
  before: string
  commit: string
}

export interface TipTask {
  id: string
  branch: string
  tip: string
}

interface Stacked {
  commit: string
  merges: TipMerge[]
}

type TipStack = Stacked | { conflict: string }

// Merges the tasks' recorded tips onto start in order and gives back the last commit with each
// task's merge, or the first task whose tip conflicts, with nothing kept.
export async function mergeTips(
  repoPath: string,
  start: string,
  target: string,
  tasks: readonly TipTask[],
  env: NodeJS.ProcessEnv
): Promise<TipStack> {
  return inScratchWorktree(repoPath, start, env, (cwd) => stackTips(cwd, start, target, tasks, env))
}

// Merges the tasks' tips onto start as mergeTips does, then runs test in the worktree that holds
// them, which is removed afterwards however test ends, a stop included. The commits stay in the
// repository for landBatch. On a conflict test does not run.
export async function stackBatch<T>(
  repoPath: string,
  start: string,
  target: string,
  tasks: readonly TipTask[],
  env: NodeJS.ProcessEnv,
  test: (cwd: string, stack: Stacked) => Promise<T>
): Promise<{ conflict: string } | (Stacked & { tested: T })> {
  return inScratchWorktree(repoPath, start, env, async (cwd) => {
    const stack = await stackTips(cwd, start, target, tasks, env)
    if ('conflict' in stack) return stack
    return { ...stack, tested: await test(cwd, stack) }
  })
}

async function stackTips(
  cwd: string,
  start: string,
  target: string,
  tasks: readonly TipTask[],
  env: NodeJS.ProcessEnv
): Promise<TipStack> {
  let commit = start
  const merges: TipMerge[] = []
  for (const { id, branch, tip } of tasks) {
    const merged = await mergeInto(cwd, branch, target, env, tip)
    if (merged === null) return { conflict: id }
    merges.push({ taskId: id, before: commit, commit: merged })
    commit = merged
  }
  return { commit, merges }
}

export type BatchLanding =
  | { kind: 'landed' }
  // The target is no longer at its recorded tip, so the batch must be stacked and tested again.
  | { kind: 'moved' }
  | { kind: 'in-the-way'; differing: string[] }

// Puts a tested batch on target, moving it from targetTip to commit only while it is still there,
// so nothing that landed since is lost. targetTip is the target's tip read when the batch was
// stacked: for main the commit the batch was stacked on; for the ready-to-send branch
// ReadyStart.tip, '' while there is none, which differs from the stacking base once GitHub took the
// branch's work. The project folder is held to what a single merge needs: its refusals are thrown
// with the same messages, and files outside git in the way are handled as mergeIntoFolder handles
// them, without setting differing ones aside.
export async function landBatch(
  repoPath: string,
  target: string,
  batch: { targetTip: string; commit: string; branches: readonly string[] },
  env: NodeJS.ProcessEnv,
  report: (message: string) => void
): Promise<BatchLanding> {
  const { targetTip, commit } = batch
  const branches = batch.branches.join(', ')
  const ref = `refs/heads/${target}`
  // Whether a failed move was refused because the target moved; a failure to read it keeps both.
  const movedAfter = async (error: unknown): Promise<boolean> => {
    try {
      return (await branchTip(repoPath, target, env)) !== targetTip
    } catch (readError) {
      throw new AggregateError([error, readError], messageOf(readError), { cause: readError })
    }
  }
  if (target === READY_BRANCH) {
    try {
      await moveReady(repoPath, commit, targetTip, env)
    } catch (error) {
      if (await movedAfter(error)) return { kind: 'moved' }
      throw error
    }
    return { kind: 'landed' }
  }
  const refusal = folderRefusal(await readMain(repoPath, env), target, 'orchestrator.acceptRefused')
  if (refusal) throw new Error(refusal)
  // Read before the files in the way, which are found against HEAD.
  if ((await branchTip(repoPath, target, env)) !== targetTip) return { kind: 'moved' }
  // The branch moves by compare-and-swap first, then the files follow it; a failure there moves
  // the branch back.
  const fastForward = async (): Promise<string | null> => {
    try {
      await git(repoPath, ['update-ref', ref, commit, targetTip], env)
    } catch (error) {
      if (await movedAfter(error)) return null
      throw batchFailed(branches, target, error)
    }
    try {
      // read-tree, unlike merge, takes a file whose stat changed but not its content as changed.
      await git(repoPath, ['update-index', '-q', '--refresh'], env)
      await git(repoPath, ['read-tree', '-m', '-u', targetTip, commit], env)
    } catch (error) {
      await git(repoPath, ['update-ref', ref, targetTip, commit], env).catch((undoError) => {
        throw new AggregateError([error, undoError], messageOf(undoError), { cause: undoError })
      })
      throw batchFailed(branches, target, error)
    }
    return commit
  }
  const landed = await intoFolder(repoPath, branches, commit, fastForward, env, report)
  // fastForward gives null only once the target moved.
  if (landed.kind === 'conflict') return { kind: 'moved' }
  return landed.kind === 'merged' ? { kind: 'landed' } : landed
}

function batchFailed(branches: string, target: string, error: unknown): Error {
  return new Error(
    t('orchestrator.batchFailed', { branches, target, reason: gitFailureReason(error) }),
    { cause: error }
  )
}

// After GitHub merged a pull request, the ready-to-send branch is made again from GitHub's main
// with only the tasks still waiting to be sent, in order; with none waiting, it goes. When one of
// them conflicts with GitHub's main the branch stays as it was, and the task is named.
export async function rebuildReady(
  repoPath: string,
  github: string,
  tasks: readonly TipTask[],
  env: NodeJS.ProcessEnv
): Promise<{ merges: TipMerge[] } | { conflict: string }> {
  const tip = await branchTip(repoPath, READY_BRANCH, env)
  if (tip === '') return { merges: [] }
  if (tasks.length === 0) {
    await assertReadyFree(repoPath, env)
    await git(repoPath, ['update-ref', '-d', `refs/heads/${READY_BRANCH}`, tip], env)
    return { merges: [] }
  }
  const merged = await mergeTips(repoPath, github, READY_BRANCH, tasks, env)
  if ('conflict' in merged) return merged
  await moveReady(repoPath, merged.commit, tip, env)
  return { merges: merged.merges }
}

// The files a merge into the ready-to-send branch changed there.
export async function mergeFiles(
  repoPath: string,
  merge: Pick<TaskMerge, 'before' | 'commit'>,
  env: NodeJS.ProcessEnv
): Promise<string[]> {
  const out = await git(repoPath, ['diff', '--name-only', merge.before, merge.commit], env)
  return splitLines(out).filter(Boolean)
}

export async function readUndoFacts(
  repoPath: string,
  merge: Pick<TaskMerge, 'branch' | 'target' | 'commit'>,
  env: NodeJS.ProcessEnv
): Promise<UndoFacts> {
  const { current, mainDirty } = await readMain(repoPath, env)
  const targetTip = await branchTip(repoPath, merge.target, env)
  const kept = await branchTip(repoPath, merge.branch, env)
  return {
    current,
    mainDirty,
    targetTip,
    inMain: targetTip !== '' && (await isAncestor(repoPath, merge.commit, targetTip, env)),
    branchTip: kept === '' ? null : kept
  }
}

export async function isAncestor(
  repoPath: string,
  commit: string,
  of: string,
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  try {
    await git(repoPath, ['merge-base', '--is-ancestor', commit, of], env)
    return true
  } catch (error) {
    // Exit 1 is the answer no; anything else is a failure to read.
    if (exitedWith(error, 1)) return false
    throw error
  }
}

export async function commitsBetween(
  repoPath: string,
  from: string,
  to: string,
  env: NodeJS.ProcessEnv
): Promise<Set<string>> {
  const out = await git(repoPath, ['rev-list', `${from}..${to}`], env)
  return new Set(splitLines(out).filter((line) => line !== ''))
}

// Takes a merge out of the branch it went into, and gives the task's branch back its work. False
// when a revert conflicts with what landed after the merge, with nothing changed.
export async function takeOut(
  repoPath: string,
  merge: TaskMerge,
  step: UndoStep,
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  const ref = `refs/heads/${merge.branch}`
  // The branch comes back before main moves, so a failure leaves main as it was.
  const recreate = (await branchTip(repoPath, merge.branch, env)) === ''
  if (recreate) await git(repoPath, ['update-ref', ref, merge.tip, ''], env)
  let done = false
  try {
    done =
      merge.target === READY_BRANCH
        ? await takeOutOfReady(repoPath, merge, step, env)
        : await takeMergeOut(repoPath, merge, step, env)
    return done
  } finally {
    if (recreate && !done) await git(repoPath, ['update-ref', '-d', ref, merge.tip], env)
  }
}

async function takeOutOfReady(
  repoPath: string,
  merge: TaskMerge,
  step: UndoStep,
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  if (step === 'restore') {
    await moveReady(repoPath, merge.before, merge.commit, env)
    return true
  }
  const tip = await branchTip(repoPath, READY_BRANCH, env)
  const reverted = await inScratchWorktree(repoPath, tip, env, async (cwd) => {
    if (!(await takeMergeOut(cwd, merge, step, env))) return null
    return (await git(cwd, ['rev-parse', 'HEAD'], env)).trim()
  })
  if (reverted === null) return false
  await moveReady(repoPath, reverted, tip, env)
  return true
}

async function takeMergeOut(
  repoPath: string,
  merge: TaskMerge,
  step: UndoStep,
  env: NodeJS.ProcessEnv
): Promise<boolean> {
  if (step === 'restore') {
    // --keep refuses rather than lose a change in the project folder.
    await git(repoPath, ['reset', '--keep', merge.before], env)
  } else {
    try {
      await git(repoPath, ['revert', '--no-commit', '-m', '1', merge.commit], env)
    } catch (error) {
      if (!(await gitPathExists(repoPath, 'REVERT_HEAD', env))) throw error
      await git(repoPath, ['revert', '--abort'], env)
      return false
    }
    try {
      await git(
        repoPath,
        ['commit', '-m', tEnglish('orchestrator.revertMessage', { branch: merge.branch })],
        env
      )
    } catch (error) {
      await git(repoPath, ['revert', '--abort'], env)
      throw error
    }
  }
  return true
}

export async function removeWorktreeAndBranch(
  repoPath: string,
  task: Pick<Task, 'branch' | 'worktreePath'>,
  tip: string,
  env: NodeJS.ProcessEnv
): Promise<void> {
  await removeWorktree(repoPath, task.worktreePath, env)
  await deleteBranch(repoPath, task.branch, tip, env)
}

// Never forced, so git refuses a worktree holding changes or files it does not track. One already
// gone only has git's record of it pruned.
export async function removeWorktree(
  repoPath: string,
  worktreePath: string,
  env: NodeJS.ProcessEnv
): Promise<void> {
  if (existsSync(worktreePath)) await removeWorktreeFolder(repoPath, worktreePath, [], env)
  else await git(repoPath, ['worktree', 'prune'], env)
}

// Refused once the branch moved past tip.
export async function deleteBranch(
  repoPath: string,
  branch: string,
  tip: string,
  env: NodeJS.ProcessEnv
): Promise<void> {
  await git(repoPath, ['update-ref', '-d', `refs/heads/${branch}`, tip], env)
  await dropBranchConfig(repoPath, branch, env)
}

// Throws the work away, uncommitted files included. Whatever a failed earlier try already removed
// is skipped, so running it again finishes the job.
export async function discardWorktreeAndBranch(
  repoPath: string,
  task: Pick<Task, 'branch' | 'worktreePath'>,
  env: NodeJS.ProcessEnv
): Promise<void> {
  if (existsSync(task.worktreePath)) await discardFolder(repoPath, task.worktreePath, env)
  await git(repoPath, ['worktree', 'prune'], env)
  const tip = await branchTip(repoPath, task.branch, env)
  if (tip) await git(repoPath, ['update-ref', '-d', `refs/heads/${task.branch}`, tip], env)
  await dropBranchConfig(repoPath, task.branch, env)
}

// Git forgets a worktree even when it could not delete the whole folder, and refuses what is left on
// every later try. That goes without git, but only where Moly makes worktrees
// (<root>/<space>/<project>/<name>) and no repository is checked out, so a wrong path never takes
// another folder with it.
async function discardFolder(
  repoPath: string,
  worktreePath: string,
  env: NodeJS.ProcessEnv
): Promise<void> {
  try {
    await removeWorktreeFolder(repoPath, worktreePath, ['--force'], env)
  } catch (error) {
    const path = await realPathOf(worktreePath)
    const root = await realPathOf(paths.worktreeRoot())
    if (path === null || root === null || !isSamePath(resolve(path, '../../..'), root)) throw error
    const checkout = await findRepoRoot(path, env)
    if (checkout !== null && isSamePath(checkout, path)) throw error
    await atPath(path, removeFolder(path))
  }
}

// A finished task loses its worktree, branch and sessions; a failure is said in failed's words.
export async function removeTask(
  lock: Pick<TaskLock, 'stopAdapters' | 'forget'>,
  o: { repoPath: string; molyTask: Task; tip: string; env: NodeJS.ProcessEnv },
  failed: (message: string) => string
): Promise<void> {
  try {
    await lock.stopAdapters()
    await removeWorktreeAndBranch(o.repoPath, o.molyTask, o.tip, o.env)
    await lock.forget()
  } catch (error) {
    throw new Error(failed(messageOf(error)), { cause: error })
  }
}
