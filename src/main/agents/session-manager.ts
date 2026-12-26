import { molyScriptTool, scriptDescription } from '../../shared/moly-scripts'
import { sessionWorking, isLiveState, kindLabelOf, stoppedWork } from '../../shared/background'
import {
  workingSessions,
  type ExitMode,
  type PrepareHooks,
  type WorkingSession
} from '../soft-restart'
import { sessionDeletionDate } from '../../shared/sessions'
import { hasGoalControls } from '../../shared/goal'
import type { HiggsfieldMedia } from '../../shared/higgsfield'
import { parseGrokUsage, withTurn } from '../../shared/grok-usage'
import { dayOf } from '../../shared/day'
import { parseSessionTokens, withCost, withTurnRecord } from '../../shared/session-cost'
import { operatorWait, waitStopped, waitStep, type OperatorWaitEvent } from './operator-wait-policy'
import {
  codexResumeAction,
  dropEncryptedReasoning,
  rejectedEncryptedReasoning
} from '../codex/resume-history'
import { historyBaseFor, prepareSharedHistory } from '../accounts/history-share'
import { paths } from '../paths'
import { platform } from '../platform'
import { logCodexResume } from '../codex/resume-log'
import { CreateElicitationRequest, type CreateElicitationResponse } from '@agentclientprotocol/sdk'
import { QuickReplies, replyPrompt, codexMeta, savedQuestion } from './quick-replies'
import type { LiveSessionActivity, PresetResult, UpdatableAgent } from '../../shared/types'
import { compactAction, type CompactPhase } from './compact-policy'
import { hasFrontendWork } from '../../shared/frontend-mode'
import {
  RequestError,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type SessionConfigOption
} from '@agentclientprotocol/sdk'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import { resolveIdentity } from '../../shared/overrides'
import { copySkillFlow } from '../../shared/skill-flows'
import { ChecksFiles } from '../work/checks-files'
import { carriedWork, freedChains } from '../work/chain'
import { turnFlowOff, withBuildingSteps } from '../work/flow-edit'
import { ticketWork } from '../work/work-items'
import {
  defaultLimitId,
  type BackgroundItem,
  accountIdsFor,
  type SpaceSwitchOffer,
  type CompactResult,
  type CompactMode,
  type CompactOutcome,
  type SwitchResult,
  type CreateSessionOptions,
  type CheckerRole,
  type SessionSkillFlow,
  type SkillFlow,
  type BeforeTurnHandler,
  type BeforeDispatchHandler,
  type BeforeStartHandler,
  type WriteOverlap,
  type TurnEndHandler,
  type EnqueueInput,
  type TurnOrigin,
  type TurnEnd,
  RESUME_MODE,
  type AdoptTaskInput,
  type ExistingTaskSource,
  type AgentKind,
  type AppState,
  type ConversationResult,
  type ChatItem,
  type ContinueReason,
  type GoalAction,
  type GoalSnapshot,
  type MolyEvent,
  type NewTaskInput,
  type TicketRef,
  type PendingPrompt,
  type PendingAttention,
  type PermissionPolicy,
  type PermissionRequest,
  type PromptReceipt,
  type PromptImage,
  type Project,
  type Space,
  type Session,
  type SessionIdentityView,
  type SessionPatch,
  type SessionStatus,
  type FolderAccess,
  type Task,
  type WatchedService
} from '../../shared/types'
import {
  DEFAULT_VALUE,
  currentValueOf,
  modelNameOf,
  effortNameOf,
  modeOf,
  offerOf,
  offersChoice,
  selectByCategory
} from '../../shared/config-options'
import { messageOf } from '../../shared/errors'
import { LocalizedError } from '../../shared/localized-error'
import { isolationRefuses, type IsolationTarget } from '../../shared/isolation'
import { modelessAnswer, pathsOf, pickOptionId } from '../../shared/permissions'
import { isInsideWorktree } from '../worktree-fs'
import {
  canFork,
  isLiveSession,
  projectOfSession,
  otherRunningSessions,
  taskSessions,
  previousSessions
} from '../../shared/sessions'
import { sessionErrorsAfter } from '../../shared/session-errors'
import { t, tEnglish, type StringKey } from '../../renderer/src/strings/t'
import type { AgentLogTarget } from './agent-log'
import {
  transcriptDigest,
  handoffToAccount,
  switchTarget,
  spaceSwitchPeers,
  switchContinuation,
  stoppedWorkLine,
  withStoppedWork,
  transferToVendor,
  type SwitchDeps
} from '../accounts/switch-account'
import type { Notifier } from '../notifier'
import { accountKey } from '../accounts/account-guard'
import { KeyedQueue } from '../keyed-queue'
import { signInText } from '../accounts/sign-in'
import { byId } from '../../shared/by-id'
import { forgetComparedTask, held, linkMember } from '../../shared/comparison'
import { noteLeftAccount, overAccountLimit } from '../../shared/comparison-limit'
import { hasCode, unlessCode } from '../errno'
import { adoptableSources } from '../task-sources'
import { MAX_TIMER_MS, withDeadline } from '../deadline'
import {
  ticketBranch,
  previewTaskBaseRef,
  adoptionBaseRef,
  assertProjectFolder,
  assertTaskFolder,
  canonicalRepo,
  createTaskWorktree,
  listBranches,
  listWorktrees,
  validateTaskWorktree
} from '../git'
import type { LimitService } from '../limits/limit-service'
import { backgroundLimitError, classifyTurnError, exhaustedErrorData } from '../limits/live-event'
import { sessionModelFamily } from '../../shared/model-family'
import { sessionAccountId, unfrozenAccountId } from '../identity'
import {
  buildSessionLaunch,
  launchKey,
  nestedSessionAccount,
  prepareSessionLaunch,
  type LaunchDeps,
  type SessionLaunch
} from '../launch'
import type { StateStore } from '../store'
import { rememberAgentProcess, forgetAgentProcess } from './agent-processes'
import {
  saveHandover,
  readHandover,
  writeHandover,
  saveDigest,
  readDigest,
  removeHandovers
} from './handover'
import { handOn } from './hand-on'
import { dropFailedTurn, takeFailedTurn } from './failed-turn'
import { HistoryLoadError, isHistoryError, isUnstoredCodexSession } from './history-load'
import { AcpSession, requestErrorReason, type AcpMeta } from './acp-session'
import { claudeSessionMeta } from './claude-session-meta'
import {
  MODE_FOR_POLICY,
  narrowPlanExit,
  fallbackOf,
  CLAUDE_PLAN_MODE,
  confirmPolicy,
  isAutoFallbackLine
} from './adapters'
import { resolveShellEnv } from './shell-path'
import { defaultSessionName, forkName, manualName } from '../session-names'
import {
  cleanTitle,
  fallbackTitle,
  namesSession,
  runModelCommand,
  modelArgs,
  modelEnv,
  titleModel,
  titlePrompt,
  type ModelRunner
} from './session-title'
import { editChips, shiftChips, withoutImageChips } from '../../shared/image-chips'
import { Transcript, promptHash } from './transcript'
import { forkPoint, type ForkMeta } from './fork-point'
import type { FolderRefusal } from '../folder-access/refusal-notice'
import { SavedChats } from './saved-chats'
import type { ConversationIndex } from '../conversations/conversation-index'
import { sessionsInSpace } from '../space-sessions'
import { openChat } from './resident-chats'
import { readSlashCommandImages } from './slash-images'
import {
  asRecord,
  isAirUpdate,
  isContextCompaction,
  type AirEnvelope,
  type UpdateEnvelope
} from './air'
import { isGoalCommand } from '../../shared/prompt-queue'
import {
  composeTurn,
  movePrompt,
  promoteToNext,
  queuedPrompt,
  promptDisplay,
  type PromptPiece
} from './queue-edit'
import { BackgroundActivity } from './background-activity'
import { readFileTail } from './task-output'
import { memoryVerdict, MEMORY_RECHECK_MS, type GateVerdict } from './start-gate'
import { goalPrompt, goalSnapshotOf } from './goal'
import { retryNoticeOf } from './retry-notice'
import { leadToRefused } from './refused-files'
import {
  type PromptImageStash,
  promptBlocks,
  joinPromptParts,
  requestFits,
  linkedImage
} from './prompt-images'
import { TaskWrites } from './task-writes'
import { afterUpdate, type UpdateRestartFacts } from './update-restart'
import { failedTurnAction, holdsForSignIn, mayContinue, shouldRetry } from './recovery-policy'
import { RecoveryTracker } from './recovery'
import { RepeatMemory } from '../comms/repeat-memory'
import { isOperatorQuestion, operatorQuestionText } from './operator-question'
import { StartTrace } from './start-trace'

export interface CreateTaskInput extends NewTaskInput {
  ticket?: TicketRef
  // Bases the worktree on the project folder's branch without fetching, and records its builder.
  orchestrated?: boolean
  // Bases the worktree the same way and marks the task as its orchestrator's home.
  orchestratorHome?: boolean
  // A ref the worktree starts from instead; the task still goes into the folder's branch.
  startAt?: string
  // The comparison the task is one agent's part of, from its first save on.
  comparisonId?: string
}

export const SMART_COMPACT_MIN_CHARS = 200

export const CONTINUE_PROMPT = tEnglish('prompts.continue')

// How long a cancelled turn may keep running before its agent process is stopped.
export const CANCEL_GRACE_MS = 5000
export const TURN_GRACE_MS = 30_000
const START_TIMEOUT_MS = 2 * 60_000
const RECEIPT_KINDS = new Set<string>([
  'agent_message_chunk',
  'agent_thought_chunk',
  'tool_call',
  'tool_call_update',
  'subagent_spawned',
  'async_task_spawned'
])

export interface SessionManagerDeps {
  agentLogs: {
    target(state: AppState, session: Session): Promise<AgentLogTarget | null>
    remove(target: AgentLogTarget, o: { signal: AbortSignal; deleted: () => void }): Promise<void>
  }
  isOnline: () => boolean
  memoryUsedPct: () => Promise<number | null>
  limits?: Pick<LimitService, 'observeLiveEvent' | 'setRunning' | 'onExhausted'>
  skillFlows?: () => Promise<SkillFlow[]>
  placeInSpace?: (spaceId: string, names: string[]) => Promise<PresetResult>
  images: PromptImageStash
  store: StateStore
  conversations?: ConversationIndex
  notifier: Pick<Notifier, 'notify'>
  handoffsDir: string
  pathValue: () => Promise<string>
  /** Puts back the guard launchers another Moly rewrote; true when it rewrote any. */
  restoreLaunchers?: () => Promise<boolean>
  worktreeRoot: string
  emit: (event: MolyEvent) => void
  gitEnv: (projectId: string) => Promise<NodeJS.ProcessEnv>
  // baseEnv defaults to the login shell's env.
  launchDeps?: Partial<LaunchDeps>
  nodeRunner: string
  runTitle?: ModelRunner
  runModel?: ModelRunner
  startLog?: (line: string) => void
}

type Warning = Pick<PromptReceipt, 'warning'>

type SessionBrief = Pick<
  Session,
  'id' | 'agent' | 'accountId' | 'acpSessionId' | 'operatorWait' | 'goal' | 'context'
>

// The stored entries one turn carries, on their way to the agent or running there. Handlers
// compare by identity, so the end of a turn that quit or cancel has already ended changes nothing.
interface Turn {
  interruption?: boolean
  continuationBlocked?: boolean
  pendingIds: string[]
  origins: TurnOrigin[]
  composed: boolean
  sent: boolean
  policy: PermissionPolicy | null
  // The state file catching up with the dispatched marks; Stop waits for it, then the turn is sent.
  saving?: Promise<void>
  // The agent has shown it got the prompt: the root produced output, asked for permission or
  // spawned a helper or task. Helpers and tasks can outlive the turn that spawned them, so their
  // own updates and requests never count; one this prompt spawned has already counted by its spawn.
  received: boolean
}

function interruptedTurn(): Turn {
  return {
    pendingIds: [],
    origins: [],
    composed: false,
    sent: true,
    received: true,
    policy: null,
    interruption: true
  }
}

// Without recorded work the app did not restart on purpose, so the prompt names no reason.
function launchContinuePrompt(
  sessionId: string,
  quit: boolean,
  work: string[] | undefined
): PendingPrompt {
  if (quit) {
    const text = `${tEnglish('prompts.quitNotice')}\n${withStoppedWork(work ?? [], CONTINUE_PROMPT, 'prompts.quitStoppedWork')}`
    return pendingPrompt(sessionId, text, 'continue', 'quit')
  }
  if (!work) return pendingPrompt(sessionId, CONTINUE_PROMPT, 'continue')
  const text = `${tEnglish('prompts.restartNotice')}\n${withStoppedWork(work, CONTINUE_PROMPT, 'prompts.restartStoppedWork')}`
  return pendingPrompt(sessionId, text, 'continue', 'restart')
}

function requeue(state: AppState, promptIds: readonly string[]): void {
  for (const prompt of state.pendingPrompts)
    if (promptIds.includes(prompt.id)) prompt.status = 'queued'
}

function dropContinuePrompts(state: AppState, sessionId: string): void {
  state.pendingPrompts = state.pendingPrompts.filter(
    (prompt) => prompt.sessionId !== sessionId || prompt.origin !== 'continue'
  )
}

function dropHandoverPrompts(state: AppState, sessionId: string): void {
  state.pendingPrompts = state.pendingPrompts.filter(
    (prompt) =>
      prompt.sessionId !== sessionId || prompt.origin !== 'handover' || prompt.status !== 'queued'
  )
}

// What a process was launched with. Its accounts count as in use only while it lives.
interface Launched {
  frontendRules: boolean
  taskRules: string
  env: NodeJS.ProcessEnv
  key: string // launchKey when the process was launched
  identity: SessionIdentityView
  githubAccountId: string | null
  nestedAccountId: string | null
}

// An adapter start in progress: it reserves its accounts from its first step, and acp is its
// process once spawned, so Quit can dispose it.
interface Start {
  acp: AcpSession | null
  launched: Launched | null
  accounts: (string | null)[]
  trace: StartTrace
}

interface IdleWaiter {
  run: () => Promise<void>
  reject: (reason: unknown) => void
}

interface RestartOptions {
  historyOnly?: boolean
  requireSharedHistory?: boolean
}

interface Runtime {
  waitPreviousReply?: string
  waitActions: Promise<void>
  waitSignalPending: boolean
  waitReply: { id: string | null; text: string } | null
  idleWaiters: IdleWaiter[]
  idleWaiterRunning: boolean
  acp: AcpSession | null
  starting: Start | null
  // This session's last disposal until it settles; a start waits for it.
  stopping: Promise<void> | null
  // The launch of the last process that started; the header keeps showing it after that stops.
  launched: Launched | null
  appliedMode: string | null
  confirmedPolicy: PermissionPolicy | null
  publishedRunningPolicy: PermissionPolicy | null
  fallbackNoticed: boolean
  configOptions: SessionConfigOption[]
  transcript: Transcript
  // A forked chat's first start forks the source's agent session here instead of starting anew.
  fork?: { from: string; meta: ForkMeta }
  // While turn-end handlers run: the ids of the entries that turn carried ([] for none); null
  // otherwise. No dispatch while set.
  ending: string[] | null
  // Serializes start, dispatch, turn end, reap and restart; a prompt's turn runs outside it.
  chain: Promise<unknown>
  turn: Turn | null
  // Cancelling a running turn holds queued work until the operator sends a prompt.
  held: boolean
  stoppedByOperator: boolean
  reaper: NodeJS.Timeout | null
  // Its turn is being cut for a CLI update and carries on after it.
  resumesAfterUpdate: boolean
  // Set while an update stops this session: told when a start its steps wait on is held by the update.
  onStartHeld?: () => void
  // While this session starts to take over from another, that one's step waits on the start.
  takesOverFrom?: string
  // A process whose CLI was updated on disk: the reaper releases it as soon as it is reapable.
  outdated: AcpSession | null
  backgroundLimitWork?: BackgroundItem[]
  backgroundLimitPending?: boolean
  activity: BackgroundActivity
  steering: Set<string>
  questions: Set<string>
  // Compaction tool calls the agent started with no turn of Moly's or its own running.
  agentCompactions: Set<string>
  // Bumped whenever pending permission requests are dropped; a request still being checked then is
  // cancelled instead of answered or shown.
  permissionEpoch: number
}

interface PendingPermission {
  request: PermissionRequest
  resolve: (response: RequestPermissionResponse) => void
}

export interface TaskLock {
  stopAdapters(): Promise<void>
  removeSessions(): Promise<void>
  forget(): Promise<void>
  unlock(): void
}

function modeLabels(agent: AgentKind, policy: PermissionPolicy): { agent: string; mode: string } {
  return { agent: t(`vendor.${agent}`), mode: t(`permissionModes.${policy}.name`) }
}

export class SessionManager {
  private readonly spaceSwitchOffers = new Map<string, SpaceSwitchOffer>()
  private readonly codexChecks = new Map<string, boolean>()

  private readonly quickReplies = new QuickReplies(
    (sessionId, value) => {
      if (this.quitting) return
      this.deps.store.update((draft) => {
        const session = sessionIn(draft, sessionId)
        const saved = savedQuestion(value)
        if (saved) session.pendingQuestion = saved
        else delete session.pendingQuestion
      })
      void this.deps.store
        .flush()
        .catch((error: unknown) => this.reportFailure(sessionId, error))
        .then(() => {
          const current = this.quickReplies.snapshot()[sessionId]
          if ((current ?? null) === value)
            this.deps.emit({ type: 'quick-replies', sessionId, value })
        })
      if (value?.kind === 'native' && !value.secret && !value.restored)
        this.questionChanged(sessionId, {
          asked: {
            id: value.id,
            text: value.question,
            options: value.replies.map(({ text }) => text),
            suggested: value.replies.find(({ recommended }) => recommended)?.text ?? null
          }
        })
    },
    (sessionId, id, answer) => this.questionChanged(sessionId, { answered: { id, answer } })
  )
  private readonly questionHandlers = new Set<QuestionHandler>()
  private readonly failedAdapters = new Map<
    string,
    { acp: AcpSession; launched: Launched | null }
  >()
  private readonly removalStopErrors = new Map<string, unknown>()
  private readonly handoffs = new Set<string>()
  private readonly removals = new Set<string>()
  private readonly removalPromises = new Set<Promise<void>>()
  private readonly removedHandlers = new Set<(ids: ReadonlySet<string>) => void>()
  private readonly taskRemovedHandlers = new Set<(taskId: string) => void>()
  private readonly activeSteps = new Set<string>()
  private readonly stagingPrompts = new Map<string, Promise<void>>()
  private readonly creatingSessions = new Set<string>()
  // A session whose title is being asked for, to the sessions that take the title when it comes.
  private readonly titling = new Map<string, Set<string>>()
  private readonly liveActivities = new Map<string, LiveSessionActivity>()
  private readonly runtimes = new Map<string, Runtime>()
  private readonly permissions = new Map<string, PendingPermission>()
  private sessionErrors: Record<string, string> = {}
  // Hold through state persistence so creation and adoption see each other's ownership.
  private readonly worktreeGuard = new KeyedQueue()
  private readonly accountGuard = new KeyedQueue()
  private readonly spacePolicyGuard = new KeyedQueue()
  private readonly stopping = new Map<Promise<void>, Launched | null>()
  private readonly lockedTasks = new Map<string, StringKey>()
  // Pending CLI update per agent; its starts wait on it.
  private readonly startHolds = new Map<AgentKind, Promise<void>>()
  private restarting = false
  // Agents whose sessions are stopped for a CLI update; none of their prompts goes out meanwhile.
  private readonly updating = new Set<AgentKind>()
  // Title and quick-reply requests in flight; each runs the agent's CLI in a process of its own.
  private readonly modelRuns = new Map<Promise<unknown>, AgentKind>()
  private restartProgress: (() => void) | null = null

  private get quitting(): boolean {
    return this.quitSignal.aborted
  }
  private readonly quitController = new AbortController()
  readonly quitSignal = this.quitController.signal
  private readonly beforeTurnHandlers = new Set<BeforeTurnHandler>()
  private readonly beforeStartHandlers = new Set<BeforeStartHandler>()
  private readonly compactWaiters = new Map<string, (result: CompactResult) => void>()
  private readonly savingPrompts = new Set<string>()
  private readonly promptEdits = new Map<string, string>()
  private readonly compactions = new Set<string>()
  private readonly archiving = new Set<string>()
  private readonly turnEndHandlers = new Set<TurnEndHandler>()
  private readonly toolCallHandlers = new Set<ToolCallHandler>()
  private readonly beforeDispatchHandlers = new Set<BeforeDispatchHandler>()
  private readonly overlapHandlers = new Set<(overlap: WriteOverlap) => void>()
  private readonly writes = new TaskWrites()
  // Sessions waiting for the task's write ownership, with the notice that says so.
  private readonly writeWaits = new Map<string, string>()

  private readonly admissionGuard = new KeyedQueue()
  private readonly startQueue = new Set<string>()
  private readonly refusalShown = new Map<string, string>()
  private readonly failedTurnRetries = new RepeatMemory()
  private readonly recovery = new RecoveryTracker({
    drain: (id) => this.drain(id),
    emit: (event) => this.deps.emit(event)
  })

  private confirmConnection(sessionId: string): void {
    if (this.recovery.confirmed(sessionId)) this.notice(sessionId, t('chat.connectionRestored'))
  }

  setRecoveryAvailability(online: boolean, awake: boolean): void {
    const change = this.recovery.setAvailability(online, awake)
    if (change === null) return
    const suspended = change === 'suspended'
    if (this.quitting) return
    if (suspended) {
      for (const [id, runtime] of this.runtimes) {
        if (this.continuationBlocked(id)) continue
        if (!runtime.turn?.sent && !runtime.activity.interruptible) continue
        if (!this.recovery.has(id)) this.recovery.begin(id, 'sleep', false)
        void this.transition(id, async () => {
          if (
            this.continuationBlocked(id) ||
            (!runtime.turn?.sent && !runtime.activity.interruptible)
          ) {
            this.recovery.clear(id)
            return
          }
          const turn = runtime.turn ?? interruptedTurn()
          try {
            await this.stopAdapter(id)
          } finally {
            await this.endTurn(id, 'error', { turn, error: new Error(t('errors.workInterrupted')) })
          }
        }).catch((error: unknown) => {
          this.recovery.clear(id)
          this.reportFailure(id, error)
        })
      }
    } else if (online && awake) {
      const ids = new Set(this.recovery.keys())
      for (const prompt of this.deps.store.get().pendingPrompts) {
        if (
          prompt.status === 'queued' &&
          (prompt.origin === 'continue' || prompt.origin === 'handover')
        )
          ids.add(prompt.sessionId)
      }
      void this.recovery.drainRecoveryWave([...ids])
    }
  }

  private continuationBlocked(sessionId: string): boolean {
    return (
      this.session(sessionId).continuationBlocked === true ||
      this.runtime(sessionId).turn?.continuationBlocked === true
    )
  }

  private retryInterrupted(sessionId: string, connection: boolean): boolean {
    if (!mayContinue(this.session(sessionId), this.quitting || this.runtime(sessionId).held))
      return false
    return this.recovery.retryInterrupted(
      sessionId,
      (retry, waiting) => {
        this.deps.store.update((draft) => {
          const saved = draft.pendingPrompts.some(
            (prompt) => prompt.sessionId === sessionId && prompt.origin === 'handover'
          )
          this.resetPromptQueue(
            draft,
            sessionId,
            retry && !saved ? [pendingPrompt(sessionId, CONTINUE_PROMPT, 'continue')] : [],
            { placement: 'front' }
          )
          sessionIn(draft, sessionId).waitingForConnection = waiting
          if (!retry) sessionIn(draft, sessionId).recoveryExhausted = true
        })
      },
      connection
    )
  }

  private memoryTimer: NodeJS.Timeout | null = null
  private rechecking = false
  private recheckAgain = false
  private passMemory: Promise<number | null> | null = null

  private readonly transcripts: SavedChats
  readonly checks: ChecksFiles
  private readonly loadedChats = new Set<string>()
  private readonly loadingChats = new Map<string, Promise<void>>()
  private chatOrder: string[] = []

  private readonly offLimitReading: (() => void) | undefined

  constructor(private readonly deps: SessionManagerDeps) {
    this.transcripts = new SavedChats(deps.store.transcriptDirectory, deps.conversations)
    this.checks = new ChecksFiles(deps.store.checksDirectory)
    this.offLimitReading = deps.limits?.onExhausted((id, family) => {
      for (const session of deps.store.get().sessions) {
        const runtime = this.runtimes.get(session.id)
        // A session whose model is unknown may be on the used-up one, so it stops too.
        const sessionFamily = family && sessionModelFamily(session)
        if (
          runtime &&
          runtime.ending === null &&
          runtime.activity.items().length &&
          this.limitId(session) === id &&
          (!sessionFamily || sessionFamily === family)
        )
          this.backgroundLimit(session.id)
      }
    })
    for (const session of deps.store.get().sessions)
      if (session.pendingQuestion) this.quickReplies.restore(session.id, session.pendingQuestion)
  }

  // A recheck pass admits every queued session against one sample.
  private memoryUsedPct(): Promise<number | null> {
    if (!this.rechecking) return this.deps.memoryUsedPct()
    this.passMemory ??= this.deps.memoryUsedPct()
    return this.passMemory
  }

  private async admit(sessionId: string, turn: Turn): Promise<boolean> {
    return this.admissionGuard.run('starts', async () => {
      this.assertNotQuitting()
      const verdict: GateVerdict = this.runtime(sessionId).acp
        ? { ok: true }
        : memoryVerdict(await this.memoryUsedPct())
      this.assertNotQuitting()
      if (this.runtime(sessionId).turn !== turn) return false
      if (!verdict.ok) {
        this.queueStart(sessionId, verdict.reason)
        return false
      }
      this.startQueue.delete(sessionId)
      this.clearStartNotice(sessionId)
      this.setStatus(sessionId, 'running')
      return true
    })
  }

  private queueStart(sessionId: string, reason: string): void {
    if (!this.startQueue.has(sessionId) && !this.refusalShown.has(sessionId))
      this.refusalShown.set(
        sessionId,
        this.runtime(sessionId).transcript.notice(t('startGate.queued', { reason }))
      )
    this.startQueue.add(sessionId)
    this.setStatus(sessionId, 'queued')
    this.armMemoryRecheck()
  }

  private clearStartNotice(sessionId: string): void {
    const id = this.refusalShown.get(sessionId)
    if (id) this.runtime(sessionId).transcript.removeNotice(id)
    this.refusalShown.delete(sessionId)
  }

  private releaseStart(sessionId: string): void {
    this.clearStartNotice(sessionId)
    this.startQueue.delete(sessionId)
    this.setStatus(sessionId, 'idle')
    if (this.runtime(sessionId).acp) this.armReaper(sessionId)
  }

  private armMemoryRecheck(): void {
    if (this.memoryTimer || this.quitting || this.startQueue.size === 0) return
    this.memoryTimer = setTimeout(() => {
      this.memoryTimer = null
      void this.recheckStarts()
    }, MEMORY_RECHECK_MS)
    this.memoryTimer.unref()
  }

  private async recheckStarts(): Promise<void> {
    if (this.quitting) return
    if (this.rechecking) {
      this.recheckAgain = true
      return
    }
    this.rechecking = true
    try {
      do {
        this.recheckAgain = false
        this.passMemory = null
        for (const id of [...this.startQueue]) {
          if (this.quitting) break
          if (!this.startQueue.has(id)) continue
          try {
            if (this.nextQueued(id)) await this.drain(id)
            else this.releaseStart(id)
          } catch (error) {
            this.startQueue.delete(id)
            this.reportFailure(id, error)
          }
        }
      } while (this.recheckAgain && !this.quitting)
    } finally {
      this.rechecking = false
      this.passMemory = null
      this.armMemoryRecheck()
    }
  }

  async createTask(
    input: CreateTaskInput,
    requested: CreateSessionOptions = {}
  ): Promise<{ task: Task; session: Session }> {
    const { project, space } = this.taskProject(input.projectId)
    const options = await this.withSkillFlow(
      space.id,
      this.unfrozenOptions(space, project, input.agent, requested)
    )
    assertProjectFolder(project.repoPath)
    const env = await this.deps.gitEnv(project.id)
    const repository = await canonicalRepo(project.repoPath, env)
    const created = await this.worktreeGuard.run(repository, async () => {
      const worktree = await createTaskWorktree({
        repoPath: project.repoPath,
        root: this.deps.worktreeRoot,
        spaceSlug: space.slug,
        projectSlug: project.slug,
        title: input.title,
        branch:
          input.ticket && ticketBranch(input.ticket, await listBranches(project.repoPath, env)),
        localBase: input.orchestrated || input.orchestratorHome,
        startAt: input.startAt,
        env
      })
      return this.saveTask(input, worktree, false, options)
    })
    return this.startTask(created, options)
  }

  private async withSkillFlow<T extends CreateSessionOptions>(
    spaceId: string,
    options: T
  ): Promise<T & Pick<NewSessionOptions, 'skillFlow'>> {
    if (options.skillFlowId == null || !this.deps.skillFlows) return options
    const skillFlow = copySkillFlow(await this.deps.skillFlows(), options.skillFlowId)
    if (!skillFlow) return options
    await this.placeFlowSkills(spaceId, skillFlow.skills)
    return {
      ...options,
      skillFlow: options.freshChecks ? { ...skillFlow, fresh: options.freshChecks } : skillFlow
    }
  }

  // The flow's checks run its skills in the session's space, so they are turned on there first; a
  // failed copy is logged and does not stop the session.
  private async placeFlowSkills(spaceId: string, names: string[]): Promise<void> {
    if (!this.deps.placeInSpace || !names.length) return
    try {
      const { failed } = await this.deps.placeInSpace(spaceId, names)
      for (const { path, message } of failed)
        console.error(`Turning on a skill flow skill failed: ${path}: ${message}`)
    } catch (error) {
      console.error('Turning on the skill flow skills failed', error)
    }
  }

  private unfrozenOptions<T extends { accountId?: string | null }>(
    space: Space,
    project: Project,
    agent: AgentKind,
    options: T
  ): T {
    const accountId = unfrozenAccountId(
      this.deps.store.get(),
      space.id,
      resolveIdentity(space, project),
      agent,
      options.accountId
    )
    return accountId === undefined ? options : { ...options, accountId }
  }

  private taskProject(projectId: string): { project: Project; space: Space } {
    return this.deps.store.read((state) => {
      const project = byId(state.projects, projectId, 'project')
      return { project, space: byId(state.spaces, project.spaceId, 'space') }
    })
  }

  async getTaskBase(projectId: string): Promise<string> {
    const { project } = this.taskProject(projectId)
    assertProjectFolder(project.repoPath)
    return previewTaskBaseRef(project.repoPath, await this.deps.gitEnv(projectId))
  }

  async listTaskSources(projectId: string): Promise<ExistingTaskSource[]> {
    const { project } = this.taskProject(projectId)
    assertProjectFolder(project.repoPath)
    const env = await this.deps.gitEnv(projectId)
    return this.taskSources(projectId, project.repoPath, env)
  }

  private async taskSources(
    projectId: string,
    repoPath: string,
    env: NodeJS.ProcessEnv
  ): Promise<ExistingTaskSource[]> {
    const trees = await listWorktrees(repoPath, env)
    const branches = await listBranches(repoPath, env)
    const state = this.deps.store.get()
    const ownedPaths = await Promise.all(
      [
        ...state.tasks.map((task) => task.worktreePath),
        ...state.projects.map((project) => project.repoPath)
      ].map(async (path) => (await unlessCode('ENOENT', null, realpath(path))) ?? path)
    )
    return adoptableSources({
      trees: await Promise.all(
        trees.map(async (tree) => ({
          ...tree,
          worktreePath: await unlessCode('ENOENT', null, realpath(tree.worktreePath))
        }))
      ),
      branches,
      ownedPaths,
      projectBranches: state.tasks
        .filter((task) => task.projectId === projectId)
        .map((task) => task.branch)
    })
  }

  async adoptTask(
    input: AdoptTaskInput,
    requested: CreateSessionOptions = {}
  ): Promise<{ task: Task; session: Session }> {
    const { project, space } = this.taskProject(input.projectId)
    const options = await this.withSkillFlow(
      space.id,
      this.unfrozenOptions(space, project, input.agent, requested)
    )
    assertProjectFolder(project.repoPath)
    const env = await this.deps.gitEnv(project.id)
    const repository = await canonicalRepo(project.repoPath, env)
    const created = await this.worktreeGuard.run(repository, async () => {
      const sources = await this.taskSources(project.id, project.repoPath, env)
      if (!sources.some((source) => isDeepStrictEqual(source, input.source))) {
        throw new Error(t('errors.taskSourceUnavailable'))
      }
      const { source } = input
      if (source.kind === 'branch') {
        const worktree = await createTaskWorktree({
          repoPath: project.repoPath,
          root: this.deps.worktreeRoot,
          spaceSlug: space.slug,
          projectSlug: project.slug,
          title: input.title,
          existingBranch: source.branch,
          env
        })
        return this.saveTask(input, worktree, true, options)
      }
      await validateTaskWorktree(project.repoPath, source.worktreePath, source.branch, env)
      const baseRef = await adoptionBaseRef(project.repoPath, source.branch, env)
      return this.saveTask(
        input,
        { branch: source.branch, worktreePath: source.worktreePath, baseRef, baseCommit: baseRef },
        true,
        options
      )
    })
    return this.startTask(created, options)
  }

  private saveTask(
    input: CreateTaskInput,
    { notice, ...worktree }: Awaited<ReturnType<typeof createTaskWorktree>>,
    adopted: boolean,
    options: NewSessionOptions = {}
  ): { task: Task; session: Session; notice?: string } {
    const task: Task = {
      ticket: input.ticket ?? null,
      id: randomUUID(),
      projectId: input.projectId,
      title: input.title.trim() || worktree.branch,
      ...worktree,
      adopted,
      createdAt: new Date().toISOString()
    }
    try {
      assertTaskFolder(task.worktreePath)
      const session = buildSession(
        this.deps.store.get(),
        task,
        input.agent,
        options,
        randomUUID(),
        task.createdAt
      )
      this.deps.store.update((draft) => {
        if (!input.title.trim()) task.autoTitleSessionId = session.id
        if (input.orchestrated) task.builderSessionId = session.id
        if (input.orchestratorHome) task.orchestratorHome = true
        draft.tasks.push(task)
        draft.sessions.push(session)
        if (input.comparisonId)
          linkMember(draft, input.comparisonId, input.agent, {
            taskId: task.id,
            sessionId: session.id,
            branch: task.branch
          })
      })
      return { task, session, notice }
    } catch (error) {
      throw new Error(
        t('errors.taskSaveFailed', {
          path: task.worktreePath,
          message: messageOf(error)
        }),
        { cause: error }
      )
    }
  }

  private async startTask(
    { task, session, notice }: { task: Task; session: Session; notice?: string },
    { startInBackground }: CreateSessionOptions
  ): Promise<{ task: Task; session: Session }> {
    if (startInBackground) this.startInBackground(session.id)
    // The task exists now, so a failed start belongs to its session, which shows the error.
    else await this.openLive(session.id).catch(() => undefined)
    if (notice) this.runtime(session.id).transcript.notice(notice)
    return { task, session: this.session(session.id) }
  }

  async removeTask(taskId: string): Promise<void> {
    if (!this.task(taskId).adopted) throw new Error(t('errors.taskNotAdopted'))
    const lock = this.lockTask(taskId, 'errors.taskForgetting')
    try {
      await lock.stopAdapters()
      await lock.forget()
    } finally {
      lock.unlock()
    }
  }

  // Deleting a task removes its sessions, which finishes a removal cut short and stops an agent
  // still starting, so neither refuses the deletion.
  lockTask(taskId: string, reason: StringKey, o: { removesSessions?: boolean } = {}): TaskLock {
    this.assertTaskAvailable(taskId)
    const sessions = taskSessions(this.deps.store.get().sessions, taskId)
    if (sessions.some(({ id }) => this.removals.has(id)))
      throw new Error(t('errors.remove.taskBusy'))
    if (!o.removesSessions && sessions.some(({ removing }) => removing))
      throw new Error(t('errors.remove.taskUnfinished'))
    if (this.taskWorking(taskId) || (!o.removesSessions && this.taskStarting(taskId)))
      throw new Error(t('errors.taskRemovalBusy'))
    if (this.writes.holders(taskId).length > 0) throw new Error(t('writes.editing'))
    this.lockedTasks.set(taskId, reason)
    return {
      stopAdapters: () => this.stopTaskAdapters(taskId),
      removeSessions: () => this.removeTaskSessions(taskId),
      forget: () => this.forgetTask(taskId),
      unlock: () => {
        this.lockedTasks.delete(taskId)
      }
    }
  }

  taskBusy(taskId: string): boolean {
    return this.taskStarting(taskId) || this.taskWorking(taskId)
  }

  // Turn-end handlers run while their session still reads running. A turn still running is not waited for.
  async endedTurnsClosed(taskId: string): Promise<void> {
    await Promise.all(
      taskSessions(this.deps.store.get().sessions, taskId).map(({ id }) => {
        const runtime = this.runtimes.get(id)
        return runtime?.ending ? runtime.chain : undefined
      })
    )
  }

  private taskStarting(taskId: string): boolean {
    return taskSessions(this.deps.store.get().sessions, taskId).some(
      ({ id }) => this.runtimes.get(id)?.starting
    )
  }

  private taskWorking(taskId: string): boolean {
    const state = this.deps.store.get()
    const sessions = taskSessions(state.sessions, taskId)
    const ids = new Set(sessions.map((session) => session.id))
    return (
      sessions.some(
        (session) =>
          session.status === 'running' ||
          this.runtimes.get(session.id)?.turn ||
          this.rootTurnActive(session.id)
      ) ||
      state.pendingPrompts.some(
        (prompt) => ids.has(prompt.sessionId) && prompt.startsTurn && prompt.status !== 'failed'
      )
    )
  }

  private async removeTaskSessions(taskId: string): Promise<void> {
    this.assertNotQuitting()
    const ids = new Set(taskSessions(this.deps.store.get().sessions, taskId).map(({ id }) => id))
    if (ids.size > 0) await this.trackRemoval(ids)
  }

  private async stopTaskAdapters(taskId: string): Promise<void> {
    const sessions = taskSessions(this.deps.store.get().sessions, taskId)
    for (const session of sessions) {
      const runtime = this.runtimes.get(session.id)
      if (runtime) clearReaper(runtime)
    }
    for (const session of sessions) {
      const runtime = this.runtimes.get(session.id)
      if (!runtime) continue
      await runtime.chain
      await this.stopAdapter(session.id)
    }
  }

  private async forgetTask(taskId: string): Promise<void> {
    const ids = new Set(
      taskSessions(this.deps.store.get().sessions, taskId).map((session) => session.id)
    )
    await removeHandovers(this.deps.handoffsDir, ids)
    this.forgetSessions(ids)
    this.deps.store.update((draft) => {
      forgetComparedTask(draft, taskId)
      draft.tasks = draft.tasks.filter((task) => task.id !== taskId)
      draft.settings.expandedPreviousSessions = draft.settings.expandedPreviousSessions.filter(
        (id) => id !== taskId
      )
    })
    for (const listener of this.taskRemovedHandlers) {
      try {
        listener(taskId)
      } catch (error) {
        console.error('Cleaning up a removed task failed', error)
      }
    }
  }

  onTaskRemoved(listener: (taskId: string) => void): () => void {
    this.taskRemovedHandlers.add(listener)
    return () => {
      this.taskRemovedHandlers.delete(listener)
    }
  }

  onRemoved(listener: (ids: ReadonlySet<string>) => void): () => void {
    this.removedHandlers.add(listener)
    return () => {
      this.removedHandlers.delete(listener)
    }
  }

  async duringHandoff<T>(sessionId: string, fn: () => Promise<T>): Promise<T> {
    this.assertSessionAvailable(sessionId)
    this.handoffs.add(sessionId)
    try {
      return await fn()
    } finally {
      this.handoffs.delete(sessionId)
    }
  }

  async archiveSession(sessionId: string): Promise<void> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    if (this.session(sessionId).supersededBy) throw new Error(t('compact.readOnly'))
    this.assertArchiveIdle(sessionId)
    this.archiving.add(sessionId)
    try {
      await this.transition(sessionId, async () => {
        this.assertArchiveIdle(sessionId, true)
        if (this.session(sessionId).archivedAt) return
        await this.releaseAgent(sessionId)
        this.deps.store.update((draft) => {
          this.resetPromptQueue(draft, sessionId, [], { resume: false })
          dropFailedTurn(draft, sessionId)
          sessionIn(draft, sessionId).archivedAt = new Date().toISOString()
          sessionIn(draft, sessionId).deleteAfter = sessionDeletionDate()
        })
        if (this.startQueue.has(sessionId)) this.releaseStart(sessionId)
        this.endHold(sessionId)
      })
    } finally {
      this.archiving.delete(sessionId)
    }
  }

  async restoreSession(sessionId: string): Promise<void> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    await this.transition(sessionId, () => {
      this.assertSessionAvailable(sessionId)
      this.deps.store.update((draft) => {
        sessionIn(draft, sessionId).supersededBy = null
        sessionIn(draft, sessionId).deleteAfter = null
        sessionIn(draft, sessionId).archivedAt = null
      })
    })
  }

  async clearPreviousSessions(taskId: string): Promise<void> {
    this.assertTaskAvailable(taskId)
    await this.deletePreviousSessions((session) => session.taskId === taskId)
  }

  async expirePreviousSessions(now = Date.now()): Promise<void> {
    const state = this.deps.store.get()
    await this.deletePreviousSessions(
      (session) =>
        session.deleteAfter !== null &&
        Date.parse(session.deleteAfter) <= now &&
        !held(state, session.taskId)
    )
  }

  private async deletePreviousSessions(matches: (session: Session) => boolean): Promise<void> {
    this.assertNotQuitting()
    const ids = new Set<string>()
    for (const session of this.deps.store.get().sessions) {
      const runtime = this.runtimes.get(session.id)
      if (
        !(session.archivedAt || session.supersededBy) ||
        !matches(session) ||
        this.lockedTasks.has(session.taskId) ||
        this.busy(session.id) ||
        this.activeSteps.has(session.id) ||
        runtime?.starting ||
        runtime?.idleWaiters.length ||
        runtime?.activity.live ||
        this.removals.has(session.id)
      )
        continue
      ids.add(session.id)
    }
    if (ids.size) await this.trackRemoval(ids)
  }

  private archived(id: string): boolean {
    return this.archiving.has(id) || this.session(id).archivedAt !== null
  }

  private assertNotArchived(id: string): void {
    if (this.archived(id)) throw new Error(t('errors.archive.restoreFirst'))
  }

  private busy(id: string): boolean {
    const runtime = this.runtimes.get(id)
    return Boolean(
      this.session(id).status === 'running' ||
      runtime?.turn ||
      runtime?.ending ||
      runtime?.steering.size ||
      runtime?.idleWaiterRunning ||
      this.compactions.has(id) ||
      this.handoffs.has(id) ||
      this.rootTurnActive(id)
    )
  }

  private assertArchiveIdle(id: string, inTransition = false): void {
    const runtime = this.runtimes.get(id)
    if (
      this.busy(id) ||
      runtime?.starting ||
      runtime?.idleWaiters.length ||
      runtime?.activity.live ||
      (!inTransition && this.activeSteps.has(id))
    )
      throw new Error(t('errors.archive.busy'))
  }

  async removeSession(sessionId: string): Promise<void> {
    this.assertNotQuitting()
    const state = this.deps.store.get()
    const session = this.session(sessionId)
    const sessions = session.supersededBy
      ? [session]
      : [session, ...previousSessions(state.sessions, sessionId)]
    const ids = new Set(sessions.map(({ id }) => id))
    for (const candidate of sessions) {
      this.assertTaskAvailable(candidate.taskId)
      if (this.removals.has(candidate.id)) throw new Error(t('errors.remove.inProgress'))
      this.assertRemovalIdle(candidate.id)
    }
    this.deps.store.update((draft) => {
      for (const task of draft.tasks) {
        if (!task.autoTitleSessionId || !ids.has(task.autoTitleSessionId)) continue
        const heir =
          task.title === task.branch
            ? draft.sessions.find((s) => s.taskId === task.id && !ids.has(s.id))
            : undefined
        if (heir) task.autoTitleSessionId = heir.id
        else delete task.autoTitleSessionId
      }
    })
    return this.trackRemoval(ids)
  }

  // For a session Moly started for one job: called from its own turn end, the removal waits for
  // that turn to settle and then goes as removeSession would.
  async removeAfterTurn(sessionId: string): Promise<void> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    const previous = previousSessions(this.deps.store.get().sessions, sessionId)
    await this.trackRemoval(new Set([sessionId, ...previous.map(({ id }) => id)]))
  }

  private trackRemoval(ids: ReadonlySet<string>): Promise<void> {
    for (const id of ids) this.removals.add(id)
    const removing = this.removeSessions(ids)
    this.removalPromises.add(removing)
    void removing.finally(() => this.removalPromises.delete(removing)).catch(() => undefined)
    return removing
  }

  private assertRemovalIdle(id: string): void {
    const runtime = this.runtimes.get(id)
    if (this.busy(id) || (this.activeSteps.has(id) && !runtime?.starting))
      throw new Error(t('errors.remove.busy', { agent: this.session(id).name }))
  }

  private assertSessionAvailable(id: string): void {
    if (this.removals.has(id)) throw new Error(t('errors.remove.inProgress'))
    if (this.session(id).removing) throw new Error(t('errors.remove.unfinished'))
  }

  private async removeSessions(ids: ReadonlySet<string>): Promise<void> {
    let deleted = [...ids].some((id) => this.session(id).removing)
    let recordsPending = false
    const noteDeleted = (): void => {
      deleted = true
    }
    try {
      this.deps.store.update((draft) => {
        for (const id of ids) sessionIn(draft, id).removing = true
      })
      // On disk before anything is deleted, so a removal cut short is offered again after a crash.
      await this.deps.store.flush()
      const starts: Promise<void>[] = []
      for (const id of ids) {
        const runtime = this.runtimes.get(id)
        if (runtime) {
          clearReaper(runtime)
          for (const waiter of runtime.idleWaiters.splice(0))
            waiter.reject(new Error(t('errors.remove.inProgress')))
          if (runtime.starting?.acp) starts.push(this.disposeAdapter(id, runtime.starting.acp))
        }
        this.startQueue.delete(id)
        this.clearStartNotice(id)
      }
      const settling = await Promise.allSettled([
        ...starts,
        ...[...ids].flatMap((id) => [this.runtimes.get(id)?.chain, this.stagingPrompts.get(id)])
      ])
      const failure =
        settling.find((r) => r.status === 'rejected')?.reason ??
        [...ids].map((id) => this.removalStopErrors.get(id)).find((e) => e !== undefined)
      if (failure !== undefined)
        throw new Error(t('errors.remove.stopFailed', { message: messageOf(failure) }), {
          cause: failure
        })
      for (const id of ids) {
        this.assertRemovalIdle(id)
        try {
          await this.stopAdapter(id)
        } catch (error) {
          throw new Error(t('errors.remove.stopFailed', { message: messageOf(error) }), {
            cause: error
          })
        }
      }
      this.quitSignal.throwIfAborted()
      const targets: AgentLogTarget[] = []
      for (const id of ids) {
        const target = await this.deps.agentLogs.target(this.deps.store.get(), this.session(id))
        if (target) targets.push(target)
      }
      for (const target of targets) {
        this.quitSignal.throwIfAborted()
        await this.deps.agentLogs.remove(target, { signal: this.quitSignal, deleted: noteDeleted })
      }
      this.quitSignal.throwIfAborted()
      const state = this.deps.store.get()
      const kept = state.sessions.filter((session) => !ids.has(session.id))
      const named = state.sessions.filter((session) => ids.has(session.id))
      await removeHandovers(this.deps.handoffsDir, ids, {
        keep: new Set(
          kept.flatMap((session) => (session.handoverFile ? [session.handoverFile] : []))
        ),
        named: named.flatMap((session) => (session.handoverFile ? [session.handoverFile] : [])),
        deleted: noteDeleted
      })
      this.quitSignal.throwIfAborted()
      const shared = new Set(
        state.pendingPrompts
          .filter((prompt) => !ids.has(prompt.sessionId))
          .flatMap((prompt) => prompt.images.map(({ file }) => file))
      )
      const files = [
        ...new Set(
          state.pendingPrompts
            .filter((prompt) => ids.has(prompt.sessionId))
            .flatMap((prompt) => prompt.images.map(({ file }) => file))
        )
      ].filter((file) => !shared.has(file))
      this.deps.images.delete(files, noteDeleted)
      this.quitSignal.throwIfAborted()
      await this.checks.remove(freedChains(state.sessions, ids), noteDeleted)
      this.quitSignal.throwIfAborted()
      recordsPending = true
      this.forgetSessions(ids)
    } catch (error) {
      try {
        this.deps.store.update((draft) => {
          for (const id of ids) {
            const session = draft.sessions.find((session) => session.id === id)
            if (session) {
              session.removing = deleted || recordsPending
              const runtime = this.runtimes.get(id)
              if (
                !this.quitSignal.aborted &&
                session.status !== 'running' &&
                !runtime?.turn &&
                !runtime?.ending
              )
                applyStatus(session, 'error')
            }
          }
        })
      } catch (failure) {
        console.error('Saving a session removal failure failed', failure)
      }
      for (const id of ids) {
        const session = this.deps.store.get().sessions.find((session) => session.id === id)
        const runtime = this.runtimes.get(id)
        if (
          session &&
          !this.quitSignal.aborted &&
          session.status !== 'running' &&
          !runtime?.turn &&
          !runtime?.ending
        )
          this.emitStatus(id, 'error', messageOf(error))
      }
      throw error
    } finally {
      for (const id of ids) {
        this.removals.delete(id)
        this.removalStopErrors.delete(id)
      }
    }
  }

  private forgetSessions(ids: ReadonlySet<string>): void {
    const tasks = new Map(
      this.deps.store
        .get()
        .sessions.filter(({ id }) => ids.has(id))
        .map(({ id, taskId }) => [id, taskId])
    )
    try {
      this.deps.store.update((draft) => {
        const successors = new Map(
          draft.sessions
            .filter((session) => ids.has(session.id))
            .map((session) => [session.id, session.supersededBy])
        )
        draft.sessions = draft.sessions.filter((session) => !ids.has(session.id))
        draft.settings.openedSessions = draft.settings.openedSessions.filter((id) => !ids.has(id))
        for (const session of draft.sessions) {
          if (session.spawnedBySessionId && ids.has(session.spawnedBySessionId))
            session.spawnedBySessionId = null
          const seen = new Set<string>()
          while (session.supersededBy && ids.has(session.supersededBy)) {
            if (seen.has(session.supersededBy)) {
              session.supersededBy = null
              break
            }
            seen.add(session.supersededBy)
            session.supersededBy = successors.get(session.supersededBy) ?? null
          }
        }
        draft.pendingPrompts = draft.pendingPrompts.filter((prompt) => !ids.has(prompt.sessionId))
        for (const prompt of draft.pendingPrompts)
          if (prompt.fromSessionId && ids.has(prompt.fromSessionId)) prompt.fromSessionId = null
      })
    } catch (error) {
      if (this.deps.store.get().sessions.some((session) => ids.has(session.id))) throw error
      console.error('Publishing removed sessions failed', error)
    }
    for (const id of ids) {
      void this.transcripts.remove(id).catch((error: unknown) => console.error(messageOf(error)))
      this.loadedChats.delete(id)
      this.chatOrder = this.chatOrder.filter((entry) => entry !== id)
      this.removals.delete(id)
      this.failedAdapters.delete(id)
      this.removalStopErrors.delete(id)
      this.compactWaiters.delete(id)
      this.promptEdits.delete(id)
      this.startQueue.delete(id)
      this.refusalShown.delete(id)
      this.quickReplies.forget(id)
      this.recovery.forget(id)
      this.failedTurnRetries.revoke(id)
      this.liveActivities.delete(id)
      this.clearSpaceSwitchOffer(id)
      this.runtimes.delete(id)
      this.codexChecks.delete(id)
      delete this.sessionErrors[id]
      const taskId = tasks.get(id)
      if (taskId !== undefined && this.dropWrite(taskId, id)) this.drainWaiting(taskId, id)
    }
    for (const listener of this.removedHandlers) {
      try {
        listener(ids)
      } catch (error) {
        console.error('Cleaning up removed sessions failed', error)
      }
    }
  }

  private assertTaskAvailable(taskId: string): void {
    const reason = this.lockedTasks.get(taskId)
    if (reason) throw new LocalizedError(reason)
  }

  async createSession(
    taskId: string,
    agent: AgentKind,
    options: NewSessionOptions = {}
  ): Promise<{ session: Session } & Warning> {
    const spaceId = this.taskProject(byId(this.deps.store.get().tasks, taskId, 'task').projectId)
      .space.id
    const added = this.addSession(taskId, agent, await this.withSkillFlow(spaceId, options))
    const warning = this.warningFor(taskId, added.id)
    if (options.startInBackground) {
      this.startInBackground(added.id)
      return { session: added, ...warning }
    }
    // Without requireStart the session exists now and shows its own failed start, as in createTask.
    try {
      await this.openLive(added.id)
    } catch (error) {
      this.notice(added.id, messageOf(error))
      if (options.requireStart) {
        await this.stopAdapter(added.id)
        this.forgetSessions(new Set([added.id]))
        throw error
      }
    }
    return { session: this.session(added.id), ...warning }
  }

  // A new chat in the same task that remembers the source up to the end of turnId. It runs on the
  // source's account, whose folder holds the history the adapter copies, and is removed again if
  // the adapter does not fork.
  async forkSession(sessionId: string, turnId: string): Promise<Session> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    const { agent } = this.session(sessionId)
    if (!canFork(agent))
      throw new LocalizedError('errors.fork.unsupported', { agent: t(`vendor.${agent}`) })
    await this.loadChat(sessionId)
    const source = this.session(sessionId)
    const from = source.acpSessionId
    if (!from) throw new LocalizedError('errors.fork.notStarted')
    const point = forkPoint(
      this.runtime(sessionId).transcript.view(),
      turnId,
      this.working(sessionId)
    )
    this.evictChat(sessionId)
    const fork = this.addSession(source.taskId, source.agent, {
      accountId: source.accountId,
      policy: source.policy,
      optionValues: source.options,
      frontend: source.frontend
    })
    try {
      this.deps.store.update((draft) => {
        const stored = sessionIn(draft, fork.id)
        stored.promptOrigins = structuredClone(source.promptOrigins)
        // The task rules are in the copied history already.
        stored.hasRunTurn = true
        Object.assign(stored, manualName(draft, stored, forkName(source.name)))
      })
      const runtime = this.runtime(fork.id)
      runtime.transcript.restore(point.items)
      runtime.transcript.notice(t('rewind.forkedFrom', { name: source.name }))
      this.loadedChats.add(fork.id)
      runtime.fork = { from, meta: point.meta }
      const live = await this.openLive(fork.id)
      if (live && 'reason' in live) throw new Error(live.reason)
    } catch (error) {
      await this.stopAdapter(fork.id)
      this.forgetSessions(new Set([fork.id]))
      // A refusal of Moly Lab's own already says what went wrong.
      if (error instanceof LocalizedError) throw error
      throw new LocalizedError(
        'errors.fork.failed',
        { message: messageOf(error) },
        { cause: error }
      )
    }
    this.saveChat(fork.id)
    return this.session(fork.id)
  }

  // Prompts sent meanwhile wait in the queue; start() sends them once the agent is ready.
  private startInBackground(sessionId: string): void {
    this.setActivity(sessionId, { startingSince: new Date().toISOString() })
    this.creatingSessions.add(sessionId)
    void this.openLive(sessionId)
      .catch((error: unknown) => this.failedBackgroundStart(sessionId, error))
      .finally(() => {
        this.creatingSessions.delete(sessionId)
        this.setActivity(sessionId, { startingSince: undefined })
      })
      .catch((error: unknown) => this.reportFailure(sessionId, error))
  }

  // A prompt queued during the start never got a turn; its turn ends here, not started, so whoever
  // sent it learns that the session could not start.
  private async failedBackgroundStart(sessionId: string, error: unknown): Promise<void> {
    this.notice(sessionId, messageOf(error))
    if (this.quitting || !this.nextQueued(sessionId)) return
    await this.transition(sessionId, () =>
      this.endTurn(sessionId, 'error', { error, keepQueued: true })
    )
  }

  transcriptSnapshot(sessionId: string): ChatItem[] {
    return this.runtimes.get(sessionId)?.transcript.snapshot() ?? []
  }

  async openSession(sessionId: string): Promise<ChatItem[]> {
    this.assertSessionAvailable(sessionId)
    this.markSeen(sessionId)
    assertTaskFolder(this.task(this.session(sessionId).taskId).worktreePath)
    const opened = openChat(this.chatOrder, sessionId)
    this.chatOrder = opened.order
    await this.loadChat(sessionId)
    for (const id of opened.evicted) this.evictChat(id)
    const runtime = this.runtime(sessionId)
    const { supersededBy, archivedAt } = this.session(sessionId)
    if (supersededBy || archivedAt) {
      if (runtime.transcript.view().length === 0) {
        try {
          await this.transition(sessionId, () => this.start(sessionId, { historyOnly: true }))
        } catch (error) {
          runtime.transcript.notice(t('compact.historyUnavailable', { message: messageOf(error) }))
        } finally {
          await this.stopAdapter(sessionId)
        }
      }
      const items = runtime.transcript.snapshot()
      this.deps.emit({ type: 'chat-replace', sessionId, items })
      return items
    }
    const items = runtime.transcript.view().length === 0 ? [] : runtime.transcript.snapshot()
    this.deps.emit({ type: 'chat-replace', sessionId, items })
    const reconnect = async (): Promise<void> => {
      const live = await this.openLive(sessionId)
      if (live && 'reason' in live && !this.refusalShown.has(sessionId)) {
        this.refusalShown.set(
          sessionId,
          runtime.transcript.notice(t('startGate.notStarted', { reason: live.reason }))
        )
      }
    }
    if (items.length > 0) {
      void reconnect().catch((error: unknown) => this.reportFailure(sessionId, error))
      return items
    }
    await reconnect()
    return runtime.transcript.snapshot()
  }

  async restartSession(sessionId: string, options: RestartOptions = {}): Promise<void> {
    await this.transition(sessionId, async () => {
      const runtime = this.runtime(sessionId)
      if (runtime.turn || runtime.ending || runtime.steering.size > 0 || runtime.activity.live) {
        throw new Error(t('errors.restartBusy'))
      }
      await this.restartInStep(sessionId, options).catch((error: unknown) => {
        this.reportFailure(sessionId, error)
        throw error
      })
      this.deps.store.update((draft) => dropFailedTurn(draft, sessionId))
    })
  }

  private async restartInStep(sessionId: string, options: RestartOptions = {}): Promise<void> {
    const stopping = this.stopAdapter(sessionId)
    this.deps.emit({ type: 'session-capabilities', sessionId, steering: false })
    await stopping
    // Explicit restarts bypass the gate so account switches keep history checks and rollback together.
    await this.ensureLive(sessionId, options)
  }

  whenIdle<T>(sessionId: string, fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const result = Promise.withResolvers<T>()
    let started = false
    const waiter: IdleWaiter = {
      reject: result.reject,
      run: async () => {
        started = true
        const runtime = this.runtime(sessionId)
        runtime.idleWaiterRunning = true
        clearReaper(runtime)
        try {
          signal?.throwIfAborted()
          this.assertNotQuitting()
          result.resolve(await fn())
        } catch (error) {
          result.reject(error)
        } finally {
          runtime.idleWaiterRunning = false
        }
      }
    }
    const abandon = (): void => {
      if (started) return
      const queued = this.runtimes.get(sessionId)?.idleWaiters
      const index = queued?.indexOf(waiter) ?? -1
      if (index >= 0) queued?.splice(index, 1)
      result.reject(signal?.reason)
    }
    signal?.addEventListener('abort', abandon, { once: true })
    void this.transition(sessionId, async () => {
      this.assertNotQuitting()
      signal?.throwIfAborted()
      const runtime = this.runtime(sessionId)
      if (runtime.ending !== null || this.working(sessionId)) {
        runtime.idleWaiters.push(waiter)
        clearReaper(runtime)
      } else {
        await waiter.run()
        void this.drain(sessionId).catch(() => undefined)
        if (!runtime.turn && runtime.acp) this.armReaper(sessionId)
      }
    }).catch(result.reject)
    return result.promise.finally(() => signal?.removeEventListener('abort', abandon))
  }

  private async runIdleWaiters(sessionId: string): Promise<void> {
    const runtime = this.runtime(sessionId)
    if (this.working(sessionId)) return
    for (const waiter of runtime.idleWaiters.splice(0)) {
      if (this.quitting) waiter.reject(new Error(t('errors.quitting')))
      else await waiter.run()
    }
  }

  private async askBackgroundToStop(sessionId: string): Promise<void> {
    const { acp, activity } = this.runtime(sessionId)
    const { acpSessionId } = this.session(sessionId)
    if (!acp || !acpSessionId) return
    const tasks = activity.items().filter((item) => activity.canStop(item.id))
    if (!tasks.length) return
    const timeout = Promise.withResolvers<void>()
    const timer = setTimeout(() => timeout.resolve(), CANCEL_GRACE_MS)
    try {
      await Promise.race([
        Promise.allSettled(
          tasks.map(async (item) =>
            acp.ext('_session/async_task/stop', { sessionId: acpSessionId, asyncTaskId: item.id })
          )
        ),
        timeout.promise
      ])
    } finally {
      clearTimeout(timer)
    }
  }

  private clearSpaceSwitchOffer(sessionId: string): void {
    if (!this.spaceSwitchOffers.delete(sessionId)) return
    this.deps.emit({ type: 'space-switch-offer', sessionId, offer: null })
  }

  private offerSpaceSwitch(
    sessionId: string,
    fromAccountId: string | null,
    toAccountId: string
  ): void {
    const state = this.deps.store.get()
    const session = this.session(sessionId)
    const spaceId = projectOfSession(state, session)?.spaceId
    if (!spaceId || session.accountId !== toAccountId || !isLiveSession(session)) return
    const sessionIds = spaceSwitchPeers(state, session, fromAccountId, toAccountId).map(
      ({ id }) => id
    )
    if (!sessionIds.length) return
    const offer = { id: randomUUID(), spaceId, fromAccountId, toAccountId, sessionIds }
    this.spaceSwitchOffers.set(sessionId, offer)
    this.deps.emit({ type: 'space-switch-offer', sessionId, offer })
  }

  async answerSpaceSwitchOffer(sessionId: string, offerId: string, move: boolean): Promise<void> {
    this.assertNotQuitting()
    const offer = this.spaceSwitchOffers.get(sessionId)
    if (!offer || offer.id !== offerId) return
    this.clearSpaceSwitchOffer(sessionId)
    if (!move) return
    const state = this.deps.store.get()
    const source = this.session(sessionId)
    if (
      !isLiveSession(source) ||
      source.accountId !== offer.toAccountId ||
      projectOfSession(state, source)?.spaceId !== offer.spaceId
    )
      return
    const peers = spaceSwitchPeers(state, source, offer.fromAccountId, offer.toAccountId).filter(
      (peer) => offer.sessionIds.includes(peer.id)
    )
    this.deps.store.update((draft) => {
      const space = draft.spaces.find(({ id }) => id === offer.spaceId)
      if (!space) return
      const ids = accountIdsFor(space.identity, source.agent)
      const index = ids.indexOf(offer.toAccountId)
      if (index > 0) ids.unshift(...ids.splice(index, 1))
    })
    const results = await Promise.allSettled(
      peers.map((peer) =>
        this.switchAccount(peer.id, offer.toAccountId, {
          from: offer.fromAccountId,
          spaceId: offer.spaceId
        })
      )
    )
    const failures = results.filter((result) => result.status === 'rejected')
    if (failures.length)
      throw new Error(
        t('switching.peersFailed', {
          message: failures.map((result) => messageOf(result.reason)).join('; ')
        })
      )
  }

  async switchAccount(
    sessionId: string,
    toAccountId: string,
    options: {
      thenContinue?: boolean
      from?: string | null
      signal?: AbortSignal
      spaceId?: string
      stopWork?: boolean
      // Replaces the generic "Now on" notice when the caller has more to say.
      notice?: { text: string; signInAccountId?: string }
    } = {}
  ): Promise<SwitchResult> {
    let fromAccountId: string | null = null
    this.clearSpaceSwitchOffer(sessionId)
    let stoppedBySwitch: string[] = []
    const targetLabel = (): string =>
      switchTarget(this.deps.store.get(), this.session(sessionId), toAccountId).label
    const turnRunning = this.working(sessionId) || Boolean(this.runtime(sessionId).turn)
    let turnEndedCleanly = false
    const unsubscribe = this.onTurnEnd((event) => {
      if (event.sessionId !== sessionId) return
      turnEndedCleanly = event.stopReason === 'end_turn' && event.error === null
      unsubscribe()
    })
    try {
      if (options.stopWork) this.setSwitching(sessionId, targetLabel())
      const idle = this.whenIdle(
        sessionId,
        async () => {
          const old = this.session(sessionId)
          fromAccountId = old.accountId
          if (options.from !== undefined && old.accountId !== options.from) return 'stale' as const
          if (
            options.spaceId !== undefined &&
            (!isLiveSession(old) ||
              projectOfSession(this.deps.store.get(), old)?.spaceId !== options.spaceId)
          )
            return 'stale' as const
          // Asked for by nobody, and another agent of the comparison may have moved first.
          if (
            options.from !== undefined &&
            overAccountLimit(this.deps.store.get(), old.taskId, toAccountId)
          )
            throw new Error(t('switching.notSwitched.compareLimit'))
          const target = switchTarget(this.deps.store.get(), old, toAccountId)
          if (RESUME_MODE[old.agent] === 'handoff') return 'handoff' as const
          const stopped = old.limitHit?.stoppedWork ?? [
            ...stoppedBySwitch,
            ...this.runtime(sessionId).activity.items().map(stoppedWorkLine)
          ]
          const queued = Boolean(this.nextQueued(sessionId))
          const { continuing, prompt } = switchContinuation({
            turnRunning,
            turnEndedCleanly,
            turnStoppedByOperator: this.runtime(sessionId).stoppedByOperator,
            stopped,
            queued,
            thenContinue: options.thenContinue,
            paused: old.pausedUntil !== null
          })
          const entry =
            prompt === null ? null : pendingPrompt(sessionId, prompt, 'continue', 'switch')
          this.deps.store.update((draft) => {
            const session = sessionIn(draft, sessionId)
            noteLeftAccount(draft, session.taskId, old.accountId)
            session.accountId = toAccountId
            session.continuationBlocked = waitStopped(session.operatorWait)
            session.recoveryExhausted = false
            this.recovery.operatorPrompt(sessionId)
            this.recovery.clear(sessionId)
            session.pausedUntil = null
            session.limitHit = null
            session.signInWait = null
            if (entry) draft.pendingPrompts.unshift(entry)
          })
          this.setSwitching(sessionId, target.label)
          if (options.from === undefined)
            this.offerSpaceSwitch(sessionId, old.accountId, toAccountId)
          if (old.agent === 'codex') this.codexChecks.set(sessionId, false)
          try {
            if (old.agent === 'codex') {
              const source = this.deps.store
                .get()
                .aiAccounts.find((item) => item.id === old.accountId)
              if (source)
                await this.accountGuard.run(source.id, () =>
                  prepareSharedHistory(this.deps.store.get(), source, this.processUses(source.id))
                )
            }
            try {
              await this.askBackgroundToStop(sessionId)
              await this.restartInStep(sessionId, { requireSharedHistory: true })
            } catch (error) {
              if (old.agent !== 'codex' || this.quitting) throw error
              if (!(await this.retryCodexResume(sessionId, error))) throw error
            }
            this.assertNotQuitting()
          } catch (error) {
            if (this.quitting) return 'load' as const
            this.clearSpaceSwitchOffer(sessionId)
            this.deps.store.update((draft) => {
              const session = draft.sessions.find((session) => session.id === sessionId)
              if (!session) return
              if (session.accountId === toAccountId) session.accountId = old.accountId
              if (session.pausedUntil === null) session.pausedUntil = old.pausedUntil
              if (session.limitHit === null) session.limitHit = old.limitHit
              if (session.signInWait === null) session.signInWait = old.signInWait
              if (entry)
                draft.pendingPrompts = draft.pendingPrompts.filter((item) => item.id !== entry.id)
            })
            if (old.agent === 'codex' && !options.signal?.aborted) {
              logCodexResume('handover required', error)
              this.codexChecks.delete(sessionId)
              this.runtime(sessionId).held = true
              return 'handoff' as const
            }
            throw error
          } finally {
            this.setSwitching(sessionId)
          }
          this.notice(
            sessionId,
            options.notice?.text ??
              t(continuing ? 'switching.continuing' : 'switching.switched', {
                label: target.label
              }),
            options.notice?.signInAccountId
          )
          this.deps.notifier.notify({
            type: 'limits',
            sessionId,
            title: t('switching.notification', { label: target.label }),
            body: this.task(old.taskId).title
          })
          return 'load' as const
        },
        options.signal
      )
      const [mode] = await Promise.all([
        idle,
        options.stopWork &&
          this.stopWork(sessionId, () => {
            stoppedBySwitch = this.runtime(sessionId).activity.items().map(stoppedWorkLine)
          }).catch((error: unknown) => {
            this.notice(sessionId, t('switching.stopFailed', { message: messageOf(error) }))
          })
      ])
      if (mode === 'handoff') {
        this.setSwitching(sessionId, targetLabel())
        try {
          const session = await handoffToAccount(
            this.switchDeps(),
            sessionId,
            { agent: this.session(sessionId).agent, accountId: toAccountId },
            {
              signal: options.signal,
              ...(this.session(sessionId).agent === 'codex'
                ? { summary: await this.savedSummary(sessionId), carryQueued: true }
                : {})
            }
          )
          if (session.agent === 'codex') {
            this.codexFallbackNotice(sessionId)
            void this.drain(session.id).catch((error: unknown) =>
              this.reportFailure(session.id, error)
            )
          }
          if (options.from === undefined)
            this.offerSpaceSwitch(session.id, fromAccountId, toAccountId)
          return { mode, sessionId: session.id }
        } finally {
          if (this.session(sessionId).agent === 'codex') {
            this.runtime(sessionId).held = false
            void this.drain(sessionId).catch((error: unknown) =>
              this.reportFailure(sessionId, error)
            )
          }
          this.setSwitching(sessionId)
        }
      }
      const successor = this.session(sessionId).supersededBy
      return { mode, sessionId: successor ?? sessionId }
    } catch (error) {
      if (!this.quitting && !options.signal?.aborted)
        this.notice(sessionId, t('switching.cancelled', { message: messageOf(error) }))
      throw error
    } finally {
      unsubscribe()
      if (options.stopWork) this.setSwitching(sessionId)
    }
  }

  // Not an operator stop, so a switch or an update still continues the stopped work. whenIdle queues the idle
  // waiter from a step on the session's transition chain; turn ends run on that chain too, so the
  // waiter is in place before the stopped turn's end runs it, ahead of anything queued behind it.
  private async stopWork(sessionId: string, beforeStop?: () => void): Promise<void> {
    const { acp, turn } = this.runtime(sessionId)
    if (!this.working(sessionId)) return
    this.dropPermissions(sessionId)
    await acp?.cancel()
    if (turn?.sent)
      await this.stopTurnThatIgnoredCancel(sessionId, turn, 'switching.stoppedAgent', beforeStop)
  }

  private async retryCodexResume(sessionId: string, error: unknown): Promise<boolean> {
    const check = this.codexChecks.get(sessionId)
    if (check === undefined || codexResumeAction(error, check) !== 'drop-reasoning') return false
    const session = this.session(sessionId)
    const account = this.deps.store.get().aiAccounts.find((item) => item.id === session.accountId)
    if (!session.acpSessionId) return false
    this.codexChecks.set(sessionId, true)
    await this.stopAdapter(sessionId)
    try {
      await dropEncryptedReasoning(
        account ? historyBaseFor(this.deps.store.get(), account) : paths.codexBase(),
        session.acpSessionId
      )
      this.assertNotQuitting()
      await this.restartInStep(sessionId, { requireSharedHistory: true })
      return true
    } catch (cause) {
      throw new Error(t('switching.codexHistoryUnavailable'), { cause })
    }
  }

  private codexFallbackNotice(sessionId: string): void {
    this.notice(sessionId, t('switching.codexFallback'))
    logCodexResume('fell back to handover', 'resume unavailable')
  }

  private async finishCodexCheck(
    sessionId: string,
    turn: Turn | undefined,
    error: unknown,
    stopReason: string
  ): Promise<boolean> {
    const check = this.codexChecks.get(sessionId)
    if (check === undefined || this.quitting) return false
    if (error === undefined) {
      this.codexChecks.delete(sessionId)
      logCodexResume(check ? 'continued after dropping reasoning' : 'continued', stopReason)
      return false
    }
    if (!rejectedEncryptedReasoning(error)) {
      this.codexChecks.delete(sessionId)
      logCodexResume('closed', error)
      return false
    }
    const runtime = this.runtime(sessionId)
    this.dropPermissions(sessionId)
    runtime.transcript.closeTurn('error')
    this.saveChat(sessionId)
    runtime.turn = null
    this.publishRunningPolicy(sessionId)
    runtime.ending = []
    runtime.held = true
    this.deps.store.update((draft) => {
      requeue(draft, turn?.pendingIds ?? [])
    })
    try {
      let resumed = false
      try {
        resumed = await this.retryCodexResume(sessionId, error)
      } catch (failure) {
        logCodexResume('retry failed', failure)
      }
      if (!resumed) {
        logCodexResume('handover required', error)
        this.assertNotQuitting()
        this.codexChecks.delete(sessionId)
        await this.stopAdapter(sessionId)
        const session = this.session(sessionId)
        await handoffToAccount(
          this.switchDeps(),
          sessionId,
          { agent: 'codex', accountId: session.accountId },
          { summary: await this.savedSummary(sessionId), carryQueued: true }
        )
        this.codexFallbackNotice(sessionId)
      }
    } finally {
      runtime.ending = null
      runtime.held = false
      try {
        await this.runIdleWaiters(sessionId)
      } finally {
        void this.drain(sessionId).catch((failure: unknown) =>
          this.reportFailure(sessionId, failure)
        )
        const successor = this.session(sessionId).supersededBy
        if (successor)
          void this.drain(successor).catch((failure: unknown) =>
            this.reportFailure(successor, failure)
          )
      }
    }
    return true
  }

  async transferToVendor(sessionId: string, vendor: Session['agent']): Promise<Session> {
    return transferToVendor(this.switchDeps(), sessionId, vendor)
  }

  private switchDeps(): SwitchDeps {
    return {
      store: this.deps.store,
      sessions: this,
      handoffsDir: this.deps.handoffsDir
    }
  }

  identity(sessionId: string): SessionIdentityView | null {
    return this.runtimes.get(sessionId)?.launched?.identity ?? null
  }

  private get folderExists(): (path: string) => boolean {
    return this.deps.launchDeps?.exists ?? existsSync
  }

  // A live process is stale while the settings it would launch with differ from its own.
  refreshIdentities(): void {
    const state = this.deps.store.get()
    for (const [sessionId, { acp, launched }] of this.runtimes) {
      if (!acp || !launched) continue
      const stale = launchKey(state, sessionId, this.folderExists) !== launched.key
      if (stale === launched.identity.stale) continue
      launched.identity = { ...launched.identity, stale }
      this.emitIdentity(sessionId)
    }
  }

  // Account-folder writes run here, so none overlaps a launch of that account.
  withAccountGuard<T>(key: string, fn: () => Promise<T>): Promise<T> {
    return this.accountGuard.run(key, fn)
  }

  // key is an AI or GitHub account id. A start reserves its accounts until its process takes over.
  isAccountInUse(key: string): boolean {
    return (
      this.processUses(key) ||
      [...this.runtimes.values()].some(({ starting }) => starting?.accounts.includes(key) === true)
    )
  }

  // Running, spawned or still terminating; provisioning skips the accounts these hold.
  private processUses(key: string): boolean {
    const uses = (launched: Launched | null | undefined): boolean =>
      launched?.identity.ai.accountId === key ||
      launched?.githubAccountId === key ||
      launched?.nestedAccountId === key
    return (
      [...this.stopping.values()].some(uses) ||
      [...this.failedAdapters.values()].some(({ launched }) => uses(launched)) ||
      [...this.runtimes.values()].some(
        ({ acp, launched, starting }) =>
          (acp !== null && uses(launched)) || (starting?.acp != null && uses(starting.launched))
      )
    )
  }

  publishTranscripts(): void {
    for (const [sessionId, runtime] of this.runtimes) {
      if (runtime.transcript.isReplaying) continue
      if (this.loadedChats.has(sessionId))
        this.deps.emit({ type: 'chat-replace', sessionId, items: runtime.transcript.snapshot() })
      this.publishBackground(sessionId)
    }
  }

  // Questions an agent asks with its question tool, suggested option first, and the answers they get.
  onQuestionChange(cb: QuestionHandler): () => void {
    this.questionHandlers.add(cb)
    return () => {
      this.questionHandlers.delete(cb)
    }
  }

  private questionChanged(sessionId: string, change: QuestionChange): void {
    for (const handler of [...this.questionHandlers]) {
      try {
        handler(sessionId, change)
      } catch (error) {
        this.reportFailure(sessionId, error)
      }
    }
  }

  // Answers in place the question the agent still waits on; a question it no longer waits on, such
  // as one asked before a restart, gets `otherwise` as a new message.
  answerQuestion(
    sessionId: string,
    questionId: string,
    answer: string,
    otherwise: string
  ): Promise<PromptReceipt> {
    const waiting =
      this.quickReplies.current(sessionId, questionId) && this.quickReplies.canAnswer(sessionId)
    return this.sendPrompt(sessionId, waiting ? answer : otherwise)
  }

  // The session's own tool calls as they arrive, not its helpers' and not a replay.
  onToolCall(cb: ToolCallHandler): () => void {
    this.toolCallHandlers.add(cb)
    return () => {
      this.toolCallHandlers.delete(cb)
    }
  }

  beforeTurn(cb: BeforeTurnHandler): () => void {
    this.beforeTurnHandlers.add(cb)
    return () => {
      this.beforeTurnHandlers.delete(cb)
    }
  }

  // Each value is set only where the agent reports that choice, so an agent without it never sees
  // it, and is not saved with the session: the handler decides again at every start.
  beforeStart(cb: BeforeStartHandler): () => void {
    this.beforeStartHandlers.add(cb)
    return () => {
      this.beforeStartHandlers.delete(cb)
    }
  }

  onTurnEnd(cb: TurnEndHandler): () => void {
    this.turnEndHandlers.add(cb)
    return () => {
      this.turnEndHandlers.delete(cb)
    }
  }

  // Runs once a turn holds the task's write ownership and before its prompt is sent; a handler
  // that throws ends the turn as an error and keeps its prompts queued.
  beforeDispatch(cb: BeforeDispatchHandler): () => void {
    this.beforeDispatchHandlers.add(cb)
    return () => {
      this.beforeDispatchHandlers.delete(cb)
    }
  }

  onOverlap(cb: (overlap: WriteOverlap) => void): () => void {
    this.overlapHandlers.add(cb)
    return () => {
      this.overlapHandlers.delete(cb)
    }
  }

  isContinuing(sessionId: string): boolean {
    return (
      this.handoffs.has(sessionId) ||
      this.compactions.has(sessionId) ||
      Boolean(this.liveActivities.get(sessionId)?.switchingAccount)
    )
  }

  isWorking(sessionId: string): boolean {
    return this.runtimes.has(sessionId) && this.working(sessionId)
  }

  // Sessions whose agent process runs, working or idle.
  liveSessions(): Set<string> {
    return new Set(this.runtimes.keys())
  }

  // Whether a session of the agent starts, works a turn or runs background work: its CLI must not
  // change under it.
  agentBusy(kind: AgentKind): boolean {
    return [...this.runtimes].some(
      ([id, runtime]) =>
        this.session(id).agent === kind &&
        Boolean(runtime.starting || runtime.activity.live || this.busy(id))
    )
  }

  // Each live process of the agent is released by the idle reaper as soon as it is reapable, without
  // the idle delay, so its session's next message starts on the CLI now installed. A process the
  // reaper or a restart already replaced is left alone.
  releaseAtIdle(kind: AgentKind): void {
    for (const [id, runtime] of this.runtimes) {
      if (!runtime.acp || this.session(id).agent !== kind) continue
      runtime.outdated = runtime.acp
      this.armReaper(id)
    }
  }

  // Starts of the agent wait for its update to settle, at most deadlineMs; the updater reports the
  // update's outcome. Call it in the same tick agentBusy answered false, so no start slips onto the
  // CLI being replaced. A second update of the agent holds starts until both settle.
  holdStarts(kind: AgentKind, settled: Promise<unknown>, deadlineMs: number): void {
    const own = withDeadline(
      settled.then(
        () => undefined,
        () => undefined
      ),
      deadlineMs,
      `${kind} update still running at its deadline; held starts go on`,
      this.quitSignal
    ).catch((error: unknown) => {
      if (!this.quitting && error instanceof Error)
        this.deps.startLog?.(`${new Date().toISOString()} ${error.message}`)
    })
    const hold: Promise<void> = Promise.all([this.startHolds.get(kind), own]).then(() => {
      if (this.startHolds.get(kind) === hold) this.startHolds.delete(kind)
    })
    this.startHolds.set(kind, hold)
  }

  // Replaces the agent's CLI under its sessions. Every process of the agent stops first, since Windows
  // cannot replace a running CLI; `install` returns the version it left. Cut work goes on afterwards,
  // on the old CLI when the install fails.
  async restartAgentForUpdate(
    kind: UpdatableAgent,
    install: () => Promise<string>,
    deadlineMs: number
  ): Promise<void> {
    this.assertNotQuitting()
    const settled = Promise.withResolvers<void>()
    this.updating.add(kind)
    this.holdStarts(kind, settled.promise, deadlineMs)
    const cut: string[] = []
    try {
      const stops = await Promise.allSettled(
        this.runningOf(kind).map(async (id) => {
          if (await this.stopForUpdate(id)) cut.push(id)
        })
      )
      const failed = stops.filter((stop) => stop.status === 'rejected')
      if (failed.length)
        throw new Error(failed.map(({ reason }) => messageOf(reason)).join('; '), {
          cause: failed[0].reason
        })
      await Promise.allSettled(
        [...this.modelRuns].flatMap(([run, agent]) => (agent === kind ? [run] : []))
      )
      this.assertNotQuitting()
      const version = await install()
      // A start let go by the deadline may have put a session on the CLI just replaced.
      this.releaseAtIdle(kind)
      const text = t('chat.movedToUpdate', { agent: t(`accountsPage.vendor.${kind}`), version })
      for (const id of cut) if (this.runtimes.has(id)) this.notice(id, text)
    } finally {
      this.updating.delete(kind)
      settled.resolve()
      if (!this.quitting)
        for (const id of this.runningOf(kind)) {
          if (this.nextQueued(id))
            void this.drain(id).catch((error: unknown) => this.reportFailure(id, error))
          else if (cut.includes(id) && this.session(id).status === 'queued')
            this.setStatus(id, 'idle')
        }
    }
  }

  private runningOf(kind: AgentKind): string[] {
    return [...this.runtimes.keys()].filter((id) => this.session(id).agent === kind)
  }

  private updateRestartFacts(sessionId: string): UpdateRestartFacts {
    const { turn, activity, stoppedByOperator } = this.runtime(sessionId)
    const session = this.session(sessionId)
    const received = turn?.received || this.rootTurnActive(sessionId)
    return {
      turn: received ? 'received' : turn?.sent ? 'unreceived' : 'none',
      backgroundWork: activity.live,
      summarising:
        turn?.origins.some((origin) => origin === 'compact' || origin === 'handoff') ?? false,
      questionOpen: this.quickReplies.detachable(sessionId),
      waitsOnOperator: waitStopped(session.operatorWait),
      stoppedByOperator,
      closed: this.archived(sessionId) || session.supersededBy !== null
    }
  }

  // A session being removed or in a locked task runs no steps, and whoever holds it needs no process.
  private refusesSteps(sessionId: string): boolean {
    const session = this.deps.store.read(({ sessions }) =>
      sessions.find(({ id }) => id === sessionId)
    )
    return (
      !session ||
      session.removing === true ||
      this.removals.has(sessionId) ||
      this.lockedTasks.has(session.taskId)
    )
  }

  // Stops the session's process and queues what it carries on with; true when it cut work.
  private async stopForUpdate(sessionId: string): Promise<boolean> {
    const runtime = this.runtime(sessionId)
    const held = Promise.withResolvers<'held'>()
    runtime.onStartHeld = () => held.resolve('held')
    try {
      if (!this.refusesSteps(sessionId)) {
        const workOfCutTurn = await this.cutTurnForUpdate(sessionId)
        const released = await Promise.race([
          held.promise,
          this.transition(sessionId, () =>
            // A step that waited behind a held start finds the update over and the process current.
            this.updating.has(this.session(sessionId).agent)
              ? this.releaseForUpdate(sessionId, workOfCutTurn)
              : false
          )
        ])
        if (released !== 'held') return released
        // The session's step waits on a start the update holds, so its process stops outside it.
        await this.releaseAgent(sessionId)
        const facts = this.updateRestartFacts(sessionId)
        if (!workOfCutTurn || afterUpdate({ ...facts, turn: 'cut' }) !== 'continue') return false
        this.queueUpdateContinue(sessionId, workOfCutTurn)
        return true
      }
    } catch (error) {
      if (!this.refusesSteps(sessionId)) throw error
    } finally {
      delete runtime.onStartHeld
      runtime.resumesAfterUpdate = false
    }
    if (this.runtimes.has(sessionId)) await this.releaseAgent(sessionId)
    return false
  }

  // Asks a running turn to stop, so the agent saves the partial answer it continues from. Returns the
  // background work that ran with the turn, or null when no turn that goes on was cut.
  private async cutTurnForUpdate(sessionId: string): Promise<string[] | null> {
    const runtime = this.runtime(sessionId)
    const facts = this.updateRestartFacts(sessionId)
    const next = afterUpdate(facts)
    if (facts.turn !== 'received' || next === 'await-answer') return null
    const work = runtime.activity.items().map(stoppedWorkLine)
    let cut = true
    const off = this.onTurnEnd((event) => {
      if (event.sessionId === sessionId)
        cut = event.stopReason !== 'end_turn' && event.error === null
    })
    runtime.resumesAfterUpdate = next === 'continue'
    // A turn the agent runs on its own has no Moly turn for stopWork to wait on.
    const ownTurnEnds = runtime.turn?.sent ? null : this.turnEndsInGrace(sessionId)
    try {
      // A refused request leaves the turn running; releaseForUpdate ends it with the process.
      await this.stopWork(sessionId).catch((error: unknown) => {
        console.error('Asking a session to stop for an update failed', messageOf(error))
      })
      await ownTurnEnds
    } finally {
      off()
    }
    return cut && next === 'continue' ? work : null
  }

  private async releaseForUpdate(
    sessionId: string,
    workOfCutTurn: string[] | null
  ): Promise<boolean> {
    const runtime = this.runtime(sessionId)
    const facts = this.updateRestartFacts(sessionId)
    const next = afterUpdate(workOfCutTurn ? { ...facts, turn: 'cut' } : facts)
    const work = workOfCutTurn ?? runtime.activity.items().map(stoppedWorkLine)
    const turn = facts.turn === 'none' ? null : (runtime.turn ?? interruptedTurn())
    runtime.resumesAfterUpdate = next !== 'rest'
    if (next === 'await-answer') this.quickReplies.detach(sessionId)
    else if (!turn) await this.askBackgroundToStop(sessionId)
    const released = this.releaseAgent(sessionId)
    if (turn) {
      if (next === 'resend') this.deps.store.update((draft) => requeue(draft, turn.pendingIds))
      await this.endTurn(sessionId, 'cancelled', { turn, keepQueued: next === 'resend' })
    }
    if (next === 'continue') this.queueUpdateContinue(sessionId, work)
    else if (next !== 'rest') this.checkCodexResume(sessionId)
    await released
    return next !== 'rest' || turn !== null
  }

  private queueUpdateContinue(sessionId: string, work: string[]): void {
    const text = withStoppedWork(work, CONTINUE_PROMPT)
    const prompt = pendingPrompt(sessionId, text, 'continue', 'update')
    this.deps.store.update((draft) =>
      this.resetPromptQueue(draft, sessionId, [prompt], { placement: 'front', resume: false })
    )
    this.checkCodexResume(sessionId)
  }

  // Codex may refuse to resume encrypted reasoning cut mid-turn; the next turn's end checks it.
  private checkCodexResume(sessionId: string): void {
    if (this.session(sessionId).agent === 'codex') this.codexChecks.set(sessionId, false)
  }

  // An edit made outside any agent turn: it refuses while the task is locked or a session of the
  // task works, holds or waits, and holds the task alone while fn runs.
  async withTaskWrite<T>(taskId: string, fn: () => Promise<T>): Promise<T> {
    const state = this.deps.store.get()
    byId(state.tasks, taskId, 'task')
    this.assertTaskAvailable(taskId)
    const queued = this.writes.holders(taskId)
    const busy = taskSessions(state.sessions, taskId).find(
      ({ id }) => queued.includes(id) || this.isWorking(id)
    )
    if (busy) throw new Error(t('writes.busy', { label: busy.name }))
    const holderId = `edit:${randomUUID()}`
    if (this.writes.request(taskId, holderId, 'exclusive', false) === 'waiting') {
      this.writes.release(taskId, holderId)
      throw new Error(t('writes.editing'))
    }
    try {
      return await fn()
    } finally {
      this.writes.release(taskId, holderId)
      this.drainWaiting(taskId, holderId)
    }
  }

  // The orchestrator leads the work in the session's worktree through this session.
  markBuilder(sessionId: string): void {
    this.deps.store.update((draft) => {
      byId(draft.tasks, sessionIn(draft, sessionId).taskId, 'task').builderSessionId = sessionId
    })
  }

  // A session handed to the orchestrator is checked as its own builders are: the flow given takes the
  // place of any flow of the session's own, and its items still being built take the flow's steps.
  // None given turns the session's flow off for new work; its open items keep running under it.
  async takeSkillFlow(sessionId: string, skillFlow: SessionSkillFlow | null): Promise<void> {
    if (skillFlow) {
      const { projectId } = this.task(this.session(sessionId).taskId)
      await this.placeFlowSkills(this.taskProject(projectId).space.id, skillFlow.skills)
    }
    this.deps.store.update((draft) => {
      const session = sessionIn(draft, sessionId)
      if (!skillFlow) {
        turnFlowOff(session)
        return
      }
      session.skillFlow = skillFlow
      session.work = withBuildingSteps(session.work, skillFlow.skills)
    })
  }

  renameSession(sessionId: string, name: string): AppState {
    return this.deps.store.update((draft) => {
      const session = sessionIn(draft, sessionId)
      Object.assign(session, manualName(draft, session, name))
    })
  }

  // A session started from one whose title is still being asked for takes that title too.
  private async titleSession(sessionId: string, message: string): Promise<void> {
    const heirs = new Set([sessionId])
    this.titling.set(sessionId, heirs)
    const taskId = this.session(sessionId).taskId
    const names = (task: Task): boolean =>
      task.autoTitleSessionId !== undefined &&
      (heirs.has(task.autoTitleSessionId) || task.id === taskId)
    try {
      const title = await this.askTitle(sessionId, message)
      if (!title || this.quitting) return
      this.deps.store.update((draft) => {
        for (const task of draft.tasks) {
          if (names(task)) {
            task.title = title
            delete task.autoTitleSessionId
          }
        }
        for (const session of draft.sessions)
          if (heirs.has(session.id) && !session.nameSetByHand) session.name = title
      })
    } finally {
      if (!this.quitting)
        this.deps.store.update((draft) => {
          for (const task of draft.tasks) if (names(task)) delete task.autoTitleSessionId
        })
      this.titling.delete(sessionId)
    }
  }

  private tracked(runner: ModelRunner): ModelRunner {
    return (agent, args, o) => {
      const run = runner(agent, args, o)
      const ended = (): boolean => this.modelRuns.delete(run)
      this.modelRuns.set(run, agent)
      void run.then(ended, ended)
      return run
    }
  }

  private async askTitle(sessionId: string, message: string): Promise<string | null> {
    const runtime = this.runtime(sessionId)
    const { agent } = this.session(sessionId)
    const run = this.tracked(this.deps.runTitle ?? runModelCommand)
    const env = runtime.launched?.env
    // Any failure of the model call falls back to the message's first words.
    const asked = env
      ? await run(
          agent,
          modelArgs(
            agent,
            titleModel(agent, runtime.configOptions),
            titlePrompt(message),
            platform
          ),
          {
            env: modelEnv(env, platform),
            signal: this.quitSignal
          }
        ).then(cleanTitle, () => null)
      : null
    return asked ?? fallbackTitle(message)
  }

  notice(sessionId: string, text: string, signInAccountId?: string): void {
    this.runtime(sessionId).transcript.notice(text, signInAccountId)
  }

  /**
   * Tells the chat whose agent leads process group `group` that macOS refused it `service`. False
   * when no live agent leads that group.
   */
  folderAccessRefused(group: number, refusal: FolderRefusal): boolean {
    const runtime = [...this.runtimes.values()].find(
      ({ acp, starting }) => acp?.pid === group || starting?.acp?.pid === group
    )
    runtime?.transcript.folderAccessRefused(refusal)
    return runtime !== undefined
  }

  folderAccessOf(sessionId: string, noticeId: string): FolderAccess {
    return this.noticeTranscript(sessionId).folderNotice(noticeId).folderAccess
  }

  /** Runs `reset` for the notice's service, and only once it succeeds says the next access asks. */
  async askFolderAccessAgain(
    sessionId: string,
    noticeId: string,
    reset: (service: WatchedService) => Promise<void>
  ): Promise<void> {
    const transcript = this.noticeTranscript(sessionId)
    await reset(transcript.folderNotice(noticeId).folderAccess.service)
    transcript.folderAccessAskedAgain(noticeId, Date.now())
  }

  // A session without a runtime shows no chat, so it has no notice to act on.
  private noticeTranscript(sessionId: string): Transcript {
    const transcript = this.runtimes.get(sessionId)?.transcript
    if (!transcript) throw new Error(t('folderAccess.noticeGone'))
    return transcript
  }

  attachToolMedia(sessionId: string, toolCallId: string, media: HiggsfieldMedia[]): void {
    this.runtimes.get(sessionId)?.transcript.attachMedia(toolCallId, media)
  }

  dismissQuickReplies(sessionId: string, id: string): void {
    this.quickReplies.other(sessionId, id)
    this.syncWaiting(sessionId)
  }

  async sendQuickReply(sessionId: string, id: string, choice: number[]): Promise<PromptReceipt> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    if (!this.quickReplies.current(sessionId, id)) throw new Error(t('quickReplies.stale'))
    const texts = this.quickReplies.replyTexts(sessionId, choice)
    if (!texts) throw new Error(t('quickReplies.stale'))
    if (!this.quickReplies.canAnswer(sessionId))
      return this.sendPrompt(
        sessionId,
        this.quickReplies.restoredAnswer(sessionId, texts.join(', ')) ?? texts[0]
      )
    await this.runtime(sessionId).waitActions
    const secret = this.quickReplies.isSecret(sessionId)
    if (!this.quickReplies.answerChoice(sessionId, id, choice))
      throw new Error(t('quickReplies.stale'))
    await this.answerOperatorWait(sessionId)
    if (!secret)
      this.runtime(sessionId).transcript.injectUser([{ type: 'text', text: texts.join(', ') }])
    return {}
  }

  private async onQuestion(
    sessionId: string,
    request: CreateElicitationRequest,
    signal: AbortSignal
  ): Promise<CreateElicitationResponse> {
    if (!CreateElicitationRequest.isForm(request)) return { action: 'cancel' }
    const runtime = this.runtime(sessionId)
    const meta = codexMeta(request)
    const tool = runtime.transcript
      .view()
      .find(
        (item) =>
          item.kind === 'tool' &&
          item.id === ('toolCallId' in request ? request.toolCallId : undefined)
      )
    const nativeTool =
      tool?.kind === 'tool' &&
      ['AskUserQuestion', 'request_user_input'].includes(tool.toolName ?? tool.title)
    const properties = request.requestedSchema.properties
    const codexQuestion =
      this.session(sessionId).agent === 'codex' &&
      (meta.delivery === 'async' ||
        Object.values(properties ?? {}).some(
          (field) => typeof codexMeta(field).isSecret === 'boolean'
        ))
    if (!nativeTool && !codexQuestion) return { action: 'cancel' }
    if (runtime.turn) runtime.turn.received = true
    const response = this.quickReplies.ask(
      sessionId,
      request.requestedSchema,
      request.message,
      signal,
      meta.delivery !== 'async'
    )
    this.syncWaiting(sessionId)
    try {
      return await response
    } finally {
      this.syncWaiting(sessionId)
    }
  }

  private prepareReplies(sessionId: string, message: string): void {
    const runtime = this.runtime(sessionId)
    const env = runtime.launched?.env
    const session = this.session(sessionId)
    const model =
      currentValueOf(selectByCategory(runtime.configOptions, 'model')) ?? session.options.model
    if (!env || session.agent === 'grok') return
    const prompt = replyPrompt(runtime.transcript.view())
    const run = this.tracked(this.deps.runModel ?? runModelCommand)
    void this.quickReplies.generate(sessionId, message, (signal) =>
      run(
        session.agent,
        modelArgs(
          session.agent,
          model === DEFAULT_VALUE ? null : (model ?? null),
          prompt,
          platform
        ),
        {
          env: modelEnv(env, platform),
          signal: AbortSignal.any([signal, this.quitSignal])
        }
      )
    )
  }

  async sendPrompt(
    sessionId: string,
    text: string,
    images: PromptImage[] = []
  ): Promise<PromptReceipt> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    this.clearSpaceSwitchOffer(sessionId)
    if (text.trim() && this.quickReplies.canAnswer(sessionId)) {
      const imagesLine = tEnglish('prompts.answerImages')
      // Checked before the answer goes, so images that could not be queued leave the question open.
      if (images.length > 0) this.assertCanQueue(sessionId, 'user', imagesLine, images)
      await this.runtime(sessionId).waitActions
      const { transcript } = this.runtime(sessionId)
      const answerId = this.quickReplies.isSecret(sessionId)
        ? undefined
        : transcript.injectUser([{ type: 'text', text }])
      this.quickReplies.answer(sessionId, text)
      await this.answerOperatorWait(sessionId)
      if (images.length === 0) return {}
      // The answer has gone, so a late failure, such as saving the images, comes back in the
      // receipt: the caller returns the images but not the answer, which would go twice. Queueing
      // and steering leave an open form's next question alone.
      try {
        return await this.queueThenSteer(sessionId, imagesLine, images, (entryId) => {
          if (answerId) transcript.noteAnswerImages(answerId, images.length, entryId)
        })
      } catch (error) {
        return { imagesError: messageOf(error) }
      }
    }
    if (images.length > 0) this.quickReplies.cancel(sessionId)
    else this.quickReplies.dismiss(sessionId)
    const { queued, ...receipt } = await this.enqueue(sessionId, {
      origin: 'user',
      text,
      images,
      startsTurn: true
    })
    return queued ? { ...receipt, queued } : receipt
  }

  // A repeat for the same failed turn, such as a double click, gets the first call's receipt.
  async retryFailedTurn(sessionId: string, failedTurnId: string): Promise<PromptReceipt> {
    const { warning, queued } = await this.failedTurnRetries.run(
      sessionId,
      'retryFailedTurn',
      failedTurnId,
      () => this.runFailedTurn(sessionId, failedTurnId)
    )
    // Rebuilt without the repeated flag, so a repeat answers exactly as the first call did.
    return { ...(warning && { warning }), ...(queued && { queued }) }
  }

  private async runFailedTurn(sessionId: string, failedTurnId: string): Promise<PromptReceipt> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    this.assertNotArchived(sessionId)
    const { failedTurn, taskId, supersededBy } = this.session(sessionId)
    if (supersededBy) throw new Error(t('compact.readOnly'))
    this.assertTaskAvailable(taskId)
    assertTaskFolder(this.task(taskId).worktreePath)
    const kept = this.deps.store.read((state) =>
      state.pendingPrompts.some(
        (prompt) => prompt.sessionId === sessionId && prompt.status === 'failed'
      )
    )
    if (failedTurn?.id !== failedTurnId || (failedTurn.action === 'resend' && !kept))
      throw new Error(t('errors.failedTurnGone'))
    const warning = this.warningFor(taskId, sessionId)
    this.recovery.operatorPrompt(sessionId)
    let retried: PendingPrompt[] = []
    this.deps.store.update((draft) => {
      sessionIn(draft, sessionId).recoveryExhausted = false
      const failed = takeFailedTurn(draft, sessionId)
      retried =
        failedTurn.action === 'resend'
          ? failed.map((prompt) => ({ ...prompt, status: 'queued' as const }))
          : [pendingPrompt(sessionId, CONTINUE_PROMPT, 'continue')]
      this.resetPromptQueue(draft, sessionId, retried, { placement: 'front' })
    })
    this.runtime(sessionId).held = false
    await this.drain(sessionId).catch(() => undefined)
    const ids = new Set(retried.map(({ id }) => id))
    const sending = this.runtimes.get(sessionId)?.turn?.pendingIds ?? []
    const queued = this.deps.store.read((state) =>
      state.pendingPrompts.some(
        (prompt) => ids.has(prompt.id) && prompt.status === 'queued' && !sending.includes(prompt.id)
      )
    )
    return { ...warning, ...(queued && { queued: true }) }
  }

  async enqueue(sessionId: string, input: EnqueueInput): Promise<{ queued: boolean } & Warning> {
    const { receipt } = await this.enqueueEntry(sessionId, input)
    return receipt
  }

  // onStored runs as the entry is saved, before anything can send it.
  async enqueueEntry(
    sessionId: string,
    input: EnqueueInput,
    onStored?: (entryId: string) => void
  ): Promise<{ entryId: string; receipt: { queued: boolean } & Warning }> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    const images = input.images ?? []
    this.assertCanQueue(sessionId, input.origin, input.text, images)
    if (input.origin === 'user' && this.session(sessionId).operatorWait)
      await this.runtime(sessionId).waitActions
    const { taskId } = this.session(sessionId)
    const warning = this.warningFor(taskId, sessionId)
    const runtime = this.runtime(sessionId)
    this.quickReplies.dismiss(sessionId)
    const previous = this.stagingPrompts.get(sessionId)
    const staged = Promise.withResolvers<void>()
    this.stagingPrompts.set(sessionId, staged.promise)
    let stored: PendingPrompt['images'] = []
    const entry: PendingPrompt = {
      ...pendingPrompt(sessionId, input.text, input.origin, input.reason),
      images: [],
      process: input.process,
      kind: input.kind,
      fromSessionId: input.fromSessionId ?? null,
      startsTurn: input.startsTurn
    }
    let queued: boolean
    let signInWaitEnded = false
    try {
      if (previous) await previous
      stored = images.length > 0 ? await this.deps.images.save(images) : []
      this.assertNotQuitting()
      this.assertTaskAvailable(taskId)
      this.assertSessionAvailable(sessionId)
      assertTaskFolder(this.task(taskId).worktreePath)
      if (input.origin !== 'message') this.assertNotArchived(sessionId)
      if (this.session(sessionId).supersededBy) throw new Error(t('compact.readOnly'))
      entry.images = stored
      const runtime = this.runtime(sessionId)
      queued = Boolean(
        this.archived(sessionId) ||
        this.updating.has(this.session(sessionId).agent) ||
        runtime.ending ||
        runtime.turn ||
        runtime.starting ||
        this.creatingSessions.has(sessionId) ||
        this.rootTurnActive(sessionId) ||
        this.nextQueued(sessionId) ||
        this.promptEdits.has(sessionId) ||
        !input.startsTurn ||
        (input.origin !== 'user' && this.session(sessionId).pausedUntil)
      )
      if (input.origin === 'user' || input.origin === 'compact')
        this.recovery.operatorPrompt(sessionId)
      this.deps.store.update((draft) => {
        if (input.origin === 'user' || input.origin === 'compact') {
          const session = sessionIn(draft, sessionId)
          session.recoveryExhausted = false
          // The author's prompt goes ahead of the prompt held for sign-in, which follows it.
          signInWaitEnded = session.signInWait !== null
          const placement = signInWaitEnded ? 'front' : 'back'
          session.signInWait = null
          dropFailedTurn(draft, sessionId)
          this.resetPromptQueue(draft, sessionId, [entry], {
            placement,
            dropContinue:
              (this.recovery.has(sessionId) || Boolean(session.quitWork)) && !runtime.turn
          })
        } else draft.pendingPrompts.push(entry)
      })
      onStored?.(entry.id)
    } catch (error) {
      // update commits before its listener runs, so a listener failure can leave the prompt saved,
      // naming its files.
      if (
        stored.length > 0 &&
        !this.deps.store.read((state) =>
          state.pendingPrompts.some((prompt) => prompt.id === entry.id)
        )
      )
        this.deps.images.discard(stored)
      throw error
    } finally {
      staged.resolve()
      if (this.stagingPrompts.get(sessionId) === staged.promise)
        this.stagingPrompts.delete(sessionId)
    }
    if (input.origin === 'user') {
      if (this.session(sessionId).operatorWait) await this.answerOperatorWait(sessionId)
      runtime.waitPreviousReply = undefined
    }
    if (input.origin === 'user' || input.origin === 'compact') runtime.held = false
    // A fresh agent process reads whatever login is current instead of the one that failed.
    if (signInWaitEnded)
      void this.transition(sessionId, () => this.stopAdapter(sessionId)).catch((error: unknown) =>
        this.reportFailure(sessionId, error)
      )
    if (!this.creatingSessions.has(sessionId)) await this.drain(sessionId).catch(() => undefined)
    return {
      entryId: entry.id,
      receipt: { ...warning, queued: queued || this.session(sessionId).status === 'queued' }
    }
  }

  async cancel(sessionId: string): Promise<void> {
    this.assertSessionAvailable(sessionId)
    this.runtime(sessionId).stoppedByOperator = true
    this.publishBackground(sessionId)
    if (this.endSignInWait(sessionId)) {
      this.runtime(sessionId).held = true
      this.setStatus(sessionId, 'idle')
    }
    const recovering = this.recovery.has(sessionId)
    const handover = this.queuedEntries(sessionId).some((prompt) => prompt.origin === 'handover')
    if (handover || this.compactions.has(sessionId)) this.runtime(sessionId).held = true
    if (handover) {
      this.promptEdits.delete(sessionId)
      this.deps.store.update((draft) => {
        dropHandoverPrompts(draft, sessionId)
      })
      if (!this.compactions.has(sessionId)) this.noticeSavedHandover(sessionId)
    }
    this.deps.store.update((draft) =>
      this.resetPromptQueue(draft, sessionId, [], { resume: false })
    )
    const saving = this.runtime(sessionId).turn?.saving
    // Before the wait too, so a request whose paths are checked during it gets no automatic answer.
    this.dropPermissions(sessionId)
    if (saving) await saving.catch(() => undefined)
    this.dropPermissions(sessionId)
    const runtime = this.runtime(sessionId)
    const { acp, turn } = runtime
    if (!turn && recovering) this.setStatus(sessionId, 'idle')
    if (!turn && (this.startQueue.has(sessionId) || this.writeWaits.has(sessionId))) {
      const lead = composeTurn(this.queuedEntries(sessionId)).entries.at(-1)
      if (lead?.origin === 'compact') runtime.held = true
      if (lead)
        await this.endTurn(sessionId, 'cancelled', {
          turn: {
            pendingIds: [lead.id],
            origins: [lead.origin],
            composed: false,
            sent: false,
            policy: null,
            received: false
          }
        })
      if (this.startQueue.has(sessionId) && !this.nextQueued(sessionId))
        this.releaseStart(sessionId)
      return
    }
    if (turn?.sent || (!turn && this.rootTurnActive(sessionId))) {
      runtime.held = true
      await acp?.cancel()
      if (turn?.sent)
        await this.stopTurnThatIgnoredCancel(sessionId, turn, 'errors.cancelStoppedAgent')
      return
    }
    // A prompt still waiting for the adapter is withdrawn before dispatch sends it; composeTurn puts
    // the lead last, and the entries composed with it stay queued.
    if (turn) {
      runtime.held = true
      turn.pendingIds = turn.pendingIds.slice(-1)
      await this.settleTurn(sessionId, turn, 'cancelled')
    }
  }

  // A turn can sit in a long command that survives the cancel request. After the grace period the
  // agent process and its command are stopped, so the turn ends and nothing queued runs unasked.
  private async stopTurnThatIgnoredCancel(
    sessionId: string,
    turn: Turn,
    notice: StringKey,
    beforeStop?: () => void
  ): Promise<void> {
    const runtime = this.runtime(sessionId)
    if (runtime.turn !== turn) return
    if (await this.turnEndsInGrace(sessionId)) return
    await this.transition(sessionId, async () => {
      if (runtime.turn !== turn) return
      beforeStop?.()
      const stopped = this.stopAdapter(sessionId)
      await this.settleTurn(sessionId, turn, 'cancelled')
      await stopped
      this.notice(sessionId, t(notice))
    })
  }

  private async turnEndsInGrace(sessionId: string): Promise<boolean> {
    const ended = Promise.withResolvers<boolean>()
    const timer = setTimeout(() => ended.resolve(false), CANCEL_GRACE_MS)
    const off = this.onTurnEnd((event) => {
      if (event.sessionId === sessionId) ended.resolve(true)
    })
    try {
      return await ended.promise
    } finally {
      clearTimeout(timer)
      off()
    }
  }

  async setPromptEditing(sessionId: string, id: string, editing: boolean): Promise<void> {
    if (!editing) {
      if (this.promptEdits.get(sessionId) !== id) return
      this.promptEdits.delete(sessionId)
      await this.drain(sessionId)
      return
    }
    this.assertSessionAvailable(sessionId)
    this.assertUnclaimed(sessionId, id)
    this.assertNotLoading(sessionId, id)
    this.deps.store.read((state) => queuedPrompt(state.pendingPrompts, sessionId, id, ['handover']))
    this.promptEdits.set(sessionId, id)
  }

  async releasePromptEdits(): Promise<void> {
    const sessions = [...this.promptEdits.keys()]
    this.promptEdits.clear()
    await Promise.all(sessions.map((id) => this.drain(id)))
  }

  async editPrompt(sessionId: string, id: string, text: string): Promise<void> {
    this.assertSessionAvailable(sessionId)
    this.assertUnclaimed(sessionId, id)
    this.assertNotLoading(sessionId, id)
    const prompt = this.deps.store.read((state) =>
      queuedPrompt(state.pendingPrompts, sessionId, id, ['user', 'handover'])
    )
    const edited = editChips(prompt.text, text, prompt.images)
    if (!edited.text.trim() && !edited.items.length) throw new Error(t('errors.emptyPrompt'))
    if (prompt.origin === 'handover') {
      const file = this.session(sessionId).handoverFile
      if (!file) throw new Error(t('compact.missingFile'))
      const rendererHolds = this.promptEdits.get(sessionId) === id
      this.promptEdits.set(sessionId, id)
      this.savingPrompts.add(sessionId)
      try {
        await this.writeHandover(file, edited.text)
      } catch (error) {
        this.savingPrompts.delete(sessionId)
        if (!rendererHolds && this.promptEdits.get(sessionId) === id)
          this.promptEdits.delete(sessionId)
        void this.drain(sessionId).catch(() => undefined)
        throw error
      }
      this.savingPrompts.delete(sessionId)
    }
    if (this.deps.store.read((state) => state.pendingPrompts.some((item) => item.id === id))) {
      this.deps.store.update((draft) => {
        const queued = queuedPrompt(draft.pendingPrompts, sessionId, id, ['user', 'handover'])
        queued.text = edited.text
        queued.images = edited.items
      })
    }
    if (prompt.origin === 'handover') {
      this.promptEdits.delete(sessionId)
      await this.drain(sessionId)
    }
  }

  async movePrompt(sessionId: string, id: string, beforeId: string | null): Promise<void> {
    this.assertSessionAvailable(sessionId)
    this.assertUnclaimed(sessionId, id)
    this.assertNotLoading(sessionId, id)
    if (beforeId) {
      this.assertUnclaimed(sessionId, beforeId)
      this.assertNotLoading(sessionId, beforeId)
    }
    this.deps.store.update((draft) => {
      draft.pendingPrompts = movePrompt(draft.pendingPrompts, sessionId, id, beforeId)
    })
  }

  async sendQueuedMessage(sessionId: string, id: string): Promise<void> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    this.assertNotArchived(sessionId)
    this.assertUnclaimed(sessionId, id)
    this.assertNotLoading(sessionId, id)
    if (this.session(sessionId).supersededBy) throw new Error(t('compact.readOnly'))
    const runtime = this.runtime(sessionId)
    this.recovery.operatorPrompt(sessionId)
    this.deps.store.update((draft) => {
      sessionIn(draft, sessionId).recoveryExhausted = false
      this.resetPromptQueue(draft, sessionId, [], {
        dropContinue: this.recovery.has(sessionId) && !runtime.turn
      })
      queuedPrompt(draft.pendingPrompts, sessionId, id, ['message']).startsTurn = true
      draft.pendingPrompts = promoteToNext(draft.pendingPrompts, sessionId, id, ['message'])
    })
    runtime.held = false
    await this.drain(sessionId)
  }

  async deletePrompt(sessionId: string, id: string): Promise<void> {
    this.assertSessionAvailable(sessionId)
    this.assertUnclaimed(sessionId, id)
    const prompt = this.deps.store.read((state) =>
      queuedPrompt(state.pendingPrompts, sessionId, id, ['user', 'compact', 'handover', 'message'])
    )
    const { turn } = this.runtime(sessionId)
    if (turn?.pendingIds.includes(id) && !turn.sent) {
      turn.pendingIds = [id]
      await this.settleTurn(sessionId, turn, 'cancelled')
    } else {
      this.deps.store.update((draft) => {
        draft.pendingPrompts = draft.pendingPrompts.filter((prompt) => prompt.id !== id)
      })
    }
    this.dropWaitingAnswerImages(sessionId)
    if (this.promptEdits.get(sessionId) === id) this.promptEdits.delete(sessionId)
    if (prompt.origin === 'handover') this.noticeSavedHandover(sessionId)
    if (prompt.origin === 'compact') this.compactWaiters.get(sessionId)?.({ mode: 'cancelled' })
    if (this.queuedEntries(sessionId).length === 0 && this.endSignInWait(sessionId))
      this.setStatus(sessionId, 'idle')
    if (this.startQueue.has(sessionId) && !this.nextQueued(sessionId)) this.releaseStart(sessionId)
    if (!this.runtime(sessionId).turn) void this.drain(sessionId).catch(() => undefined)
  }

  async steerPrompt(sessionId: string, id: string): Promise<void> {
    this.assertSessionAvailable(sessionId)
    this.assertUnclaimed(sessionId, id)
    this.assertNotLoading(sessionId, id)
    const prompt = this.deps.store.read((state) =>
      queuedPrompt(state.pendingPrompts, sessionId, id)
    )
    await this.steerQueuedPrompt(sessionId, prompt)
  }

  private async steerQueuedPrompt(sessionId: string, prompt: PendingPrompt): Promise<void> {
    this.assertNotQuitting()
    const id = prompt.id
    const runtime = this.runtime(sessionId)
    const { acp } = runtime
    const { acpSessionId } = this.session(sessionId)
    if (!acp || !acpSessionId || !supportsSteering(acp) || isGoalCommand(prompt.text)) {
      throw new Error(t('errors.steerUnavailable'))
    }
    if (prompt.images.length > 0 && acceptsImages(acp) !== true)
      throw this.imagesRefused(sessionId, 'unsupported')
    runtime.steering.add(id)
    clearReaper(runtime)
    try {
      const images = prompt.images.length > 0 ? await this.deps.images.load(prompt.images) : []
      this.assertNotQuitting()
      if (runtime.acp !== acp) throw new Error(t('errors.steerFailed'))
      const content = promptBlocks(prompt.text, images)
      if (!requestFits(prompt.text, images)) throw new Error(t('errors.images.promptTooLarge'))
      let cause: unknown
      const result = await acp
        .ext('_session/steering', {
          sessionId: acpSessionId,
          prompt: content,
          _meta: { steering: { idleBehavior: 'promptRequired' } }
        })
        .catch((error: unknown) => {
          cause = error
          return undefined
        })
      const outcome = runtime.acp === acp && !this.quitting ? asRecord(result)?.outcome : undefined
      const delivered = outcome === 'injected' || outcome === 'promptRequired'
      // Claude sends no echo and Codex echoes only to an ACP v2 client, so the transcript adds it.
      if (outcome === 'injected') {
        this.deps.store.update((draft) => {
          draft.pendingPrompts = draft.pendingPrompts.filter((item) => item.id !== id)
        })
        runtime.transcript.injectUser(content)
        runtime.transcript.answerImagesSent(id)
      } else if (outcome === 'promptRequired') {
        this.deps.store.update((draft) => {
          draft.pendingPrompts = promoteToNext(draft.pendingPrompts, sessionId, id, [prompt.origin])
        })
      }
      if (!delivered) throw new Error(t('errors.steerFailed'), { cause })
    } finally {
      runtime.steering.delete(id)
      // A turn can end while the steering request still owns an inbox entry.
      if (!this.quitting)
        void this.transition(sessionId, async () => {
          // A pending turn end runs the waiters itself.
          if (runtime.ending === null) await this.runIdleWaiters(sessionId)
          // A waiter refused while this request ran gets no other wake once its prompt is consumed.
          if (!runtime.turn) this.drainWaiting(this.session(sessionId).taskId, sessionId)
          void this.drain(sessionId).catch(() => undefined)
          if (!runtime.turn) this.armReaper(sessionId)
        }).catch((error: unknown) => this.reportFailure(sessionId, error))
    }
  }

  // An entry already claimed by a dispatch or a steer is on its way and is left alone.
  private async steerIfWaiting(sessionId: string, entryId: string): Promise<void> {
    const runtime = this.runtime(sessionId)
    const { acp } = runtime
    const prompt = this.deps.store.read((state) =>
      state.pendingPrompts.find(({ id, status }) => id === entryId && status === 'queued')
    )
    if (!prompt || !acp || !supportsSteering(acp) || isGoalCommand(prompt.text)) return
    if (runtime.steering.has(entryId) || this.isComposing(sessionId, entryId)) return
    await this.steerQueuedPrompt(sessionId, prompt)
  }

  // The adapter's deny carries fixed words, so the reason follows it as a prompt steered into the
  // same turn.
  async denyWithReason(
    sessionId: string,
    requestId: string,
    text: string,
    images: PromptImage[] = []
  ): Promise<PromptReceipt> {
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    const pending = this.permissions.get(requestId)
    if (pending && pending.request.sessionId !== sessionId)
      throw new Error(t('errors.permissions.otherSession'))
    if (pending) this.respondPermission(requestId, pickOptionId(pending.request.options, 'reject'))
    this.clearSpaceSwitchOffer(sessionId)
    if (images.length > 0) this.quickReplies.cancel(sessionId)
    return this.queueThenSteer(sessionId, text, images)
  }

  // Follows a deny or an answer that has already gone, so a failed steer leaves the prompt queued
  // and comes back as a message rather than an error.
  private async queueThenSteer(
    sessionId: string,
    text: string,
    images: PromptImage[],
    onStored?: (entryId: string) => void
  ): Promise<PromptReceipt> {
    const { entryId, receipt } = await this.enqueueEntry(
      sessionId,
      { origin: 'user', text, images, startsTurn: true },
      onStored
    )
    const { warning } = receipt
    if (!receipt.queued) return { warning }
    try {
      await this.steerIfWaiting(sessionId, entryId)
      return { warning }
    } catch (error) {
      return { warning, steerError: messageOf(error) }
    }
  }

  // Only the output the agent reported for this session's own task is read, never a caller's path.
  async taskOutput(sessionId: string, taskId: string): Promise<string> {
    this.assertSessionAvailable(sessionId)
    const source = this.runtime(sessionId).activity.outputOf(taskId)
    if (!source) return ''
    return 'file' in source ? readFileTail(source.file) : source.text
  }

  async askTask(sessionId: string, taskId: string): Promise<void> {
    this.assertSessionAvailable(sessionId)
    const { activity } = this.runtime(sessionId)
    const task = activity.items().find(({ id, kind }) => id === taskId && kind === 'task')
    if (!task) throw new Error(t('errors.askTaskEnded'))
    const { entryId, receipt } = await this.enqueueEntry(sessionId, {
      origin: 'user',
      text: tEnglish('prompts.askBackground', { name: task.name || kindLabelOf(task, tEnglish) }),
      startsTurn: true
    })
    if (!receipt.queued) return
    try {
      await this.steerIfWaiting(sessionId, entryId)
    } catch (error) {
      await this.deletePrompt(sessionId, entryId)
      throw error
    }
  }

  // A stop the agent refuses for a task that already ended is no failure: its end is on the strip.
  async stopTask(sessionId: string, taskId: string): Promise<void> {
    this.assertSessionAvailable(sessionId)
    const { acp, activity } = this.runtime(sessionId)
    const { acpSessionId } = this.session(sessionId)
    if (!acp || !acpSessionId || !activity.canStop(taskId)) {
      throw new Error(t('errors.stopTaskFailed'))
    }
    let cause: unknown
    const result = await acp
      .ext('_session/async_task/stop', { sessionId: acpSessionId, asyncTaskId: taskId })
      .catch((error: unknown) => {
        cause = error
        return undefined
      })
    if (asRecord(result)?.stopped === true || !activity.canStop(taskId)) return
    const task = activity.items().find(({ id }) => id === taskId)
    // A shell command runs inside the turn: ending the turn stops it. Other tasks outlive the turn.
    if (task?.taskType === 'shell' && this.runtime(sessionId).turn?.sent) {
      await this.cancel(sessionId)
    }
    if (activity.canStop(taskId)) {
      const name = task?.name || taskId
      throw new Error(t('errors.stopTaskStillRunning', { name }), { cause })
    }
  }

  // Keeps going past a failed stop and rethrows the first.
  async stopBackground(sessionId: string, sessionIds: string[], taskIds: string[]): Promise<void> {
    const from = this.session(sessionId).name
    const children = this.deps.store.read((state) =>
      state.sessions.filter(
        (child) =>
          sessionIds.includes(child.id) &&
          child.spawnedBySessionId === sessionId &&
          sessionWorking(child)
      )
    )
    const [sessionResults, taskResults] = await this.runtime(
      sessionId
    ).transcript.withoutTaskStopNotices(() =>
      Promise.all([
        Promise.allSettled(children.map(({ id }) => this.cancel(id))),
        Promise.allSettled(taskIds.map((id) => this.stopTask(sessionId, id)))
      ])
    )
    const names: string[] = []
    sessionResults.forEach((result, index) => {
      if (result.status !== 'fulfilled') return
      names.push(children[index].name)
      this.notice(children[index].id, t('chat.stoppedFromSession', { name: from }))
    })
    const tasks = taskResults.filter(({ status }) => status === 'fulfilled').length
    if (names.length + tasks > 0) {
      this.notice(sessionId, t('chat.backgroundStopped', { work: stoppedWork(names, tasks) }))
    }
    const failed = [...sessionResults, ...taskResults].find(
      (result): result is PromiseRejectedResult => result.status === 'rejected'
    )
    if (failed) throw failed.reason
  }

  private assertCanQueue(
    sessionId: string,
    origin: EnqueueInput['origin'],
    text: string,
    images: PromptImage[]
  ): void {
    if (origin !== 'message') this.assertNotArchived(sessionId)
    const { taskId, supersededBy } = this.session(sessionId)
    if (supersededBy) throw new Error(t('compact.readOnly'))
    this.assertTaskAvailable(taskId)
    assertTaskFolder(this.task(taskId).worktreePath)
    if (images.length === 0) return
    if (acceptsImages(this.runtime(sessionId).acp) === false)
      throw this.imagesRefused(sessionId, 'unsupported')
    if (!requestFits(text, images)) throw new Error(t('errors.images.promptTooLarge'))
  }

  private imagesRefused(sessionId: string, key: 'unsupported' | 'unsupportedQueued'): Error {
    return new Error(
      t(`errors.images.${key}`, { agent: t(`vendor.${this.session(sessionId).agent}`) })
    )
  }

  private isComposing(sessionId: string, id: string): boolean {
    const { turn } = this.runtime(sessionId)
    return !!turn?.composed && !turn.sent && turn.pendingIds.includes(id)
  }

  private assertNotLoading(sessionId: string, id: string): void {
    if (this.isComposing(sessionId, id)) throw new Error(t('errors.promptClaimed'))
  }

  private assertUnclaimed(sessionId: string, id: string): void {
    if (this.runtime(sessionId).steering.has(id)) throw new Error(t('errors.promptClaimed'))
  }

  // State records a policy only once the agent runs with it, so it never shows less access than
  // the agent has. An agent whose policy could not be stored is stopped; its next start applies
  // the stored one.
  async setPolicy(sessionId: string, policy: PermissionPolicy): Promise<void> {
    await this.transition(sessionId, async () => {
      const runtime = this.runtime(sessionId)
      const session = this.session(sessionId)
      const changed = session.policy !== policy
      if (runtime.acp) await this.applyMode(sessionId, runtime.acp, policy)
      try {
        this.deps.store.update((draft) => {
          sessionIn(draft, sessionId).policy = policy
        })
      } catch (error) {
        this.stopAdapter(sessionId)
        this.deps.emit({ type: 'session-capabilities', sessionId, steering: false })
        throw error
      }
      this.publishRunningPolicy(sessionId)
      if (changed && session.agent === 'codex' && runtime.turn?.sent)
        this.notice(sessionId, t('chat.permissionsNextTurn', modeLabels('codex', policy)))
    })
  }

  // A space's policy also reaches the sessions it already has, and the space records it only
  // once all of them run with it. A session added meanwhile took the old policy, so it is changed
  // too. When one refuses, the others go back to the policy they had; one that cannot go back keeps
  // the policy it runs with, which its own state shows and the error names.
  async setSpacePolicy(spaceId: string, policy: PermissionPolicy): Promise<void> {
    return this.spacePolicyGuard.run(spaceId, async () => {
      const changed: Session[] = []
      try {
        for (;;) {
          const added = this.deps.store
            .read((state) => sessionsInSpace(state, spaceId))
            .filter(({ id }) => !changed.some((session) => session.id === id))
          if (added.length === 0) break
          const results = await Promise.allSettled(
            added.map((session) => this.setPolicy(session.id, policy))
          )
          changed.push(...added.filter((_, index) => results[index].status === 'fulfilled'))
          const refused = results.find((result) => result.status === 'rejected')
          if (refused) throw refused.reason
        }
        this.deps.store.update((draft) => {
          byId(draft.spaces, spaceId, 'space').permissionPolicy = policy
        })
      } catch (error) {
        const restored = await Promise.allSettled(
          changed.map((session) => this.setPolicy(session.id, session.policy))
        )
        const key = restored.some((result) => result.status === 'rejected')
          ? 'errors.spacePolicyPartlyKept'
          : 'errors.spacePolicyRefused'
        throw new Error(t(key, { message: messageOf(error) }), { cause: error })
      }
    })
  }

  respondPermission(requestId: string, optionId: string | null): void {
    const pending = this.permissions.get(requestId)
    // Already answered, cancelled or dropped by an adapter exit.
    if (!pending) return
    if (
      optionId !== null &&
      !pending.request.options.some((option) => option.optionId === optionId)
    )
      throw new Error(t('errors.permissions.optionNotOffered'))
    this.permissions.delete(requestId)
    const turn = this.runtime(pending.request.sessionId).turn
    if (optionId === null && turn) turn.continuationBlocked = true
    this.syncWaiting(pending.request.sessionId)
    pending.resolve({
      outcome: optionId === null ? { outcome: 'cancelled' } : { outcome: 'selected', optionId }
    })
    this.deps.emit({ type: 'permission-resolved', requestId, sessionId: pending.request.sessionId })
  }

  readHandover(file: string): Promise<string> {
    return readHandover(this.deps.handoffsDir, file)
  }

  async readHandoverIfPresent(file: string): Promise<string | undefined> {
    try {
      return await this.readHandover(file)
    } catch (error) {
      if (error instanceof Error && hasCode(error.cause, 'ENOENT')) return undefined
      throw error
    }
  }

  writeHandover(file: string, text: string): Promise<void> {
    return writeHandover(this.deps.handoffsDir, file, text)
  }

  compact(
    sessionId: string,
    options: { mode: CompactMode } = { mode: 'smart' }
  ): Promise<CompactResult> {
    try {
      this.assertSessionAvailable(sessionId)
    } catch (error) {
      return Promise.reject(error)
    }
    if (this.compactions.has(sessionId))
      return Promise.reject(new Error(t('compact.alreadyCompacting')))
    const result = this.compactTurn(sessionId, options.mode)
    this.compactions.add(sessionId)
    void result.finally(() => this.compactions.delete(sessionId)).catch(() => undefined)
    return result
  }

  private resetPromptQueue(
    draft: AppState,
    sessionId: string,
    prompts: PendingPrompt[] = [],
    {
      placement = 'back',
      dropContinue = true,
      resume = true
    }: {
      placement?: 'front' | 'back'
      dropContinue?: boolean
      resume?: boolean
    } = {}
  ): void {
    this.recovery.clear(sessionId)
    const session = sessionIn(draft, sessionId)
    session.waitingForConnection = false
    if (resume) {
      session.pausedUntil = null
      session.limitHit = null
      delete session.quitWork
      session.continuationBlocked = waitStopped(session.operatorWait)
    }
    if (dropContinue) dropContinuePrompts(draft, sessionId)
    if (placement === 'front') draft.pendingPrompts.unshift(...prompts)
    else draft.pendingPrompts.push(...prompts)
  }

  private async compactTurn(sessionId: string, mode: CompactMode): Promise<CompactResult> {
    let phase: CompactPhase =
      mode === 'native'
        ? { step: 'native', saved: false, fallback: false }
        : { step: 'handover', mode }
    let handoverFile: string | null = null
    const queueNext = (prompts: PendingPrompt[]): void => {
      this.runtime(sessionId).held = false
      this.deps.store.update((draft) =>
        this.resetPromptQueue(draft, sessionId, prompts, { placement: 'front' })
      )
    }
    const nativePrompt = (): PendingPrompt => ({
      ...pendingPrompt(sessionId, '/compact', 'compact'),
      kind: 'native'
    })
    const result = Promise.withResolvers<CompactResult>()
    this.compactWaiters.set(sessionId, result.resolve)
    const onQuit = (): void => {
      if (mode !== 'native') this.setCompactOutcome(sessionId, { status: 'stopped' })
      result.reject(this.quitSignal.reason)
    }
    this.quitSignal.addEventListener('abort', onQuit, { once: true })
    const unsubscribe = this.onTurnEnd(async (event) => {
      if (event.sessionId !== sessionId || !event.origins.includes('compact')) return
      if (this.quitting) return
      try {
        const action = compactAction(phase, {
          cancelled: event.stopReason === 'cancelled',
          held: this.runtime(sessionId).held,
          failed: Boolean(event.error),
          complete: event.stopReason === 'end_turn',
          longEnough: event.finalMessage.trim().length >= SMART_COMPACT_MIN_CHARS
        })
        switch (action) {
          case 'stop':
            result.resolve({ mode: 'cancelled' })
            break
          case 'continue':
            this.deps.store.update((draft) => this.resetPromptQueue(draft, sessionId))
            if (!handoverFile) throw new Error(t('compact.missingFile'))
            if (event.error)
              this.notice(sessionId, t('compact.nativeFailed', { message: messageOf(event.error) }))
            else if (event.stopReason !== 'end_turn')
              this.notice(sessionId, t('compact.nativeInterrupted'))
            result.resolve({ mode: 'handover', sessionId, file: handoverFile })
            break
          case 'fail':
            throw event.error
          case 'finish':
            if (phase.step === 'native' && phase.fallback)
              this.setCompactOutcome(sessionId, { status: 'native' })
            result.resolve({ mode: 'native' })
            break
          case 'fallback':
            phase = { step: 'native', saved: false, fallback: true }
            this.setCompactOutcome(sessionId, { status: 'fallback' })
            queueNext([nativePrompt()])
            break
          case 'save':
          case 'fresh': {
            const file = await saveHandover(this.deps.handoffsDir, sessionId, event.finalMessage)
            if (action === 'fresh') {
              const successor = await this.continueInFreshSession(
                sessionId,
                file,
                t('compact.freshContext'),
                true
              )
              result.resolve({ mode: 'handover', sessionId: successor.id, file })
            } else {
              handoverFile = file
              this.deps.store.update((draft) => {
                sessionIn(draft, sessionId).handoverFile = file
              })
              phase = { step: 'native', saved: true, fallback: false }
              if (this.runtime(sessionId).held && !this.quitting) {
                result.resolve({ mode: 'cancelled' })
                break
              }
              const continuation = pendingPrompt(sessionId, event.finalMessage, 'handover')
              continuation.process = 'continuation'
              this.deps.store.update((draft) => {
                this.resetPromptQueue(draft, sessionId, [nativePrompt(), continuation], {
                  placement: 'front'
                })
              })
              this.setCompactOutcome(sessionId, { status: this.quitting ? 'stopped' : 'written' })
            }
            break
          }
        }
      } catch (error) {
        if (mode !== 'native') this.setCompactOutcome(sessionId, { status: 'failed' })
        result.reject(error)
      }
    })
    let compacted: CompactResult
    try {
      const queued = this.enqueue(sessionId, {
        origin: 'compact',
        kind: mode,
        process: mode === 'native' ? undefined : 'handover',
        text:
          mode === 'native'
            ? '/compact'
            : tEnglish('prompts.handover', {
                target: tEnglish(mode === 'fresh' ? 'prompts.freshTarget' : 'prompts.smartTarget')
              }),
        startsTurn: true
      })
      ;[compacted] = await Promise.all([result.promise, queued])
      if (compacted.mode === 'cancelled') {
        if (mode !== 'native') this.setCompactOutcome(sessionId, { status: 'stopped' })
        if (phase.step === 'native' && phase.saved) {
          this.promptEdits.delete(sessionId)
          this.deps.store.update((draft) => {
            dropHandoverPrompts(draft, sessionId)
          })
          this.noticeSavedHandover(sessionId)
        }
      }
    } finally {
      unsubscribe()
      this.compactWaiters.delete(sessionId)
      this.quitSignal.removeEventListener('abort', onQuit)
      if (!this.quitting)
        this.deps.store.update((draft) => {
          draft.pendingPrompts = draft.pendingPrompts.filter(
            (prompt) => !(prompt.sessionId === sessionId && prompt.origin === 'compact')
          )
        })
    }
    return compacted
  }

  private noticeSavedHandover(sessionId: string): void {
    const file = this.session(sessionId).handoverFile
    if (file) this.notice(sessionId, t('compact.savedStopped', { file }))
  }

  private setCompactOutcome(sessionId: string, outcome: CompactOutcome): void {
    const previous = this.session(sessionId).promptOrigins.findLast(
      (entry) => entry.process === 'handover'
    )?.compactOutcome
    const merged = { ...previous, ...outcome }
    this.deps.store.update((draft) => {
      const entry = sessionIn(draft, sessionId).promptOrigins.findLast(
        (entry) => entry.process === 'handover'
      )
      if (entry) entry.compactOutcome = merged
    })
    this.runtime(sessionId).transcript.setCompactOutcome(merged)
  }

  // Called inside the old session's transition; the successor has its own lifecycle chain.
  private async continueInFreshSession(
    sessionId: string,
    file: string | null,
    notice: string,
    compact = false
  ): Promise<Session> {
    this.assertNotQuitting()
    const old = this.session(sessionId)
    const successor = buildSession(
      this.deps.store.get(),
      this.task(old.taskId),
      old.agent,
      {
        accountId: old.accountId,
        spawnedBySessionId: old.spawnedBySessionId ?? undefined,
        policy: old.policy,
        optionValues: old.options,
        frontend: old.frontend,
        namedAfter: old.id
      },
      randomUUID(),
      new Date().toISOString()
    )
    successor.handoverFile = file
    this.titling.get(old.id)?.add(successor.id)
    const continuation = pendingPrompt(
      successor.id,
      file
        ? `${tEnglish('prompts.continueFromHandover', { file })} ${tEnglish('prompts.continueAfterCompact')}`
        : tEnglish('prompts.continueAfterCompact'),
      'continue'
    )
    continuation.process = 'continuation'
    this.deps.store.update((draft) => {
      draft.sessions.push(successor)
    })
    this.runtime(successor.id).takesOverFrom = sessionId
    try {
      await this.openLive(successor.id)
    } catch (error) {
      await this.stopAdapter(successor.id)
      this.forgetSessions(new Set([successor.id]))
      throw error
    }
    delete this.runtime(successor.id).takesOverFrom
    this.deps.store.update((draft) => {
      const source = sessionIn(draft, sessionId)
      sessionIn(draft, successor.id).preview = source.preview
      source.preview = null
      handOn(draft, sessionId, successor.id)
      source.deleteAfter = sessionDeletionDate()
      source.status = 'stopped'
      source.waitingForConnection = false
      source.pausedUntil = null
      source.limitHit = null
      source.frontend = false
      const moved = draft.pendingPrompts.filter(
        (p) => p.sessionId === sessionId && p.status === 'queued' && p.origin !== 'compact'
      )
      draft.pendingPrompts = draft.pendingPrompts.filter((p) => p.sessionId !== sessionId)
      draft.pendingPrompts.push(
        continuation,
        ...moved.map((p) => ({ ...p, sessionId: successor.id }))
      )
    })
    this.dropWaitingAnswerImages(sessionId)
    this.setActivity(sessionId, { turnStartedAt: undefined })
    if (compact) this.setCompactOutcome(sessionId, { status: 'written', sessionId: successor.id })
    this.runtime(sessionId).turn = null
    await this.stopAdapter(sessionId)
    this.endHold(sessionId)
    this.notice(successor.id, notice)
    await this.drain(successor.id).catch(() => undefined)
    return this.session(successor.id)
  }

  async savedSummary(sessionId: string): Promise<string> {
    const old = this.session(sessionId)
    let summary =
      transcriptDigest(this.transcriptSnapshot(sessionId)) ||
      (await readDigest(this.deps.handoffsDir, sessionId))
    if (!summary && old.handoverFile)
      summary = (await this.readHandoverIfPresent(old.handoverFile)) ?? null
    return summary ?? ''
  }

  private async recoverSession(sessionId: string): Promise<void> {
    const summary = await this.savedSummary(sessionId)
    const entry = this.deps.store.read((state) =>
      state.pendingPrompts.find(
        (prompt) =>
          prompt.sessionId === sessionId &&
          prompt.status === 'queued' &&
          prompt.origin === 'handoff'
      )
    )
    if (entry) {
      await this.endTurn(sessionId, 'end_turn', {
        turn: {
          pendingIds: [entry.id],
          origins: ['handoff'],
          composed: false,
          sent: false,
          policy: null,
          received: false
        },
        recoveredSummary: summary
      })
      return
    }
    const file = summary ? await saveHandover(this.deps.handoffsDir, sessionId, summary) : null
    const successor = await this.continueInFreshSession(
      sessionId,
      file,
      t(file ? 'compact.recovered' : 'compact.recoveredFresh'),
      this.compactWaiters.has(sessionId)
    )
    this.compactWaiters.get(sessionId)?.({ mode: 'handover', sessionId: successor.id, file })
  }

  // Goal work is an owned turn, so it goes through the queue like any prompt; only Codex's clear
  // is an RPC that needs no turn.
  async controlGoal(sessionId: string, action: GoalAction): Promise<PromptReceipt> {
    const { agent, taskId } = this.session(sessionId)
    const prompt = goalPrompt(agent, action)
    if (prompt !== null) return this.sendPrompt(sessionId, prompt)
    const acp = await this.openLive(sessionId)
    if (!acp) throw new Error(t('compact.readOnly'))
    if ('reason' in acp) throw new Error(t('errors.goalClearRefused', { reason: acp.reason }))
    const { acpSessionId } = this.session(sessionId)
    if (!acpSessionId) throw new Error(t('errors.goalClearFailed'))
    await acp
      .ext('_session/goal', { sessionId: acpSessionId, action: 'clear' })
      .catch((cause: unknown): never => {
        throw new Error(t('errors.goalClearFailed'), { cause })
      })
    return this.warningFor(taskId, sessionId)
  }

  markSeen(sessionId: string): void {
    if (!this.session(sessionId).unread) return
    this.deps.store.update((draft) => {
      sessionIn(draft, sessionId).unread = false
    })
  }

  async setOption(sessionId: string, configId: string, value: string): Promise<void> {
    await this.transition(sessionId, async () => {
      const { acp } = this.runtime(sessionId)
      if (acp) await this.applyOption(sessionId, acp, configId, value)
      this.deps.store.update((draft) => {
        sessionIn(draft, sessionId).options[configId] = value
      })
    })
  }

  // Only on a running agent that offers the choice, and never saved: a beforeStart handler gives
  // it again at the next start.
  async setOfferedOption(sessionId: string, configId: string, value: string): Promise<void> {
    await this.transition(sessionId, async () => {
      const { acp, configOptions } = this.runtime(sessionId)
      if (acp && offersChoice(configOptions, configId, value))
        await this.applyOption(sessionId, acp, configId, value)
    })
  }

  private async applyOption(
    sessionId: string,
    acp: AcpSession,
    configId: string,
    value: string
  ): Promise<void> {
    this.storeConfigOptions(sessionId, await acp.setConfigOption(configId, value))
    const session = this.session(sessionId)
    const reported = modeOf(this.runtime(sessionId).configOptions)
    const modes = MODE_FOR_POLICY[session.agent]
    if (modes !== null && reported !== modes[session.policy] && reported !== CLAUDE_PLAN_MODE)
      await this.restoreMode(sessionId, acp)
  }

  // Only a live adapter's choices are current.
  getOptions(sessionId: string): SessionConfigOption[] {
    const runtime = this.runtimes.get(sessionId)
    return runtime?.acp ? structuredClone(runtime.configOptions) : []
  }

  getPendingAttention(): Omit<PendingAttention, 'switchOffers'> {
    return structuredClone({
      spaceSwitchOffers: Object.fromEntries(this.spaceSwitchOffers),
      quickReplies: this.quickReplies.snapshot(),
      requests: [...this.permissions.values()].map((pending) => pending.request),
      errors: this.sessionErrors,
      liveActivities: Object.fromEntries(this.liveActivities),
      runningPolicies: Object.fromEntries(
        [...this.runtimes].flatMap(([id, { publishedRunningPolicy }]) =>
          publishedRunningPolicy ? [[id, publishedRunningPolicy]] : []
        )
      ),
      steering: Object.fromEntries(
        [...this.runtimes].map(([id, runtime]) => [
          id,
          runtime.acp !== null && supportsSteering(runtime.acp)
        ])
      )
    })
  }

  workingSessions(): WorkingSession[] {
    return workingSessions(this.deps.store.get(), (id) => {
      const runtime = this.runtimes.get(id)
      return {
        turn:
          !this.continuationBlocked(id) &&
          (Boolean(runtime?.turn) || (runtime !== undefined && this.working(id))),
        background: runtime?.activity.items() ?? [],
        live: runtime?.activity.live ?? false
      }
    })
  }

  private async waitUntil(done: () => boolean, ms: number, abort?: AbortSignal): Promise<void> {
    const ended = Promise.withResolvers<void>()
    const stop = (): void => ended.resolve()
    abort?.addEventListener('abort', stop, { once: true })
    const progress = (): void => {
      if (done()) ended.resolve()
    }
    const timer = setTimeout(() => ended.resolve(), ms)
    const off = this.onTurnEnd(progress)
    this.restartProgress = progress
    try {
      if (abort?.aborted) stop()
      progress()
      await ended.promise
    } finally {
      clearTimeout(timer)
      abort?.removeEventListener('abort', stop)
      off()
      this.restartProgress = null
    }
  }

  recordQuit(): void {
    this.deps.store.update((draft) => {
      draft.closedByQuit = true
    })
  }

  async prepareRestart(mode: ExitMode, hooks?: PrepareHooks): Promise<void> {
    this.restarting = true
    const marked = new Set<string>()
    try {
      const working = this.workingSessions()
      const qualifies = (id: string): boolean => {
        const runtime = this.runtime(id)
        return (
          !this.continuationBlocked(id) &&
          !runtime.stoppedByOperator &&
          Boolean(
            runtime.turn?.received ||
            this.rootTurnActive(id) ||
            runtime.activity.live ||
            runtime.activity.items().length
          )
        )
      }
      const stoppedWork = (id: string): string[] =>
        this.runtime(id).activity.items().map(stoppedWorkLine).filter(Boolean)
      const snapshot = (): void => {
        this.deps.store.update((draft) => {
          if (mode !== 'restart') draft.closedByQuit = true
          for (const { id } of working) {
            if (marked.has(id) || qualifies(id)) {
              marked.add(id)
              sessionIn(draft, id).restartWork = stoppedWork(id)
            }
          }
        })
      }
      snapshot()
      await this.deps.store.flush()
      if (mode === 'quit') return
      const sending = (id: string, runtime: Runtime): boolean =>
        Boolean(runtime.turn?.sent) && !this.continuationBlocked(id)
      const running = (): boolean =>
        [...this.runtimes].some(
          ([id, runtime]) =>
            !this.continuationBlocked(id) &&
            (Boolean(runtime.turn?.sent) || this.rootTurnActive(id))
        )
      hooks?.waitTurns(TURN_GRACE_MS)
      await this.waitUntil(
        () => !running(),
        TURN_GRACE_MS,
        hooks && AbortSignal.any([hooks.skipTurns, hooks.cancel])
      )
      hooks?.cancel.throwIfAborted()
      hooks?.stopBackground()
      snapshot()
      await this.deps.store.flush()
      const requested = Promise.all(
        [...this.runtimes].flatMap(([id, runtime]) => [
          this.askBackgroundToStop(id),
          ...(sending(id, runtime) || runtime.activity.interruptible
            ? [runtime.acp?.cancel().catch((error: unknown) => this.reportFailure(id, error))]
            : [])
        ])
      )
      let finished = false
      const waiting = this.waitUntil(
        () =>
          finished ||
          ![...this.runtimes].some(
            ([id, runtime]) => sending(id, runtime) || runtime.activity.live
          ),
        CANCEL_GRACE_MS
      )
      try {
        await Promise.race([requested.then(() => waiting), waiting])
      } finally {
        finished = true
        this.restartProgress?.()
        await waiting
      }
    } catch (error) {
      this.restarting = false
      this.deps.store.update((draft) => {
        delete draft.closedByQuit
        for (const session of draft.sessions) if (marked.has(session.id)) delete session.restartWork
      })
      for (const id of this.runtimes.keys())
        if (this.nextQueued(id))
          void this.drain(id).catch((failure: unknown) => this.reportFailure(id, failure))
      throw error
    }
  }

  // Shutdown state goes to disk in one write, and no adapter's disposal depends on it. A prompt
  // the agent has not shown it received goes back to the queue, so resume sends it again instead
  // of asking the agent to continue a turn it may never have seen.
  prepareQuit(): void {
    if (this.quitting) return
    this.offLimitReading?.()
    this.quitController.abort(new Error(t('errors.quitting')))
    for (const id of this.runtimes.keys()) this.quickReplies.cancel(id)
    if (this.memoryTimer) clearTimeout(this.memoryTimer)
    this.memoryTimer = null
    this.startQueue.clear()
    this.recovery.clearAll()
    for (const runtime of this.runtimes.values()) {
      for (const waiter of runtime.idleWaiters.splice(0))
        waiter.reject(new Error(t('errors.quitting')))
    }
    const waiting = new Set(
      this.deps.store
        .get()
        .sessions.filter((session) => session.continuationBlocked)
        .map((session) => session.id)
    )
    for (const requestId of [...this.permissions.keys()]) this.respondPermission(requestId, null)
    try {
      const stopped = [...this.runtimes].flatMap(([sessionId, runtime]) =>
        runtime.turn || runtime.activity.live ? [sessionId] : []
      )
      this.deps.store.update((draft) => {
        for (const [sessionId, runtime] of this.runtimes) {
          const session = sessionIn(draft, sessionId)
          if (runtime.ending) {
            draft.pendingPrompts = draft.pendingPrompts.filter(
              ({ id }) => !runtime.ending?.includes(id)
            )
            applyStatus(session, 'idle')
            continue
          }
          if (waiting.has(sessionId) || (!runtime.turn && runtime.stoppedByOperator)) {
            draft.pendingPrompts = draft.pendingPrompts.filter(
              (prompt) => prompt.sessionId !== sessionId || prompt.status !== 'dispatched'
            )
            dropContinuePrompts(draft, sessionId)
            session.backgroundWork = false
            session.continuationBlocked = waitStopped(session.operatorWait)
            continue
          }
          if (!runtime.turn && !runtime.activity.live) continue
          applyStatus(session, 'stopped')
          if (!runtime.turn) {
            draft.pendingPrompts.push({
              ...pendingPrompt(sessionId, CONTINUE_PROMPT, 'continue'),
              status: 'dispatched'
            })
          } else if (!runtime.turn.received) {
            requeue(draft, runtime.turn.pendingIds)
          }
        }
      })
      for (const sessionId of stopped) this.emitStatus(sessionId, 'stopped')
    } finally {
      for (const [sessionId, runtime] of this.runtimes) {
        runtime.turn = null
        if (runtime.starting?.acp) this.disposeAdapter(sessionId, runtime.starting.acp)
        this.stopAdapter(sessionId)
      }
    }
  }

  async shutdown(): Promise<{ stateError?: unknown; stopError?: unknown }> {
    let stateError: unknown
    try {
      this.prepareQuit()
    } catch (error) {
      stateError = error
    }
    await Promise.allSettled([...this.runtimes.values()].map(({ chain }) => chain))
    await Promise.allSettled(this.removalPromises)
    const results = await Promise.allSettled(this.stopping.keys())
    const failure = results.find((result) => result.status === 'rejected')
    try {
      for (const id of this.loadedChats) this.saveChat(id)
      await this.transcripts.flush()
    } catch (error) {
      stateError ??= error
    }
    try {
      await this.deps.store.flush()
    } catch (error) {
      stateError ??= error
    }
    return { stateError, stopError: failure?.reason }
  }

  private revokeLaunchTokens(sessionId: string): void {
    this.deps.launchDeps?.molylabMcp?.revoke(sessionId)
    this.deps.launchDeps?.preview?.tokens.revoke(sessionId)
  }

  private disposeAdapter(sessionId: string, acp: AcpSession): Promise<void> {
    this.revokeLaunchTokens(sessionId)
    const stopped = acp.dispose()
    if (this.stopping.has(stopped)) return stopped
    const runtime = this.runtime(sessionId)
    const failed = this.failedAdapters.get(sessionId)
    const launched =
      failed?.acp === acp
        ? failed.launched
        : runtime.starting?.acp === acp
          ? runtime.starting.launched
          : runtime.launched
    this.stopping.set(stopped, launched)
    runtime.stopping = stopped
    const settled = (): void => {
      if (runtime.stopping === stopped) runtime.stopping = null
    }
    void stopped.then(
      () => {
        settled()
        if (this.failedAdapters.get(sessionId)?.acp === acp) this.failedAdapters.delete(sessionId)
        this.stopping.delete(stopped)
        this.saveDormantTranscript(sessionId)
        void this.recheckStarts()
      },
      (error: unknown) => {
        settled()
        this.failedAdapters.set(sessionId, { acp, launched })
        if (this.removals.has(sessionId)) this.removalStopErrors.set(sessionId, error)
        if (this.quitting) return
        this.stopping.delete(stopped)
        this.reportFailure(sessionId, error)
      }
    )
    return stopped
  }

  // A dispatched prompt marks a session cut off mid-turn, by Quit or by the app dying;
  // CONTINUE_PROMPT replaces it, ahead of the session's queued prompts. Nothing runs yet, so a
  // stored running or stopped status is stale. After a deliberate quit every session with work
  // keeps it queued under quitWork until the operator resumes it.
  async resumeAfterLaunch(): Promise<void> {
    const state = this.deps.store.update((draft) => {
      const quit = draft.closedByQuit === true
      delete draft.closedByQuit
      const removing = new Set(draft.sessions.filter((s) => s.removing).map((s) => s.id))
      const known = new Set(draft.sessions.map(({ id }) => id))
      const prompts = draft.pendingPrompts.filter(({ id, sessionId, origin }) => {
        if (removing.has(sessionId)) return true
        if (origin === 'compact') return false
        if (known.has(sessionId)) return true
        console.warn(`Dropping prompt ${id} of unknown session ${sessionId}`)
        return false
      })
      const handovers = new Set(
        prompts
          .filter((prompt) => prompt.origin === 'handover' && prompt.status === 'queued')
          .map((prompt) => prompt.sessionId)
      )
      const interrupted = new Set(
        prompts
          .filter(
            (prompt) =>
              prompt.status === 'dispatched' &&
              !handovers.has(prompt.sessionId) &&
              !removing.has(prompt.sessionId) &&
              !sessionIn(draft, prompt.sessionId).pendingQuestion &&
              mayContinue(sessionIn(draft, prompt.sessionId), false)
          )
          .map(({ sessionId }) => sessionId)
      )
      for (const session of draft.sessions)
        if (
          (session.backgroundWork || session.restartWork) &&
          !session.pendingQuestion &&
          !handovers.has(session.id) &&
          mayContinue(session, false)
        )
          interrupted.add(session.id)
      if (!quit) for (const id of interrupted) this.recovery.begin(id, 'restart', true)
      draft.pendingPrompts = [
        ...[...interrupted].map((sessionId) =>
          launchContinuePrompt(sessionId, quit, sessionIn(draft, sessionId).restartWork)
        ),
        ...prompts.filter((prompt) => prompt.status === 'queued' || removing.has(prompt.sessionId))
      ]
      for (const session of draft.sessions) {
        const work = session.restartWork
        delete session.restartWork
        if (session.continuationBlocked || session.pendingQuestion) {
          dropContinuePrompts(draft, session.id)
          session.continuationBlocked =
            Boolean(session.pendingQuestion) || waitStopped(session.operatorWait)
          session.backgroundWork = false
        }
        session.waitingForConnection = false
        // A session being removed keeps its prompts, so their images go with the removal.
        if (!session.removing) dropFailedTurn(draft, session.id)
        if (session.removing) session.status = 'error'
        else if (session.status !== 'error') session.status = 'idle'
        if (
          quit &&
          !session.removing &&
          draft.pendingPrompts.some(({ sessionId }) => sessionId === session.id)
        )
          session.quitWork ??= work ?? []
      }
    })
    const removing = new Set(state.sessions.filter((s) => s.removing).map((s) => s.id))
    // A session that fails to start shows it on its status; the others still resume.
    await this.recovery.drainRecoveryWave([
      ...new Set(
        state.pendingPrompts
          .filter((prompt) => !removing.has(prompt.sessionId))
          .map((prompt) => prompt.sessionId)
      )
    ])
  }

  // Queues its own step, so a turn-end handler must not await it: it would wait on the step that
  // runs the handler. Restarting makes the next dispatch start a fresh agent process, which reads
  // the renewed login instead of the one it holds in memory.
  async resendAfterSignIn(sessionId: string, { restart }: { restart: boolean }): Promise<void> {
    const released = await this.transition(sessionId, async () => {
      if (!this.session(sessionId).signInWait) return false
      if (restart) await this.stopAdapter(sessionId)
      return this.endSignInWait(sessionId)
    })
    if (released) await this.drain(sessionId)
  }

  private endSignInWait(sessionId: string): boolean {
    if (!this.session(sessionId).signInWait) return false
    this.deps.store.update((draft) => {
      sessionIn(draft, sessionId).signInWait = null
    })
    return true
  }

  async resumeQuitWork(sessionId?: string): Promise<void> {
    this.assertNotQuitting()
    const resumed = this.deps.store
      .get()
      .sessions.filter(
        (session) =>
          session.quitWork &&
          isLiveSession(session) &&
          (sessionId === undefined || session.id === sessionId)
      )
      .map(({ id }) => id)
    this.deps.store.update((draft) => {
      for (const id of resumed) delete sessionIn(draft, id).quitWork
    })
    await Promise.all(
      resumed.map((id) => this.drain(id).catch((error: unknown) => this.reportFailure(id, error)))
    )
  }

  private dropWaitingAnswerImages(sessionId: string): void {
    const queued = this.deps.store.read(
      (state) =>
        new Set(
          state.pendingPrompts
            .filter((prompt) => prompt.sessionId === sessionId && prompt.status === 'queued')
            .map(({ id }) => id)
        )
    )
    this.runtime(sessionId).transcript.dropWaitingAnswerImages(queued)
  }

  private queuedEntries(sessionId: string): PendingPrompt[] {
    return this.deps.store.read((state) =>
      state.pendingPrompts.filter((entry) => this.dispatchable(sessionId, entry))
    )
  }

  private addSession(taskId: string, agent: AgentKind, options: NewSessionOptions = {}): Session {
    this.assertTaskAvailable(taskId)
    const state = this.deps.store.get()
    const task = byId(state.tasks, taskId, 'task')
    assertTaskFolder(task.worktreePath)
    const { project, space } = this.taskProject(task.projectId)
    const session = buildSession(
      state,
      task,
      agent,
      this.unfrozenOptions(space, project, agent, options),
      randomUUID(),
      new Date().toISOString()
    )
    this.deps.store.update((draft) => {
      draft.sessions.push(session)
    })
    if (options.namedAfter) this.titling.get(options.namedAfter)?.add(session.id)
    return session
  }

  private async drain(sessionId: string): Promise<void> {
    const runtime = this.runtime(sessionId)
    const next = this.nextQueued(sessionId)
    if (this.quitting || this.restarting) return
    const session = this.session(sessionId)
    if (this.updating.has(session.agent)) return
    // A session that will not run until the author acts gives up its place.
    if (
      session.removing ||
      this.archived(sessionId) ||
      session.pausedUntil ||
      session.quitWork ||
      session.signInWait ||
      session.supersededBy ||
      runtime.held ||
      !next
    ) {
      const waited = this.writeWaits.has(sessionId)
      if (!runtime.turn && !runtime.ending && this.releaseWrite(sessionId)) {
        if (waited && session.status === 'queued' && !this.startQueue.has(sessionId))
          this.setStatus(sessionId, 'idle')
        this.drainWaiting(session.taskId, sessionId)
      }
      return
    }
    if (
      runtime.ending ||
      runtime.idleWaiterRunning ||
      runtime.idleWaiters.length > 0 ||
      runtime.turn ||
      this.rootTurnActive(sessionId) ||
      !this.requestWrite(sessionId)
    )
      return
    const turn: Turn = {
      pendingIds: [next.id],
      origins: [next.origin],
      composed: false,
      sent: false,
      policy: null,
      received: false
    }
    runtime.turn = turn
    try {
      this.setActivity(sessionId, { turnStartedAt: new Date().toISOString() })
      if (!this.startQueue.has(sessionId)) this.setStatus(sessionId, 'running')
    } catch (error) {
      runtime.turn = null
      this.reportFailure(sessionId, error)
      throw error
    }
    clearReaper(runtime)
    return this.transition(sessionId, () => this.dispatch(sessionId, turn))
  }

  private async dispatch(sessionId: string, turn: Turn): Promise<void> {
    const runtime = this.runtime(sessionId)
    if (runtime.turn !== turn) return
    try {
      if (!(await this.admit(sessionId, turn))) {
        if (runtime.turn === turn) runtime.turn = null
        return
      }
      if (runtime.turn !== turn) return
      if (
        runtime.acp &&
        !this.rootTurnActive(sessionId) &&
        !runtime.launched?.frontendRules &&
        hasFrontendWork(this.deps.store.get(), sessionId)
      )
        await this.stopAdapter(sessionId)
      const acp = await this.ensureLive(sessionId)
      const { agent, policy } = this.session(sessionId)
      if (acp && runtime.turn === turn && runtime.confirmedPolicy === fallbackOf(agent, policy))
        await this.restoreMode(sessionId, acp)
      if (!acp || runtime.turn !== turn) return
      if (this.rootTurnActive(sessionId)) {
        runtime.turn = null
        this.endHold(sessionId)
        return
      }
      if (!this.requestWrite(sessionId)) {
        runtime.turn = null
        return
      }
      if (this.session(sessionId).pausedUntil || !this.nextQueued(sessionId)) {
        runtime.turn = null
        this.setStatus(sessionId, 'idle')
        this.endHold(sessionId)
        this.armReaper(sessionId)
        return
      }
      const { entries, command } = composeTurn(this.queuedEntries(sessionId))
      turn.composed = true
      turn.pendingIds = entries.map((entry) => entry.id)
      turn.origins = [...new Set(entries.map((entry) => entry.origin))]
      const turnId = randomUUID()
      for (const handler of [...this.beforeDispatchHandlers]) {
        if (runtime.turn !== turn) return
        await handler(sessionId, [...turn.pendingIds], turnId)
      }
      if (runtime.turn !== turn) return
      const fresh = !this.session(sessionId).hasRunTurn
      const blocks = command
        ? []
        : [...this.beforeTurnHandlers].flatMap((cb) => cb(sessionId, [...turn.origins], fresh))
      const tagged: (PromptPiece & { images: boolean })[] = blocks.map((text) => ({
        text,
        shown: 'context',
        images: false
      }))
      if (!command && fresh && runtime.launched) {
        tagged.unshift({
          text: runtime.launched.taskRules,
          shown: 'hidden',
          taskRules: true,
          images: false
        })
      }
      // Each entry numbers its images from 1; in one prompt they follow each other.
      const imageOffsets = new Map<string, number>()
      let imageCount = 0
      for (const entry of entries) {
        imageOffsets.set(entry.id, imageCount)
        imageCount += entry.images.length
      }
      const entryText = (entry: (typeof entries)[number]): string => {
        const text = shiftChips(entry.text, imageOffsets.get(entry.id) ?? 0, entry.images.length)
        return entry.origin === 'handover'
          ? `${text}\n\n${tEnglish('prompts.continueAfterCompact')}`
          : text
      }
      tagged.push(
        ...entries.map((entry): PromptPiece & { images: boolean } => ({
          images: entry.images.length > 0,
          text: entryText(entry),
          shown:
            entry.origin === 'user' ? 'operator' : entry.origin === 'message' ? 'hidden' : 'context'
        }))
      )
      const text = tagged.map((piece) => piece.text).join('\n\n')
      const display = promptDisplay(tagged)
      const stored = entries.flatMap((entry) => entry.images)
      let images: PromptImage[] = []
      if (stored.length > 0) {
        if (acceptsImages(acp) !== true) throw this.imagesRefused(sessionId, 'unsupportedQueued')
        images = await this.deps.images.load(stored)
        if (runtime.turn !== turn) return
        if (!requestFits(text, images)) throw new Error(t('errors.images.promptTooLarge'))
      }
      const process = entries.find((entry) => entry.process)?.process
      const origin = process
        ? process === 'continuation'
          ? (entries.find((entry) => entry.process === 'continuation')?.origin ?? 'continue')
          : 'compact'
        : (!command || turn.origins[0] === 'compact') &&
            turn.origins.length === 1 &&
            turn.origins[0] !== 'user'
          ? turn.origins[0]
          : undefined
      const turnOrigin = display ? undefined : origin
      const turnProcess = display ? undefined : process
      const turnReason =
        turnOrigin === 'continue'
          ? entries.find((entry) => entry.origin === 'continue')?.reason
          : undefined
      const before = this.session(sessionId)
      // Marked with the dispatch, so the title is asked for once even if the call never finishes.
      const titleFrom =
        command ||
        (before.nameSetByHand && this.task(before.taskId).autoTitleSessionId === undefined) ||
        before.autoTitled
          ? undefined
          : entries.find(({ origin }) => namesSession(origin))
      this.deps.store.update((draft) => {
        const session = sessionIn(draft, sessionId)
        if (turnOrigin || display)
          session.promptOrigins.push({
            hash: promptHash(text),
            origin: turnOrigin ?? 'user',
            process: turnProcess,
            ...(turnReason ? { reason: turnReason } : {}),
            display
          })
        for (const id of turn.pendingIds)
          byId(draft.pendingPrompts, id, 'prompt').status = 'dispatched'
        // A user or compact prompt queued behind the failed turn moves on past it.
        if (turn.origins.some((origin) => origin === 'user' || origin === 'compact'))
          dropFailedTurn(draft, sessionId)
        if (!command) session.hasRunTurn = true
        if (titleFrom) session.autoTitled = true
      })
      // A prompt marked dispatched on disk is never sent again after a crash.
      turn.saving = this.deps.store.flush()
      try {
        await turn.saving
      } catch (error) {
        this.deps.store.update((draft) => {
          const session = sessionIn(draft, sessionId)
          session.promptOrigins = before.promptOrigins
          session.hasRunTurn = before.hasRunTurn
          session.autoTitled = before.autoTitled
          requeue(draft, turn.pendingIds)
        })
        throw error
      } finally {
        turn.saving = undefined
      }
      if (runtime.turn !== turn || this.restarting) return
      if (agent === 'codex') turn.policy = runtime.confirmedPolicy
      // Only replies repeated without new input are waits; recovery continues and new input start afresh.
      if (
        this.recovery.has(sessionId) ||
        entries.some(
          (entry) =>
            entry.text !== tEnglish('prompts.operatorWait') && entry.text !== CONTINUE_PROMPT
        )
      )
        runtime.waitPreviousReply = undefined
      turn.sent = true
      for (const id of turn.pendingIds) runtime.transcript.answerImagesSent(id)
      runtime.stoppedByOperator = false
      this.recovery.dispatched(sessionId)
      this.recovery.announce(sessionId, origin)
      if (titleFrom) void this.titleSession(sessionId, withoutImageChips(titleFrom.text))
      this.publishRunningPolicy(sessionId)
      // Messages riding with other entries already show in the chat as notices.
      // Each message stays its own text block: that boundary is what the chat trusts to name a sender.
      const shown = display
        ? tagged.filter((piece) => piece.shown === 'operator')
        : tagged.filter(
            (piece) => origin === 'message' || piece.shown !== 'hidden' || piece.taskRules
          )
      runtime.transcript.openTurn(
        turnId,
        promptBlocks(origin === 'message' && !display ? shown : joinPromptParts(shown), images),
        turnOrigin,
        turnProcess,
        display?.context.map(([start, end]) => text.slice(start, end)),
        turnReason
      )
      const startedAt = Date.now()
      void acp
        .prompt(images.length > 0 ? tagged : text, images)
        .then(
          ({ stopReason, usage, tokenUsage }) =>
            this.transition(sessionId, () => {
              this.recordGrokUsage(sessionId, usage)
              this.recordTurn(sessionId, startedAt, tokenUsage)
              return this.settleTurn(sessionId, turn, stopReason)
            }),
          (error: unknown) =>
            this.transition(sessionId, () => {
              this.recordTurn(sessionId, startedAt, undefined)
              return this.settleTurn(sessionId, turn, 'error', error)
            })
        )
        .catch((error: unknown) => this.reportFailure(sessionId, error))
    } catch (error) {
      if (runtime.turn === turn) {
        await this.endTurn(sessionId, 'error', { turn, error, keepQueued: true })
      }
      throw error
    }
  }

  // Runs before the stale-turn check: tokens and time of a turn that was cancelled meanwhile were still spent.
  private recordTurn(sessionId: string, startedAt: number, usage: unknown): void {
    const session = this.session(sessionId)
    this.patchSession(sessionId, {
      cost: withTurnRecord(
        session.cost,
        {
          tokens: parseSessionTokens(usage),
          workMs: Date.now() - startedAt,
          model: session.modelName
        },
        dayOf(new Date())
      )
    })
  }

  private recordGrokUsage(sessionId: string, usage: unknown): void {
    const { agent, accountId } = this.session(sessionId)
    if (agent !== 'grok' || !accountId) return
    const reported = parseGrokUsage(usage)
    if (!reported) return
    const now = Date.now()
    this.deps.store.update((draft) => {
      draft.grokUsage = withTurn(
        draft.grokUsage,
        { accountId, endedAt: new Date(now).toISOString(), ...reported },
        now
      )
    })
  }

  private async settleTurn(
    sessionId: string,
    turn: Turn,
    stopReason: string,
    error?: unknown
  ): Promise<void> {
    const runtime = this.runtime(sessionId)
    if (runtime.turn !== turn) return
    if (
      !turn.interruption &&
      classifyTurnError(this.session(sessionId).agent, error) === 'incompleteTool'
    ) {
      await this.endTurn(sessionId, 'end_turn', { turn })
      return
    }
    await this.endTurn(sessionId, stopReason, { turn, error })
  }

  // Dispatch waits from the event until its turn-end step has run; a step that never runs
  // releases it.
  private endTurnLater(sessionId: string, stopReason: string, error?: unknown): void {
    const runtime = this.runtime(sessionId)
    runtime.ending = []
    void this.transition(sessionId, () => this.endTurn(sessionId, stopReason, { error })).catch(
      (failure: unknown) => {
        runtime.ending = null
        this.reportFailure(sessionId, failure)
      }
    )
  }

  private async endTurn(
    sessionId: string,
    stopReason: string,
    {
      turn,
      error,
      keepQueued = false,
      recoveredSummary
    }: {
      turn?: Turn
      error?: unknown
      keepQueued?: boolean
      recoveredSummary?: string
    } = {}
  ): Promise<void> {
    const runtime = this.runtime(sessionId)
    if (runtime.backgroundLimitPending) error = this.backgroundLimitFailure(sessionId)
    if (
      await this.finishCodexCheck(sessionId, turn ?? runtime.turn ?? undefined, error, stopReason)
    )
      return
    if (error !== undefined && this.session(sessionId).continuationBlocked) {
      if (turn) turn.continuationBlocked = true
      this.dropPermissions(sessionId)
    }
    if (!keepQueued && error === undefined) this.finishWaitReply(sessionId)
    else runtime.waitReply = null
    const summaryTurn = turn?.origins.some((origin) => origin === 'compact' || origin === 'handoff')
    const lastText = summaryTurn ? runtime.transcript.turnText() : runtime.transcript.finalMessage()
    const finalMessage = recoveredSummary ?? (keepQueued ? '' : lastText)
    runtime.transcript.closeTurn(stopReason)
    this.saveChat(sessionId)
    // Cleared before the handlers run, so a dispatch step still waiting for the adapter drops it.
    runtime.turn = null
    this.clearRetry(sessionId)
    this.publishRunningPolicy(sessionId)
    runtime.ending = keepQueued ? [] : (turn?.pendingIds ?? [])
    if (runtime.backgroundLimitPending) await this.stopAdapter(sessionId)
    const kind = classifyTurnError(this.session(sessionId).agent, error)
    const connectionCut = error !== undefined && kind === 'connection'
    if (connectionCut && !this.deps.isOnline()) this.recovery.markOffline()
    if (connectionCut && turn?.sent && !this.recovery.has(sessionId))
      this.recovery.begin(sessionId, 'connection', false)
    if (error !== undefined) this.recovery.interrupted(sessionId)
    const retry =
      !this.quitting &&
      !this.session(sessionId).supersededBy &&
      !turn?.continuationBlocked &&
      error !== undefined &&
      shouldRetry(
        kind,
        Boolean(turn?.sent),
        Boolean(turn?.interruption),
        this.recovery.has(sessionId)
      ) &&
      this.retryInterrupted(sessionId, connectionCut)
    const { agent, accountId, supersededBy } = this.session(sessionId)
    const signInHold =
      !retry &&
      !this.quitting &&
      !supersededBy &&
      turn !== undefined &&
      turn.sent &&
      holdsForSignIn(agent, kind, turn.origins)
    if (
      turn &&
      (signInHold || (error !== undefined && turn.origins.includes('handover') && retry))
    ) {
      keepQueued = true
      runtime.ending = []
      this.deps.store.update((draft) => {
        requeue(draft, turn.pendingIds)
        if (signInHold) sessionIn(draft, sessionId).signInWait = { accountId }
      })
    }
    if (error !== undefined && turn?.origins.includes('handover') && !retry && !signInHold)
      this.noticeSavedHandover(sessionId)
    const resumesAfterUpdate =
      runtime.resumesAfterUpdate &&
      !runtime.stoppedByOperator &&
      stopReason !== 'end_turn' &&
      error === undefined
    const event: TurnEnd = {
      retrying: retry || signInHold || resumesAfterUpdate,
      started: !keepQueued,
      sessionId,
      origins: turn?.origins ?? [],
      stopReason,
      error: error ?? null,
      finalMessage,
      ...((this.restarting || this.quitting) &&
        (stopReason === 'cancelled' || error !== undefined) && { shutdown: true as const }),
      ...(runtime.backgroundLimitPending
        ? { stoppedWork: (runtime.backgroundLimitWork ?? []).map(stoppedWorkLine).filter(Boolean) }
        : {})
    }
    const digest = transcriptDigest(runtime.transcript.view())
    if (digest) {
      try {
        await saveDigest(this.deps.handoffsDir, sessionId, digest)
      } catch (failure) {
        runtime.transcript.notice(t('errors.turnEndFailed', { message: messageOf(failure) }))
      }
    }
    for (const handler of [...this.turnEndHandlers]) {
      try {
        await handler(event)
      } catch (failure) {
        runtime.transcript.notice(t('errors.turnEndFailed', { message: messageOf(failure) }))
      }
    }
    runtime.backgroundLimitPending = false
    delete runtime.backgroundLimitWork
    await this.runIdleWaiters(sessionId)
    runtime.ending = null
    this.endHold(sessionId)
    if (this.quitting || this.session(sessionId).supersededBy) {
      this.saveDormantTranscript(sessionId)
      return
    }
    // A turn-end handler can replace recovery with a queued compact fallback or user prompt.
    const retryPending = retry && this.recovery.has(sessionId)
    if (retryPending) void this.stopAdapter(sessionId)
    if (error === undefined) {
      if (stopReason !== 'cancelled') this.confirmConnection(sessionId)
      if (stopReason === 'end_turn') this.recovery.completed(sessionId)
      this.recovery.clear(sessionId)
    }
    const next =
      !this.restarting &&
      !retryPending &&
      !this.session(sessionId).pausedUntil &&
      !this.session(sessionId).signInWait &&
      !runtime.held &&
      this.nextQueued(sessionId, turn?.pendingIds)
    const status =
      retryPending || signInHold || (resumesAfterUpdate && !this.quickReplies.restored(sessionId))
        ? 'queued'
        : error !== undefined
          ? 'error'
          : next && this.startQueue.has(sessionId)
            ? 'queued'
            : next || this.rootTurnActive(sessionId)
              ? 'running'
              : 'idle'
    const previous = this.session(sessionId).status
    const failedAction =
      error !== undefined && !retry && !signInHold && !keepQueued && turn?.pendingIds.length
        ? failedTurnAction(turn)
        : null
    this.deps.store.update((draft) => {
      if (failedAction) {
        dropFailedTurn(draft, sessionId)
        sessionIn(draft, sessionId).failedTurn = { id: randomUUID(), action: failedAction }
      }
      if (failedAction === 'resend') {
        for (const prompt of draft.pendingPrompts)
          if (turn?.pendingIds.includes(prompt.id)) prompt.status = 'failed'
      } else if (!keepQueued)
        draft.pendingPrompts = draft.pendingPrompts.filter(
          ({ id }) => !turn?.pendingIds.includes(id)
        )
      const session = sessionIn(draft, sessionId)
      applyStatus(session, status)
      if (stopReason === 'end_turn') session.unread = true
    })
    if (!keepQueued) this.dropWaitingAnswerImages(sessionId)
    if (error !== undefined && !retry && this.recovery.has(sessionId))
      this.recovery.clear(sessionId)
    if (status !== previous)
      this.emitStatus(
        sessionId,
        status,
        error === undefined || (retryPending && connectionCut) || signInHold
          ? undefined
          : messageOf(error)
      )
    if (
      status === 'idle' &&
      stopReason === 'end_turn' &&
      !turn?.origins.some(
        (origin) =>
          origin === 'message' ||
          origin === 'handover' ||
          origin === 'compact' ||
          origin === 'spawn'
      )
    )
      this.prepareReplies(sessionId, finalMessage)
    void this.recheckStarts()
    if (next && !keepQueued) this.drain(sessionId).catch(() => undefined)
    else if (runtime.acp) this.armReaper(sessionId)
    else this.saveDormantTranscript(sessionId)
  }

  // A refused start comes back as the gate's verdict; only a session with work waiting is queued.
  private openLive(
    sessionId: string
  ): Promise<AcpSession | Extract<GateVerdict, { ok: false }> | null> {
    return this.transition(sessionId, async () => {
      if (!this.runtime(sessionId).acp) {
        const verdict = memoryVerdict(await this.memoryUsedPct())
        this.assertNotQuitting()
        if (!verdict.ok) {
          if (this.nextQueued(sessionId)) this.queueStart(sessionId, verdict.reason)
          return verdict
        }
      }
      return this.ensureLive(sessionId)
    }).catch((error: unknown) => {
      this.reportFailure(sessionId, error)
      throw error
    })
  }

  // Null means a fresh session took over after a history failure.
  private async ensureLive(
    sessionId: string,
    options: RestartOptions = {}
  ): Promise<AcpSession | null> {
    this.assertNotArchived(sessionId)
    if (this.session(sessionId).supersededBy) throw new Error(t('compact.readOnly'))
    const runtime = this.runtime(sessionId)
    await runtime.stopping
    const acp = runtime.acp ?? (await this.start(sessionId, options))
    if (acp && !runtime.turn) this.armReaper(sessionId)
    return acp
  }

  private reportFailure(sessionId: string, error: unknown): void {
    if (this.quitting) return
    try {
      this.setStatus(sessionId, 'error', messageOf(error))
    } catch (failure) {
      this.emitStatus(
        sessionId,
        'error',
        t('errors.sessionSaveFailed', {
          message: messageOf(error),
          failure: messageOf(failure)
        })
      )
    }
  }

  // The process is registered the moment it is spawned, so Quit can dispose it mid-start; the
  // request Quit cuts off fails, and the start rejects.
  private async start(sessionId: string, options: RestartOptions = {}): Promise<AcpSession | null> {
    this.assertNotQuitting()
    const session = this.session(sessionId)
    const task = this.task(session.taskId)
    assertTaskFolder(task.worktreePath)
    const { project, space } = this.taskProject(task.projectId)
    const runtime = this.runtime(sessionId)
    const nested = nestedSessionAccount(this.deps.store.get(), sessionId)
    const trace = new StartTrace()
    const starting: Start = {
      acp: null,
      launched: null,
      accounts: [
        session.accountId,
        resolveIdentity(space, project).githubAccountId,
        nested?.id ?? null
      ],
      trace
    }
    runtime.starting = starting
    if (!options.historyOnly)
      this.setActivity(sessionId, {
        startingSince: this.liveActivities.get(sessionId)?.startingSince ?? new Date().toISOString()
      })
    let started = false
    try {
      const hold = this.startHolds.get(session.agent)
      if (hold) {
        runtime.onStartHeld?.()
        if (runtime.takesOverFrom) this.runtimes.get(runtime.takesOverFrom)?.onStartHeld?.()
        await trace.time('update', () => hold)
        this.assertNotQuitting()
      }
      await trace.time('chat', () => this.loadChat(sessionId))
      if (runtime.transcript.view().length > 0) trace.shown()
      const keys = [...new Set([accountKey(session), ...(nested ? [nested.id] : [])])].sort()
      const guarded = trace.begin('guard')
      const spawn = keys.reduceRight(
        (next, key) => () => this.withAccountGuard(key, next),
        () => {
          guarded()
          return this.spawnLaunched(sessionId, starting, options)
        }
      )
      const { acp, launch, launched, historyNotice } = await spawn()
      const connecting = this.connect(sessionId, session, acp, launch, trace, options.historyOnly)
      try {
        await withDeadline(
          connecting,
          START_TIMEOUT_MS,
          t('errors.agentStartTimeout', {
            agent: session.agent,
            minutes: START_TIMEOUT_MS / 60_000
          })
        )
        this.assertNotQuitting()
        this.assertSessionAvailable(sessionId)
      } catch (error) {
        // After the deadline connect is still running; its replay cleanup must unwind before retry.
        await Promise.race([connecting, this.disposeAdapter(sessionId, acp)]).catch(() => undefined)
        const stopped = this.stopAdapter(sessionId)
        if (
          !this.quitting &&
          error instanceof HistoryLoadError &&
          this.deps.store
            .get()
            .sessions.some((session) => session.id === sessionId && !session.removing) &&
          !options.historyOnly &&
          !(session.agent === 'codex' && options.requireSharedHistory)
        ) {
          await stopped
          await this.recoverSession(sessionId)
          return null
        }
        throw this.quitting ? new Error(t('errors.quitting')) : this.signInError(session, error)
      }
      runtime.acp = acp
      this.publishRunningPolicy(sessionId)
      this.clearStartNotice(sessionId)
      this.deps.emit({ type: 'session-capabilities', sessionId, steering: supportsSteering(acp) })
      this.showLaunch(sessionId, launched, launch, historyNotice)
      if (!runtime.turn && !options.historyOnly) {
        // A prompt left queued by an earlier start that failed goes out now; dispatch shows its
        // own failures on the session.
        if (this.rootTurnActive(sessionId)) this.setStatus(sessionId, 'running')
        else if (this.nextQueued(sessionId)) this.drain(sessionId).catch(() => undefined)
        else {
          this.startQueue.delete(sessionId)
          if (!this.session(sessionId).waitingForConnection) this.setStatus(sessionId, 'idle')
        }
      }
      started = true
      return acp
    } catch (error) {
      this.revokeLaunchTokens(sessionId)
      throw error
    } finally {
      runtime.starting = null
      if (!options.historyOnly) this.setActivity(sessionId, { startingSince: undefined })
      this.deps.startLog?.(trace.line({ sessionId, agent: session.agent, ok: started }))
    }
  }

  private signInError(session: Session, error: unknown): unknown {
    if (session.agent !== 'grok' || classifyTurnError('grok', error) !== 'auth') return error
    return new Error(signInText(this.deps.store.get(), session), { cause: error })
  }

  // Runs under the account's guard. The process counts as using its accounts before the guard
  // lets the next start of that account prepare, so that start does not provision again. A launch
  // that cannot be built throws before anything spawns.
  private async spawnLaunched(
    sessionId: string,
    starting: Start,
    options: RestartOptions
  ): Promise<{
    acp: AcpSession
    launch: SessionLaunch
    launched: Launched
    historyNotice?: string
  }> {
    this.assertNotQuitting()
    const state = this.deps.store.get()
    const session = byId(state.sessions, sessionId, 'session')
    const { trace } = starting
    const { restoreLaunchers } = this.deps
    if (restoreLaunchers && (await trace.time('launchers', restoreLaunchers)))
      this.deps.startLog?.(
        `${new Date().toISOString()} guards session=${sessionId} restored: another Moly had changed the Codex wrapper or shims`
      )
    const launchDeps = await trace.time('env', () => this.sessionLaunchDeps())
    const inputs = await prepareSessionLaunch(state, sessionId, {
      ...launchDeps,
      time: (phase, work) => trace.time(phase, work)
    })
    this.assertNotQuitting()
    const pathValue = await trace.time('env', () => this.deps.pathValue())
    const launch = buildSessionLaunch(state, sessionId, {
      ...inputs,
      baseEnv: { ...inputs.baseEnv, PATH: pathValue }
    })
    if (options.requireSharedHistory && inputs.historyShared !== true) {
      if (inputs.historyNotice) this.notice(sessionId, inputs.historyNotice)
      throw new Error(
        t('history.unshared', {
          label: launch.identity.ai.label
        })
      )
    }
    this.assertNotQuitting()
    this.assertSessionAvailable(sessionId)
    const runtime = this.runtime(sessionId)
    const current = (): boolean => runtime.acp === acp || runtime.starting?.acp === acp
    const acp = await trace.time('spawn', () =>
      AcpSession.spawn({
        onRecord: (record) => rememberAgentProcess(this.deps.store, record),
        onStopped: (record) => forgetAgentProcess(this.deps.store, record),
        kind: session.agent,
        cwd: byId(state.tasks, session.taskId, 'task').worktreePath,
        pathValue: launch.env.PATH ?? '',
        nodeRunner: this.deps.nodeRunner,
        baseEnv: launch.env,
        onQuestion: (request, signal) =>
          current()
            ? this.onQuestion(sessionId, request, signal)
            : Promise.resolve({ action: 'cancel' }),
        onPermission: (request) =>
          current()
            ? this.onPermission(sessionId, request, launch.refused)
            : Promise.resolve({ outcome: { outcome: 'cancelled' } })
      })
    )
    acp.on('update', (envelope) => {
      if (current()) this.onUpdate(sessionId, envelope)
    })
    acp.on('exit', (_code, reason) => this.onExit(sessionId, acp, reason))
    const launched: Launched = {
      frontendRules: hasFrontendWork(state, sessionId),
      key: launchKey(state, sessionId, () => inputs.nestedFolder?.exists ?? false),
      identity: launch.identity,
      githubAccountId: inputs.git.github?.id ?? null,
      env: launch.env,
      nestedAccountId: inputs.nestedFolder?.accountId ?? null,
      taskRules: launch.taskRules
    }
    starting.acp = acp
    starting.launched = launched
    if (this.session(sessionId).removing || this.quitting) {
      await this.disposeAdapter(sessionId, acp)
      this.assertNotQuitting()
      this.assertSessionAvailable(sessionId)
    }
    return { acp, launch, launched, historyNotice: inputs.historyNotice }
  }

  private async sessionLaunchDeps(): Promise<Partial<LaunchDeps>> {
    const deps = this.deps.launchDeps ?? {}
    return {
      ...deps,
      baseEnv: deps.baseEnv ?? (await resolveShellEnv()),
      accountInUse: (key) => this.processUses(key)
    }
  }

  // Settings may have changed while the process started, so staleness is checked again here.
  private showLaunch(
    sessionId: string,
    launched: Launched,
    { skippedMcp, missingSecrets }: Pick<SessionLaunch, 'skippedMcp' | 'missingSecrets'>,
    historyNotice?: string
  ): void {
    const runtime = this.runtime(sessionId)
    const stale = launchKey(this.deps.store.get(), sessionId, this.folderExists) !== launched.key
    const { acpSessionId } = this.session(sessionId)
    runtime.launched = { ...launched, identity: { ...launched.identity, acpSessionId, stale } }
    this.emitIdentity(sessionId)
    for (const { name, reason } of skippedMcp) {
      runtime.transcript.notice(t('chat.mcpSkipped', { name, reason }))
    }
    for (const { name, reason } of missingSecrets) {
      runtime.transcript.notice(t('chat.secretMissing', { name, reason }))
    }
    if (historyNotice) runtime.transcript.notice(historyNotice)
  }

  private emitIdentity(sessionId: string): void {
    const identity = this.identity(sessionId)
    if (identity) this.deps.emit({ type: 'session-identity', sessionId, identity })
  }

  // Policy and options are read once: setPolicy and setOption wait on the same chain as the start.
  private async connect(
    sessionId: string,
    session: Session,
    acp: AcpSession,
    launch: SessionLaunch,
    trace: StartTrace,
    historyOnly = false
  ): Promise<void> {
    this.assertNotQuitting()
    const runtime = this.runtime(sessionId)
    await trace.time('initialize', () => acp.initialize())
    const meta: AcpMeta | undefined =
      session.agent === 'claude' ? claudeSessionMeta(launch.claudeOptions) : undefined
    const task = byId(this.deps.store.get().tasks, session.taskId, 'task')
    const systemPrompt = [
      task.orchestratorHome && !session.planner ? launch.taskRules : '',
      session.agent === 'grok' ? '' : tEnglish('prompts.questionRule'),
      hasFrontendWork(this.deps.store.get(), sessionId) ? tEnglish('prompts.frontendRules') : ''
    ]
      .filter(Boolean)
      .join('\n')
    let resumed = false
    if (session.acpSessionId) {
      this.unconfirmGoal(sessionId)
      const before = runtime.activity
      runtime.activity = new BackgroundActivity()
      runtime.transcript.startReplay()
      try {
        const acpSessionId = session.acpSessionId
        const loaded = await trace.time('load', () =>
          acp.loadSession(acpSessionId, meta, historyOnly ? [] : launch.mcpServers, systemPrompt)
        )
        this.storeConfigOptions(sessionId, loaded.configOptions)
        await trace.time('merge', async () => {
          const target = await this.deps.agentLogs.target(this.deps.store.get(), session)
          const images =
            target?.agent === 'claude'
              ? await readSlashCommandImages(target.historyBase, target.id)
              : new Map()
          runtime.transcript.endReplay(images)
        })
        this.saveChat(sessionId)
        if (runtime.transcript.view().length > 0) trace.shown()
        this.publishBackground(sessionId)
        resumed = true
      } catch (error) {
        runtime.transcript.abortReplay()
        runtime.activity = before
        if (!(session.agent === 'codex' && !session.hasRunTurn && isUnstoredCodexSession(error))) {
          if (isHistoryError(error)) throw new HistoryLoadError(messageOf(error), { cause: error })
          throw error
        }
      }
    }
    if (!resumed) {
      const { fork } = runtime
      if (fork && !acp.canFork)
        throw new LocalizedError('errors.fork.unsupported', { agent: t(`vendor.${session.agent}`) })
      const created = fork
        ? await trace.time('fork', () =>
            acp.forkSession(fork.from, { ...meta, ...fork.meta }, launch.mcpServers, systemPrompt)
          )
        : await trace.time('new', () => acp.newSession(meta, launch.mcpServers, systemPrompt))
      delete runtime.fork
      this.storeConfigOptions(sessionId, created.configOptions)
      this.deps.store.update((draft) => {
        const stored = sessionIn(draft, sessionId)
        stored.acpSessionId = created.sessionId
        // createSession keeps a requested effort under "effort" until the agent names its option.
        const { effort, ...options } = stored.options
        if (effort !== undefined) {
          const effortId = selectByCategory(created.configOptions, 'thought_level')?.id ?? 'effort'
          stored.options = { ...options, [effortId]: effort }
        }
      })
    }
    if (historyOnly) return
    await trace.time('options', async () => {
      for (const [configId, value] of Object.entries(this.session(sessionId).options))
        await this.restoreOption(sessionId, acp, configId, value)
      for (const cb of this.beforeStartHandlers)
        for (const [configId, value] of Object.entries(cb(sessionId)))
          if (offersChoice(runtime.configOptions, configId, value))
            await this.restoreOption(sessionId, acp, configId, value)
      await this.applyMode(sessionId, acp, session.policy)
    })
  }

  private async applyMode(
    sessionId: string,
    acp: AcpSession,
    policy: PermissionPolicy
  ): Promise<void> {
    const runtime = this.runtime(sessionId)
    const { agent } = this.session(sessionId)
    const stopUnconfirmed = async (
      key: 'noModes' | 'unconfirmed',
      candidate: PermissionPolicy
    ): Promise<never> => {
      const error = new Error(t(`errors.permissions.${key}`, modeLabels(agent, candidate)))
      if (runtime.acp === acp) await this.stopForModeFailure(sessionId, error)
      throw error
    }
    const modes = MODE_FOR_POLICY[agent]
    if (modes === null) {
      this.applyGrokPolicy(sessionId, agent, policy)
      return
    }
    const option = selectByCategory(runtime.configOptions, 'mode')
    if (!option) return stopUnconfirmed('noModes', policy)
    if (currentValueOf(option) === CLAUDE_PLAN_MODE) {
      runtime.appliedMode = CLAUDE_PLAN_MODE
      runtime.confirmedPolicy = null
      return
    }
    const fallback = fallbackOf(agent, policy)
    const candidates = fallback ? [policy, fallback] : [policy]
    let reason = t('chat.permissionsReasonModel')
    for (const candidate of candidates) {
      let answer: SessionConfigOption[]
      try {
        answer = await acp.setConfigOption(option.id, modes[candidate])
      } catch (error) {
        if (!(error instanceof RequestError)) throw error
        if (candidate === policy && fallback) {
          reason =
            error.code === -32602 ? t('chat.permissionsReasonUnlisted') : requestErrorReason(error)
          continue
        }
        if (error.code === -32602)
          throw new Error(t('errors.permissions.unavailable', modeLabels(agent, policy)), {
            cause: error
          })
        throw new Error(
          t('errors.permissions.failed', {
            ...modeLabels(agent, candidate),
            reason: requestErrorReason(error)
          }),
          { cause: error }
        )
      }
      const reported = modeOf(answer)
      const applied = confirmPolicy(agent, policy, candidate, reported)
      if (!applied) return stopUnconfirmed('unconfirmed', candidate)
      runtime.appliedMode = reported
      runtime.confirmedPolicy = applied
      this.storeConfigOptions(sessionId, answer)
      if (applied === policy) runtime.fallbackNoticed = false
      else this.noticeFallback(sessionId, agent, policy, applied, reason)
      return
    }
  }

  // An agent with no modes is held to the policy by the answers onPermission gives, so a policy
  // takes effect at the next request.
  private applyGrokPolicy(sessionId: string, agent: AgentKind, policy: PermissionPolicy): void {
    const runtime = this.runtime(sessionId)
    const applied = fallbackOf(agent, policy) ?? policy
    runtime.confirmedPolicy = applied
    if (applied === policy) runtime.fallbackNoticed = false
    else this.noticeFallback(sessionId, agent, policy, applied, t('chat.permissionsReasonGrok'))
  }

  private noticeFallback(
    sessionId: string,
    agent: AgentKind,
    wanted: PermissionPolicy,
    applied: PermissionPolicy,
    reason: string
  ): void {
    const runtime = this.runtime(sessionId)
    if (runtime.fallbackNoticed) return
    this.notice(
      sessionId,
      t('chat.permissionsFallback', {
        ...modeLabels(agent, applied),
        wanted: modeLabels(agent, wanted).mode,
        reason,
        modeLine: t(`permissionModes.${applied}.${agent}`)
      })
    )
    runtime.fallbackNoticed = true
  }

  private modeDrifted(sessionId: string): boolean {
    const runtime = this.runtime(sessionId)
    const { agent, policy } = this.session(sessionId)
    const modes = MODE_FOR_POLICY[agent]
    return (
      modes !== null &&
      runtime.appliedMode !== CLAUDE_PLAN_MODE &&
      runtime.appliedMode !== modes[runtime.confirmedPolicy ?? policy]
    )
  }

  private async restoreMode(sessionId: string, acp: AcpSession): Promise<void> {
    try {
      await this.applyMode(sessionId, acp, this.session(sessionId).policy)
      this.publishRunningPolicy(sessionId)
    } catch (error) {
      if (this.runtime(sessionId).acp === acp) await this.stopForModeFailure(sessionId, error)
      throw error
    }
  }

  private async stopForModeFailure(sessionId: string, error: unknown): Promise<void> {
    const runtime = this.runtime(sessionId)
    const { turn } = runtime
    this.stopAdapter(sessionId)
    runtime.steering.clear()
    this.deps.emit({ type: 'session-capabilities', sessionId, steering: false })
    if (turn?.sent) await this.endTurn(sessionId, 'error', { turn, error })
    else this.reportFailure(sessionId, error)
  }

  // An option set while the session was not live meets the agent here first; one it refuses is
  // dropped and reported instead of failing the start.
  private async restoreOption(
    sessionId: string,
    acp: AcpSession,
    configId: string,
    value: string
  ): Promise<void> {
    try {
      this.storeConfigOptions(sessionId, await acp.setConfigOption(configId, value))
    } catch (error) {
      if (!(error instanceof RequestError)) throw error
      this.deps.store.update((draft) => {
        delete sessionIn(draft, sessionId).options[configId]
      })
      this.runtime(sessionId).transcript.notice(
        t('errors.optionRejected', { option: configId, value, message: error.message })
      )
    }
  }

  private onUpdate(sessionId: string, envelope: UpdateEnvelope): void {
    const runtime = this.runtime(sessionId)
    const session = this.brief(sessionId)
    const rootId = session.acpSessionId
    const { update } = envelope
    if (envelope.sessionId === rootId && this.handleAgentCompaction(sessionId, update)) return
    if (
      !runtime.transcript.isReplaying &&
      envelope.sessionId === rootId &&
      waitStopped(session.operatorWait) &&
      (update.sessionUpdate === 'agent_message_chunk' ||
        update.sessionUpdate === 'agent_thought_chunk' ||
        update.sessionUpdate === 'tool_call')
    )
      return
    if (
      envelope.sessionId === rootId &&
      !runtime.transcript.isReplaying &&
      (update.sessionUpdate === 'agent_message_chunk' ||
        update.sessionUpdate === 'agent_thought_chunk' ||
        update.sessionUpdate === 'tool_call')
    ) {
      this.quickReplies.dismiss(sessionId)
      this.clearRetry(sessionId)
    }
    if (session.agent === 'claude' && !isAirUpdate(update) && isAutoFallbackLine(update)) return
    if (session.agent === 'claude' && !runtime.transcript.isReplaying && '_meta' in update)
      this.deps.limits?.observeLiveEvent(this.limitId(session), update._meta)
    if (
      runtime.turn?.sent &&
      !runtime.turn.received &&
      envelope.sessionId === rootId &&
      RECEIPT_KINDS.has(update.sessionUpdate)
    ) {
      runtime.turn.received = true
      this.confirmConnection(sessionId)
    }
    if (isAirUpdate(update)) {
      if (rootId)
        this.onBackgroundUpdate(sessionId, rootId, { sessionId: envelope.sessionId, update })
      return
    }
    if (
      !runtime.transcript.isReplaying &&
      (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update')
    ) {
      const questions = runtime.questions
      if (update.sessionUpdate === 'tool_call' && isOperatorQuestion(update.title, update.rawInput))
        questions.add(update.toolCallId)
      if (update.status === 'completed' || update.status === 'failed')
        questions.delete(update.toolCallId)
      this.syncWaiting(sessionId)
    }
    if (rootId !== null && envelope.sessionId !== rootId) {
      if (
        !runtime.transcript.isReplaying &&
        update.sessionUpdate === 'agent_message_chunk' &&
        update.content.type === 'text'
      )
        runtime.activity.appendHelperText(
          envelope.sessionId,
          update.messageId ?? null,
          update.content.text
        )
      const changed = runtime.activity.applyHelperUpdate(envelope.sessionId, update)
      if (changed && !runtime.transcript.isReplaying) this.publishBackground(sessionId)
      return
    }
    if (
      !runtime.transcript.isReplaying &&
      (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update')
    )
      for (const handler of [...this.toolCallHandlers]) handler(sessionId, update)
    const gainedOutput = runtime.activity.noteToolCall(update)
    if (gainedOutput && !runtime.transcript.isReplaying) this.publishBackground(sessionId)
    if (!runtime.transcript.isReplaying) {
      if (update.sessionUpdate === 'agent_message_chunk' && update.content.type === 'text') {
        const id = update.messageId ?? null
        if (runtime.waitReply && id !== runtime.waitReply.id) this.finishWaitReply(sessionId)
        if (waitStopped(this.brief(sessionId).operatorWait)) return
        runtime.waitReply ??= { id, text: '' }
        runtime.waitReply.text += update.content.text
      } else if (update.sessionUpdate === 'tool_call') {
        runtime.waitReply = null
        if (isOperatorQuestion(update.title, update.rawInput))
          this.observeOperatorWait(sessionId, {
            type: 'question',
            text: operatorQuestionText(update.title, update.rawInput)
          })
        else this.observeOperatorWait(sessionId, { type: 'work' })
      }
      if (
        update.sessionUpdate === 'tool_call_update' &&
        runtime.waitSignalPending &&
        runtime.questions.size === 0
      )
        this.queueWaitAction(sessionId, 'signal')
    }
    switch (update.sessionUpdate) {
      case 'usage_update':
        this.storeContext(sessionId, { used: update.used, size: update.size })
        if (!runtime.transcript.isReplaying) this.storeCost(sessionId, update.cost)
        return
      case 'config_option_update': {
        this.storeConfigOptions(sessionId, update.configOptions)
        if (runtime.appliedMode !== null) {
          const reported = modeOf(update.configOptions)
          runtime.appliedMode = reported
          // restoreMode shows its own failure on the session.
          if (this.modeDrifted(sessionId))
            void this.transition(sessionId, async () => {
              const { acp } = runtime
              if (acp && this.modeDrifted(sessionId)) await this.restoreMode(sessionId, acp)
            }).catch(() => undefined)
        }
        return
      }
      case 'session_info_update': {
        const retry = retryNoticeOf(session.agent, update._meta)
        if (
          retry &&
          envelope.sessionId === rootId &&
          !runtime.transcript.isReplaying &&
          runtime.turn
        )
          this.setActivity(sessionId, {
            retry: {
              ...retry,
              since: this.liveActivities.get(sessionId)?.retry?.since ?? new Date().toISOString()
            }
          })
        const goal = goalSnapshotOf(update._meta)
        if (goal !== undefined) {
          const previous = session.goal
          this.storeGoal(sessionId, goal)
          if (
            !runtime.transcript.isReplaying &&
            goal?.status === 'blocked' &&
            (previous?.status !== 'blocked' || previous.iterations !== goal.iterations)
          )
            this.observeOperatorWait(sessionId, {
              type: 'blocked',
              text: runtime.waitReply?.text || runtime.transcript.finalMessage() || goal.objective
            })
        }
        return
      }
      default:
        runtime.transcript.apply(
          session.agent === 'codex' && update.sessionUpdate === 'user_message_chunk'
            ? { ...update, content: linkedImage(update.content) }
            : update,
          {
            stopCause: this.restarting
              ? 'restart'
              : this.liveActivities.get(sessionId)?.switchingAccount
                ? 'account-switch'
                : this.updating.has(session.agent)
                  ? 'update'
                  : 'operator'
          }
        )
    }
  }

  // An agent compacts an idle chat with a turn of its own that Moly never prompted and that ends
  // with no TurnEnd. It is shown and nothing else: no status, limit, switch or operator-wait signal.
  private handleAgentCompaction(sessionId: string, update: UpdateEnvelope['update']): boolean {
    const runtime = this.runtime(sessionId)
    if (
      runtime.transcript.isReplaying ||
      (update.sessionUpdate !== 'tool_call' && update.sessionUpdate !== 'tool_call_update') ||
      !isContextCompaction(update._meta)
    )
      return false
    const compactions = runtime.agentCompactions
    if (!compactions.has(update.toolCallId)) {
      if (runtime.turn || this.rootTurnActive(sessionId)) return false
      compactions.add(update.toolCallId)
    }
    runtime.transcript.addAgentCompaction(update)
    if (update.status === 'completed' || update.status === 'failed')
      compactions.delete(update.toolCallId)
    if (!runtime.turn) this.armReaper(sessionId)
    return true
  }

  private onBackgroundUpdate(sessionId: string, rootId: string, envelope: AirEnvelope): void {
    const runtime = this.runtime(sessionId)
    const rootTurnWasActive = runtime.activity.rootTurnActive(rootId)
    const replaying = runtime.transcript.isReplaying
    const update = envelope.update
    const agent = this.brief(sessionId).agent
    if (
      !replaying &&
      (envelope.sessionId === rootId || runtime.activity.hasHelper(envelope.sessionId)) &&
      ((update.sessionUpdate === 'async_task_state_update' &&
        update.state === 'failed' &&
        backgroundLimitError(agent, update.summary)) ||
        (update.sessionUpdate === 'subagent_state_update' &&
          !isLiveState(update.state ?? 'disconnected') &&
          backgroundLimitError(agent, runtime.activity.helperText(update.subagentSessionId))))
    )
      this.backgroundLimit(sessionId)
    runtime.activity.apply(envelope, rootId, replaying ? null : new Date().toISOString())
    if (replaying) return
    if (envelope.update.sessionUpdate === 'subagent_spawned')
      this.observeOperatorWait(sessionId, { type: 'work' })
    this.publishBackground(sessionId)
    if (runtime.activity.rootTurnActive(rootId)) {
      if (!rootTurnWasActive) {
        runtime.transcript.beginAutonomousTurn()
        this.reportOverlap(sessionId)
      }
      this.setStatus(sessionId, 'running')
    } else if (rootTurnWasActive && !runtime.turn && !runtime.backgroundLimitPending) {
      const { update } = envelope
      const state = update.sessionUpdate === 'async_task_state_update' ? update.state : 'stopped'
      this.endTurnLater(sessionId, state === 'completed' ? 'end_turn' : state)
    }
    this.armReaper(sessionId)
  }

  private backgroundLimitFailure(sessionId: string): RequestError {
    const agent = this.session(sessionId).agent
    return new RequestError(-32603, t('limitPause.exhausted'), exhaustedErrorData(agent))
  }

  private backgroundLimit(sessionId: string): void {
    const runtime = this.runtime(sessionId)
    const session = this.session(sessionId)
    if (
      this.quitting ||
      runtime.transcript.isReplaying ||
      runtime.stoppedByOperator ||
      session.removing ||
      session.supersededBy ||
      session.limitHit ||
      runtime.backgroundLimitPending
    )
      return
    runtime.backgroundLimitWork = runtime.activity.items()
    runtime.backgroundLimitPending = true
    if (runtime.turn) {
      void runtime.acp?.cancel().catch((error: unknown) => this.reportFailure(sessionId, error))
    } else this.endTurnLater(sessionId, 'failed', this.backgroundLimitFailure(sessionId))
  }

  private storeConfigOptions(sessionId: string, options: SessionConfigOption[]): void {
    this.runtime(sessionId).configOptions = options
    this.deps.emit({ type: 'session-options', sessionId, options })
    const session = this.session(sessionId)
    this.storeAgentOffer(session.agent, options)
    const modelName = modelNameOf(options)
    const effortName = effortNameOf(options)
    if (session.modelName === modelName && session.effortName === effortName) return
    this.deps.store.update((draft) => {
      Object.assign(sessionIn(draft, sessionId), { modelName, effortName })
    })
  }

  private storeAgentOffer(agent: AgentKind, options: SessionConfigOption[]): void {
    const saved = this.deps.store.get().agentOffers[agent]
    const offer = offerOf(options, saved)
    const empty = !offer.models.length && !offer.efforts.length
    if (empty || isDeepStrictEqual(saved, offer)) return
    this.deps.store.update((draft) => {
      draft.agentOffers[agent] = offer
    })
  }

  // Only dollars count; another unit is never read as money.
  private storeCost(
    sessionId: string,
    cost: { amount: number; currency: string } | null | undefined
  ): void {
    if (cost?.currency !== 'USD' || !Number.isFinite(cost.amount) || cost.amount < 0) return
    const previous = this.session(sessionId).cost
    if (previous?.reported === cost.amount) return
    this.patchSession(sessionId, {
      cost: withCost(previous, cost.amount, dayOf(new Date()))
    })
  }

  // Usage can arrive many times a turn, so it reaches the file with the turn's end (or any earlier
  // write), not on its own.
  private storeContext(sessionId: string, context: Session['context']): void {
    if (isDeepStrictEqual(this.brief(sessionId).context, context)) return
    this.patchSession(sessionId, { context })
  }

  private finishWaitReply(sessionId: string): void {
    const runtime = this.runtime(sessionId)
    const reply = runtime.waitReply
    runtime.waitReply = null
    if (reply) this.observeOperatorWait(sessionId, { type: 'reply', text: reply.text })
  }

  private observeOperatorWait(sessionId: string, event: OperatorWaitEvent): void {
    const runtime = this.runtime(sessionId)
    const previous = this.session(sessionId).operatorWait
    const result = operatorWait(previous, runtime.waitPreviousReply, event)
    runtime.waitPreviousReply = result.previousReply
    if (!result.state?.reason || isDeepStrictEqual(previous, result.state)) return
    this.deps.store.update((draft) => {
      sessionIn(draft, sessionId).operatorWait = result.state
      if (result.action === 'stop') {
        sessionIn(draft, sessionId).continuationBlocked = true
        dropContinuePrompts(draft, sessionId)
      }
    })
    if (result.action === 'signal') runtime.waitSignalPending = true
    if (result.action !== 'none') this.queueWaitAction(sessionId, result.action)
  }

  private queueWaitAction(sessionId: string, action: 'signal' | 'stop'): void {
    const runtime = this.runtime(sessionId)
    runtime.waitActions = runtime.waitActions
      .then(async () => {
        if (this.quitting) return
        const session = this.session(sessionId)
        if (!session.operatorWait?.reason) return
        const facts = {
          pending: runtime.waitSignalPending,
          stopped: waitStopped(session.operatorWait),
          questionOpen: runtime.questions.size > 0,
          repliesCanAnswer: this.quickReplies.canAnswer(sessionId),
          userQueued: this.queuedEntries(sessionId).some((prompt) => prompt.origin === 'user'),
          running: Boolean(runtime.turn || this.rootTurnActive(sessionId)),
          canSteer: Boolean(runtime.acp && supportsSteering(runtime.acp)),
          canPauseGoal: Boolean(
            hasGoalControls(session.agent) && session.goal && runtime.acp && session.acpSessionId
          )
        }
        const step = waitStep(action, facts)
        if (step === 'none') return
        runtime.waitSignalPending = false
        if (step === 'drop') return
        if (step === 'pauseGoal' || step === 'cancel') {
          if (step === 'pauseGoal' && runtime.acp && session.acpSessionId) {
            try {
              await runtime.acp.ext('_session/goal', {
                sessionId: session.acpSessionId,
                action: 'pause'
              })
              this.deps.store.update((draft) => {
                const wait = sessionIn(draft, sessionId).operatorWait
                if (wait) wait.pausedGoal = true
              })
              return
            } catch (cause) {
              await this.cancel(sessionId)
              throw new Error(t('errors.goalWaitFailed'), { cause })
            }
          }
          await this.cancel(sessionId)
          return
        }
        if (step === 'cancelThenEnqueue') {
          await this.cancel(sessionId)
          runtime.held = false
        }
        const { entryId } = await this.enqueueEntry(sessionId, {
          origin: 'continue',
          reason: 'wait',
          text: tEnglish('prompts.operatorWait'),
          startsTurn: true
        })
        const prompt = this.queuedEntries(sessionId).find((entry) => entry.id === entryId)
        if (step === 'steer' && prompt) await this.steerQueuedPrompt(sessionId, prompt)
      })
      .catch((error: unknown) => this.reportFailure(sessionId, error))
  }

  private async answerOperatorWait(sessionId: string): Promise<void> {
    const runtime = this.runtime(sessionId)
    await runtime.waitActions
    const session = this.session(sessionId)
    if (session.operatorWait?.pausedGoal && session.goal) {
      try {
        const acp = await this.openLive(sessionId)
        if (!acp || 'reason' in acp || !session.acpSessionId)
          throw new Error(t('errors.goalWaitFailed'))
        this.assertNotQuitting()
        await acp.ext('_session/goal', { sessionId: session.acpSessionId, action: 'resume' })
      } catch {
        this.notice(sessionId, t('errors.goalWaitFailed'))
      }
    }
    runtime.waitSignalPending = false
    runtime.waitPreviousReply = undefined
    runtime.waitReply = null
    if (session.operatorWait) {
      this.deps.store.update((draft) => {
        delete sessionIn(draft, sessionId).operatorWait
        dropContinuePrompts(draft, sessionId)
      })
      this.syncWaiting(sessionId)
    }
  }

  private storeGoal(sessionId: string, snapshot: GoalSnapshot | null): void {
    const goal = snapshot && { ...snapshot, confirmed: true }
    if (isDeepStrictEqual(this.brief(sessionId).goal, goal)) return
    this.patchSession(sessionId, { goal })
  }

  private patchSession(sessionId: string, patch: SessionPatch): void {
    this.deps.store.patchSession(sessionId, patch)
    this.deps.emit({ type: 'session-patch', sessionId, patch })
  }

  // The agent's reply to the load decides whether a stored goal still stands.
  private unconfirmGoal(sessionId: string): void {
    const { goal } = this.session(sessionId)
    if (!goal?.confirmed) return
    this.deps.store.update((draft) => {
      sessionIn(draft, sessionId).goal = { ...goal, confirmed: false }
    })
  }

  // Mid-turn, the failed prompt reports this exit instead.
  private onExit(sessionId: string, acp: AcpSession, reason: Error): void {
    const runtime = this.runtime(sessionId)
    if (runtime.acp !== acp) return
    if (
      (runtime.turn?.sent || runtime.activity.interruptible) &&
      classifyTurnError(this.session(sessionId).agent, reason) === 'connection' &&
      !this.recovery.has(sessionId)
    )
      this.recovery.begin(sessionId, 'connection', false)
    if (runtime.turn) {
      runtime.turn.interruption = true
      runtime.turn.continuationBlocked = this.continuationBlocked(sessionId)
    }
    if (!runtime.turn && runtime.activity.interruptible) {
      const turn = interruptedTurn()
      turn.continuationBlocked = this.continuationBlocked(sessionId)
      runtime.turn = turn
      void this.transition(sessionId, () =>
        this.settleTurn(sessionId, turn, 'error', reason)
      ).catch((error: unknown) => this.reportFailure(sessionId, error))
    }
    if (!runtime.turn) this.reportFailure(sessionId, reason)
    this.stopAdapter(sessionId)
    runtime.steering.clear()
    this.deps.emit({ type: 'session-capabilities', sessionId, steering: false })
    if (!runtime.turn) this.endTurnLater(sessionId, 'error', reason)
  }

  private runningPolicy(sessionId: string): PermissionPolicy {
    const session = this.session(sessionId)
    const runtime = this.runtime(sessionId)
    return session.agent === 'codex' && runtime.turn?.sent
      ? (runtime.turn.policy ?? session.policy)
      : (runtime.confirmedPolicy ?? session.policy)
  }

  private publishRunningPolicy(sessionId: string): void {
    const runtime = this.runtime(sessionId)
    const running = runtime.acp ? this.runningPolicy(sessionId) : null
    const policy = runtime.acp && running !== this.session(sessionId).policy ? running : null
    if (runtime.publishedRunningPolicy === policy) return
    runtime.publishedRunningPolicy = policy
    this.deps.emit({ type: 'session-running-policy', sessionId, policy })
  }

  private async onPermission(
    sessionId: string,
    request: RequestPermissionRequest,
    refused: IsolationTarget[]
  ): Promise<RequestPermissionResponse> {
    const runtime = this.runtime(sessionId)
    const session = this.session(sessionId)
    const modeless = MODE_FOR_POLICY[session.agent] === null
    let options = request.options
    if (modeless) options = options.filter(({ kind }) => kind !== 'allow_always')
    else if (session.agent === 'claude') options = narrowPlanExit(options)
    if (runtime.turn?.sent && request.sessionId === session.acpSessionId)
      runtime.turn.received = true
    const script = molyScriptTool(request.toolCall)
    const title =
      (script ? scriptDescription(request.toolCall.rawInput) : null) ?? request.toolCall.title ?? ''
    const { acp, permissionEpoch } = runtime
    const asked = { title, toolCall: request.toolCall }
    const files = refused.length > 0 ? pathsOf(asked) : []
    if (
      isolationRefuses(asked, refused, platform) ||
      (files.length > 0 && (await leadToRefused(files, refused)))
    ) {
      runtime.transcript.notice(t('chat.isolationRefused', { title }))
      // Without a reject option, cancelling is the only answer that keeps the call from running.
      const reject = pickOptionId(options, 'reject')
      return reject
        ? { outcome: { outcome: 'selected', optionId: reject } }
        : { outcome: { outcome: 'cancelled' } }
    }
    let answer: string | null = null
    if (script === 'moly_read' || script === 'moly_search') {
      const allow = pickOptionId(options, 'allow')
      if (allow) return { outcome: { outcome: 'selected', optionId: allow } }
    }
    if (modeless) {
      const running = this.runningPolicy(sessionId)
      const policy = running === 'full' && session.policy !== 'full' ? 'ask' : running
      const inside =
        policy === 'accept-edits'
          ? await this.locationsInside(sessionId, request.toolCall.locations ?? [])
          : null
      if (runtime.acp !== acp || runtime.permissionEpoch !== permissionEpoch)
        return { outcome: { outcome: 'cancelled' } }
      answer = modelessAnswer(policy, request.toolCall.kind ?? null, inside, options)
    } else if (session.policy === 'full' && this.runningPolicy(sessionId) === 'full') {
      answer = pickOptionId(options, 'allow')
    }
    if (answer) return { outcome: { outcome: 'selected', optionId: answer } }
    const requestId = randomUUID()
    const helper = this.runtime(sessionId).activity.helperOf(
      request.sessionId,
      request.toolCall.toolCallId
    )
    const event: PermissionRequest = {
      type: 'permission-request',
      toolKind: request.toolCall.kind ?? null,
      requestId,
      askedAt: new Date().toISOString(),
      sessionId,
      title,
      acpSessionId: request.sessionId,
      ...(helper ? { helper } : {}),
      toolCall: structuredClone(request.toolCall),
      options: options.map(({ optionId, name, kind }) => ({ optionId, name, kind }))
    }
    const response = new Promise<RequestPermissionResponse>((resolve) => {
      this.permissions.set(requestId, { request: event, resolve })
    })
    this.syncWaiting(sessionId)
    this.deps.emit(event)
    return response
  }

  // Null when the request names no path, which Accept edits never approves.
  private async locationsInside(
    sessionId: string,
    locations: { path: string }[]
  ): Promise<boolean | null> {
    if (locations.length === 0) return null
    const worktree = this.task(this.session(sessionId).taskId).worktreePath
    return (await Promise.all(locations.map(({ path }) => isInsideWorktree(worktree, path)))).every(
      Boolean
    )
  }

  private dropPermissions(sessionId: string): void {
    this.quickReplies.stop(sessionId)
    this.runtime(sessionId).permissionEpoch++
    this.runtime(sessionId).questions.clear()
    for (const [requestId, pending] of [...this.permissions]) {
      if (pending.request.sessionId === sessionId) this.respondPermission(requestId, null)
    }
    try {
      this.syncWaiting(sessionId)
    } catch (error) {
      this.reportFailure(sessionId, error)
    }
  }

  private syncWaiting(sessionId: string): void {
    const session = this.deps.store.get().sessions.find(({ id }) => id === sessionId)
    if (this.quitting || !session) return
    const waiting =
      waitStopped(session.operatorWait) ||
      this.quickReplies.blocks(sessionId) ||
      this.quickReplies.restored(sessionId) ||
      this.runtime(sessionId).questions.size > 0 ||
      [...this.permissions.values()].some(({ request }) => request.sessionId === sessionId)
    if (session.continuationBlocked === waiting) return
    this.deps.store.update((draft) => {
      sessionIn(draft, sessionId).continuationBlocked = waiting
    })
  }

  searchConversations(spaceId: string, query: string): ConversationResult[] {
    if (!this.deps.conversations) throw new Error(t('errors.conversationSearchUnavailable'))
    return this.deps.conversations.search(this.deps.store.get(), {
      spaceId,
      text: query,
      order: 'relevant',
      limit: 20
    }).matches
  }

  async indexConversations(): Promise<void> {
    await this.deps.conversations?.catchUp(
      () => new Set(this.deps.store.get().sessions.map(({ id }) => id)),
      this.transcripts
    )
  }

  private async loadChat(sessionId: string): Promise<void> {
    if (this.loadedChats.has(sessionId)) return
    const pending = this.loadingChats.get(sessionId)
    if (pending) return pending
    const loading = this.transcripts.load(sessionId).then((saved) => {
      const transcript = this.runtime(sessionId).transcript
      transcript.restore([...saved, ...transcript.view()])
      this.loadedChats.add(sessionId)
    })
    this.loadingChats.set(sessionId, loading)
    try {
      await loading
    } finally {
      this.loadingChats.delete(sessionId)
    }
  }

  private saveChat(sessionId: string): void {
    if (!this.loadedChats.has(sessionId)) return
    const transcript = this.runtime(sessionId).transcript
    void this.transcripts.save(sessionId, transcript.snapshot()).catch((error: unknown) => {
      transcript.notice(messageOf(error))
    })
  }

  private evictChat(sessionId: string): void {
    const runtime = this.runtimes.get(sessionId)
    if (
      !runtime ||
      !this.loadedChats.has(sessionId) ||
      this.chatOrder.includes(sessionId) ||
      runtime.acp ||
      runtime.starting ||
      runtime.stopping ||
      runtime.turn ||
      runtime.ending ||
      this.failedAdapters.has(sessionId)
    )
      return
    this.saveChat(sessionId)
    runtime.transcript.clear()
    this.loadedChats.delete(sessionId)
  }

  private saveDormantTranscript(sessionId: string): void {
    const runtime = this.runtime(sessionId)
    if (!runtime.acp && !runtime.starting && !runtime.turn && !runtime.ending)
      this.saveChat(sessionId)
    this.evictChat(sessionId)
  }

  private stopAdapter(sessionId: string): Promise<void> {
    const runtime = this.runtime(sessionId)
    clearReaper(runtime)
    const adapter = runtime.acp ?? this.failedAdapters.get(sessionId)?.acp
    const disposed = adapter
      ? this.disposeAdapter(sessionId, adapter)
      : (runtime.stopping ?? Promise.resolve())
    runtime.acp = null
    runtime.outdated = null
    runtime.configOptions = []
    runtime.appliedMode = null
    runtime.confirmedPolicy = null
    this.publishRunningPolicy(sessionId)
    runtime.fallbackNoticed = false
    this.deps.emit({ type: 'session-options', sessionId, options: [] })
    this.endActivity(sessionId)
    this.clearRetry(sessionId)
    this.dropPermissions(sessionId)
    this.saveDormantTranscript(sessionId)
    return disposed
  }

  private endActivity(sessionId: string): void {
    this.runtime(sessionId).agentCompactions.clear()
    if (this.runtime(sessionId).activity.disconnect()) {
      this.publishBackground(sessionId)
    }
  }

  private publishBackground(sessionId: string): void {
    this.restartProgress?.()
    const runtime = this.runtime(sessionId)
    const backgroundWork = runtime.activity.live && !runtime.stoppedByOperator
    if (Boolean(this.session(sessionId).backgroundWork) !== backgroundWork)
      this.deps.store.update((draft) => {
        sessionIn(draft, sessionId).backgroundWork = backgroundWork
      })
    const items = runtime.activity.items()
    this.deps.emit({ type: 'background', sessionId, items })
  }

  private releaseAgent(id: string): Promise<void> {
    const stopped = this.stopAdapter(id)
    this.saveDormantTranscript(id)
    this.deps.emit({ type: 'session-capabilities', sessionId: id, steering: false })
    return stopped
  }

  private armReaper(sessionId: string): void {
    const runtime = this.runtime(sessionId)
    clearReaper(runtime)
    if (!reapable(runtime)) return
    const minutes = this.deps.store.read((state) => state.settings.idleReaperMinutes)
    const delay = runtime.acp === runtime.outdated ? 0 : Math.min(minutes * 60_000, MAX_TIMER_MS)
    const armedFor = runtime.acp
    runtime.reaper = setTimeout(() => {
      runtime.reaper = null
      void this.transition(sessionId, () => {
        if (runtime.acp === armedFor && reapable(runtime)) {
          void this.releaseAgent(sessionId)
        }
      })
    }, delay)
  }

  private assertNotQuitting(): void {
    if (this.quitting || this.restarting) throw new Error(t('errors.quitting'))
  }

  // A frontend turn writes alone; every other turn shares the task. A refusal queues the session
  // with one notice naming whom it waits for, and no admission or adapter start happens.
  private requestWrite(sessionId: string): boolean {
    const { taskId } = this.session(sessionId)
    const frontend = hasFrontendWork(this.deps.store.get(), sessionId)
    const othersBusy = this.otherWorking(taskId, sessionId) !== undefined
    const kind = frontend ? 'exclusive' : 'shared'
    if (this.writes.request(taskId, sessionId, kind, othersBusy) === 'held') {
      this.clearWriteWait(sessionId)
      return true
    }
    if (!this.writeWaits.has(sessionId))
      this.writeWaits.set(
        sessionId,
        this.runtime(sessionId).transcript.notice(this.waitText(sessionId))
      )
    this.setStatus(sessionId, 'queued')
    return false
  }

  private waitText(sessionId: string): string {
    const state = this.deps.store.get()
    const { taskId } = this.session(sessionId)
    const blockerId =
      this.writes.holders(taskId).find((id) => id !== sessionId) ??
      this.otherWorking(taskId, sessionId)?.id
    const blocker = state.sessions.find(({ id }) => id === blockerId)
    return blocker ? t('writes.waiting', { label: blocker.name }) : t('writes.waitingForEdit')
  }

  private otherWorking(taskId: string, sessionId: string): Session | undefined {
    return taskSessions(this.deps.store.get().sessions, taskId).find(
      ({ id }) => id !== sessionId && this.isWorking(id)
    )
  }

  private clearWriteWait(sessionId: string): void {
    const notice = this.writeWaits.get(sessionId)
    this.writeWaits.delete(sessionId)
    if (notice) this.runtimes.get(sessionId)?.transcript.removeNotice(notice)
  }

  private dropWrite(taskId: string, sessionId: string): boolean {
    this.clearWriteWait(sessionId)
    if (!this.writes.holders(taskId).includes(sessionId)) return false
    this.writes.release(taskId, sessionId)
    return true
  }

  // A frontend session keeps the task through its autonomous tail; the end of that tail releases.
  private releaseWrite(sessionId: string): boolean {
    const { taskId } = this.session(sessionId)
    const frontend = hasFrontendWork(this.deps.store.get(), sessionId)
    return !(frontend && this.working(sessionId)) && this.dropWrite(taskId, sessionId)
  }

  private endHold(sessionId: string): void {
    this.releaseWrite(sessionId)
    this.drainWaiting(this.session(sessionId).taskId, sessionId)
  }

  private drainWaiting(taskId: string, exceptId: string): void {
    for (const { id } of taskSessions(this.deps.store.get().sessions, taskId))
      if (id !== exceptId && this.writeWaits.has(id)) void this.drain(id).catch(() => undefined)
  }

  private reportOverlap(sessionId: string): void {
    const holderId = this.writes.exclusiveHolder(this.session(sessionId).taskId)
    if (holderId === null || holderId === sessionId) return
    for (const handler of [...this.overlapHandlers]) {
      try {
        handler({ holderId, sessionId })
      } catch (error) {
        console.error('Reporting a write overlap failed', error)
      }
    }
  }

  private working(sessionId: string): boolean {
    const runtime = this.runtime(sessionId)
    return (
      Boolean(runtime.turn?.sent) || runtime.steering.size > 0 || this.rootTurnActive(sessionId)
    )
  }

  private rootTurnActive(sessionId: string): boolean {
    const rootId = this.session(sessionId).acpSessionId
    return rootId !== null && this.runtime(sessionId).activity.rootTurnActive(rootId)
  }

  transition<T>(sessionId: string, step: () => T | Promise<T>): Promise<T> {
    let runtime: Runtime
    try {
      runtime = this.runtime(sessionId)
    } catch (error) {
      // A caller that outlived its session gets the refusal where it gets every other one.
      return Promise.reject(error)
    }
    const result = runtime.chain.then(async () => {
      this.assertTaskAvailable(this.session(sessionId).taskId)
      this.assertSessionAvailable(sessionId)
      this.activeSteps.add(sessionId)
      try {
        return await step()
      } finally {
        this.activeSteps.delete(sessionId)
      }
    })
    runtime.chain = result.catch(() => undefined)
    return result
  }

  private setActivity(sessionId: string, patch: LiveSessionActivity): void {
    const activity = { ...this.liveActivities.get(sessionId), ...patch }
    for (const key of Object.keys(activity) as (keyof LiveSessionActivity)[])
      if (activity[key] === undefined) delete activity[key]
    if (Object.keys(activity).length) this.liveActivities.set(sessionId, activity)
    else this.liveActivities.delete(sessionId)
    this.deps.emit({ type: 'session-activity', sessionId, activity })
  }

  private clearRetry(sessionId: string): void {
    if (this.liveActivities.get(sessionId)?.retry) this.setActivity(sessionId, { retry: undefined })
  }

  private setSwitching(sessionId: string, label?: string): void {
    this.setActivity(sessionId, {
      switchingAccount: label,
      turnStartedAt: label ? new Date().toISOString() : undefined
    })
  }

  private setStatus(sessionId: string, status: SessionStatus, error?: string): void {
    if (this.session(sessionId).status === status && error === undefined) return
    this.deps.store.update((draft) => {
      applyStatus(sessionIn(draft, sessionId), status)
    })
    this.emitStatus(sessionId, status, error)
  }

  private limitId(session: Pick<Session, 'id' | 'accountId' | 'agent'>): string {
    const identity = this.identity(session.id)
    return (identity ? identity.ai.accountId : session.accountId) ?? defaultLimitId(session.agent)
  }

  private emitStatus(sessionId: string, status: SessionStatus, error?: string): void {
    if (status !== 'running')
      this.setActivity(sessionId, { turnStartedAt: undefined, retry: undefined })
    const sessions = this.deps.store.read((state) => state.sessions)
    const session = sessions.find(({ id }) => id === sessionId)
    if (session) {
      const limitId = this.limitId(session)
      this.deps.limits?.setRunning(
        limitId,
        sessions.some((s) => s.status === 'running' && this.limitId(s) === limitId)
      )
    }
    const event: MolyEvent = {
      type: 'session-status',
      sessionId,
      status,
      ...(error === undefined ? {} : { error })
    }
    this.sessionErrors = sessionErrorsAfter(this.sessionErrors, event)
    this.deps.emit(event)
  }

  private warningFor(taskId: string, sessionId: string): Warning {
    const busy = this.deps.store.read(
      (state) => otherRunningSessions(state.sessions, taskId, sessionId).length > 0
    )
    return busy ? { warning: 'another-agent-active' } : {}
  }

  private continuationReady(sessionId: string): boolean {
    return this.recovery.continuationReady(
      sessionId,
      this.session(sessionId).continuationBlocked === true,
      this.session(sessionId).recoveryExhausted === true
    )
  }

  private dispatchable(sessionId: string, prompt: PendingPrompt): boolean {
    return (
      prompt.sessionId === sessionId &&
      prompt.status === 'queued' &&
      (prompt.origin !== 'continue' || this.continuationReady(sessionId)) &&
      !this.runtime(sessionId).steering.has(prompt.id)
    )
  }

  private nextQueued(sessionId: string, exceptIds: string[] = []): PendingPrompt | undefined {
    const next = this.deps.store.read((state) =>
      state.pendingPrompts.find(
        (prompt) =>
          this.dispatchable(sessionId, prompt) &&
          prompt.startsTurn !== false &&
          !exceptIds.includes(prompt.id)
      )
    )
    if (!next || this.heldForEdit(sessionId, next)) return undefined
    if (next.origin === 'handover' && !this.continuationReady(sessionId)) return undefined
    return next
  }

  private heldForEdit(sessionId: string, prompt: PendingPrompt): boolean {
    if (prompt.origin === 'compact') return false
    if (this.promptEdits.has(sessionId)) return true
    return this.savingPrompts.has(sessionId)
  }

  private session(sessionId: string): Session {
    return this.deps.store.read((state) => byId(state.sessions, sessionId, 'session'))
  }

  // Agent updates arrive by the thousand in a replay; a whole copy of the session would clone its
  // promptOrigins, which grow with every prompt, for each of them.
  private brief(sessionId: string): SessionBrief {
    return this.deps.store.read((state) => {
      const { id, agent, accountId, acpSessionId, operatorWait, goal, context } = byId(
        state.sessions,
        sessionId,
        'session'
      )
      return { id, agent, accountId, acpSessionId, operatorWait, goal, context }
    })
  }

  private task(taskId: string): Task {
    return this.deps.store.read((state) => byId(state.tasks, taskId, 'task'))
  }

  private runtime(sessionId: string): Runtime {
    let runtime = this.runtimes.get(sessionId)
    if (!runtime) {
      // An unknown id rejects here instead of getting a runtime of its own.
      this.session(sessionId)
      runtime = {
        waitActions: Promise.resolve(),
        waitSignalPending: false,
        waitReply: null,
        idleWaiters: [],
        idleWaiterRunning: false,
        held: false,
        stoppedByOperator: false,
        acp: null,
        starting: null,
        stopping: null,
        launched: null,
        appliedMode: null,
        confirmedPolicy: null,
        publishedRunningPolicy: null,
        fallbackNoticed: false,
        configOptions: [],
        transcript: new Transcript(
          (event) => this.deps.emit({ ...event, sessionId }),
          () => this.session(sessionId).promptOrigins
        ),
        ending: null,
        chain: Promise.resolve(),
        turn: null,
        reaper: null,
        resumesAfterUpdate: false,
        outdated: null,
        activity: new BackgroundActivity(),
        steering: new Set(),
        questions: new Set(),
        agentCompactions: new Set(),
        permissionEpoch: 0
      }
      this.runtimes.set(sessionId, runtime)
    }
    return runtime
  }
}

function sessionIn(state: AppState, sessionId: string): Session {
  return byId(state.sessions, sessionId, 'session')
}

function applyStatus(session: Session, status: SessionStatus): void {
  session.status = status
  if (status !== 'queued') session.waitingForConnection = false
  session.lastActiveAt = new Date().toISOString()
}

function clearReaper(runtime: Runtime): void {
  if (runtime.reaper) clearTimeout(runtime.reaper)
  runtime.reaper = null
}

function pendingPrompt(
  sessionId: string,
  text: string,
  origin: PendingPrompt['origin'] = 'user',
  reason?: ContinueReason
): PendingPrompt {
  return {
    images: [],
    id: randomUUID(),
    sessionId,
    text,
    origin,
    ...(reason ? { reason } : {}),
    fromSessionId: null,
    startsTurn: true,
    status: 'queued',
    createdAt: new Date().toISOString()
  }
}

function acceptsImages(acp: AcpSession | null): boolean | null {
  const response = acp?.initializeResponse
  return response ? response.agentCapabilities?.promptCapabilities?.image === true : null
}

function supportsSteering(acp: AcpSession): boolean {
  return asRecord(acp.initializeResponse?._meta?.steering)?.supported === true
}

export type QuestionChange =
  | { asked: { id: string; text: string; options: string[]; suggested: string | null } }
  | { answered: { id: string; answer: string } }

export type QuestionHandler = (sessionId: string, change: QuestionChange) => void

export type ToolCallHandler = (
  sessionId: string,
  update: Extract<UpdateEnvelope['update'], { sessionUpdate: 'tool_call' | 'tool_call_update' }>
) => void

type NewSessionOptions = CreateSessionOptions & {
  // The session whose name a successor carries on.
  namedAfter?: string
  skillFlow?: SessionSkillFlow
  checker?: CheckerRole
  requireStart?: boolean
  policy?: Session['policy']
  optionValues?: Session['options']
}

function pickNaming({
  name,
  nameSetByHand,
  autoTitled
}: Session): Pick<Session, 'name' | 'nameSetByHand' | 'autoTitled'> {
  return { name, nameSetByHand, autoTitled }
}

function buildSession(
  state: AppState,
  task: Task,
  agent: AgentKind,
  options: NewSessionOptions,
  id: string,
  now: string
): Session {
  const project = byId(state.projects, task.projectId, 'project')
  const space = byId(state.spaces, project.spaceId, 'space')
  const predecessor = options.namedAfter
    ? byId(state.sessions, options.namedAfter, 'session')
    : null
  return {
    id,
    removing: false,
    deleteAfter: null,
    archivedAt: null,
    supersededBy: null,
    handoverFile: null,
    taskId: task.id,
    agent,
    accountId: sessionAccountId(resolveIdentity(space, project), agent, options.accountId),
    spawnedBySessionId: options.spawnedBySessionId ?? null,
    pausedUntil: null,
    limitHit: null,
    signInWait: null,
    failedTurn: null,
    acpSessionId: null,
    hasRunTurn: false,
    promptOrigins: [],
    policy: options.policy ?? space.permissionPolicy,
    status: 'idle',
    createdAt: now,
    context: null,
    unread: false,
    lastActiveAt: now,
    options: options.optionValues
      ? { ...options.optionValues }
      : {
          ...(options.model != null ? { model: options.model } : {}),
          ...(options.effort != null ? { effort: options.effort } : {})
        },
    modelName: null,
    effortName: null,
    goal: null,
    frontend: options.frontend ?? false,
    ...(options.planner || predecessor?.planner ? { planner: true as const } : {}),
    ...(options.checker ? { checker: options.checker } : {}),
    ...(predecessor
      ? { ...pickNaming(predecessor), ...carriedWork(predecessor) }
      : {
          name: defaultSessionName(state, task.id),
          nameSetByHand: false,
          autoTitled: false,
          ...(options.skillFlow
            ? {
                skillFlow: options.skillFlow,
                ...(task.ticket
                  ? {
                      work: ticketWork(id, options.skillFlow, task.ticket)
                    }
                  : {})
              }
            : {})
        })
  }
}

function reapable(runtime: Runtime): boolean {
  return (
    !runtime.activity.live &&
    !runtime.turn &&
    runtime.agentCompactions.size === 0 &&
    runtime.steering.size === 0 &&
    runtime.idleWaiters.length === 0 &&
    !runtime.idleWaiterRunning
  )
}
