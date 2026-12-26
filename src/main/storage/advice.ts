import { isAbsolute, join, relative, sep } from 'node:path'
import { held } from '../../shared/comparison'
import { withTilde } from '../../shared/home-path'
import type { Platform } from '../../shared/platform'
import { DAY_MS, SESSION_ID } from '../../shared/sessions'
import {
  FREE_KINDS,
  addKept,
  type AdviceResult,
  type KeptItem,
  type KeepReason,
  type AdviceAges,
  type FreeKind,
  type FreeTarget
} from '../../shared/storage'
import type { AppState, Task } from '../../shared/types'
import { effectiveMergePolicy } from '../finish/merge-policy'
import { folderBytes, type StorageFs } from './measure'

const ROLLOUT =
  /^rollout-.+-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i
const CLAUDE_LOGS = ['projects']
const CODEX_LOGS = ['sessions', 'archived_sessions']
const HISTORY_LOGS = [...CLAUDE_LOGS, ...CODEX_LOGS]

export interface BranchFacts {
  // Null when the branch is gone.
  tip: string | null
  pr: { state: 'OPEN' | 'MERGED' | 'CLOSED'; head: string } | null
  uncommitted: number
}

export interface AdviceFolders {
  worktrees: string
  accounts: string
  spaces: string
  checkpoints: string
}

export interface AdviceInput {
  state: AppState
  // Sessions whose agent is running, busy or not.
  live: ReadonlySet<string>
  now: number
  ages: AdviceAges
  folders: AdviceFolders
  home: string
  platform: Platform
}

export interface AdviceSources {
  fs: StorageFs
  // Asked only for a worktree that passes every other check.
  branch: (task: Task) => Promise<BranchFacts | null>
}

// Moly makes a task's worktree at <root>/<space slug>/<project slug>/<name>.
function inMolyWorktrees(root: string, task: Task): boolean {
  const from = relative(root, task.worktreePath)
  const parts = from.split(sep)
  return (
    !task.adopted &&
    !isAbsolute(from) &&
    parts.length === 3 &&
    parts.every((part) => part !== '' && part !== '..' && part !== '.')
  )
}

function inUse(input: Pick<AdviceInput, 'state' | 'live'>, taskId: string): boolean {
  const sessions = input.state.sessions.filter((session) => session.taskId === taskId)
  const ids = new Set(sessions.map(({ id }) => id))
  return (
    sessions.some(
      (session) =>
        input.live.has(session.id) ||
        session.removing ||
        session.status === 'running' ||
        session.status === 'queued'
    ) ||
    // Any status: a failed prompt still waits for Resend, so its task is not idle.
    input.state.pendingPrompts.some((prompt) => ids.has(prompt.sessionId))
  )
}

function lastUsed(state: AppState, task: Task): number {
  return Math.max(
    Date.parse(task.createdAt),
    ...state.sessions
      .filter((session) => session.taskId === task.id)
      .map((session) => Date.parse(session.lastActiveAt))
  )
}

export const olderThan = (now: number, since: number, days: number): boolean =>
  now - since >= days * DAY_MS

// A Moly-made worktree no session uses and nobody opened for `days`.
export function restingTask(
  input: Pick<AdviceInput, 'state' | 'live' | 'now' | 'folders'>,
  taskId: string,
  days: number
): Task | null {
  const task = input.state.tasks.find(({ id }) => id === taskId)
  return task &&
    inMolyWorktrees(input.folders.worktrees, task) &&
    restingReason(input, task, days) === null
    ? task
    : null
}

// The removal path checks merges through the pull request, so only its policies qualify.
export function removableByMerge(state: AppState, task: Task): boolean {
  const policy = effectiveMergePolicy(state, task.id)
  return policy === 'pr' || policy === 'pr-auto'
}

function partsBelow(root: string, path: string): string[] | null {
  const from = relative(root, path)
  const parts = from.split(sep)
  return from === '' || isAbsolute(from) || parts[0] === '..' ? null : parts
}

// Agents write chat logs only into Moly's own folders at <accounts>/<vendor>/<account>/<log folder>
// and, for an isolated space, <spaces>/<space>/history/<log folder>. Gives the log folders allowed
// there and the path inside the account or history folder.
function logPlace(
  folders: Pick<AdviceFolders, 'accounts' | 'spaces'>,
  path: string
): { logs: readonly string[]; inside: string[] } | null {
  const inAccounts = partsBelow(folders.accounts, path)
  if (inAccounts) {
    const [vendor] = inAccounts
    const logs = vendor === 'claude' ? CLAUDE_LOGS : vendor === 'codex' ? CODEX_LOGS : []
    return { logs, inside: inAccounts.slice(2) }
  }
  const inSpaces = partsBelow(folders.spaces, path)
  return inSpaces?.[1] === 'history' ? { logs: HISTORY_LOGS, inside: inSpaces.slice(2) } : null
}

// The agent session id of a chat log an agent wrote in one of Moly's folders; null for any other file.
export function chatLogId(
  folders: Pick<AdviceFolders, 'accounts' | 'spaces'>,
  path: string
): string | null {
  const place = logPlace(folders, path)
  if (!place) return null
  const [folder, ...rest] = place.inside
  const name = rest.at(-1) ?? ''
  if (!place.logs.includes(folder) || rest.length === 0) return null
  if (folder === 'projects')
    return rest.length === 2 && name.endsWith('.jsonl') && SESSION_ID.test(name.slice(0, -6))
      ? name.slice(0, -6).toLowerCase()
      : null
  return ROLLOUT.exec(name)?.[1].toLowerCase() ?? null
}

export function shownSessionIds(state: AppState): Set<string> {
  return new Set(
    state.sessions.flatMap(({ acpSessionId }) => (acpSessionId ? [acpSessionId.toLowerCase()] : []))
  )
}

// Rewind points live in a folder named by their task; with no chat left there, nothing returns to them.
export function deadCheckpoints(state: AppState, name: string): boolean {
  return !state.sessions.some((session) => session.taskId === name)
}

async function dirsIn(fs: StorageFs, dir: string): Promise<string[]> {
  return ((await fs.entries(dir)) ?? [])
    .filter(({ kind }) => kind === 'dir')
    .map(({ name }) => name)
}

type Keep = (kind: FreeKind, reason: KeepReason, label: string) => void

function restingReason(
  input: Pick<AdviceInput, 'state' | 'live' | 'now'>,
  task: Task,
  days: number
): KeepReason | null {
  if (inUse(input, task.id)) return 'openSession'
  if (held(input.state, task.id)) return 'comparing'
  return olderThan(input.now, lastUsed(input.state, task), days) ? null : 'recent'
}

async function worktreeAdvice(
  sources: AdviceSources,
  input: AdviceInput,
  keep: Keep
): Promise<{ worktrees: FreeTarget[]; packages: FreeTarget[] }> {
  const worktrees: FreeTarget[] = []
  const packages: FreeTarget[] = []
  for (const task of input.state.tasks) {
    if (!inMolyWorktrees(input.folders.worktrees, task)) continue
    const { id, worktreePath, title } = task
    let reason = restingReason(input, task, input.ages.worktrees)
    const packageReason = restingReason(input, task, input.ages.packages)
    if (reason && packageReason) {
      keep('worktrees', reason, title)
      continue
    }
    const entries = await sources.fs.entries(worktreePath)
    if (!entries) continue
    if (!reason) {
      if (!removableByMerge(input.state, task)) reason = 'noPrPolicy'
      else {
        const facts = await sources.branch(task)
        if (!facts) reason = 'noGithub'
        else if (facts.pr?.state !== 'MERGED') reason = 'notMerged'
        // A squash merge saves the commits in the merged PR, whose head must still match the tip.
        else if (facts.tip === null || facts.tip !== facts.pr.head) reason = 'unpushed'
        else if (facts.uncommitted !== 0) reason = 'uncommitted'
      }
    }
    if (!reason) {
      worktrees.push({ id, bytes: await folderBytes(sources.fs, worktreePath) })
      continue
    }
    keep('worktrees', reason, title)
    const modules = entries.some(({ name, kind }) => name === 'node_modules' && kind === 'dir')
    if (!modules) continue
    if (packageReason) {
      keep('packages', packageReason, title)
      continue
    }
    const bytes = await folderBytes(sources.fs, join(worktreePath, 'node_modules'))
    if (bytes > 0) packages.push({ id, bytes })
  }
  return { worktrees, packages }
}

// Only real folders are listed below Moly's folders: each account links its log folders to a shared
// history, often the agent's own home folder, and a link is never followed.
async function chatAdvice(
  sources: AdviceSources,
  input: AdviceInput,
  keep: Keep
): Promise<FreeTarget[]> {
  const { accounts, spaces } = input.folders
  const shown = shownSessionIds(input.state)
  const found: FreeTarget[] = []
  const walk = async (dir: string): Promise<void> => {
    for (const entry of (await sources.fs.entries(dir)) ?? []) {
      const path = join(dir, entry.name)
      if (entry.kind === 'dir') await walk(path)
      else if (entry.kind === 'file') {
        const id = chatLogId(input.folders, path)
        if (!id) continue
        if (shown.has(id)) keep('chats', 'onBoard', withTilde(path, input.home, input.platform))
        else if (!olderThan(input.now, entry.modifiedMs, input.ages.chats))
          keep('chats', 'recent', withTilde(path, input.home, input.platform))
        else found.push({ id: path, bytes: entry.bytes })
      }
    }
  }
  const homes: string[] = []
  for (const vendor of await dirsIn(sources.fs, accounts))
    for (const account of await dirsIn(sources.fs, join(accounts, vendor)))
      homes.push(join(accounts, vendor, account))
  for (const space of await dirsIn(sources.fs, spaces))
    if ((await dirsIn(sources.fs, join(spaces, space))).includes('history'))
      homes.push(join(spaces, space, 'history'))
  for (const home of homes)
    for (const folder of await dirsIn(sources.fs, home))
      if (HISTORY_LOGS.includes(folder)) await walk(join(home, folder))
  return found
}

async function checkpointAdvice(
  sources: AdviceSources,
  input: AdviceInput,
  keep: Keep
): Promise<FreeTarget[]> {
  const found: FreeTarget[] = []
  for (const name of await dirsIn(sources.fs, input.folders.checkpoints)) {
    const path = join(input.folders.checkpoints, name)
    if (!deadCheckpoints(input.state, name)) {
      keep('checkpoints', 'onBoard', withTilde(path, input.home, input.platform))
      continue
    }
    found.push({ id: path, bytes: await folderBytes(sources.fs, path) })
  }
  return found
}

export async function buildAdvice(
  sources: AdviceSources,
  input: AdviceInput
): Promise<AdviceResult> {
  const kept: KeptItem[] = []
  const keep: Keep = (kind, reason, label) => addKept(kept, kind, reason, label)
  const { worktrees, packages } = await worktreeAdvice(sources, input, keep)
  const targets: Record<FreeKind, FreeTarget[]> = {
    worktrees,
    packages,
    chats: await chatAdvice(sources, input, keep),
    checkpoints: await checkpointAdvice(sources, input, keep)
  }
  const items = FREE_KINDS.filter((kind) => targets[kind].length > 0).map((kind) => ({
    kind,
    bytes: targets[kind].reduce((sum, { bytes }) => sum + bytes, 0),
    targets: targets[kind]
  }))
  return { items, kept }
}
