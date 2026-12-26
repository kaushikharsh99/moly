import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { byId } from '../../shared/by-id'
import { followPickedMerge, held } from '../../shared/comparison'
import {
  clashFixer,
  clashNextFor,
  clashTrail,
  commitAsks,
  hasOrchestrator,
  hideLocalMergeOnTurnStart,
  localMergeToHide,
  localMergeBar,
  localMergeTask,
  mergesOwnWork,
  notReadyFor,
  offersLocalMerge,
  projectLocalMerge,
  queuePlace,
  refusalCleared,
  turnEndAction,
  endedCleanly,
  type TurnEndAction
} from '../../shared/local-merge'
import { sessionWorking } from '../../shared/background'
import { isLiveSession } from '../../shared/sessions'
import type { HandOverWay } from '../../shared/orchestrator/hand-over'
import { folderRefusal } from '../../shared/orchestrator/merging'
import type {
  AppState,
  LocalMergeBar,
  LocalMergePolicy,
  LocalMergeRecord,
  LocalMergeRefusal,
  Session,
  Task,
  TurnEnd
} from '../../shared/types'
import { messageOf } from '../../shared/errors'
import { listNames, t, tEnglish } from '../../renderer/src/strings/t'
import type { SessionManager, TaskLock } from '../agents/session-manager'
import {
  branchTip,
  exitedWith,
  git,
  gitBytes,
  gitFailureReason,
  gitOutputOf,
  hasRemote
} from '../git'
import { porcelainPaths } from '../../shared/git-paths'
import { splitLines } from '../../shared/lines'
import {
  gitPathExists,
  isAncestor,
  mergeIntoFolder,
  readAcceptFacts,
  readUndoFacts,
  takeOut,
  uncommittedPaths,
  updateFrom
} from '../orchestrator/local-merge'
import type { Orchestrators } from '../orchestrator/orchestrators'
import type { KeyedQueue } from '../keyed-queue'
import type { StateStore } from '../store'
import { platform } from '../platform'
import { defaultBranchOf } from './merge-policy'

// Git on this Mac only: a session's branch merges into the default branch the project folder is on,
// and nothing is pushed. The worktree stays, so the session can go on working.

export interface LocalMergeDeps {
  store: Pick<StateStore, 'get' | 'update'>
  sessions: Pick<
    SessionManager,
    'lockTask' | 'sendPrompt' | 'transition' | 'cancel' | 'transcriptSnapshot' | 'notice'
  >
  orchestrators: Pick<Orchestrators, 'get'>
  // Gives the commit one session's work was taken from, or null when the whole branch went.
  handOver: (sessionId: string, way: HandOverWay, built: boolean) => Promise<string | null>
  gitEnv: (projectId: string) => Promise<NodeJS.ProcessEnv>
  // Problems after a merge was made, which must not undo it, and those of a turn end's own step.
  report: (message: string) => void
  // By task: a merge, an Undo or a hand-over waits for the one before it, so a turn end that comes
  // during a merge finds it made instead of making it twice.
  queue: KeyedQueue
}

interface LocalTask {
  task: Task
  repoPath: string
  target: string
  env: NodeJS.ProcessEnv
}

type LocalFacts = Awaited<ReturnType<typeof readAcceptFacts>> & {
  inFolder: boolean
  inTheWay: string[]
}
type Offered = { local: LocalTask; facts: LocalFacts }

// Null where the session's work is not offered: see offersLocalMerge and localTask.
async function readOffered(d: LocalMergeDeps, session: Session): Promise<Offered | null> {
  const state = d.store.get()
  const task = byId(state.tasks, session.taskId, 'task')
  if (!offersLocalMerge(state, session) || !existsSync(task.worktreePath)) return null
  const local = await localTask(d, task)
  return local && withFacts(local)
}

async function withFacts(local: LocalTask): Promise<Offered> {
  const facts = await readAcceptFacts(local.repoPath, local.task, local.target, local.env)
  const inFolder = facts.ahead > 0 && (await workInFolder(local))
  return { local, facts: { ...facts, inFolder, inTheWay: await inTheWay(local) } }
}

// Ignoring a previously reported file leaves its contents in the way.
async function inTheWay({ task, repoPath, env }: LocalTask): Promise<string[]> {
  const refused = task.localMerge?.refused
  if (refused?.kind !== 'untrackedDiffer' || refused.files.length === 0) return []
  const args = [
    'ls-files',
    '--others',
    '-z',
    '--',
    ...refused.files.map((file) => `:(literal)${file}`)
  ]
  return (await git(repoPath, args, env)).split('\0').filter(Boolean)
}

// Through the task's queue, so a bar read while a turn end merges shows the merge, not the question.
// On Merge on its own it also makes a merge that waited on a refusal whose cause is now gone, as the
// author may have cleaned the worktree or the folder by hand with no turn to end.
export function readLocalMerge(d: LocalMergeDeps, sessionId: string): Promise<LocalMergeBar> {
  const session = byId(d.store.get().sessions, sessionId, 'session')
  return d.queue.run(session.taskId, async () => {
    const offered = await readOffered(d, session)
    if (!offered) return { kind: 'none' }
    const policy = projectLocalMerge(d.store.get(), offered.local.task.projectId)
    if (!(await mergeOnceCleared(d, session, offered))) return barOf(d, sessionId, policy, offered)
    const after = await readOffered(d, session)
    return after ? barOf(d, sessionId, policy, after) : { kind: 'none' }
  })
}

async function barOf(
  d: LocalMergeDeps,
  sessionId: string,
  policy: LocalMergePolicy,
  offered: Offered,
  picked = false
): Promise<LocalMergeBar> {
  const state = d.store.get()
  const { task } = offered.local
  const { facts } = offered
  const { repoPath, env } = offered.local
  const fixer = clashFixer(state.sessions, task.id, task.localMerge?.refused?.clash?.sessionId)
  return localMergeBar(
    sessionId,
    policy,
    {
      tip: facts.tip,
      ahead: facts.ahead,
      inFolder: facts.inFolder,
      uncommitted: facts.uncommitted,
      target: facts.target,
      targetTip: facts.targetTip,
      current: facts.current,
      unsaved: facts.mainDirty ? await unsavedFiles(repoPath, env) : [],
      inTheWay: facts.inTheWay,
      orchestrator: hasOrchestrator(state, task.projectId),
      queuePlace: queuePlace(d.orchestrators.get(task.projectId), task.id),
      // A pick is told of its clash even when every chat of the task is archived.
      clashSession: picked ? sessionId : fixer.sessionId,
      fixerGone: fixer.gone
    },
    task.localMerge
  )
}

// Problems go to report, so the bar still shows.
async function mergeOnceCleared(
  d: LocalMergeDeps,
  session: Session,
  { local, facts }: Offered
): Promise<boolean> {
  const { task, target } = local
  if (!refusalCleared(task.localMerge?.refused, facts, target)) return false
  if (followAction(d.store.get(), task, facts) !== 'merge') return false
  try {
    return await tryMerge(d, local, session.id)
  } catch (error) {
    d.report(messageOf(error))
    return true
  }
}

function followAction(state: AppState, task: Task, facts: LocalFacts): TurnEndAction {
  return turnEndAction(
    projectLocalMerge(state, task.projectId),
    facts,
    othersWorking(state, task.id),
    task.localMerge
  )
}

// Merges only cleanly: a folder or worktree not ready, a clash or files in the way are recorded for
// the bar with nothing changed. always: the project merges on its own from now on, refused or not.
export function mergeIntoLocal(
  d: LocalMergeDeps,
  sessionId: string,
  always: boolean
): Promise<void> {
  const { taskId } = byId(d.store.get().sessions, sessionId, 'session')
  return d.queue.run(taskId, async () => {
    const local = await offeredTask(d, taskId)
    if (always)
      d.store.update((draft) => {
        byId(draft.projects, local.task.projectId, 'project').overrides.localMerge = 'merge'
      })
    await mergeTask(d, local, lockMerge(d, taskId), sessionId)
    await askToFixClash(d, local)
  })
}

// The author's pick, the only way work still being compared is merged. A clash is told and not
// fixed on its own, as the author may pick another agent's work instead.
export function mergePicked(
  d: LocalMergeDeps,
  taskId: string,
  sessionId: string
): Promise<LocalMergeBar> {
  return d.queue.run(taskId, async () => {
    const local = await mergeableTask(d, byId(d.store.get().tasks, taskId, 'task'))
    if (!local) throw new Error(t('localMerge.notOffered'))
    await mergeTask(d, local, lockMerge(d, taskId), sessionId)
    const task = byId(d.store.get().tasks, taskId, 'task')
    return barOf(d, sessionId, 'ask', await withFacts({ ...local, task }), true)
  })
}

function lockMerge(d: LocalMergeDeps, taskId: string): TaskLock {
  return d.sessions.lockTask(taskId, 'localMerge.locked')
}

async function mergeTask(
  d: LocalMergeDeps,
  local: LocalTask,
  lock: TaskLock,
  sessionId: string
): Promise<void> {
  const { task, repoPath, target, env } = local
  const taskId = task.id
  try {
    const facts = await readAcceptFacts(repoPath, task, target, env)
    // Not tried yet: a turn end or a bar read once the cause is gone tries again.
    const notReady = notReadyFor(facts, target)
    if (notReady) {
      refuse(d, taskId, notReady, [], facts.tip)
      return
    }
    // A race: the branch was merged meanwhile, and the bar read anew says so.
    if (facts.ahead === 0) return
    // A refusal made before this try is dropped, so a try that fails is not made again at this tip.
    // One carrying a clash trail stays for its fix count and is tried again until it is replaced.
    record(d, taskId, (local) => {
      local.triedAt = facts.tip
      if (local.refused && local.refused.kind !== 'clash' && !local.refused.clash)
        delete local.refused
    })
    const clash = (files: string[], tip: string): Promise<void> =>
      refuseClash(d, local, files, { tip, targetTip: facts.targetTip }, sessionId)
    const pulled = await pullFolderBranch(task, target, facts.targetTip, env)
    if (pulled.kind === 'clash') {
      await clash(pulled.files, facts.tip)
      return
    }
    const { tip: workTip } = pulled
    if (workTip !== facts.tip)
      record(d, taskId, (local) => {
        local.triedAt = workTip
      })
    const clashing = await clashingFiles(repoPath, task.branch, target, env)
    if (clashing.length > 0) {
      await clash(clashing, workTip)
      return
    }
    const merged = await mergeIntoFolder(repoPath, task.branch, target, env, d.report)
    // The folder moved on after the clash check and git's own merge conflicted: check again.
    if (merged.kind === 'conflict') {
      await clash(await clashingFiles(repoPath, task.branch, target, env), workTip)
      return
    }
    if (merged.kind === 'in-the-way') {
      refuse(d, taskId, 'untrackedDiffer', merged.differing, workTip)
      return
    }
    const { commit } = merged
    // Read from the merge itself: the folder's branch or the session's may have moved since the facts.
    const [before, tip] = splitLines(
      await git(repoPath, ['rev-parse', `${commit}^1`, `${commit}^2`], env)
    )
    record(d, taskId, (local) => {
      local.merge = { before, commit, tip, sessionId }
      delete local.refused
      delete local.notNowAt
    })
  } finally {
    lock.unlock()
  }
}

// Puts the default branch back on its commit from before the merge, only while it still stands at
// the merge. The branch keeps whatever the session committed since.
export function undoLocalMerge(d: LocalMergeDeps, taskId: string): Promise<void> {
  return d.queue.run(taskId, () => undoMerge(d, taskId))
}

async function undoMerge(d: LocalMergeDeps, taskId: string): Promise<void> {
  const { task, repoPath, target, env } = await offeredTask(d, taskId)
  const merge = task.localMerge?.merge
  if (!merge) throw new Error(t('localMerge.undo.none'))
  const lock = d.sessions.lockTask(taskId, 'localMerge.locked')
  try {
    const taskMerge = { ...merge, branch: task.branch, target, by: 'author' as const }
    const facts = await readUndoFacts(repoPath, taskMerge, env)
    const refusal = folderRefusal(facts, target, 'localMerge.undo.refused')
    if (refusal) throw new Error(refusal)
    if (facts.targetTip !== merge.commit) throw new Error(t('localMerge.undo.moved', { target }))
    try {
      await takeOut(repoPath, taskMerge, 'restore', env)
    } catch (error) {
      throw new Error(t('localMerge.undo.failed', { target, reason: gitFailureReason(error) }), {
        cause: error
      })
    }
    record(d, taskId, (local) => {
      delete local.merge
    })
  } finally {
    lock.unlock()
  }
}

export function hideLocalMerge(d: LocalMergeDeps, taskId: string): Promise<void> {
  return d.queue.run(taskId, async () => {
    const merge = byId(d.store.get().tasks, taskId, 'task').localMerge?.merge
    if (!merge || merge.hidden) return
    record(d, taskId, (local) => {
      if (local.merge) local.merge.hidden = true
    })
  })
}

export async function notNowLocalMerge(d: LocalMergeDeps, taskId: string): Promise<void> {
  const { task, repoPath, env } = await offeredTask(d, taskId)
  const tip = await branchTip(repoPath, task.branch, env)
  record(d, taskId, (local) => {
    local.notNowAt = tip
  })
}

// The hand-over dialog's choice, from wherever it was opened.
export function handToOrchestrator(
  d: LocalMergeDeps,
  sessionId: string,
  way: HandOverWay,
  built: boolean
): Promise<void> {
  const { taskId } = byId(d.store.get().sessions, sessionId, 'session')
  return d.queue.run(taskId, async () => {
    const shown = (await localTask(d, byId(d.store.get().tasks, taskId, 'task'))) !== null
    await give(d, sessionId, way, built, shown)
  })
}

export function giveLocalMergeToOrchestrator(
  d: LocalMergeDeps,
  sessionId: string,
  way: HandOverWay
): Promise<void> {
  const { taskId } = byId(d.store.get().sessions, sessionId, 'session')
  return d.queue.run(taskId, async () => {
    await offeredTask(d, taskId)
    await give(d, sessionId, way, true, true)
  })
}

// A task the bar handles keeps what went: the whole branch as given, so the bar shows its place in
// the queue; one session's work as Not now at the commit it was taken from, so the bar asks again
// once the branch moves on, as the task keeps its branch and folder.
async function give(
  d: LocalMergeDeps,
  sessionId: string,
  way: HandOverWay,
  built: boolean,
  onBar: boolean
): Promise<void> {
  const taken = await d.handOver(sessionId, way, built)
  if (!onBar) return
  record(d, byId(d.store.get().sessions, sessionId, 'session').taskId, (local) => {
    if (taken === null) local.given = true
    else local.notNowAt = taken
  })
}

export function localMergeAtTurnStart(d: Pick<LocalMergeDeps, 'store'>, sessionId: string): void {
  if (!localMergeToHide(d.store.get(), sessionId)) return
  d.store.update((draft) => hideLocalMergeOnTurnStart(draft, sessionId))
}

// The project's own choice at a clean end of a session's turn, without the question. A session gone
// or a task taken by another operation meanwhile is no work for this turn end.
// Not to be awaited by the turn end, as it waits for the session's step that ends the turn.
export async function localMergeAtTurnEnd(d: LocalMergeDeps, turn: TurnEnd): Promise<void> {
  const session = d.store.get().sessions.find(({ id }) => id === turn.sessionId)
  // A planner or checker merges nothing; a checker is also removed once its turn ends, so a step
  // queued for it would only find it gone.
  if (!session || !mergesOwnWork(session)) return
  const clean = endedCleanly(turn)
  if (!clean && !fixingClash(d.store.get(), session)) return
  try {
    await d.queue.run(session.taskId, async () => {
      if (await endClashFix(d, session, turn)) return
      if (clean) await followProjectChoice(d, session.id)
    })
  } catch (error) {
    d.report(messageOf(error))
  }
}

async function followProjectChoice(d: LocalMergeDeps, sessionId: string): Promise<void> {
  const offered = await settledOffer(d, sessionId)
  if (!offered) return
  const { local, facts } = offered
  const { task } = local
  const action = followAction(d.store.get(), task, facts)
  if (action === 'merge') await tryMerge(d, local, sessionId)
  else if (action === 'hand-over') {
    // Kept when the hand-over fails too, so the bar asks instead of trying again at every turn end.
    record(d, task.id, (kept) => {
      kept.triedAt = facts.tip
    })
    await give(d, sessionId, 'branch', true, true)
  }
}

// The session's status is saved by the step that runs the turn end handlers; that step refuses to
// follow a session being removed or a locked task.
async function settledOffer(d: LocalMergeDeps, sessionId: string): Promise<Offered | null> {
  const settled = await d.sessions.transition(sessionId, () => true).catch(() => false)
  const session = d.store.get().sessions.find(({ id }) => id === sessionId)
  if (!settled || !session) return null
  return readOffered(d, session)
}

function othersWorking(state: AppState, taskId: string): boolean {
  return state.sessions.some((other) => other.taskId === taskId && sessionWorking(other))
}

// False when a turn started meanwhile and took the task; its own end tries again.
async function tryMerge(d: LocalMergeDeps, local: LocalTask, sessionId: string): Promise<boolean> {
  let lock: TaskLock
  try {
    lock = lockMerge(d, local.task.id)
  } catch {
    return false
  }
  await mergeTask(d, local, lock, sessionId)
  await askToFixClash(d, local)
  return true
}

// A fix turn ends in a merge whatever the project's choice, as Fix it is asked for on Ask me too.
async function mergeAfterFix(d: LocalMergeDeps, sessionId: string): Promise<boolean> {
  const offered = await settledOffer(d, sessionId)
  if (!offered) return false
  const { local, facts } = offered
  if (facts.ahead === 0 || facts.inFolder || othersWorking(d.store.get(), local.task.id))
    return false
  return tryMerge(d, local, sessionId)
}

// Only the session that was asked: another session of the task never inherits the mark.
function fixingClash(state: AppState, session: Session): boolean {
  const trail = byId(state.tasks, session.taskId, 'task').localMerge?.refused?.clash
  return trail?.fixing === true && trail.sessionId === session.id
}

// A fix turn's end: merges again after a clean one, asks again after one that failed or left a merge
// open or files uncommitted, and leaves the author to the bar after a Stop. False when the turn was
// not a fix turn; a turn that is only being retried, or that Moly's restart cut off, is not its end. A fix turn whose end could not be
// followed, as another session works, the task is locked or a step failed, also ends the fix: no
// later turn end is certain to come.
async function endClashFix(d: LocalMergeDeps, session: Session, turn: TurnEnd): Promise<boolean> {
  if (!fixingClash(d.store.get(), session)) return false
  if (turn.retrying || turn.shutdown) return true
  const task = byId(d.store.get().tasks, session.taskId, 'task')
  if (turn.stopReason === 'cancelled') {
    stopFix(d, task.id)
    return true
  }
  record(d, task.id, (local) => {
    delete local.refused?.clash?.fixing
  })
  let followed = false
  try {
    const local = await localTask(d, task)
    if (!local) return true
    if (endedCleanly(turn) && !(await leftUnfinished(local)))
      followed = await mergeAfterFix(d, session.id)
    else {
      await askToFixClash(d, local)
      followed = true
    }
  } finally {
    if (!followed) stopFix(d, task.id)
  }
  return true
}

// A merge still open (MERGE_HEAD) or files not committed, untracked ones too: the merge would refuse
// them, and a pull would abort the session's own merge.
async function leftUnfinished({ task, env }: LocalTask): Promise<boolean> {
  if (await gitPathExists(task.worktreePath, 'MERGE_HEAD', env)) return true
  const status = await git(
    task.worktreePath,
    ['--no-optional-locks', 'status', '--porcelain', '-z', '--untracked-files=all'],
    env
  )
  return status.length > 0
}

function stopFix(d: LocalMergeDeps, taskId: string): void {
  record(d, taskId, (local) => {
    const clash = local.refused?.clash
    if (!clash) return
    delete clash.fixing
    clash.stopped = true
  })
}

// After a clash was refused, under Merge on its own the session that did the work is asked to fix
// it, twice at most; the prompt is sent once the merge has let go of the task.
async function askToFixClash(d: LocalMergeDeps, local: LocalTask): Promise<void> {
  const { task } = local
  const state = d.store.get()
  const refused = byId(state.tasks, task.id, 'task').localMerge?.refused
  if (refused?.kind !== 'clash' || !refused.clash || refused.clash.fixing) return
  const trail = refused.clash
  const fixer = clashFixer(state.sessions, task.id, trail.sessionId)
  const next = clashNextFor(projectLocalMerge(state, task.projectId), trail, fixer.gone)
  if (next !== 'ask-session' || fixer.sessionId === null) return
  const sessionId = fixer.sessionId
  record(d, task.id, (kept) => {
    if (kept.refused?.clash) kept.refused.clash.fixTurns += 1
  })
  await sendFix(d, local, sessionId, refused.files)
}

// Marks the clash as being fixed by the session, so its turn end merges again.
async function sendFix(
  d: LocalMergeDeps,
  { task, target }: LocalTask,
  sessionId: string,
  files: string[]
): Promise<void> {
  record(d, task.id, (kept) => {
    const clash = kept.refused?.clash
    if (!clash) return
    clash.sessionId = sessionId
    clash.fixing = true
  })
  try {
    await d.sessions.sendPrompt(
      sessionId,
      tEnglish('localMerge.agent.fixClash', { target, files: files.join(', ') })
    )
  } catch (error) {
    stopFix(d, task.id)
    throw error
  }
}

// Fix it on the bar: through the task's queue, so the prompt goes once no merge holds the task.
export function askSessionToFix(d: LocalMergeDeps, sessionId: string): Promise<void> {
  const { taskId } = byId(d.store.get().sessions, sessionId, 'session')
  return d.queue.run(taskId, async () => {
    const local = await offeredTask(d, taskId)
    const refused = local.task.localMerge?.refused
    if (refused?.kind !== 'clash') throw new Error(t('localMerge.notOffered'))
    await sendFix(d, local, sessionId, refused.files)
  })
}

// Ask to commit on the bar: each live session of the task is asked to commit the files now
// uncommitted that it last edited, and the bar's session those no session is known to have edited.
// The bar's chat notes who was asked, also when a later ask fails, as the bar hides while its own
// session works.
export function askToCommit(d: LocalMergeDeps, sessionId: string): Promise<void> {
  const { taskId } = byId(d.store.get().sessions, sessionId, 'session')
  return d.queue.run(taskId, async () => {
    const { task, env } = await offeredTask(d, taskId)
    if (task.localMerge?.refused?.kind !== 'uncommitted')
      throw new Error(t('localMerge.notOffered'))
    const files = await uncommittedPaths(task.worktreePath, env)
    if (files.length === 0) throw new Error(t('localMerge.nothingToCommit'))
    const sessions = d.store.get().sessions
    const transcripts = sessions
      .filter((session) => session.taskId === taskId && isLiveSession(session))
      .map(({ id }) => ({ sessionId: id, items: d.sessions.transcriptSnapshot(id) }))
    const asked: string[] = []
    try {
      for (const ask of commitAsks(files, transcripts, task.worktreePath, sessionId, platform)) {
        await d.sessions.sendPrompt(
          ask.sessionId,
          tEnglish('localMerge.agent.commit', { files: ask.files.join('\n') })
        )
        asked.push(byId(sessions, ask.sessionId, 'session').name)
      }
    } finally {
      if (asked.length > 0)
        d.sessions.notice(sessionId, t('localMerge.askedToCommit', { sessions: listNames(asked) }))
    }
  })
}

// Stop on the fixing line: no more automatic fix, the bar shows, and the fix turn is cancelled.
// Through the task's queue, so it follows a fix prompt being sent; the cancelled turn's own end is
// not awaited by the cancel, so it cannot wait on the queue.
export function stopLocalMergeFix(d: LocalMergeDeps, taskId: string): Promise<void> {
  return d.queue.run(taskId, async () => {
    const state = d.store.get()
    const trail = byId(state.tasks, taskId, 'task').localMerge?.refused?.clash
    if (!trail?.fixing) return
    stopFix(d, taskId)
    const fixer = state.sessions.find(({ id }) => id === trail.sessionId)
    if (fixer && sessionWorking(fixer)) await d.sessions.cancel(fixer.id)
  })
}

// choosePath answers null when the author cancels.
export async function saveLocalMergePatch(
  d: LocalMergeDeps,
  taskId: string,
  choosePath: (name: string) => Promise<string | null>
): Promise<void> {
  const local = await offeredTask(d, taskId)
  const { task, target } = local
  const patch = await branchPatch(local)
  if (patch.length === 0)
    throw new Error(t('localMerge.patch.empty', { branch: task.branch, target }))
  const path = await choosePath(`${task.branch.replaceAll('/', '-')}.patch`)
  if (path === null) return
  try {
    await writeFile(path, patch)
  } catch (error) {
    throw new Error(t('localMerge.patch.saveFailed', { path, reason: messageOf(error) }), {
      cause: error
    })
  }
}

export async function openProjectFolder(
  d: { store: Pick<StateStore, 'get'>; openPath: (path: string) => Promise<string> },
  projectId: string
): Promise<void> {
  const { name, repoPath } = byId(d.store.get().projects, projectId, 'project')
  // Electron's openPath answers with an error text, empty when the folder opened.
  if (await d.openPath(repoPath)) throw new Error(t('localMerge.openFailed', { project: name }))
}

async function offeredTask(d: LocalMergeDeps, taskId: string): Promise<LocalTask> {
  const local = await localTask(d, byId(d.store.get().tasks, taskId, 'task'))
  if (!local) throw new Error(t('localMerge.notOffered'))
  return local
}

// Null for a task whose work the bar does not handle or that is still being compared, and in a
// project with a remote.
export async function localTask(d: LocalMergeDeps, task: Task): Promise<LocalTask | null> {
  return held(d.store.get(), task.id) ? null : mergeableTask(d, task)
}

async function mergeableTask(d: LocalMergeDeps, task: Task): Promise<LocalTask | null> {
  if (!localMergeTask(task)) return null
  const { repoPath } = byId(d.store.get().projects, task.projectId, 'project')
  const env = await d.gitEnv(task.projectId)
  if (await hasRemote(repoPath, env)) return null
  return { task, repoPath, target: defaultBranchOf(task.baseRef), env }
}

// The branch's work since it left the default branch as one patch git apply takes in any copy of the
// project: fixed path prefixes and no external or text-converting diff, whatever the git config says.
function branchPatch({ task, repoPath, target, env }: LocalTask): Promise<Buffer> {
  return gitBytes(
    repoPath,
    [
      'diff',
      '--binary',
      '--full-index',
      '--no-color',
      '--no-ext-diff',
      '--no-textconv',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      `refs/heads/${target}...refs/heads/${task.branch}`,
      '--'
    ],
    env
  )
}

// Whether the folder's files already hold the branch's work, committed or not: its patch taken out
// again would apply. A branch that changes nothing in the end has nothing to bring in.
async function workInFolder(local: LocalTask): Promise<boolean> {
  const patch = await branchPatch(local)
  if (patch.length === 0) return true
  const args = ['apply', '--reverse', '--check', '--whitespace=nowarn', '-']
  try {
    await gitBytes(local.repoPath, args, local.env, patch)
    return true
  } catch (error) {
    if (exitedWith(error, 1)) return false
    throw error
  }
}

export function record(
  d: LocalMergeDeps,
  taskId: string,
  change: (local: LocalMergeRecord) => void
): void {
  d.store.update((draft) => {
    change((byId(draft.tasks, taskId, 'task').localMerge ??= {}))
    followPickedMerge(draft, taskId)
  })
}

// Keeps the trail of the clash before it, so its fix count holds through a refusal of another kind.
function refuse(
  d: LocalMergeDeps,
  taskId: string,
  kind: Exclude<LocalMergeRefusal, 'clash'>,
  files: string[],
  tip: string
): void {
  record(d, taskId, (kept) => {
    const { clash, targetTip } = kept.refused ?? {}
    kept.refused = { kind, files, tip, ...(clash && { clash, targetTip }) }
  })
}

async function refuseClash(
  d: LocalMergeDeps,
  { task, repoPath, env }: LocalTask,
  files: string[],
  { tip, targetTip }: { tip: string; targetTip: string },
  sessionId: string
): Promise<void> {
  const previous = byId(d.store.get().tasks, task.id, 'task').localMerge?.refused
  const descends = previous?.clash
    ? await isAncestor(repoPath, previous.tip, `refs/heads/${task.branch}`, env)
    : false
  record(d, task.id, (local) => {
    local.refused = {
      kind: 'clash',
      files,
      tip,
      targetTip,
      clash: clashTrail(previous, targetTip, descends, sessionId)
    }
  })
}

// Takes the folder's branch into the task's branch in its worktree, so the work merges into the
// folder without a clash over files the folder changed elsewhere. Runs only under the task's lock,
// when no session writes there. A clash is undone by updateFrom and leaves the worktree as it was.
async function pullFolderBranch(
  task: Task,
  target: string,
  targetTip: string,
  env: NodeJS.ProcessEnv
): Promise<{ kind: 'pulled'; tip: string } | { kind: 'clash'; files: string[] }> {
  const update = await updateFrom(task.worktreePath, targetTip, env).catch((error: unknown) => {
    throw new Error(
      t('localMerge.refused.pullFailed', {
        branch: task.branch,
        target,
        reason: gitFailureReason(error)
      }),
      { cause: error }
    )
  })
  if (update.kind === 'conflict') return { kind: 'clash', files: update.files }
  return { kind: 'pulled', tip: await branchTip(task.worktreePath, task.branch, env) }
}

// The same status that found the folder unsaved, so the two agree; files outside git are not counted.
async function unsavedFiles(repoPath: string, env: NodeJS.ProcessEnv): Promise<string[]> {
  return porcelainPaths(
    await git(
      repoPath,
      ['--no-optional-locks', 'status', '--porcelain', '-z', '--untracked-files=no'],
      env
    )
  )
}

// Read in memory, so the folder is never left partway through a merge.
export async function clashingFiles(
  repoPath: string,
  branch: string,
  target: string,
  env: NodeJS.ProcessEnv
): Promise<string[]> {
  const args = ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z']
  try {
    await git(repoPath, [...args, `refs/heads/${target}`, `refs/heads/${branch}`], env)
    return []
  } catch (error) {
    // Exit 1 is a conflict: the tree, then the clashing files.
    if (!exitedWith(error, 1)) throw error
    return [...new Set(gitOutputOf(error).split('\0').slice(1).filter(Boolean))]
  }
}
