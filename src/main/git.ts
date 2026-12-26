import { runFileBytes, spawnProcess } from './process/spawn'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { accessSync, constants, statSync, type Stats } from 'node:fs'
import {
  copyFile,
  lstat,
  mkdir,
  readdir,
  readFile,
  realpath,
  rm,
  type FileHandle
} from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { messageOf } from '../shared/errors'
import type { Platform } from '../shared/platform'
import { FALLBACK_COMMIT_AUTHOR, type CommitAuthor, type TicketRef } from '../shared/types'
import { splitLines, withoutLineEnd } from '../shared/lines'
import { pathList } from '../shared/git-paths'
import { t, tEnglish } from '../renderer/src/strings/t'
import { lockGone } from './busy-file'
import { atPath, hasCode, isPermissionDenied, unlessCode } from './errno'
import { isSamePath } from './path-check'
import { stopProcessTree } from './process/stop-tree'
import { platform } from './platform'
import { worktreeFolderName } from './worktree-name'

const MAX_OUTPUT_BYTES = 64 * 1024 * 1024
const FETCH_STDERR_TAIL_CHARS = 16 * 1024
const MAX_INCLUDE_FILES = 1000
const MAX_INCLUDE_BYTES = 50 * 1024 * 1024
const GIT_TIMEOUT_MS = 5 * 60_000
const BASE_FETCH_TIMEOUT_MS = 30_000
const DEFAULT_BRANCHES = ['main', 'master', 'develop', 'trunk']

export function assertTaskFolder(path: string): void {
  assertFolder(path, t('errors.taskFolderMissing', { path }))
}

export function assertProjectFolder(path: string): void {
  try {
    if (statSync(path).isDirectory()) {
      accessSync(path, constants.R_OK | constants.X_OK)
      return
    }
  } catch (error) {
    if (isPermissionDenied(error)) {
      throw new Error(t('errors.projectFolderUnreadable', { path }), { cause: error })
    }
    if (!hasCode(error, 'ENOENT') && !hasCode(error, 'ENOTDIR')) throw error
  }
  throw new Error(t('errors.projectFolderMissing', { path }))
}

function assertFolder(path: string, message: string): void {
  if (!statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(message)
  }
}

export function stderrOf(error: unknown): string {
  return error instanceof Error &&
    'stderr' in error &&
    (typeof error.stderr === 'string' || Buffer.isBuffer(error.stderr))
    ? String(error.stderr).trim()
    : ''
}

// What git printed before a failure from git(), for commands that answer and still exit non-zero.
export function gitOutputOf(error: unknown): string {
  const run = error instanceof Error ? error.cause : undefined
  return run instanceof Error &&
    'stdout' in run &&
    (typeof run.stdout === 'string' || Buffer.isBuffer(run.stdout))
    ? String(run.stdout)
    : ''
}

export function gitErrorReason(stderr: string): string {
  const lines = stderr.split(/\r?\n|\r/)
  const trimmed = lines.map((line) => line.trim())
  const at = causeLineIndex(trimmed)
  if (at < 0) return t('errors.gitFailed')
  const cause = trimmed[at]
  const paths = cause.endsWith(':') ? indentedLinesAfter(lines, at) : []
  return paths.length > 0 ? `${cause} ${pathList(paths)}` : cause
}

function causeLineIndex(lines: readonly string[]): number {
  const error = lines.findIndex((line) => /^(fatal|error):/i.test(line))
  return error >= 0
    ? error
    : lines.findIndex((line) => line.length > 0 && !/^(warning|hint):/i.test(line))
}

// Git lists the paths behind a refusal such as "would be overwritten by merge:" one per indented line.
function indentedLinesAfter(lines: readonly string[], at: number): string[] {
  const paths: string[] = []
  for (const line of lines.slice(at + 1)) {
    if (!/^\s+\S/.test(line)) break
    paths.push(line.trim())
  }
  return paths
}

// The git line that says why a git call failed, or the error itself when git printed nothing.
export function gitFailureReason(error: unknown): string {
  const stderr = stderrOf(error instanceof Error ? error.cause : error)
  return stderr ? gitErrorReason(stderr) : messageOf(error)
}

export async function git(
  cwd: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  signal?: AbortSignal
): Promise<string> {
  return (await gitBytes(cwd, args, env, undefined, signal)).toString()
}

export async function gitBytes(
  cwd: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  input?: string | Buffer,
  signal?: AbortSignal
): Promise<Buffer> {
  assertTaskFolder(cwd)
  const run = runFileBytes('git', args, {
    cwd,
    env,
    maxBuffer: MAX_OUTPUT_BYTES,
    timeout: GIT_TIMEOUT_MS,
    signal
  })
  let stdinError: Error | undefined
  if (input !== undefined && run.child.stdin) {
    run.child.stdin.on('error', (error: Error) => {
      if (hasCode(error, 'EPIPE')) return
      stdinError = error
      run.child.kill()
    })
    run.child.stdin.end(input)
  }
  try {
    return (await run).stdout
  } catch (error) {
    const detail = stderrOf(error) || messageOf(stdinError ?? error)
    throw new Error(`${t('errors.gitFailed')}\n${detail}`, { cause: error })
  }
}

export async function gitToFile(
  cwd: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  file: FileHandle
): Promise<void> {
  assertTaskFolder(cwd)
  const child = spawnProcess('git', args, {
    cwd,
    env,
    stdio: ['ignore', file.fd, 'pipe'],
    timeout: GIT_TIMEOUT_MS
  })
  let stderr = ''
  child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
    stderr += chunk
  })
  let result: [number | null, NodeJS.Signals | null]
  try {
    result = (await once(child, 'close')) as [number | null, NodeJS.Signals | null]
  } catch (error) {
    throw new Error(t('errors.gitFailed'), { cause: error })
  }
  const [code, signal] = result
  if (code !== 0 || signal)
    throw new Error(`${t('errors.gitFailed')}\n${stderr.trim() || String(signal ?? code)}`)
}

async function gitOr(
  cwd: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  message: string
): Promise<string> {
  try {
    return await git(cwd, args, env)
  } catch (error) {
    if (exitedWith(error, 1)) throw new Error(message, { cause: error })
    throw error
  }
}

// Whether a failure from git() is git itself exiting with this code.
export function exitedWith(error: unknown, code: number): boolean {
  return (
    error instanceof Error &&
    error.cause instanceof Error &&
    'code' in error.cause &&
    error.cause.code === code
  )
}

export function slugOf(text: string, maxLength = 40): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '')
}

export function firstFree(name: string, taken: string[], maxLength = Infinity): string {
  let candidate = name
  for (let duplicate = 2; taken.includes(candidate); duplicate++) {
    const suffix = `-${duplicate}`
    candidate = name.slice(0, maxLength - suffix.length).replace(/-+$/, '') + suffix
  }
  return candidate
}

export function slugOrHash(text: string, prefix: string, maxLength = 40): string {
  return (
    slugOf(text, maxLength) ||
    `${prefix}-${createHash('sha256').update(text).digest('hex').slice(0, 6)}`
  )
}

export function ticketBranch(ticket: TicketRef, existing: string[]): string {
  const id = ticket.id
    .replace(/^#/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
  const slug = slugOf(ticket.title)
  return firstFree(
    [id, slug].filter(Boolean).join('-').slice(0, 60).replace(/-+$/, ''),
    existing,
    60
  )
}

export function slugifyBranch(title: string, existingBranches: string[]): string {
  return firstFree(
    `moly/${title.trim() ? slugOrHash(title, 'task') : 'new-task'}`,
    existingBranches
  )
}

// Worktree paths are built from project slugs, so two repos with the same folder name need two.
export function projectSlug(name: string, takenSlugs: string[]): string {
  return firstFree(slugOf(name) || 'project', takenSlugs)
}

export async function findRepoRoot(folder: string, env: NodeJS.ProcessEnv): Promise<string | null> {
  assertProjectFolder(folder)
  try {
    // Untranslated, so the message below can be recognised under any login-shell locale.
    const output = await git(folder, ['rev-parse', '--show-toplevel'], { ...env, LC_ALL: 'C' })
    return withoutLineEnd(output)
  } catch (error) {
    if (messageOf(error).includes('fatal: not a git repository')) {
      return null
    }
    throw error
  }
}

export async function createProjectRepo(cwd: string, env: NodeJS.ProcessEnv): Promise<void> {
  const metadata = join(cwd, '.git')
  // Exclusive creation ensures rollback never removes an existing repository.
  try {
    await mkdir(metadata)
  } catch (error) {
    if (hasCode(error, 'EEXIST')) {
      throw new Error(t('errors.projectGitLeftover', { path: metadata }), { cause: error })
    }
    if (isPermissionDenied(error) || hasCode(error, 'EROFS')) {
      throw new Error(t('errors.projectFolderUnwritable', { path: cwd }), { cause: error })
    }
    throw error
  }
  try {
    await initRepo(cwd, env)
    const fallback = fallbackAuthorConfig(await commitAuthor(cwd, env))
    await git(
      cwd,
      [...fallback, 'commit', '--allow-empty', '-m', tEnglish('project.initialCommit')],
      env
    )
  } catch (error) {
    await rm(metadata, { recursive: true, force: true })
    throw error
  }
}

// The name and email git would sign with, from the space's GIT_CONFIG_* entries or git config.
export async function commitAuthor(cwd: string, env: NodeJS.ProcessEnv): Promise<CommitAuthor> {
  const [name, email] = await Promise.all(
    ['user.name', 'user.email'].map((key) => configValue(cwd, key, env))
  )
  return { name: name ?? null, email: email ?? null }
}

// -c outranks GIT_CONFIG_* entries, so only a value nothing else sets is filled in.
export function fallbackAuthorConfig(author: CommitAuthor): string[] {
  return [
    ...(author.name ? [] : ['-c', `user.name=${FALLBACK_COMMIT_AUTHOR.name}`]),
    ...(author.email ? [] : ['-c', `user.email=${FALLBACK_COMMIT_AUTHOR.email}`])
  ]
}

async function configValue(
  cwd: string,
  key: string,
  env: NodeJS.ProcessEnv
): Promise<string | null> {
  try {
    return withoutLineEnd(await git(cwd, ['config', '--get', key], env)) || null
  } catch (error) {
    // Exit 1 is an unset key.
    if (exitedWith(error, 1)) return null
    throw error
  }
}

export async function initRepo(cwd: string, env: NodeJS.ProcessEnv): Promise<void> {
  await git(cwd, ['init', '--quiet'], env)
}

export function gitRemotes(repoPath: string, env: NodeJS.ProcessEnv): Promise<string> {
  return git(repoPath, ['remote', '-v'], env)
}

export async function hasRemote(repoPath: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  return (await gitRemotes(repoPath, env)).trim().length > 0
}

export async function originUrl(repoPath: string, env: NodeJS.ProcessEnv): Promise<string | null> {
  try {
    return (await git(repoPath, ['config', '--get', 'remote.origin.url'], env)).trim()
  } catch (error) {
    // Exit 1 is no origin.
    if (exitedWith(error, 1)) return null
    throw error
  }
}

export async function listBranches(repoPath: string, env: NodeJS.ProcessEnv): Promise<string[]> {
  return splitLines(
    (
      await git(repoPath, ['for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads/'], env)
    ).trim()
  ).filter(Boolean)
}

export async function branchTip(
  repoPath: string,
  branch: string,
  env: NodeJS.ProcessEnv
): Promise<string> {
  return (
    await git(repoPath, ['for-each-ref', '--format=%(objectname)', `refs/heads/${branch}`], env)
  ).trim()
}

// A file's text at a commit; null when the commit has no such file.
export async function fileAtCommit(
  repoPath: string,
  commit: string,
  path: string,
  env: NodeJS.ProcessEnv
): Promise<string | null> {
  const listed = await git(repoPath, ['ls-tree', '--name-only', commit, '--', path], env)
  return listed.trim() ? git(repoPath, ['show', `${commit}:${path}`], env) : null
}

export interface Worktree {
  worktreePath: string
  branch: string | null
  // Empty in a bare repository; all zeros before the first commit.
  head: string
  prunable: boolean
}

export async function listWorktrees(repoPath: string, env: NodeJS.ProcessEnv): Promise<Worktree[]> {
  const output = await git(repoPath, ['worktree', 'list', '--porcelain', '-z'], env)
  return output
    .split('\0\0')
    .filter(Boolean)
    .map((record) => {
      const fields = record.split('\0')
      const branch = fields.find((field) => field.startsWith('branch refs/heads/'))
      return {
        worktreePath: (fields.find((field) => field.startsWith('worktree ')) ?? '').slice(9),
        branch: branch?.slice('branch refs/heads/'.length) ?? null,
        head: (fields.find((field) => field.startsWith('HEAD ')) ?? '').slice(5),
        prunable: fields.some((field) => field === 'prunable' || field.startsWith('prunable '))
      }
    })
}

export async function canonicalRepo(repoPath: string, env: NodeJS.ProcessEnv): Promise<string> {
  const common = withoutLineEnd(await git(repoPath, ['rev-parse', '--git-common-dir'], env))
  return realpath(resolve(repoPath, common))
}

export interface WorktreeGitDirs {
  common: string
  admin: string
}

// Read from the main repository's records: the worktree's own .git file is the agent's to rewrite.
// Each record sits in an admin dir another worktree's agent may write, so a second claim is a forgery.
async function linkedWorktreeGitDirs(
  repoPath: string,
  worktreePath: string,
  env: NodeJS.ProcessEnv
): Promise<WorktreeGitDirs | null> {
  const common = await canonicalRepo(repoPath, env)
  const gitFile = join(await realpath(worktreePath), '.git')
  const records = join(common, 'worktrees')
  const claims: string[] = []
  for (const entry of await unlessCode('ENOENT', [], readdir(records, { withFileTypes: true }))) {
    if (!entry.isDirectory()) continue
    const admin = join(records, entry.name)
    const pointer = await unlessCode('ENOENT', null, readFile(join(admin, 'gitdir'), 'utf8'))
    // A relative pointer (worktree.useRelativePaths) is relative to the admin dir.
    if (pointer !== null && resolve(admin, pointer.trim()) === gitFile) claims.push(admin)
  }
  return claims.length === 1 ? { common, admin: claims[0] } : null
}

// Packing refs prunes a slashed branch's emptied folders, and a sandbox granted only the ref and
// log files cannot recreate them. The remote-tracking folders are made for the branch's first push.
export async function prepareWorktreeGitDirs(
  repoPath: string,
  worktreePath: string,
  branch: string,
  env: NodeJS.ProcessEnv
): Promise<WorktreeGitDirs | null> {
  const dirs = await linkedWorktreeGitDirs(repoPath, worktreePath, env)
  if (dirs === null) return null
  for (const refs of [join(dirs.common, 'refs'), join(dirs.common, 'logs', 'refs')]) {
    for (const ref of [join('heads', branch), join('remotes', 'origin', branch)]) {
      const folder = dirname(join(refs, ref))
      await atPath(folder, mkdir(folder, { recursive: true }))
    }
  }
  return dirs
}

export async function validateTaskWorktree(
  repoPath: string,
  worktreePath: string,
  branch: string,
  env: NodeJS.ProcessEnv
): Promise<void> {
  if (
    (await realpath(worktreePath)) !== worktreePath ||
    !isSamePath((await findRepoRoot(worktreePath, env)) ?? '', worktreePath) ||
    (await canonicalRepo(worktreePath, env)) !== (await canonicalRepo(repoPath, env)) ||
    (await currentBranch(worktreePath, env)) !== `refs/heads/${branch}`
  )
    throw new Error(t('errors.taskSourceUnavailable'))
}

export async function repoBaseRef(repoPath: string, env: NodeJS.ProcessEnv): Promise<string> {
  return pickBaseRef(await originRefs(repoPath, env)) ?? (await localBaseRef(repoPath, env))
}

export async function adoptionBaseRef(
  repoPath: string,
  branch: string,
  env: NodeJS.ProcessEnv
): Promise<string> {
  const base = await repoBaseRef(repoPath, env)
  return (
    await gitOr(
      repoPath,
      ['merge-base', base, `refs/heads/${branch}`],
      env,
      t('errors.gitNoMergeBase', { branch })
    )
  ).trim()
}

async function originRefs(repoPath: string, env: NodeJS.ProcessEnv): Promise<string[][]> {
  return splitLines(
    (
      await git(
        repoPath,
        ['for-each-ref', '--format=%(refname)\t%(symref)', 'refs/remotes/origin/'],
        env
      )
    ).trim()
  ).map((line) => line.split('\t'))
}

async function localBaseRef(repoPath: string, env: NodeJS.ProcessEnv): Promise<string> {
  const branches = await listBranches(repoPath, env)
  const local = DEFAULT_BRANCHES.find((branch) => branches.includes(branch))
  return local ? `refs/heads/${local}` : headBranch(repoPath, env)
}

async function assertHasCommits(repoPath: string, env: NodeJS.ProcessEnv): Promise<void> {
  await gitOr(repoPath, ['rev-parse', '--verify', '--quiet', 'HEAD'], env, t('errors.gitNoCommits'))
}

async function headBranch(repoPath: string, env: NodeJS.ProcessEnv): Promise<string> {
  await assertHasCommits(repoPath, env)
  return currentBranch(repoPath, env)
}

function pickBaseRef(refs: string[][]): string | undefined {
  const originHead = refs.find(([ref]) => ref === 'refs/remotes/origin/HEAD')?.[1]
  if (originHead && refs.some(([ref]) => ref === originHead)) return originHead
  for (const branch of DEFAULT_BRANCHES) {
    const baseRef = `refs/remotes/origin/${branch}`
    if (refs.some(([ref]) => ref === baseRef)) return baseRef
  }
  return undefined
}

async function currentBranch(repoPath: string, env: NodeJS.ProcessEnv): Promise<string> {
  return (
    await gitOr(repoPath, ['symbolic-ref', '--quiet', 'HEAD'], env, t('errors.gitNoBranch'))
  ).trim()
}

// Git's remote helper can outlive a killed git, so detached fetches let the deadline stop the group.
function fetchRemote(repoPath: string, env: NodeJS.ProcessEnv, remote = 'origin'): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawnProcess('git', ['fetch', remote], {
      cwd: repoPath,
      env: { ...env, GIT_TERMINAL_PROMPT: '0' },
      detached: true,
      stdio: ['ignore', 'ignore', 'pipe']
    })
    let stderr = ''
    let timingOut = false
    const onData = (chunk: string): void => {
      stderr = (stderr + chunk).slice(-FETCH_STDERR_TAIL_CHARS)
    }
    const settle = (error?: Error): void => {
      clearTimeout(deadline)
      child.stderr.off('data', onData).destroy()
      child.off('close', onClose).off('error', onError)
      if (error) reject(error)
      else resolve()
    }
    const onClose = (code: number | null): void => {
      if (timingOut) return
      settle(code === 0 ? undefined : new Error(gitErrorReason(stderr)))
    }
    const onError = (error: Error): void => {
      if (timingOut) return
      settle(new Error(t('errors.gitFailed'), { cause: error }))
    }
    const deadline = setTimeout(() => {
      const seconds = BASE_FETCH_TIMEOUT_MS / 1000
      timingOut = true
      void stopProcessTree(child).then(
        () => settle(new Error(t('errors.gitFetchTimeout', { remote, seconds }))),
        (error: unknown) =>
          settle(new Error(t('errors.gitFetchStopFailed', { remote, seconds }), { cause: error }))
      )
    }, BASE_FETCH_TIMEOUT_MS)
    child.stderr.setEncoding('utf8').on('data', onData)
    child.once('close', onClose)
    child.once('error', onError)
  })
}

async function hasOrigin(repoPath: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  return splitLines(await git(repoPath, ['remote'], env)).includes('origin')
}

export async function detectBaseRef(
  repoPath: string,
  env: NodeJS.ProcessEnv
): Promise<{ baseRef: string; fetched: boolean; notice?: string }> {
  if (!(await hasOrigin(repoPath, env))) {
    return { baseRef: await localBaseRef(repoPath, env), fetched: false }
  }

  try {
    await fetchRemote(repoPath, env)
  } catch (error) {
    return {
      baseRef: await repoBaseRef(repoPath, env),
      fetched: false,
      notice: t('errors.gitFetchFailed', { remote: 'origin', reason: messageOf(error) })
    }
  }
  const refs = await originRefs(repoPath, env)
  const picked = pickBaseRef(refs)
  if (picked) return { baseRef: picked, fetched: true }
  const remoteHead = await git(repoPath, ['ls-remote', '--symref', 'origin', 'HEAD'], env)
  const head =
    /^ref: (refs\/heads\/.+)\tHEAD$/m.exec(remoteHead)?.[1] ?? (await headBranch(repoPath, env))
  const baseRef = head.replace(/^refs\/heads\//, 'refs/remotes/origin/')
  if (!refs.some(([ref]) => ref === baseRef)) throw new Error(t('errors.gitNoBaseRef'))
  return { baseRef, fetched: true }
}

async function folderBranch(repoPath: string, env: NodeJS.ProcessEnv): Promise<string | null> {
  await assertHasCommits(repoPath, env)
  const branch = (await git(repoPath, ['rev-parse', '--symbolic-full-name', 'HEAD'], env)).trim()
  return branch === 'HEAD' ? null : branch
}

export async function previewTaskBaseRef(
  repoPath: string,
  env: NodeJS.ProcessEnv
): Promise<string> {
  return (await folderBranch(repoPath, env)) ?? (await repoBaseRef(repoPath, env))
}

// Where a new task starts: the folder's branch, or its upstream when the folder is only behind it.
export async function taskBaseRef(
  repoPath: string,
  env: NodeJS.ProcessEnv,
  local: boolean
): Promise<{ baseRef: string; notice?: string }> {
  const branch = await folderBranch(repoPath, env)
  if (local) return { baseRef: branch ?? (await localBaseRef(repoPath, env)) }
  if (!branch) return detectBaseRef(repoPath, env)
  const [remote, upstream] = (
    await git(
      repoPath,
      ['for-each-ref', '--format=%(upstream:remotename)\t%(upstream)', branch],
      env
    )
  )
    .trim()
    .split('\t')
  if (!remote || !upstream) return { baseRef: branch }
  try {
    await fetchRemote(repoPath, env, remote)
  } catch (error) {
    return {
      baseRef: branch,
      notice: t('errors.gitFetchFailed', { remote, reason: messageOf(error) })
    }
  }
  const track = (
    await git(repoPath, ['for-each-ref', '--format=%(upstream:track)', branch], env)
  ).trim()
  return { baseRef: /^\[behind \d+\]$/.test(track) ? upstream : branch }
}

export async function createTaskWorktree(input: {
  repoPath: string
  root: string
  spaceSlug: string
  projectSlug: string
  title: string
  branch?: string
  existingBranch?: string
  // The project folder's own branch, with no fetch.
  localBase?: boolean
  // A ref the worktree starts from instead of its base; the task still belongs to the base.
  startAt?: string
  env: NodeJS.ProcessEnv
  on?: Platform
}): Promise<{
  branch: string
  worktreePath: string
  baseRef: string
  baseCommit: string
  notice?: string
}> {
  const { repoPath, env } = input
  const lock = (await git(repoPath, ['rev-parse', '--git-path', 'index.lock'], env)).trim()
  if (!(await lockGone(resolve(repoPath, lock), { platform: input.on ?? platform })))
    throw new Error(t('errors.gitBusy'))
  const branch =
    input.existingBranch ??
    input.branch ??
    slugifyBranch(input.title, await listBranches(repoPath, env))
  const { baseRef, notice } = input.existingBranch
    ? { baseRef: await adoptionBaseRef(repoPath, branch, env), notice: undefined }
    : await taskBaseRef(repoPath, env, input.localBase === true)
  const baseCommit = (
    await git(repoPath, ['rev-parse', '--verify', `${input.startAt ?? baseRef}^{commit}`], env)
  ).trim()
  const parent = join(input.root, input.spaceSlug, input.projectSlug)
  const name = worktreeFolderName(branch, input.on ?? platform)
  let worktreePath = join(parent, name)
  for (let suffix = 2; await statIfPresent(worktreePath); suffix++) {
    worktreePath = join(parent, `${name}-${suffix}`)
  }
  if (input.existingBranch) {
    await git(repoPath, ['worktree', 'add', worktreePath, branch], env)
  } else {
    if (await hasOrigin(repoPath, env)) {
      await git(repoPath, ['config', `branch.${branch}.remote`, 'origin'], env)
      await git(repoPath, ['config', `branch.${branch}.merge`, `refs/heads/${branch}`], env)
    }
    await git(
      repoPath,
      ['worktree', 'add', '--no-track', '-b', branch, worktreePath, baseCommit],
      env
    )
  }
  return {
    branch,
    worktreePath,
    baseRef,
    baseCommit,
    notice:
      [notice, await copyWorktreeIncludes(repoPath, worktreePath, env)].filter(Boolean).join(' ') ||
      undefined
  }
}

async function statIfPresent(path: string): Promise<Stats | undefined> {
  try {
    return await lstat(path)
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return undefined
    throw error
  }
}

async function destinationFoldersAreReal(worktreePath: string, file: string): Promise<boolean> {
  let folder = worktreePath
  for (const part of dirname(file).split('/')) {
    if (part === '.') continue
    folder = join(folder, part)
    const stat = await statIfPresent(folder)
    if (stat && !stat.isDirectory()) return false
  }
  return true
}

async function copyWorktreeIncludes(
  repoPath: string,
  worktreePath: string,
  env: NodeJS.ProcessEnv
): Promise<string | undefined> {
  let path = join(repoPath, '.worktreeinclude')
  try {
    const include = await statIfPresent(path)
    if (!include || include.isSymbolicLink()) return undefined
    if (!include.isFile()) return t('errors.worktreeIncludeFailed', { path })
    const ignored = new Set(
      (await git(repoPath, ['ls-files', '-o', '-i', '--exclude-standard', '-z'], env)).split('\0')
    )
    const listed = await git(
      repoPath,
      ['ls-files', '-o', '-i', '--exclude-from=.worktreeinclude', '-z'],
      env
    )
    let files = 0
    let bytes = 0
    for (const file of listed.split('\0').filter(Boolean)) {
      if (!ignored.has(file)) continue
      path = join(repoPath, file)
      const stat = await statIfPresent(path)
      if (!stat?.isFile() || !(await destinationFoldersAreReal(worktreePath, file))) continue
      if (files === MAX_INCLUDE_FILES || bytes + stat.size > MAX_INCLUDE_BYTES) {
        return t('errors.worktreeIncludeLimit')
      }
      const destination = join(worktreePath, file)
      await mkdir(dirname(destination), { recursive: true })
      try {
        await copyFile(path, destination, constants.COPYFILE_EXCL)
      } catch (error) {
        if (hasCode(error, 'EEXIST')) continue
        throw error
      }
      files++
      bytes += stat.size
    }
    return undefined
  } catch {
    return t('errors.worktreeIncludeFailed', { path })
  }
}
