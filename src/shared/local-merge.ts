import { sessionWorking } from './background'
import { byId } from './by-id'
import { folderProblem, type FolderProblem } from './orchestrator/merging'
import { byGoal } from './orchestrator/queue'
import type { OrchestratorState } from './orchestrator/state'
import { pathIn, pathKey, relativeWithin } from './path-rules'
import type { Platform } from './platform'
import { isLiveSession, openableSession } from './sessions'
import type {
  AppState,
  ChatItem,
  ClashTrail,
  LocalMergeBar,
  LocalMergePolicy,
  LocalMergeRecord,
  LocalMergeRefusal,
  Session,
  Task,
  TurnEnd
} from './types'

export function hasOrchestrator(state: AppState, projectId: string): boolean {
  return state.tasks.some((task) => task.projectId === projectId && task.orchestratorHome)
}

const DEFAULT_LOCAL_MERGE: LocalMergePolicy = 'merge'

// A saved 'orchestrator' outlives the project's orchestrator; without one it reads as the default.
export function projectLocalMerge(state: AppState, projectId: string): LocalMergePolicy {
  const chosen = byId(state.projects, projectId, 'project').overrides.localMerge
  if (chosen === undefined) return DEFAULT_LOCAL_MERGE
  return chosen === 'orchestrator' && !hasOrchestrator(state, projectId)
    ? DEFAULT_LOCAL_MERGE
    : chosen
}

// Only the author's own tasks: the orchestrator merges the tasks it leads, its home holds no work,
// and an adopted task's branch was made outside Moly. One handed over from the bar keeps it.
export function localMergeTask(task: Task): boolean {
  if (task.orchestratorHome || task.adopted) return false
  return task.builderSessionId === undefined || task.localMerge?.given === true
}

// A planner or checker works for another session, whose work is the one merged.
export function mergesOwnWork(session: Session): boolean {
  return !session.planner && !session.checker
}

// The bar shows under a session whose turn has ended, never under a planner's or a checker's.
export function offersLocalMerge(state: AppState, session: Session): boolean {
  if (!mergesOwnWork(session)) return false
  if (sessionWorking(session)) return false
  return localMergeTask(byId(state.tasks, session.taskId, 'task'))
}

export interface LocalMergeFacts {
  // The branch's tip, and its commits the folder's default branch does not have.
  tip: string
  ahead: number
  // The folder already holds the branch's changes, committed or not, as after a patch applied by hand.
  inFolder: boolean
  // The session's worktree files not committed yet.
  uncommitted: readonly string[]
  // The folder's default branch and where it stands, the branch the folder is on (null when on
  // none), and its files with changes not saved in git.
  target: string
  targetTip: string
  current: string | null
  unsaved: readonly string[]
  // Of the files a refusal found in the way, those still in the folder.
  inTheWay: readonly string[]
  orchestrator: boolean
  // The task's place in the orchestrator's merge queue; null when it is not there.
  queuePlace: number | null
  // The one session a clash bar shows under, and whether the session that was asked to fix the
  // clash is gone, so another one stands in.
  clashSession: string | null
  fixerGone: boolean
}

// Automatic fix turns per clash before the author is asked.
export const CLASH_FIX_TURNS = 2

export type ClashNext = 'merge' | 'ask-session' | 'show-bar'

export interface ClashStep {
  policy: LocalMergePolicy
  outcome: 'clean' | 'clash'
  fixTurns: number
  session: 'idle' | 'gone'
  stopped: boolean
}

// What follows a try to merge the folder's branch with the task's: only the 'merge' choice has the
// session fix a clash, at most CLASH_FIX_TURNS times, and never once the author pressed Stop.
export function clashNext({ policy, outcome, fixTurns, session, stopped }: ClashStep): ClashNext {
  if (outcome === 'clean') return 'merge'
  if (policy !== 'merge' || stopped || session === 'gone' || fixTurns >= CLASH_FIX_TURNS)
    return 'show-bar'
  return 'ask-session'
}

// What follows a clash whose trail is known; fixerGone: the session that did the work is gone.
export function clashNextFor(
  policy: LocalMergePolicy,
  trail: ClashTrail,
  fixerGone: boolean
): ClashNext {
  return clashNext({
    policy,
    outcome: 'clash',
    fixTurns: trail.fixTurns,
    session: fixerGone ? 'gone' : 'idle',
    stopped: trail.stopped === true
  })
}

// The trail of the clash a refusal belongs to: the one before it while the folder's tip stays and
// the branch descends from the tip that was refused, so the session's own commits do not reset the
// count; otherwise a new one. A fix turn that has ended is no longer running.
export function clashTrail(
  previous: LocalMergeRecord['refused'],
  folderTip: string,
  branchDescends: boolean,
  sessionId: string
): ClashTrail {
  const kept = previous?.clash
  if (!kept || previous?.targetTip !== folderTip || !branchDescends)
    return { sessionId, fixTurns: 0 }
  return {
    sessionId: kept.sessionId,
    fixTurns: kept.fixTurns,
    ...(kept.stopped && { stopped: true as const })
  }
}

// The session of the task a clash shows under: the one that did the work, or the session it was
// continued in; when it is gone or archived, the task's latest session that does its own work.
export function clashFixer(
  sessions: Session[],
  taskId: string,
  recorded: string | undefined
): { sessionId: string | null; gone: boolean } {
  const own = openableSession(sessions, recorded)
  if (own && own.taskId === taskId && !own.archivedAt && mergesOwnWork(own))
    return { sessionId: own.id, gone: false }
  const [latest] = sessions
    .filter(
      (session) => session.taskId === taskId && isLiveSession(session) && mergesOwnWork(session)
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return { sessionId: latest?.id ?? null, gone: true }
}

const NONE: LocalMergeBar = { kind: 'none' }

// A merge shows under its session until hidden or the default branch moves on; a refusal and Not now
// hold only while the branch stays where they were made, and a refusal only while its cause stands.
// Work not in the folder is asked about whatever the project's choice, so a turn end that did not
// merge it, a refusal or an Undo never leaves it without a bar.
export function localMergeBar(
  sessionId: string,
  policy: LocalMergePolicy,
  facts: LocalMergeFacts,
  record: LocalMergeRecord = {}
): LocalMergeBar {
  if (record.given)
    return facts.queuePlace === null ? NONE : { kind: 'given', place: facts.queuePlace }
  if (
    record.merge?.sessionId === sessionId &&
    !record.merge.hidden &&
    record.merge.commit === facts.targetTip
  )
    return { kind: 'merged' }
  if (policy === 'manual' || facts.ahead === 0) return NONE
  if (facts.inFolder) return { kind: 'in-folder' }
  const { refused } = record
  const shown = refused?.tip === facts.tip ? refusedBar(sessionId, policy, refused, facts) : null
  if (shown) return shown
  if (record.notNowAt === facts.tip) return NONE
  return { kind: 'ask', ahead: facts.ahead, orchestrator: facts.orchestrator }
}

type NotReady = Exclude<LocalMergeRefusal, 'clash' | 'untrackedDiffer'>

const NOT_READY: Record<FolderProblem, NotReady> = {
  mainDirty: 'unsaved',
  detached: 'detached',
  notOnTarget: 'notOnTarget'
}

interface FolderAndWorktree {
  current: string | null
  mainDirty: boolean
  uncommitted: readonly string[]
}

// What stops a merge before git is asked to make it: the folder first, then the session's worktree.
export function notReadyFor(facts: FolderAndWorktree, target: string): NotReady | null {
  const problem = folderProblem(facts, target)
  if (problem) return NOT_READY[problem]
  return facts.uncommitted.length > 0 ? 'uncommitted' : null
}

interface Readiness extends FolderAndWorktree {
  inTheWay: readonly string[]
}

// Whether a refusal's cause is gone, so a try now would not be refused the same way. A clash is
// found only by a try, so it never clears on its own.
export function refusalCleared(
  refused: LocalMergeRecord['refused'],
  facts: Readiness,
  target: string
): boolean {
  if (!refused || refused.kind === 'clash') return false
  if (refused.kind === 'untrackedDiffer' && facts.inTheWay.length > 0) return false
  return notReadyFor(facts, target) === null
}

// Null once the refusal's cause is gone; a clash stands until the branch moves on. Files are listed
// as they are now, not as they were at the refusal.
function refusedBar(
  sessionId: string,
  policy: LocalMergePolicy,
  refused: NonNullable<LocalMergeRecord['refused']>,
  facts: LocalMergeFacts
): LocalMergeBar | null {
  const { kind } = refused
  const { target, current, unsaved, uncommitted, inTheWay } = facts
  const waits = policy === 'merge' ? { waits: true as const } : {}
  switch (kind) {
    case 'clash':
      return clashBar(sessionId, policy, facts, refused)
    case 'untrackedDiffer':
      return inTheWay.length > 0
        ? { kind: 'refused', reason: kind, files: [...inTheWay], ...waits }
        : null
    case 'unsaved':
      return unsaved.length > 0
        ? { kind: 'refused', reason: kind, files: [...unsaved], ...waits }
        : null
    case 'uncommitted':
      return uncommitted.length > 0
        ? { kind: 'refused', reason: kind, files: [...uncommitted], ...waits }
        : null
    case 'detached':
      return current === null ? { kind: 'refused', reason: kind, target, ...waits } : null
    case 'notOnTarget':
      return current !== null && current !== target
        ? { kind: 'refused', reason: kind, current, target, ...waits }
        : null
  }
}

// One bar per task, under one session, and only once the automatic fix is over; a clash saved
// without a trail has no fix to wait for, and a fix whose session is gone is over.
function clashBar(
  sessionId: string,
  policy: LocalMergePolicy,
  facts: LocalMergeFacts,
  refused: NonNullable<LocalMergeRecord['refused']>
): LocalMergeBar {
  const trail = refused.clash
  if (facts.clashSession !== sessionId) return NONE
  const over =
    !trail ||
    (trail.fixing ? facts.fixerGone : clashNextFor(policy, trail, facts.fixerGone) === 'show-bar')
  return over ? { kind: 'clash', files: refused.files, orchestrator: facts.orchestrator } : NONE
}

export function anyClashFixing(state: AppState): boolean {
  return state.tasks.some((task) => task.localMerge?.refused?.clash?.fixing)
}

// Once the sessions resumed at launch: after a restart, a fix turn the restart cut off goes on with
// a continue prompt, or its own prompt still waits, and that turn's end is the fix end. After a quit,
// or with no prompt left to run, no fix turn will end, so the author decides on the bar.
export function endClashFixesAtLaunch(state: AppState, closedByQuit: boolean): void {
  for (const task of state.tasks) {
    const clash = task.localMerge?.refused?.clash
    if (!clash?.fixing) continue
    const goesOn =
      !closedByQuit &&
      state.pendingPrompts.some(
        ({ sessionId, status }) => sessionId === clash.sessionId && status !== 'failed'
      )
    if (goesOn) continue
    delete clash.fixing
    clash.stopped = true
  }
}

export function localMergeToHide(state: AppState, sessionId: string): LocalMergeRecord['merge'] {
  const session = state.sessions.find(({ id }) => id === sessionId)
  if (!session) return
  const merge = state.tasks.find(({ id }) => id === session.taskId)?.localMerge?.merge
  return merge?.sessionId === sessionId && !merge.hidden ? merge : undefined
}

export function hideLocalMergeOnTurnStart(state: AppState, sessionId: string): void {
  const merge = localMergeToHide(state, sessionId)
  if (merge) merge.hidden = true
}

export function endedCleanly(turn: TurnEnd): boolean {
  return turn.started && !turn.retrying && turn.stopReason === 'end_turn' && turn.error === null
}

export type TurnEndAction = 'merge' | 'hand-over' | null

// What the project's own choice does once a session's turn ends cleanly: once per branch tip, so
// neither an Undo nor a refusal is followed by the same try, unless on Merge on its own the refusal
// has cleared since; and never while another session of the task still works, as its own turn end
// comes later.
export function turnEndAction(
  policy: LocalMergePolicy,
  facts: Pick<LocalMergeFacts, 'tip' | 'ahead' | 'inFolder' | 'target'> & Readiness,
  othersWorking: boolean,
  record: LocalMergeRecord = {}
): TurnEndAction {
  const cleared = policy === 'merge' && refusalCleared(record.refused, facts, facts.target)
  if (
    record.given ||
    othersWorking ||
    facts.ahead === 0 ||
    facts.inFolder ||
    (facts.tip === record.triedAt && !cleared)
  )
    return null
  if (policy === 'merge') return 'merge'
  return policy === 'orchestrator' ? 'hand-over' : null
}

// Counted from 1 among the orchestrator's started tasks not merged yet, in the order it takes them.
export function queuePlace(state: OrchestratorState, molyTaskId: string): number | null {
  const queue = state.tasks
    .filter((task) => task.molyTaskId !== null && task.step !== 'merged')
    .sort(byGoal(state))
  const at = queue.findIndex((task) => task.molyTaskId === molyTaskId)
  return at === -1 ? null : at + 1
}

// The worktree-relative paths a tool call wrote through a file tool: the diffs it reported and a
// file_path input. Edits made through shell commands carry no path and are not seen.
function editedPaths(
  item: Extract<ChatItem, { kind: 'tool' }>,
  worktree: string,
  platform: Platform
): string[] {
  const paths = item.content.flatMap((entry) => (entry.type === 'diff' ? [entry.path] : []))
  const input = item.input
  if (typeof input === 'object' && input !== null && 'file_path' in input) {
    const { file_path: path } = input
    if (typeof path === 'string') paths.push(path)
  }
  return paths.flatMap(
    (path) => relativeWithin(pathIn(worktree, path, platform), worktree, platform) ?? []
  )
}

// Who is asked to commit each uncommitted file: the session that last edited it in its transcript,
// or fallbackSessionId for a file no session is known to have changed. Best effort: only loaded
// transcripts and file tools count.
export function commitAsks(
  files: string[],
  transcripts: { sessionId: string; items: ChatItem[] }[],
  worktree: string,
  fallbackSessionId: string,
  platform: Platform
): { sessionId: string; files: string[] }[] {
  const key = (path: string): string => pathKey(path, platform)
  const lastEdit = new Map<string, { sessionId: string; at: string }>()
  for (const { sessionId, items } of transcripts)
    for (const item of items) {
      if (item.kind !== 'tool' || item.status === 'failed') continue
      for (const path of editedPaths(item, worktree, platform)) {
        const file = key(path)
        const known = lastEdit.get(file)
        if (!known || known.at <= item.startedAt)
          lastEdit.set(file, { sessionId, at: item.startedAt })
      }
    }
  const asks = Map.groupBy(files, (file) => lastEdit.get(key(file))?.sessionId ?? fallbackSessionId)
  return [...asks].map(([sessionId, owned]) => ({ sessionId, files: owned }))
}
