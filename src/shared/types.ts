import type { Platform } from './platform'
import type { ModelFamily } from './model-family'
import type { StopKind } from './orchestrator/state'
import type { GoalMove } from './orchestrator/goal-move'
import type { HandOverWay } from './orchestrator/hand-over'
import type { HiggsfieldMedia, HiggsfieldStatus, MediaLoad } from './higgsfield'
import type { PullRequestsView } from './pull-requests'
import type { Shortcuts } from './shortcuts'
import type {
  AutoCleanup,
  CleanupRun,
  FreeRequest,
  StorageAdvice,
  StorageKey,
  StorageReport
} from './storage'
import type { SpaceLookValue } from './space-look'
import type { AppLanguageSetting } from './app-language'
import type { SummaryLanguage } from './summary-language'
import type { SpaceIcon } from './space-look'
import type { SidebarKind, SidebarPosition } from './sidebar-order'
import type {
  ContentBlock,
  SessionConfigOption,
  SessionConfigSelectOption,
  ToolCallContent,
  RequestPermissionRequest
} from '@agentclientprotocol/sdk'
import type { GoalStatus } from './goal'
import type { MacLimit } from './task-limit'
import type { WorkDestination } from './orchestrator/destination'
import type { PlanEdit } from './orchestrator/plan'
import type { TestProgress } from './orchestrator/test-progress'
import type {
  FastModeChoice,
  OrchestratorLimits,
  OrchestratorSettingsChange,
  OrchestratorEvent,
  OrchestratorState,
  WorkSource
} from './orchestrator/state'
import type { BatchInput, PickerMode, PinsState } from './frontend-mode'
import type { AgentTurn, RestorePoint, RestorePreview } from './checkpoint'
import type { Comparison, ComparisonInput, PickResult } from './comparison'
import type { EditState, Inspector, StyleEdit } from './direct-edit'
import type { DeviceId } from './preview-device'
import type { MachineHold, MachineStatus } from './core-budget'
import type { StarScene } from './star-scenes'

export type { DeviceId }

export type SettingsView =
  | 'general'
  | 'accounts'
  | 'apps'
  | 'agents'
  | 'compare'
  | 'mcp'
  | 'notifications'
  | 'shortcuts'
  | 'about'
  | 'changelog'
  | 'linear'
  | 'jira'
  | 'plugins'
  | 'config'

export type ResolvedTheme = Exclude<Settings['appearance'], 'system'>

export const PERMISSION_POLICIES = ['ask', 'accept-edits', 'approve-for-me', 'full'] as const
export type PermissionPolicy = (typeof PERMISSION_POLICIES)[number]
export const ACCOUNT_NAME_MAX_CHARS = 80
export const PROJECT_NAME_MAX_CHARS = 80

export const AGENT_KINDS = ['claude', 'codex', 'grok'] as const
export type AgentKind = (typeof AGENT_KINDS)[number]
export const IDENTITY_FIELDS = [
  'claudeAccountIds',
  'codexAccountIds',
  'grokAccountId',
  'githubAccountId',
  'commitName',
  'commitEmail',
  'sshKeyPath'
] as const satisfies readonly (keyof SpaceIdentity)[]

export const SPACE_IDENTITY_FIELDS = [
  ...IDENTITY_FIELDS,
  'linearAccountId',
  'jiraAccountId',
  'higgsfieldAccountId'
] as const

export const EMPTY_IDENTITY: SpaceIdentity = {
  claudeAccountIds: [],
  codexAccountIds: [],
  grokAccountId: null,
  githubAccountId: null,
  linearAccountId: null,
  jiraAccountId: null,
  higgsfieldAccountId: null,
  commitName: null,
  commitEmail: null,
  sshKeyPath: null
}
export const APPEARANCES = ['light', 'dark', 'aurora', 'mono', 'system'] as const
export const KEEP_AWAKE_MODES = ['on', 'agent', 'off'] as const
// What closing a laptop's lid does while agents work: sleep, or keep working on the adapter or on
// battery too.
export const LID_CLOSED_CHOICES = ['sleep', 'adapter', 'battery'] as const
export type LidClosed = (typeof LID_CLOSED_CHOICES)[number]
export type PowerSource = 'ac' | 'dc'
// Windows' lid action index per power source.
export type LidValues = Record<PowerSource, number>
/** What Moly has done to Windows' lid action or to Mac sleep. */
export type LidStatus =
  | { state: 'untouched' }
  // sources: where closing the lid does nothing because of Moly; original: what the user had.
  | { state: 'holding'; sources: PowerSource[]; original: LidValues }
  // Windows kept its own value for these sources, e.g. a setting the organisation manages.
  | { state: 'refused'; sources: PowerSource[] }
  | { state: 'restored'; original: LidValues }
  // Mac sleep is off because of Moly; sources: where the choice keeps it off.
  | { state: 'sleep-off'; sources: PowerSource[] }
  | { state: 'sleep-on' }
  // The sleep permission is not installed, so Moly never runs sudo.
  | { state: 'needs-permission' }
  // The permission file is there, but sudo would not switch sleep without a password.
  | { state: 'sudo-refused' }
  // The user switched sleep off themselves; Moly leaves it to them.
  | { state: 'users-own' }
/** What became of a change asked through macOS' administrator prompt. */
export type PromptOutcome = 'done' | 'cancelled'
/** What Moly put back after a hold ended. */
export type LidPutBack = Extract<LidStatus, { state: 'restored' | 'sleep-on' }>
export const NOTIFICATION_KINDS = ['waiting', 'finished', 'limits', 'spawned', 'scheduled'] as const
export type SessionStatus = 'idle' | 'running' | 'stopped' | 'error' | 'queued'

export type Vendor = AgentKind
export const CONFIG_VENDORS = ['claude', 'codex'] as const satisfies readonly Vendor[]
export type ConfigVendor = (typeof CONFIG_VENDORS)[number]

export type TargetScope =
  { kind: 'base' } | { kind: 'space'; spaceId: string } | { kind: 'project'; projectId: string }

export interface SkillTarget {
  scope: TargetScope
  vendor: AgentKind
  skillsDir: string
  legacyDir?: string
}
export type ResumeMode = 'load' | 'handoff'
export const RESUME_MODE: Record<Vendor, ResumeMode> = {
  claude: 'load',
  codex: 'load',
  grok: 'handoff'
}
export type SwitchResult = { mode: ResumeMode | 'stale'; sessionId: string }
export interface LimitWindow {
  usedPct: number
  resetsAt: string | null
}
export interface ModelWindow extends LimitWindow {
  family: ModelFamily
}
// [seconds since epoch of the reading, used percent, reset time in seconds since epoch | null]
export type LimitPoint = [number, number, number | null]
export const LIMIT_HISTORY_DAYS = 14
// Account id, then window key: 'fiveHour', 'weekly' or 'weekly:<family>'; points run oldest to newest.
export type AccountLimitHistory = Record<string, LimitPoint[]>
export type LimitHistory = Record<string, AccountLimitHistory>
export type WindowStartStatus = { startedAt: string; resetsAt: string } | { error: string }

export interface LimitSnapshot {
  windowStart?: WindowStartStatus
  accountId: string
  fiveHour: LimitWindow | null
  weekly: LimitWindow | null
  weeklyModels?: ModelWindow[]
  fetchedAt: string
  source: 'oauth-usage' | 'codex-app-server' | 'live-event'
  stale: boolean
  readFailure?: UsageFailureKind
  nextReadAt?: string
}
// One finished Grok turn. Kept by account, not by session, so deleting a session never lowers the total.
export interface GrokTurnUsage {
  accountId: string
  endedAt: string
  costUsdTicks: number
  tokens: number
}
export const MERGE_POLICIES = ['manual', 'pr', 'pr-auto', 'direct'] as const
export type MergePolicy = (typeof MERGE_POLICIES)[number]
// How a session's finished work reaches the local folder of a project without a remote.
export const LOCAL_MERGE_POLICIES = ['ask', 'merge', 'orchestrator', 'manual'] as const
export type LocalMergePolicy = (typeof LOCAL_MERGE_POLICIES)[number]
// Why a session's work was not merged into the local folder. unsaved: the folder has changes not
// saved in git; uncommitted: the session's worktree has; untrackedDiffer: files outside git in the
// folder differ from those the work adds.
export const LOCAL_MERGE_REFUSALS = [
  'unsaved',
  'clash',
  'uncommitted',
  'detached',
  'notOnTarget',
  'untrackedDiffer'
] as const
export type LocalMergeRefusal = (typeof LOCAL_MERGE_REFUSALS)[number]

// How far the automatic fix of one clash has come.
export interface ClashTrail {
  // The session that did the work, which is asked to fix the clash and which the bar shows under.
  sessionId: string
  // The turns the session has been asked to fix it in.
  fixTurns: number
  // A fix turn is running now.
  fixing?: true
  // No more automatic fix: the author stopped the turn, or it could not be asked for or went on.
  stopped?: true
}

// What a task remembers about bringing its branch into the local folder's default branch.
export interface LocalMergeRecord {
  // The last merge Moly made: the default branch before it, the merge commit and the tip it took in.
  merge?: { before: string; commit: string; tip: string; sessionId?: string; hidden?: boolean }
  // The branch tip Not now was chosen at; the question comes back once the branch moves on.
  notNowAt?: string
  // The branch tip the last merge was tried at; Merge on its own does not try the same tip again.
  triedAt?: string
  // Why the last try did not merge, and the branch tip it was made at; a clash also keeps the
  // default branch's tip it was found against. clash: the trail of the clash last refused, kept
  // through an unsaved refusal; none means no automatic fix to wait for.
  refused?: {
    kind: LocalMergeRefusal
    files: string[]
    tip: string
    targetTip?: string
    clash?: ClashTrail
  }
  // Handed to the orchestrator from the bar under the chat.
  given?: true
}

// The bar under a session's chat about its work and the local folder. orchestrator: whether the
// project has one to give the work to; place: the task's place in the orchestrator's merge queue;
// current: the branch the folder is on instead of target; waits: the project merges on its own, so
// the merge runs once the refusal's cause is gone.
export type LocalMergeBar =
  | { kind: 'none' }
  | { kind: 'ask'; ahead: number; orchestrator: boolean }
  | { kind: 'merged' }
  | { kind: 'in-folder' }
  | {
      kind: 'refused'
      reason: Exclude<LocalMergeRefusal, 'clash' | 'detached' | 'notOnTarget'>
      files: string[]
      waits?: true
    }
  | { kind: 'refused'; reason: 'detached'; target: string; waits?: true }
  | { kind: 'refused'; reason: 'notOnTarget'; current: string; target: string; waits?: true }
  | { kind: 'clash'; files: string[]; orchestrator: boolean }
  | { kind: 'given'; place: number }

// An undo that would need a revert commit waits for the author to agree to it.
export type UndoMergeOutcome = 'undone' | 'needs-revert'

// What stopped an Accept short of merging: files outside git in the project folder that differ from
// what the task adds. The task may be a dependency merged first in the same Accept.
export interface FilesInTheWay {
  taskId: string
  title: string
  files: string[]
}
export const CONFIG_MODES = ['shared', 'own'] as const
export type ConfigMode = (typeof CONFIG_MODES)[number]
export const LIMIT_WINDOWS = ['fiveHour', 'weekly'] as const
export interface SwitchSettings {
  thresholdPct: number
  autoSwitchSameVendor: boolean
  autoContinueAtReset: boolean
}
export type UsageFailureKind =
  | 'unauthorized'
  | 'expired'
  | 'refused'
  | 'rate-limited'
  | 'no-token'
  | 'error'
  | 'codexMissing'
  | 'probeClosed'
  | 'probeTimeout'
  | 'terminationFailed'

export interface LimitHit {
  stoppedWork?: string[]
  kind?: 'exhausted'
  family?: ModelFamily
  limitId: string
  window: (typeof LIMIT_WINDOWS)[number] | null
  // When the hit was recorded: it names the hit while its reset estimate moves.
  at: string
  resetsAt: string
  estimated: boolean
  error: string
}
export function accountIdsFor(identity: SpaceIdentity, agent: AgentKind): string[] {
  if (agent === 'grok') return identity.grokAccountId === null ? [] : [identity.grokAccountId]
  return identity[agent === 'claude' ? 'claudeAccountIds' : 'codexAccountIds']
}

// Grok's default folder sits in the real home, which a Grok session must never see, so a Grok
// session runs only under the space's Grok account.
export const HAS_DEFAULT_LOGIN: Record<AgentKind, boolean> = {
  claude: true,
  codex: true,
  grok: false
}

/** The kinds HAS_DEFAULT_LOGIN marks true, as a list to check or show. */
export const DEFAULT_LOGIN_VENDORS = ['claude', 'codex'] as const satisfies readonly AgentKind[]

export function defaultLimitId(vendor: Vendor): string {
  return `default:${vendor}`
}

export function defaultLoginVendorOf(
  id: string
): (typeof DEFAULT_LOGIN_VENDORS)[number] | undefined {
  return DEFAULT_LOGIN_VENDORS.find((vendor) => defaultLimitId(vendor) === id)
}
export const TURN_ORIGINS = [
  'user',
  'message',
  'continue',
  'spawn',
  'transfer',
  'handoff',
  'compact',
  'handover'
] as const
export type TurnOrigin = (typeof TURN_ORIGINS)[number]

// Why Moly Lab asked a session to continue; the chat names it on the folded prompt.
export const CONTINUE_REASONS = ['restart', 'quit', 'switch', 'limit', 'wait', 'update'] as const
export type ContinueReason = (typeof CONTINUE_REASONS)[number]

export const COMPACT_MODES = ['smart', 'fresh', 'native'] as const
export type CompactMode = (typeof COMPACT_MODES)[number]

export type CompactProcess = 'handover' | 'continuation'
export interface CompactOutcome {
  status: 'writing' | 'fallback' | 'native' | 'stopped' | 'failed' | 'written'
  sessionId?: string
}

export interface PromptDisplay {
  texts: [number, number][]
  context: [number, number][]
}

export interface PromptOrigin {
  display?: PromptDisplay
  process?: CompactProcess
  compactOutcome?: CompactOutcome
  reason?: ContinueReason
  hash: string
  origin: TurnOrigin
}
export interface TurnEnd {
  stoppedWork?: string[]
  retrying?: boolean
  // Cut off by Moly restarting or quitting, not by the author; a turn that ended on its own while
  // Moly waited to restart is not.
  shutdown?: true
  started: boolean
  sessionId: string
  origins: TurnOrigin[]
  stopReason: string | null
  error: unknown | null
  finalMessage: string
}
export type BeforeTurnHandler = (
  sessionId: string,
  origins: TurnOrigin[],
  fresh: boolean
) => string[]
export type TurnEndHandler = (event: TurnEnd) => void | Promise<void>
// turnId is the chat turn the dispatched prompt opens.
export type BeforeDispatchHandler = (
  sessionId: string,
  pendingIds: string[],
  turnId: string
) => Promise<void>
// Option values a session asks its agent for as the agent starts.
export type BeforeStartHandler = (sessionId: string) => Record<string, string>
// A session that started working while another held the task exclusively.
export interface WriteOverlap {
  holderId: string
  sessionId: string
}
export interface EnqueueInput {
  kind?: CompactMode
  process?: CompactProcess
  reason?: ContinueReason
  images?: PromptImage[]
  origin: TurnOrigin
  text: string
  fromSessionId?: string | null
  startsTurn: boolean
}
export interface CreateSessionOptions {
  // The skill flow the session gets a copy of; null and absent both mean none.
  skillFlowId?: string | null
  accountId?: string | null
  spawnedBySessionId?: string
  // The session's skill flow runs its checks in fresh sessions; ignored without a skill flow.
  freshChecks?: FreshChecks
  model?: string | null
  effort?: string | null
  frontend?: boolean
  // Return once the session is saved; the agent starts in the session.
  startInBackground?: boolean
  // The orchestrator starts the session to plan a goal.
  planner?: boolean
}

export type AccountKind = Vendor | 'github'

export interface AccountLoginOptions {
  label?: string
  accountId?: string
  // Take over this login of the user's own gh instead of signing in through the browser.
  ghLogin?: string
}

// spaceId null freezes the account in every space; until null lasts until it is unfrozen.
export interface AccountFreeze {
  spaceId: string | null
  until: string | null
}

export interface AiAccount {
  startWindow?: boolean
  freeze?: AccountFreeze
  id: string
  vendor: Vendor
  label: string
  nameVersion?: 1
  // Stored verbatim and never recomputed: on macOS the Keychain item name derives from it
  configDir: string
  email: string | null
  createdAt: string
}

export interface LinearAccount {
  id: string
  label: string
  email: string | null
  secretRef: string
  createdAt: string
}

export interface JiraAccount {
  id: string
  label: string
  site: string
  email: string
  secretRef: string
  createdAt: string
}

export interface HiggsfieldAccount {
  id: string
  label: string
  // Higgsfield rejected the stored sign-in; persisted so it survives a restart.
  signedOut: boolean
  createdAt: string
}

export interface GithubAccount {
  id: string
  login: string
  // Stored verbatim and never recomputed
  ghConfigDir: string
  createdAt: string
}

export interface GithubStarState {
  starred: boolean
  // null until the first offer, which comes as soon as a GitHub account is connected.
  nextOfferAt: string | null
  // The scenes of the current round, the latest last.
  shown: StarScene[]
}

export interface StarOffer {
  accountIds: string[]
  scene: StarScene
}

export interface SpaceIdentity extends Identity {
  linearAccountId: string | null
  jiraAccountId: string | null
  higgsfieldAccountId: string | null
}

export interface Identity {
  // Account lists are ordered: the first is used for new sessions; [] means the default login
  claudeAccountIds: string[]
  codexAccountIds: string[]
  grokAccountId: string | null
  githubAccountId: string | null
  commitName: string | null
  commitEmail: string | null
  sshKeyPath: string | null
}

interface McpServerBase {
  id: string
  name: string
  revision?: number
}
export const DEFAULT_MCP_HEADER_NAME = 'Authorization'
export interface HttpMcpServer extends McpServerBase {
  transport: 'http'
  url: string
  headerName?: string
  headerSecretRef?: string
}
export interface StdioMcpServer extends McpServerBase {
  transport: 'stdio'
  command: string
  args?: string[]
  envSecretRefs?: Record<string, string>
}
export type McpServerConfig = HttpMcpServer | StdioMcpServer
export type McpServerInput =
  | (Omit<HttpMcpServer, 'id' | 'revision' | 'headerSecretRef'> & { id?: string })
  | (Omit<StdioMcpServer, 'id' | 'revision' | 'envSecretRefs'> & { id?: string })
export type McpScope = { spaceId: string } | { projectId: string }
// Relative to the project's space: enabled adds servers the space leaves off, disabled removes
// servers the space has on.
export interface McpOverlay {
  enabled: string[]
  disabled: string[]
}
type McpTransport = McpServerConfig['transport']
export type McpImportSource = 'claude-user' | 'mcp-json' | 'codex'
// Names of the header or environment secrets; copied ones have a value in the file, missing ones do
// not. `variables` names the environment variables the file points a missing header to.
export interface McpImportValues {
  copied: string[]
  missing: string[]
  variables: string[]
}
// One server entry found in a Claude Code or Codex file; carries no values. `file` starts with ~ when
// it is under the home folder. `detail` and `values` are null for an entry Moly cannot read as a server.
export type McpImportRow = {
  key: string
  name: string
  file: string
  source: McpImportSource
  project: string | null
  detail: string | null
  values: McpImportValues | null
} & (
  | { status: 'new'; transport: McpTransport; reason: null }
  | { status: 'added'; transport: McpTransport; reason: string }
  | { status: 'refused'; transport: McpTransport | null; reason: string }
)
export interface McpImportScan {
  rows: McpImportRow[]
  unreadable: { file: string; reason: string }[]
}
export interface McpImportSkip {
  key: string
  reason: string
}
export interface McpImportResult {
  state: AppState
  skipped: McpImportSkip[]
}
export interface McpSecretStatus {
  header: boolean | null
  env: Record<string, boolean>
}

export interface PluginOverlay {
  disabled: string[]
  enabled: string[]
}

export interface InstalledPlugin {
  id: string
  enabledInBase: boolean
}

export type ConfigKind =
  'skill' | 'agent' | 'command' | 'plugin' | 'hook' | 'mcp' | 'setting' | 'claudemd' | 'agentsmd'
export type ConfigScope =
  | { kind: 'base' }
  | { kind: 'space'; spaceId: string }
  | { kind: 'account'; accountId: string }
  | { kind: 'project'; projectId: string }
export type ScopeKey = `{${string}}`
export const scopeKey = (scope: ConfigScope | TargetScope): ScopeKey =>
  JSON.stringify(scope) as ScopeKey
export interface ConfigItem {
  id: string
  vendor: ConfigVendor
  kind: ConfigKind
  scope: ConfigScope
  name: string
  description: string
  // The source file; a server from Settings has molylab:mcp/<serverId>
  path: string
  // Set on a plugin's inner skills, hooks and MCP servers
  pluginId: string | null
  // Plugins only, after the space's overlay
  enabled: boolean | null
  // Already masked: never the raw value.
  detail: string
  // The source was unreadable or malformed
  error?: string
}

export interface AccountHealth {
  kind: AccountKind
  id: string
  state: 'ok' | 'signed-out' | 'folder-missing' | 'unknown'
  detail: string | null
  checkedAt: string
  signedOutSince?: string
  /** Only the default Claude login carries one: an added account's email lives in AppState. */
  email?: string | null
}

export type LoginStatus = 'waiting' | 'done' | 'failed' | 'cancelled'

export interface SessionIdentityView {
  ai: {
    vendor: Vendor
    accountId: string | null
    label: string // worded in the language Moly had at launch
    email: string | null
  }
  acpSessionId: string | null
  stale: boolean // settings changed since this process started
}

// The built-in space's slug. New spaces never get it; a profile that deleted the built-in space
// before that rule may hold a space of the author's under it.
export const BUILT_IN_SPACE_SLUG = 'default'

export interface Space {
  sidebarOrder?: number
  id: string
  name: string
  slug: string
  hidden: boolean
  permissionPolicy: PermissionPolicy
  color: number
  icon: SpaceIcon
  identity: SpaceIdentity
  mcpServerIds: string[]
  plugins: PluginOverlay
  strictMode: boolean
  configMode: ConfigMode
  ownConfigDir: string | null
  // JQL for the space's Jira tickets; null lists the person's open issues.
  jiraFilter: string | null
}

export interface SkippedLink {
  rel: string
  reason: 'missing' | 'never-shared' | 'invalid' | 'loop'
}

export type ConfigModeInput = { mode: 'shared' } | { mode: 'own'; from: 'base' | 'empty' }

export interface ConfigModeResult {
  state: AppState
  notes: string[]
}

export interface StrictProbe {
  home: string
  linked: string[]
  skipped: SkippedLink[]
  missingTools: { bin: string; hint: string | null }[]
  notes: string[]
}

export interface ProjectLocation {
  parentPath: string
  homePath: string
}

export interface CommitAuthor {
  name: string | null
  email: string | null
}

// Signs a new project's first commit in place of whatever neither its space nor Git names.
export const FALLBACK_COMMIT_AUTHOR = { name: 'Moly', email: 'moly@localhost' } as const

export type NewProjectInput = {
  parentPath: string
  name: string
  spaceId: string
} & Partial<Pick<SpaceIdentity, 'commitName' | 'commitEmail'>>

export interface Project {
  sidebarOrder?: number
  id: string
  spaceId: string
  name: string
  slug: string
  repoPath: string
  // Values live only in Moly's secret store; revision goes up with every change of the value.
  secrets: ProjectSecret[]
  overrides: Partial<Identity> & {
    mcpOverlay?: McpOverlay
    mergePolicy?: MergePolicy
    localMerge?: LocalMergePolicy
  }
}

export interface ProjectSecret {
  name: string
  revision: number
}

// What the author sees of an agent's request for project secrets: names and the reason, never a value.
export interface SecretRequest {
  id: string
  sessionId: string
  projectId: string
  names: string[]
  purpose: string
}

export type SecretRequestStatus = 'saved' | 'declined' | 'failed'

// message: why a save failed, for the author only; the agent gets the name and status.
export interface SecretRequestAnswer {
  name: string
  status: SecretRequestStatus
  message?: string
}

export interface ProjectSecretStatus {
  name: string
  status: 'set' | 'missing' | 'unreadable'
}

export const TICKET_PROVIDERS = ['linear', 'github', 'jira'] as const
export type TicketProvider = (typeof TICKET_PROVIDERS)[number]
export interface TicketRef {
  provider: TicketProvider
  id: string
  title: string
  url: string
}
export interface Ticket extends TicketRef {
  body: string
  state: string
}
export interface TicketList {
  provider: TicketProvider
  tickets: Ticket[]
  error: string | null
}

export const PREVIEW_HISTORY_ACTIONS = ['back', 'forward', 'reload'] as const
export type PreviewHistoryAction = (typeof PREVIEW_HISTORY_ACTIONS)[number]
export const MIN_PREVIEW_WIDTH = 420

export const PREVIEW_SCHEMES = ['light', 'dark'] as const
export type PreviewScheme = (typeof PREVIEW_SCHEMES)[number]

export interface SchemeState {
  sessionId: string
  scheme: PreviewScheme | null
  rules: number
  crossOrigin: number
  notice: string | null
}

export interface PreviewState {
  device: DeviceId | null
  deviceClamped: boolean
  sessionId: string
  url: string | null
  partition: string
  open: boolean
  title: string
  loading: boolean
  error: string | null
  driven: boolean
  placement: 'panel' | 'window'
}

export interface PreviewCapture {
  url: string
  bounds: PreviewRect
}

export interface PreviewRect {
  x: number
  y: number
  width: number
  height: number
}

export interface Task {
  autoTitleSessionId?: string
  // Set when the orchestrator started the task: the session building it. Moly Lab merges such a
  // task itself, on this Mac or through a pull request it opens, so its sessions only commit on
  // the branch.
  builderSessionId?: string
  // Set on the task that holds its project's orchestrator conversation.
  orchestratorHome?: true
  sidebarOrder?: number
  ticket: TicketRef | null
  adopted: boolean
  id: string
  projectId: string
  title: string
  branch: string
  worktreePath: string
  baseRef: string
  baseCommit: string | null
  createdAt: string
  // Set when Moly deleted the worktree's downloaded packages; the next turn there asks for an install.
  packagesFreed?: true
  localMerge?: LocalMergeRecord
}

export type CompactResult =
  | { mode: 'handover'; sessionId: string; file: string | null }
  | { mode: 'native' }
  | { mode: 'cancelled' }

export interface SavedPreview {
  url: string | null
  device: DeviceId | null
  open: boolean
  placement: 'panel' | 'window'
}

export type ResumeReason = 'restart' | 'connection' | 'sleep' | 'process'

// The provider is retrying a request; `since` is when the first wait of this incident began.
export interface ProviderRetry {
  kind: 'rate_limited' | 'busy' | 'reconnecting'
  attempt?: number
  maxAttempts?: number
  since: string
}

export interface LiveSessionActivity {
  turnStartedAt?: string
  retry?: ProviderRetry
  switchingAccount?: string
  startingSince?: string
}

export interface OperatorWaitState {
  count: number
  reason?: string
  signalled: boolean
  pausedGoal?: boolean
}

export interface SessionTokens {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

// What a session has spent, as its agent reports it; todayUsd counts the local day `day`.
// `usd` is absent while the agent has reported no dollars. `reported` is the agent's last running
// total, which starts over when the agent restarts. `tokens` is absent until the agent reports
// them. `workMs` is the time prompts spent out with the agent, waits for answers included. These
// three, `model` and the absent `usd` are missing on older saves.
export interface SessionCost {
  usd?: number
  reported: number
  day: string
  todayUsd: number
  tokens?: SessionTokens
  model?: string
  workMs?: number
}

export interface Session {
  cost?: SessionCost
  skillFlow?: SessionSkillFlow
  work?: SessionWork
  checker?: CheckerRole
  pendingQuestion?: QuickReplyState
  operatorWait?: OperatorWaitState
  continuationBlocked?: boolean
  recoveryExhausted?: boolean
  waitingForConnection?: boolean
  backgroundWork?: boolean
  restartWork?: string[]
  // Set at launch after a deliberate quit: the background work that stopped. While set, the
  // session's queued prompts wait for the operator to resume it.
  quitWork?: string[]
  preview?: SavedPreview | null
  sidebarOrder?: number
  // Set on a session that plans a goal for its project's orchestrator.
  planner?: true
  removing: boolean
  promptOrigins: PromptOrigin[]
  deleteAfter: string | null
  archivedAt: string | null
  supersededBy: string | null
  handoverFile: string | null
  spawnedBySessionId: string | null
  pausedUntil: string | null
  limitHit: LimitHit | null
  // Set when a Claude turn failed on sign-in: its prompts stay queued and nothing is dispatched
  // until recovery resends them or the author sends a prompt.
  signInWait: { accountId: string | null } | null
  // The last turn failed with no automatic retry left; the action names the fitting way on.
  failedTurn: { id: string; action: FailedTurnAction } | null
  id: string
  taskId: string
  agent: AgentKind
  accountId: string | null // null = the default login; fixed when the session is created
  acpSessionId: string | null
  hasRunTurn: boolean
  policy: PermissionPolicy
  status: SessionStatus
  createdAt: string
  context: { used: number; size: number } | null
  unread: boolean
  lastActiveAt: string
  options: Record<string, string> // current config option values keyed by option id
  effortName: string | null
  modelName: string | null // display name of the selected model, kept for cards without a live adapter
  goal: SessionGoal | null
  frontend: boolean
  name: string
  nameSetByHand: boolean
  // The automatic title is asked for once, after the first message, unless the name was set by hand.
  autoTitled: boolean
}

export interface GoalSnapshot {
  objective: string
  status: GoalStatus
  iterations?: number
  tokensUsed?: number
  timeUsedSeconds?: number
}

export interface SessionGoal extends GoalSnapshot {
  // False for a goal kept from before a reload, until the live agent reports it again.
  confirmed: boolean
}

export type GoalAction =
  { type: 'set'; objective: string } | { type: 'clear' } | { type: 'pause' } | { type: 'resume' }

export interface TaskUsage {
  totalTokens: number
  toolUses: number
  durationMs: number
}

// The latest of each field the agent reported while the task ran.
export interface TaskProgress {
  summary?: string
  description?: string
  lastToolName?: string
}

// A helper session or a background task of a session, descendants included, as its agent reports
// it. Rebuilt from the agent's replay after every adapter start, so never stored.
export interface BackgroundItem {
  id: string
  kind: 'helper' | 'task'
  name: string
  // An open string for tasks (shell, workflow, monitor, task, …); null for helpers.
  taskType: string | null
  command?: string
  // Whether the task's output can be read; the output itself stays in main.
  hasOutput?: true
  // An open string: running, paused, completed, failed, stopped, cancelled, disconnected, …
  state: string
  canStop: boolean
  // When main saw the work start; null for work it knows only from a replay.
  startedAt: string | null
  usage: TaskUsage | null
  progress?: TaskProgress
  // A helper's own context fill, when its agent reports it.
  context: Session['context']
}

export const PROMPT_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const

export interface PromptImage {
  mimeType: (typeof PROMPT_IMAGE_TYPES)[number]
  data: string
}

export interface StoredImage {
  file: string
  mimeType: PromptImage['mimeType']
}

// resend: the agent never received the prompt; continue: it did and stopped part way.
export const FAILED_TURN_ACTIONS = ['resend', 'continue'] as const
export type FailedTurnAction = (typeof FAILED_TURN_ACTIONS)[number]

export interface PendingPrompt {
  kind?: CompactMode
  process?: CompactProcess
  reason?: ContinueReason
  images: StoredImage[]
  id: string
  sessionId: string
  text: string
  // 'failed': the prompt of the session's failed turn, kept for Resend.
  status: 'queued' | 'dispatched' | 'failed'
  createdAt: string
  origin: TurnOrigin
  fromSessionId: string | null
  startsTurn: boolean
}

export interface RememberedSelection {
  spaceId: string | null
  sessionId: string | null
  taskId: string | null
}

export const SKILL_AGENT_ACCESS = ['off', 'read', 'ask'] as const
export type SkillAgentAccess = (typeof SKILL_AGENT_ACCESS)[number]

export interface SkillRequest {
  id: string
  sessionId: string
  name: string
  description: string
  source: string
  targetId: string
  targetLabel: string
  markdown: string
}

// How a comparison of agents starts, and what it may spend.
export interface CompareSettings {
  agents: AgentKind[]
  needsPreset: boolean
  // The review preset it starts with; null: none.
  skillFlowId: string | null
  // The most accounts one comparison may use.
  maxAccounts: 2 | 3
}

export interface Settings {
  offerClipboardScreenshots: boolean
  startWindowForNewAccounts: boolean
  windowStartMigrated: boolean
  chatTextSize: number
  skillAgentAccess: SkillAgentAccess
  shortcuts: Shortcuts
  openedSessions: string[]
  spaceId: string | null
  boardSelected: boolean
  previewWidth: number | null
  sidebarWidth: number
  switching: SwitchSettings
  idleReaperMinutes: number
  // The tasks all orchestrators on this Mac build at the same time, whatever each one allows.
  tasksOnThisMac: MacLimit
  tasksOnThisMacMigrated: boolean
  notifications: Record<(typeof NOTIFICATION_KINDS)[number], boolean>
  appearance: (typeof APPEARANCES)[number]
  expandedPreviousSessions: string[]
  sidebarCollapsed: boolean
  keepAwake: (typeof KEEP_AWAKE_MODES)[number]
  lidClosed: LidClosed
  strictHomeLinks: string[] // Paths relative to the real home, shared into strict homes
  // The version of each CLI whose installed notice on the update card was closed; null when not closed.
  cliNoticeClosed: VerifiedCliVersions | null
  autoCleanup: AutoCleanup
  // The language of agent-written summaries; null follows the system language.
  summaryLanguage: SummaryLanguage | null
  // The language Moly shows; agents always read English.
  language: AppLanguageSetting
  mergePolicy: MergePolicy
  // The skill flow every new session gets a copy of unless its start chooses another.
  newSessionSkillFlowId: string | null
  compare: CompareSettings
  keepAgentsUpdated: boolean
}

export type GeneralSetting = Exclude<
  keyof Settings,
  'spaceId' | 'boardSelected' | 'openedSessions' | 'windowStartMigrated' | 'tasksOnThisMacMigrated'
>
export type SettingsPatch = Partial<
  Omit<Pick<Settings, GeneralSetting>, 'switching' | 'notifications' | 'compare'>
> & {
  compare?: Partial<CompareSettings>
  switching?: Partial<SwitchSettings>
  notifications?: Partial<Settings['notifications']>
}

export interface SpaceSwitchOffer {
  id: string
  spaceId: string
  fromAccountId: string | null
  toAccountId: string
  sessionIds: string[]
}

export interface SwitchOffer {
  fromAccountId: string | null
  toAccountId: string
  usedPct: number
}

// null = not installed
export interface CliVersions {
  claude: string | null
  codex: string | null
  grok: string | null
}

// The self-check cannot run Grok (it has no default login), so only Claude and Codex are verified.
export type VerifiedCliVersions = Pick<CliVersions, 'claude' | 'codex'>

/** What Moly's updater last learned about one CLI. Times are ISO strings; null until it happened. */
export interface CliUpdate {
  checkedAt: string | null
  // The version the last check or update found on this machine; null when it is not installed.
  installed: string | null
  // The newest version its install channel reported; null when it reports none.
  latest: string | null
  // The version the author answered Later for; cleared when Moly starts.
  later: string | null
  // No install has ended since the last check of a CLI Moly can update. It does not mean there is an
  // update: installed and latest tell that.
  untried: boolean
  updatedAt: string | null
  // duringUpdate: an update failed, not only the check for one.
  failure: { at: string; reason: string; duringUpdate: boolean } | null
}

/** The agents Moly keeps up to date; Grok has no stable install channel yet. */
export type UpdatableAgent = Exclude<AgentKind, 'grok'>
export const UPDATABLE_AGENTS = ['claude', 'codex'] as const satisfies readonly UpdatableAgent[]

export type CliUpdates = Record<UpdatableAgent, CliUpdate>

/** What the updater has saved, the agents it is checking or updating right now, and those of them it is updating. */
export interface CliUpdateStatus {
  updates: CliUpdates
  running: UpdatableAgent[]
  updating: UpdatableAgent[]
}

// Why a CLI found on PATH gave no version; null when it gave one or is not installed.
export type CliReadErrors = Record<AgentKind, string | null>

export interface SelfCheckResult {
  id: string
  // The one a failure counts against.
  agent: AccountKind
  // skipped: nothing could be checked here, which is not a failure.
  state: 'passed' | 'failed' | 'skipped'
  detail: string
}

export interface CliCheck {
  current: CliVersions
  readErrors: CliReadErrors
  verified: VerifiedCliVersions
  state: 'verified' | 'unverified' | 'running'
  results: SelfCheckResult[]
}

/** How an agent CLI install ended; `output` is the installer's, `folders` where Moly then looked for the CLI. */
export type CliInstallResult =
  | { state: 'installed'; version: string; output: string; folders: string[] }
  | { state: 'failed'; reason: string; output: string; folders: string[] }

export type CliInstallEvent = { type: 'cli-install'; agent: AgentKind } & (
  { state: 'installing' } | CliInstallResult
)

export interface ProcessIdentity {
  pid: number
  startedAt: number
}

export interface AgentProcess {
  pid: number
  token: string
  // Unix ms; recorded on Windows, where pid + start time tell the agent apart from a reused pid.
  startedAt?: number
  // Processes of this session that left its group (Mac); a pid counts only while its start time still matches.
  outside?: ProcessIdentity[]
}

export type AgentChoice = Pick<SessionConfigSelectOption, 'value' | 'name'>

// What an agent's last session offered; the default choice is never listed.
export interface AgentOffer {
  models: AgentChoice[]
  efforts: AgentChoice[]
}

export type OutsideAppKind = 'claude' | 'chatgpt'

export interface OutsideAppConnection {
  id: string
  label: string
  spaceId: string
  tokenHash: string
  createdAt: string
  lastCalledAt: string | null
}

// What became of one due run of a schedule; only started and failed runs count toward the daily cap.
export const SCHEDULE_OUTCOMES = [
  'started',
  'failed',
  'missed',
  'working',
  'cap',
  'no-account'
] as const
export type ScheduleOutcome = (typeof SCHEDULE_OUTCOMES)[number]
// Run now answers at once, so it is never missed.
export type RunNowOutcome = Exclude<ScheduleOutcome, 'missed'>

export interface ScheduleRun {
  at: string
  outcome: ScheduleOutcome
  sessionId: string | null
}

// One schedule per worktree: the prompt a new session gets on the chosen days at the local time.
export interface Schedule {
  taskId: string
  agent: AgentKind
  prompt: string
  // Date.getDay() values, Sunday 0.
  days: number[]
  // HH:MM, local time.
  time: string
  // When it paused after too many runs in a row failed or went unopened; null while it runs.
  pausedAt: string | null
  // Runs up to this time no longer count toward a pause.
  resumedAt: string | null
  // Newest first.
  runs: ScheduleRun[]
}

export type ScheduleInput = Pick<Schedule, 'taskId' | 'agent' | 'prompt' | 'days' | 'time'>

// The last release that ran, and the one it was updated from until the author closes the card
// that says so.
export interface RanRelease {
  version: string
  updatedFrom: string | null
}

export const SWEPT_AREAS = ['partitions', 'checks', 'media', 'images'] as const
export type SweptArea = (typeof SWEPT_AREAS)[number]

// Set once a damaged state file was recovered: what each sweep found unlisted on its first run
// since, which no sweep deletes.
export interface StateRecovery {
  kept: Partial<Record<SweptArea, string[]>>
}

export interface AppState {
  // Written by Soft quit and Quit now, read once by the next launch.
  closedByQuit?: boolean
  recovery?: StateRecovery
  agentProcesses: AgentProcess[]
  version: 2
  mcpServers: McpServerConfig[]
  offeredClipboardImages: string[]
  outsideApps: { enabled: boolean; connections: OutsideAppConnection[] }
  spaces: Space[]
  projects: Project[]
  tasks: Task[]
  comparisons: Comparison[]
  sessions: Session[]
  pendingPrompts: PendingPrompt[]
  linearAccounts: LinearAccount[]
  jiraAccounts: JiraAccount[]
  higgsfieldAccounts: HiggsfieldAccount[]
  aiAccounts: AiAccount[]
  githubAccounts: GithubAccount[]
  settings: Settings
  // The versions that last passed the self-check.
  cliVerified: VerifiedCliVersions
  cliUpdates: CliUpdates
  // The card's offer the author answered Later for: a Moly version or commit, or
  // '<version> failed'; cleared when Moly starts.
  molyUpdateLater: string | null
  // Null until a release build runs.
  ranRelease: RanRelease | null
  githubStar: GithubStarState
  agentTurns: AgentTurn[]
  grokUsage: GrokTurnUsage[]
  cleanupRuns: CleanupRun[]
  agentOffers: Partial<Record<AgentKind, AgentOffer>>
  schedules: Schedule[]
}

// queuedEntryId names the queued entry that still holds the images; the note reads waiting until
// it goes out.
export interface AnswerImages {
  count: number
  queuedEntryId?: string
}

// turnId groups one user prompt with everything up to its turn-end.
export type ChatItem =
  | {
      kind: 'user'
      context?: true
      id: string
      turnId: string
      content: ContentBlock[]
      origin?: TurnOrigin
      process?: CompactProcess
      reason?: ContinueReason
      compactOutcome?: CompactOutcome
      // Set on the answer to a question when images went with it. Moly injects the answer, so the
      // agent's own history never has it.
      answerImages?: AnswerImages
      // When it was sent; absent on prompts replayed from the agent's history.
      createdAt?: string
    }
  | {
      kind: 'agent' | 'thought'
      id: string
      turnId: string
      messageId?: string // the agent's own id for this message
      content: ContentBlock[]
      createdAt?: string
      durationMs?: number
    }
  | {
      kind: 'tool'
      id: string
      turnId: string
      title: string
      toolName: string | null // from _meta.claudeCode.toolName
      status: 'pending' | 'in_progress' | 'completed' | 'failed'
      startedAt: string // when main first saw the call
      completedAt?: string
      content: ToolCallContent[]
      input?: unknown // ACP rawInput, with credentials redacted and long strings capped before storage
      output?: string
      media?: HiggsfieldMedia[] // finished Higgsfield results the chat shows from Moly's own copy
      meta?: Record<string, unknown>
    }
  | {
      kind: 'notice'
      id: string
      turnId: string | null
      text: string
      tasks?: string[]
      // The account a "Sign in again" button on the notice signs in: an AI account id, or
      // defaultLimitId(vendor) for the default login.
      signInAccountId?: string
      folderAccess?: FolderAccess
    }
  // "replayed" after session/load, so a plain string, not an ACP StopReason
  | { kind: 'turn-end'; id: string; turnId: string; stopReason: string }

/** macOS privacy services Moly watches for refusals, named as `tccutil reset` takes them. */
export type WatchedService =
  | 'SystemPolicyDesktopFolder'
  | 'SystemPolicyDocumentsFolder'
  | 'SystemPolicyDownloadsFolder'
  | 'SystemPolicyAllFiles'

// Marks the notice that macOS refused an agent `service`. No stage is the first refusal, as chats
// saved before Ask again existed hold it; askedAgain follows a reset, made at `askedAt` (ms), and
// stillRefused a refusal logged after it.
export interface FolderAccess {
  service: WatchedService
  stage?: 'askedAgain' | 'stillRefused'
  askedAt?: number
}

export type ChatEvent =
  | { type: 'chat'; item: ChatItem } // upsert by item.id
  | { type: 'chat-replace'; items: ChatItem[] }
  | { type: 'chat-append'; itemId: string; text: string } // appends text to the item's trailing text block
  | { type: 'chat-tool-output'; itemId: string; text: string } // appends text to a tool's output, through outputTail

export interface QuickReply {
  text: string
  recommended: boolean
  description?: string
}

export type QuickReplyState = {
  restored?: boolean
  id: string
  question: string
  label?: string
  replies: QuickReply[]
} & (
  | { kind: 'generated'; loading: boolean }
  | { kind: 'native'; loading: false; multiple: boolean; secret: boolean }
)

export interface SessionsContinuedEvent {
  type: 'sessions-continued'
  reason: ResumeReason
  sessionIds: string[]
}

export type SkillRequestStatus = 'allowed' | 'denied' | 'failed'

// An update of Moly Lab from its own project, installed at the next restart.
export interface ReadyUpdate {
  shortCommit: string
  tasks: number
  // Why installing it last failed; no restart tries it again until a retry.
  failure: string | null
}

export interface OfferedRelease {
  version: string
  // The new version's whole CHANGELOG.md; null when the release came without one.
  changelog: string | null
}

// What a release copy knows of newer releases. A failed check keeps an update found earlier.
export interface ReleaseUpdate {
  check: { state: 'none' | 'running' | 'done' } | { state: 'failed'; reason: string }
  found:
    // downloaded: its signature is accepted, and it installs on a restart or a quit.
    | (OfferedRelease & { state: 'downloading' | 'downloaded' })
    // lasting: the hourly check does not try the download again.
    | { version: string; state: 'failed'; reason: string; lasting: boolean }
    // Not tried again until the author asks.
    | { version: string; state: 'install-failed'; reason: string }
    | null
}

export type MolyEvent =
  // A newer build installed over the running one, or null.
  | { type: 'installed-build'; version: string | null }
  | { type: 'update-ready'; update: ReadyUpdate | null }
  | { type: 'release-update'; update: ReleaseUpdate }
  | { type: 'restart-state'; running: 'restart' | 'quit' | null }
  | { type: 'space-switch-offer'; sessionId: string; offer: SpaceSwitchOffer | null }
  | { type: 'skill-requests'; requests: SkillRequest[] }
  | {
      type: 'skill-request-result'
      sessionId: string
      id: string
      status: SkillRequestStatus
      name: string
      targetLabel: string | null
      message?: string
    }
  | { type: 'skill-updates'; snapshot: SkillUpdatesSnapshot }
  | { type: 'secret-requests'; requests: SecretRequest[] }
  | SessionsContinuedEvent
  | { type: 'quick-replies'; sessionId: string; value: QuickReplyState | null }
  | { type: 'preview'; preview: PreviewState }
  | { type: 'preview-escape'; sessionId: string }
  | { type: 'session-switch'; step: 1 | -1 }
  | { type: 'session-switch-end' }
  | { type: 'session-switch-cancel' }
  | { type: 'preview-scheme'; scheme: SchemeState }
  | ({ type: 'switch-offer'; sessionId: string } & SwitchOffer)
  | { type: 'limits'; snapshots: LimitSnapshot[] }
  | { type: 'dev-servers'; ports: Record<string, number[]> }
  | { type: 'storage'; report: StorageReport }
  | { type: 'storage-advice'; advice: StorageAdvice }
  | { type: 'pull-requests'; view: PullRequestsView }
  | { type: 'window'; fullScreen: boolean; active: boolean }
  | { type: 'close' }
  | { type: 'theme'; resolved: ResolvedTheme }
  | { type: 'reset-chat-text-size' }
  | { type: 'open-settings'; view: SettingsView }
  | { type: 'state'; state: AppState }
  | { type: 'orchestrator'; state: OrchestratorState }
  | { type: 'orchestrator-held'; projectId: string; hold: MachineHold | null }
  | { type: 'test-progress'; progress: TestProgress }
  | { type: 'auto-ceiling'; ceiling: number }
  | { type: 'machine-status'; status: MachineStatus }
  | { type: 'lid-status'; status: LidStatus }
  // Put back at start, after Moly ended without putting it back itself; sent once per run.
  | { type: 'lid-put-back'; putBack: LidPutBack }
  | (ChatEvent & { sessionId: string })
  | { type: 'session-patch'; sessionId: string; patch: SessionPatch }
  | { type: 'session-status'; sessionId: string; status: SessionStatus; error?: string }
  | { type: 'session-options'; sessionId: string; options: SessionConfigOption[] }
  | { type: 'session-activity'; sessionId: string; activity: LiveSessionActivity }
  | { type: 'session-capabilities'; sessionId: string; steering: boolean }
  | { type: 'background'; sessionId: string; items: BackgroundItem[] }
  | {
      type: 'permission-request'
      toolKind: string | null
      requestId: string
      askedAt: string
      sessionId: string
      title: string
      acpSessionId: string
      // The helper that asks; absent when the session itself asks.
      helper?: { id: string; name: string }
      toolCall?: RequestPermissionRequest['toolCall']
      options: { optionId: string; name: string; kind: string }[]
    }
  | { type: 'session-running-policy'; sessionId: string; policy: PermissionPolicy | null }
  | { type: 'permission-resolved'; requestId: string; sessionId: string }
  | { type: 'focus-session'; sessionId: string }
  | { type: 'cli-check'; check: CliCheck }
  | { type: 'cli-updates'; status: CliUpdateStatus }
  | CliInstallEvent
  | {
      type: 'login-status'
      existingAccountId?: string
      loginId: string
      status: LoginStatus
      prompt?: LoginPrompt
      message?: string
      detail?: string
    }
  | { type: 'accounts-health'; health: AccountHealth[] }
  | { type: 'session-identity'; sessionId: string; identity: SessionIdentityView }
  | { type: 'frontend-pins'; pins: PinsState }
  | { type: 'frontend-edit'; sessionId: string; edit: EditState | null }
  | { type: 'frontend-console'; window: ConsoleWindow }

export interface LoginPrompt {
  code: string | null
  pasteCode: boolean
}

// The session fields that change often enough to travel without the whole state.
export type SessionPatch = Partial<Pick<Session, 'context' | 'goal' | 'cost'>>

export type PermissionRequest = Extract<MolyEvent, { type: 'permission-request' }>

// Main's copy of what a reloaded window cannot rebuild from AppState.
export interface PendingAttention {
  quickReplies: Record<string, QuickReplyState>
  spaceSwitchOffers: Record<string, SpaceSwitchOffer>
  switchOffers: Record<string, SwitchOffer>
  requests: PermissionRequest[]
  errors: Record<string, string>
  steering: Record<string, boolean>
  liveActivities?: Record<string, LiveSessionActivity>
  runningPolicies: Record<string, PermissionPolicy>
}

export interface About {
  version: string
  canGoBack: boolean
  release: boolean
  builtAt: string
  changelog: string
}

// steerError: the prompt that follows a deny or an answer stayed queued because it could not be
// steered into the current turn. imagesError: the images with an answer could not be queued. In
// both cases the deny or answer itself went.
export interface PromptReceipt {
  warning?: 'another-agent-active'
  queued?: true
  steerError?: string
  imagesError?: string
}

export interface NewTaskInput {
  // Absent means the skill flow for new sessions; null means none.
  skillFlowId?: string | null
  accountId?: string
  projectId: string
  title: string
  agent: AgentKind
}

export interface TicketTaskInput {
  skillFlowId?: string | null
  accountId?: string
  projectId: string
  ticket: Ticket
  agent: AgentKind
}

export interface DeletionTarget {
  kind: 'task' | 'project' | 'space'
  id: string
}

// What deleting a task loses: changed files in its worktree and commits only its branch holds.
export type TaskLoss =
  { taskId: string; uncommitted: number; commits: number } | { taskId: string; error: string }

export interface DeletionPreview {
  losses: TaskLoss[]
  // Ids of projects whose repository folder is gone: their tasks have no branch to lose and no loss.
  missingRepos: string[]
  // Changes whenever another worktree, file or commit would be lost, even at the same counts.
  fingerprint: string
}

export type ExistingTaskSource =
  { kind: 'worktree'; branch: string; worktreePath: string } | { kind: 'branch'; branch: string }

export interface AdoptTaskInput extends NewTaskInput {
  source: ExistingTaskSource
}

export type ProjectOverridesInput = Partial<Identity> & {
  mergePolicy?: MergePolicy | null
  localMerge?: LocalMergePolicy | null
}

export interface ClipboardFile {
  name: string
  bytes: Uint8Array
}

export interface ClipboardImage {
  key: string
  width: number
  height: number
}

export interface SetupCheck {
  status: 'passed' | 'pending' | 'failed'
  message: string | null
}

export interface TicketSourceSetup {
  account: string | null
  key: SetupCheck
  tickets: SetupCheck & { count: number | null }
  ready: boolean
}

export interface ConversationSnippetSegment {
  text: string
  match: boolean
}

export interface ConversationResult {
  sessionId: string
  itemId: string
  segments: ConversationSnippetSegment[]
}

// Preload exposes this as window.moly; each method is one ipcRenderer.invoke on "moly:<method>".
export interface MolyApi {
  searchConversations(spaceId: string, query: string): Promise<ConversationResult[]>
  setOutsideAppsEnabled(enabled: boolean): Promise<void>
  connectOutsideApp(kind: OutsideAppKind, spaceId: string): Promise<{ id: string; snippet: string }>
  disconnectOutsideApp(id: string): Promise<void>
  higgsfieldStatus(id: string): Promise<HiggsfieldStatus>
  addHiggsfieldAccount(): Promise<void>
  signInHiggsfieldAgain(id: string): Promise<void>
  cancelHiggsfieldSignIn(): Promise<void>
  removeHiggsfieldAccount(id: string): Promise<void>
  loadMedia(sessionId: string, media: HiggsfieldMedia): Promise<MediaLoad>
  softRestart(): Promise<void>
  quitApp(): Promise<void>
  /** Saves the diagnostics zip in Downloads and returns its path. */
  exportDiagnostics(): Promise<string>
  /** Reveals a zip exportDiagnostics saved in this run. */
  showDiagnostics(path: string): Promise<void>
  goBackToPrevious(): Promise<void>
  installedVersion(): Promise<string | null>
  readyUpdate(): Promise<ReadyUpdate | null>
  /** Null in a copy that does not update from releases. */
  releaseUpdate(): Promise<ReleaseUpdate | null>
  checkReleaseUpdate(): Promise<void>
  retryMolyUpdate(): Promise<void>
  postponeMolyUpdate(offer: string): Promise<void>
  closeMolyUpdatedCard(): Promise<void>
  setUnsentDraft(present: boolean): Promise<void>
  listConfigScopes(): Promise<{ scope: ConfigScope; label: string }[]>
  readConfig(scope: ConfigScope, vendor: ConfigVendor): Promise<ConfigItem[]>
  readSkillUpdates(): Promise<SkillUpdatesSnapshot>
  checkSkillUpdates(): Promise<SkillUpdatesSnapshot>
  updateSkill(name: string): Promise<SkillRefreshResult>
  setSkillUpdateMode(mode: SkillUpdateMode): Promise<SkillUpdatesSnapshot>
  saveSkillPreset(preset: SkillPreset): Promise<void>
  deleteSkillPreset(id: string): Promise<void>
  reorderSkillPresets(ids: string[]): Promise<void>
  saveSkillFlow(flow: StoredSkillFlow): Promise<void>
  deleteSkillFlow(id: string): Promise<void>
  applySkillPreset(id: string, targetIds: string[], enabled: boolean): Promise<PresetResult>
  placeSkills(names: string[], targetIds: string[]): Promise<PresetResult>
  setPlaceSkills(
    scope: TargetScope,
    names: string[],
    plugin: string | null,
    on: boolean
  ): Promise<PlaceSkillsResult>
  renameSkillCopy(path: string, name: string): Promise<SkillCopyName>
  undoSkillRename(path: string, previous: { name: string; folder: string }): Promise<void>
  freeOldPluginVersions(pluginId: string): Promise<number>
  planPackDeletion(pack: PackRef): Promise<PackDeletionPlan>
  deletePack(pack: PackRef): Promise<DeletedPack>
  // The notice naming what Put back skipped, or null when it skipped nothing.
  putBackPack(id: string): Promise<string | null>
  tagSkills(names: string[], tag: string): Promise<void>
  renameSkillTag(tag: string, replacement: string | null): Promise<void>
  removeLibrarySkills(names: string[]): Promise<void>
  exportSkillZip(names: string[]): Promise<string>
  readSkillActivity(name?: string): Promise<SkillActivity[]>
  readSkillRequests(): Promise<SkillRequest[]>
  resolveSkillRequest(id: string, allow: boolean): Promise<void>
  readSkillBackup(): Promise<SkillBackupSnapshot>
  configureSkillBackup(remote: string): Promise<void>
  backUpSkills(): Promise<void>
  restoreSkillBackup(id: string): Promise<SkillRestoreResult>
  readSkills(): Promise<SkillsSnapshot>
  readSkillsCache(): Promise<SkillsSnapshot | null>
  peekSkillsCache(): Promise<SkillsSnapshot | null>
  refreshSkills(): Promise<SkillsSnapshot>
  readSkillUsageCache(): Promise<SkillUsage | null>
  refreshSkillUsage(): Promise<SkillUsage>
  readTidyKept(): Promise<TidyKept>
  keepTidyPack(placeKey: string, packId: string, skills: string[]): Promise<TidyKept>
  forgetTidyPack(placeKey: string, packId: string): Promise<TidyKept>
  readSkillDetail(name: string): Promise<SkillDetailData>
  readSkillFiles(name: string): Promise<SkillFiles>
  openSkillInEditor(name: string): Promise<void>
  readProjectSkills(projectId: string): Promise<ProjectSkill[]>
  createProjectSkill(projectId: string, name: string, description: string): Promise<void>
  openProjectSkill(projectId: string, name: string, taskId: string | null): Promise<void>
  pickSkillSource(pick: SkillSourcePick): Promise<string | null>
  inspectSkillSource(input: SkillImportInput): Promise<SkillCandidate[]>
  addSkills(
    input: SkillImportInput,
    names: string[],
    targetIds: string[]
  ): Promise<{ skipped: string[] }>
  replaceForeignSkill(targetId: string, key: string): Promise<SkillPlacementResult>
  beginAdoptRun(): Promise<void>
  endAdoptRun(): Promise<void>
  adoptSkill(targetId: string, key: string): Promise<SkillAdoptionResult>
  placeSkill(name: string, targetId: string, replace: boolean): Promise<SkillPlacementResult>
  removeSkill(name: string, targetId: string, discardEdit?: boolean): Promise<SkillPlacementResult>
  readSkillEdits(name: string, targetId: string): Promise<SkillFileEdit[]>
  saveSkillEdits(name: string, targetId: string): Promise<SkillRefreshResult>
  refreshSkill(name: string): Promise<SkillRefreshResult>
  linearSetup(spaceId: string): Promise<TicketSourceSetup>
  addLinearAccount(key: string): Promise<AppState>
  removeLinearAccount(id: string): Promise<AppState>
  addJiraAccount(site: string, email: string, token: string): Promise<AppState>
  removeJiraAccount(id: string): Promise<AppState>
  jiraSetup(spaceId: string): Promise<TicketSourceSetup>
  setJiraFilter(spaceId: string, filter: string | null): Promise<AppState>
  readClipboardFile(): Promise<ClipboardFile | null>
  rememberClipboardImage(key: string): Promise<void>
  peekClipboardImage(): Promise<ClipboardImage | null>
  readClipboardImage(key: string): Promise<Uint8Array | null>
  setPreviewDevice(sessionId: string, device: DeviceId | null): Promise<PreviewState>
  setPreviewColorScheme(sessionId: string, scheme: PreviewScheme | null): Promise<SchemeState>
  openPreviewInBrowser(sessionId: string): Promise<void>
  getPreviews(): Promise<PreviewState[]>
  openPreview(sessionId: string): Promise<PreviewState>
  closePreview(sessionId: string): Promise<void>
  readWorkChecks(sessionId: string): Promise<WorkChecks>
  readCommandCounts(): Promise<CommandCountRow[]>
  readSkillFlowTotals(): Promise<SkillFlowTotals[]>
  fixRemarkAnyway(sessionId: string, itemId: string, findingId: string): Promise<void>
  dismissWorkLook(sessionId: string, itemId: string): Promise<void>
  runWorkStepAgain(sessionId: string, itemId: string, step: string): Promise<void>
  skipWorkStep(sessionId: string, itemId: string, step: string): Promise<void>
  unskipWorkStep(sessionId: string, itemId: string, step: string): Promise<void>
  closeWorkItem(sessionId: string, itemId: string): Promise<void>
  reopenWorkItem(sessionId: string, itemId: string): Promise<void>
  editSkillFlow(sessionId: string, skills: string[]): Promise<PresetResult | null>
  turnOffSkillFlow(sessionId: string): Promise<void>
  restoreWorkTools(sessionId: string): Promise<void>
  checkUncheckedChanges(sessionId: string): Promise<void>
  navigatePreview(sessionId: string, input: string): Promise<void>
  previewHistory(sessionId: string, action: PreviewHistoryAction): Promise<void>
  capturePreview(sessionId: string): Promise<PreviewCapture | null>
  setPreviewBounds(sessionId: string, rect: PreviewRect | null): Promise<void>
  detachPreview(sessionId: string): Promise<PreviewState>
  dockPreview(sessionId: string): Promise<PreviewState>
  getLimits(): Promise<LimitSnapshot[]>
  getTestProgress(): Promise<TestProgress>
  refreshLimits(limitId: string): Promise<UsageFailureKind | null>
  readLimitHistory(accountId: string): Promise<AccountLimitHistory>
  updateSpaceIdentity(spaceId: string, identity: SpaceIdentity): Promise<AppState>
  updateProjectOverrides(projectId: string, overrides: ProjectOverridesInput): Promise<AppState>
  saveProjectSecret(projectId: string, name: string, value: string): Promise<AppState>
  removeProjectSecret(projectId: string, name: string): Promise<AppState>
  projectSecretStatus(projectId: string): Promise<ProjectSecretStatus[]>
  readSecretRequests(): Promise<SecretRequest[]>
  // values: null declines the request; a name left out is declined.
  resolveSecretRequest(
    id: string,
    values: Record<string, string> | null
  ): Promise<SecretRequestAnswer[]>
  saveMcpServer(input: {
    server: McpServerInput
    secrets?: { header?: string; env?: Record<string, string> }
  }): Promise<AppState>
  removeMcpServer(serverId: string): Promise<AppState>
  mcpSecretStatus(serverId: string): Promise<McpSecretStatus>
  scanMcpImports(): Promise<McpImportScan>
  importMcpServers(spaceId: string, keys: string[]): Promise<McpImportResult>
  assignMcpServer(scope: McpScope, serverId: string, on: boolean): Promise<AppState>
  listPlugins(spaceId?: string): Promise<InstalledPlugin[]>
  setSpacePlugins(spaceId: string, overlay: PluginOverlay): Promise<AppState>
  pickSshKey(): Promise<string | null>
  getTheme(): Promise<ResolvedTheme>
  getAbout(): Promise<About>
  getSystemLocale(): Promise<string>
  getState(): Promise<AppState>
  hideWindow(): Promise<void>
  putLidBack(): Promise<void>
  // Whether Moly may switch Mac sleep without a password; never prompts.
  sleepSwitchAllowed(): Promise<boolean>
  // Asks once, in macOS' administrator prompt, to let Moly switch Mac sleep off and on.
  allowSleepSwitch(): Promise<PromptOutcome>
  // Takes that permission away through the same prompt.
  removeSleepSwitch(): Promise<PromptOutcome>
  getPendingAttention(): Promise<PendingAttention>
  createSpace(name: string, look?: SpaceLookValue): Promise<Space>
  renameSession(sessionId: string, name: string): Promise<AppState>
  renameProject(projectId: string, name: string): Promise<AppState>
  projectLocation(): Promise<ProjectLocation>
  pickProjectParent(parentPath: string): Promise<string | null>
  checkProjectFolder(parentPath: string, name: string): Promise<string | null>
  gitCommitAuthor(): Promise<CommitAuthor>
  createProject(input: NewProjectInput): Promise<Project>
  pickRepo(): Promise<{ repoPath: string; isRepository: boolean } | null>
  addProject(input: { repoPath: string; spaceId: string }): Promise<Project>
  reorderSidebar(
    kind: SidebarKind,
    id: string,
    targetId: string,
    position: SidebarPosition
  ): Promise<AppState>
  moveProject(projectId: string, spaceId: string): Promise<AppState>
  getTaskBase(projectId: string): Promise<string>
  listTaskSources(projectId: string): Promise<ExistingTaskSource[]>
  adoptTask(input: AdoptTaskInput): Promise<{ task: Task; session: Session }>
  cleanupTask(taskId: string): Promise<{ removed: boolean; reason?: string }>
  removeTask(taskId: string): Promise<void>
  getOrchestrator(projectId: string): Promise<OrchestratorState>
  listOrchestrators(): Promise<OrchestratorState[]>
  getOrchestratorArchivedDay(projectId: string, day: string): Promise<OrchestratorEvent[]>
  addOrchestratorGoal(projectId: string, text: string): Promise<void>
  acceptOrchestratorTask(
    projectId: string,
    taskId: string,
    setAsideFor?: string
  ): Promise<FilesInTheWay | null>
  closeUnchangedOrchestratorTask(projectId: string, taskId: string): Promise<void>
  sendBackUnchangedOrchestratorTask(projectId: string, taskId: string): Promise<void>
  undoOrchestratorMerge(
    projectId: string,
    taskId: string,
    revert: boolean
  ): Promise<UndoMergeOutcome>
  retryOrchestratorTask(projectId: string, taskId: string): Promise<void>
  orchestratorTaskPutAside(projectId: string, taskId: string): Promise<void>
  cancelOrchestratorGoal(projectId: string, goalId: string): Promise<void>
  holdOrchestratorGoal(projectId: string, goalId: string): Promise<void>
  moveOrchestratorGoal(projectId: string, goalId: string, move: GoalMove): Promise<void>
  resumeOrchestratorGoal(projectId: string, goalId: string): Promise<void>
  resumeAllOrchestratorGoals(projectId: string): Promise<void>
  resumeOrchestratorTask(projectId: string, taskId: string): Promise<void>
  deleteOrchestratorTask(projectId: string, taskId: string): Promise<void>
  clearOrchestratorPutAside(projectId: string): Promise<void>
  deleteOrchestratorForgottenAside(projectId: string, taskIds: string[]): Promise<void>
  keepOrchestratorAside(projectId: string): Promise<void>
  decideOrchestratorLesson(projectId: string, lessonId: string, kept: boolean): Promise<void>
  restoreOrchestrator(projectId: string): Promise<void>
  runAllTestsAgain(projectId: string): Promise<void>
  stopAllTests(projectId: string): Promise<void>
  startOrchestratorOver(projectId: string): Promise<void>
  handToOrchestrator(sessionId: string, way: HandOverWay, built: boolean): Promise<void>
  giveReplyToOrchestrator(sessionId: string, reply: string): Promise<void>
  openFolderAccessSettings(sessionId: string, noticeId: string): Promise<void>
  askFolderAccessAgain(sessionId: string, noticeId: string): Promise<void>
  openOrchestrator(projectId: string): Promise<{ sessionId: string; created: boolean }>
  approveOrchestratorPlan(projectId: string, goalId: string): Promise<void>
  editOrchestratorPlan(projectId: string, edit: PlanEdit): Promise<void>
  planOrchestratorGoalAgain(projectId: string, goalId: string): Promise<void>
  holdOrchestratorPlan(projectId: string, goalId: string): Promise<void>
  resolveOrchestratorStop(projectId: string, stopId: string, approved: boolean): Promise<void>
  answerOrchestratorQuestion(projectId: string, questionId: string, answer: string): Promise<void>
  changeOrchestratorSettings(projectId: string, settings: OrchestratorSettingsChange): Promise<void>
  setOrchestratorTakesWorkFrom(projectId: string, source: WorkSource): Promise<void>
  setOrchestratorLinearLabel(projectId: string, label: string): Promise<void>
  setOrchestratorLimits(projectId: string, limits: OrchestratorLimits): Promise<void>
  // 'until-reset' ends at the nearest weekly limit reset of the accounts the work runs on.
  setOrchestratorFastMode(projectId: string, choice: FastModeChoice): Promise<void>
  readWorkDestination(projectId: string): Promise<WorkDestination>
  // The commands one task's tests run with when the author wrote none; empty when none is detected.
  readTaskTestCommands(projectId: string): Promise<string[]>
  // The commands the batch run runs when the author wrote none; empty when none is detected.
  readFullRunSteps(projectId: string): Promise<string[]>
  // The command that installs a task's dependencies when the author wrote none; null when none is detected.
  readSetupCommand(projectId: string): Promise<string | null>
  // Whether the project is Moly Lab's own source, which alone offers the self-update switch.
  readIsMolyLabSource(projectId: string): Promise<boolean>
  // Whether the project's repository has any git remote, which decides its merge choices.
  projectHasRemote(projectId: string): Promise<boolean>
  readLocalMerge(sessionId: string): Promise<LocalMergeBar>
  // always: the project merges on its own from now on.
  mergeIntoLocal(sessionId: string, always: boolean): Promise<void>
  hideLocalMerge(taskId: string): Promise<void>
  undoLocalMerge(taskId: string): Promise<void>
  notNowLocalMerge(taskId: string): Promise<void>
  giveLocalMergeToOrchestrator(sessionId: string, way: HandOverWay): Promise<void>
  askSessionToFix(sessionId: string): Promise<void>
  askToCommit(sessionId: string): Promise<void>
  // Stop on a running clash fix: no more automatic fix turns, and the bar shows.
  stopLocalMergeFix(taskId: string): Promise<void>
  // Asks where to save; a cancel saves nothing.
  saveLocalMergePatch(taskId: string): Promise<void>
  openProjectFolder(projectId: string): Promise<void>
  deletionPreview(target: DeletionTarget): Promise<DeletionPreview>
  // Deletes nothing and returns the new preview when the losses no longer match the fingerprint.
  deleteTarget(target: DeletionTarget, seenFingerprint: string): Promise<DeletionPreview | null>
  listTickets(
    projectId: string,
    o?: { allGithub?: boolean; githubOnly?: boolean }
  ): Promise<TicketList[]>
  createTaskFromTicket(input: TicketTaskInput): Promise<{ task: Task; session: Session }>
  // Resolves to a line to show when the link went to the built-in browser instead of the default one.
  openExternal(url: string): Promise<string | null>
  openStorage(): Promise<void>
  showStorageFolder(key: StorageKey): Promise<void>
  freeStorage(requests: FreeRequest[]): Promise<void>
  createTask(input: NewTaskInput): Promise<{ task: Task; session: Session }>
  // Makes one worktree per agent and sends each the text; gives the comparison's id.
  startComparison(input: ComparisonInput): Promise<string>
  // Merges the agent's work, or keeps its branch in a project with a remote, then deletes the other
  // worktrees. Refused, nothing changes and the bar says why.
  pickComparison(comparisonId: string, agent: AgentKind): Promise<PickResult>
  rejectComparison(comparisonId: string): Promise<void>
  // Goes on with a deletion that failed partway.
  finishComparison(comparisonId: string): Promise<void>
  // Reads what each result changes again and runs the tests still to run on them.
  refreshComparison(comparisonId: string): Promise<void>
  // Takes a decided comparison off the lists.
  removeComparison(comparisonId: string): Promise<void>
  createSession(input: {
    accountId?: string
    taskId: string
    agent: AgentKind
  }): Promise<{ session: Session; warning?: 'another-agent-active' }>
  archiveSession(sessionId: string): Promise<void>
  restoreSession(sessionId: string): Promise<void>
  forkSession(sessionId: string, turnId: string): Promise<Session>
  clearPreviousSessions(taskId: string): Promise<void>
  saveSchedule(input: ScheduleInput): Promise<void>
  removeSchedule(taskId: string): Promise<void>
  resumeSchedule(taskId: string): Promise<void>
  runScheduleNow(taskId: string): Promise<RunNowOutcome>
  removeSession(sessionId: string): Promise<void>
  openSession(sessionId: string): Promise<void>
  dismissSwitchOffer(sessionId: string): Promise<void>
  answerSpaceSwitchOffer(sessionId: string, offerId: string, move: boolean): Promise<void>
  switchAccount(sessionId: string, toAccountId: string, stopWork: boolean): Promise<SwitchResult>
  resumeNow(sessionId: string): Promise<void>
  resumeQuitWork(sessionId?: string): Promise<void>
  transferToVendor(sessionId: string, vendor: Vendor): Promise<{ session: Session }>
  restartSession(sessionId: string): Promise<void>
  getSessionIdentity(sessionId: string): Promise<SessionIdentityView | null>
  dismissQuickReplies(sessionId: string, id: string): Promise<void>
  sendQuickReply(sessionId: string, id: string, choice: number[]): Promise<PromptReceipt>
  sendPrompt(sessionId: string, text: string, images?: PromptImage[]): Promise<PromptReceipt>
  retryFailedTurn(sessionId: string, failedTurnId: string): Promise<PromptReceipt>
  controlGoal(sessionId: string, action: GoalAction): Promise<PromptReceipt>
  cancel(sessionId: string): Promise<void>
  setPromptEditing(sessionId: string, id: string, editing: boolean): Promise<void>
  editPrompt(sessionId: string, id: string, text: string): Promise<void>
  sendQueuedMessage(sessionId: string, id: string): Promise<void>
  deletePrompt(sessionId: string, id: string): Promise<void>
  movePrompt(sessionId: string, id: string, beforeId: string | null): Promise<void>
  steerPrompt(sessionId: string, id: string): Promise<void>
  stopBackground(sessionId: string, sessionIds: string[], taskIds: string[]): Promise<void>
  askTask(sessionId: string, taskId: string): Promise<void>
  taskOutput(sessionId: string, taskId: string): Promise<string>
  respondPermission(requestId: string, optionId: string | null): Promise<void>
  denyWithReason(
    sessionId: string,
    requestId: string,
    text: string,
    images?: PromptImage[]
  ): Promise<PromptReceipt>
  compact(sessionId: string, options?: { mode: CompactMode }): Promise<CompactResult>
  readHandover(file: string): Promise<string>
  writeHandover(file: string, text: string): Promise<void>
  markSeen(sessionId: string): Promise<void>
  setOption(sessionId: string, configId: string, value: string): Promise<void>
  getOptions(sessionId: string): Promise<SessionConfigOption[]>
  getCliCheck(): Promise<CliCheck>
  runSelfCheck(): Promise<CliCheck>
  getCliUpdates(): Promise<CliUpdateStatus>
  /** Checks both CLIs now, whatever the day's last check found; settles when the checks and any update end. */
  checkCliUpdates(): Promise<CliUpdateStatus>
  /** Updates the CLI now and restarts its sessions around it; settles when it ends, a failure is in the status. */
  updateCli(agent: UpdatableAgent): Promise<CliUpdateStatus>
  /** Puts off the version now offered until Moly's next launch. */
  postponeCliUpdate(agent: UpdatableAgent): Promise<void>
  installCli(agent: AgentKind): Promise<void>
  rememberSelection(selection: RememberedSelection): Promise<void>
  forgetOpenedChat(sessionId: string): Promise<void>
  setShortcutRecording(recording: boolean): Promise<void>
  updateSettings(patch: SettingsPatch): Promise<AppState>
  setStrictMode(
    spaceId: string,
    on: boolean
  ): Promise<{ state: AppState; probe: StrictProbe | null }>
  probeStrictHome(spaceId: string): Promise<StrictProbe>
  setConfigMode(spaceId: string, input: ConfigModeInput): Promise<ConfigModeResult>
  updateSpace(
    spaceId: string,
    patch: Partial<Pick<Space, 'name' | 'icon' | 'color' | 'permissionPolicy'>>
  ): Promise<AppState>
  availableGhLogins(): Promise<string[]>
  startAccountLogin(kind: AccountKind, opts: AccountLoginOptions): Promise<{ loginId: string }>
  cancelAccountLogin(loginId: string): Promise<void>
  openAccountLoginPage(loginId: string): Promise<void>
  submitAccountLoginCode(loginId: string, code: string): Promise<void>
  setAccountWindowStart(id: string, enabled: boolean): Promise<AppState>
  freezeAccount(id: string, freeze: AccountFreeze): Promise<AppState>
  unfreezeAccount(id: string): Promise<AppState>
  renameAccount(vendor: Vendor, id: string, name: string): Promise<AppState>
  removeAccount(kind: AccountKind, id: string): Promise<AppState>
  checkAccounts(): Promise<AccountHealth[]>
  /** Which accounts to ask for a GitHub star now, and in which scene; null when it is not time. */
  offerStar(): Promise<StarOffer | null>
  /** The question is on screen: its scene counts as shown, and the next one is days away. */
  starShown(scene: StarScene): Promise<void>
  giveStar(accountId: string): Promise<void>
  getPins(sessionId: string): Promise<PinsState>
  setFrontendOpen(sessionId: string, open: boolean): Promise<PinsState>
  setPickerMode(sessionId: string, mode: PickerMode | null): Promise<PinsState>
  pinPage(sessionId: string): Promise<void>
  setFrozen(sessionId: string, frozen: boolean): Promise<void>
  setActivePin(sessionId: string, pinId: string | null): Promise<void>
  removePin(sessionId: string, pinId: string): Promise<void>
  clearPins(sessionId: string): Promise<void>
  sendFrontendBatch(sessionId: string, input: BatchInput): Promise<PromptReceipt>
  revertAgentTurn(taskId: string, turnId: string): Promise<void>
  previewRestore(taskId: string, turnId: string, point: RestorePoint): Promise<RestorePreview>
  restoreFiles(taskId: string, turnId: string, point: RestorePoint): Promise<void>
  undoRestore(taskId: string, restoreId: string): Promise<void>
  inspectPin(sessionId: string, pinId: string): Promise<Inspector>
  previewEdit(sessionId: string, pinId: string, edit: StyleEdit): Promise<EditState>
  cancelEdit(sessionId: string): Promise<void>
  applyEdit(sessionId: string): Promise<void>
  undoEdit(sessionId: string): Promise<void>
  sendEditToAgent(sessionId: string): Promise<PromptReceipt>
  sendConsoleErrors(sessionId: string): Promise<PromptReceipt>
  dismissConsoleErrors(sessionId: string): Promise<void>
  readonly platform: Platform
  droppedPath(file: File): string
  onEvent(listener: (event: MolyEvent) => void): () => void
}

export type MolyMethod = Exclude<keyof MolyApi, 'onEvent' | 'droppedPath' | 'platform'>

export interface ConsoleWindow {
  sessionId: string
  operation: { kind: 'batch'; turnId: string } | { kind: 'edit'; editId: string }
  errors: string[]
}

export type PlacementState = 'absent' | 'current' | 'outdated' | 'edited' | 'foreign'

export interface SkillPlacementResult {
  state: PlacementState
  path: string
  skipped: string[]
}
export interface SkillRefreshResult {
  updated: number
  edited: string[]
  failed: { path: string; message: string }[]
}

export interface SkillRestoreResult extends SkillRefreshResult {
  kept: string[]
}

export type SkillSource =
  | { kind: 'adopted'; path: string }
  | { kind: 'folder'; path: string }
  | { kind: 'git'; url: string; ref: string; subpath: string; commit: string }
  | { kind: 'zip'; file: string }

export interface LibrarySkill {
  error?: string
  name: string
  description: string
  tags: string[]
  source: SkillSource
  addedAt: string
  // Both absent when the skill could not be read; error then says why.
  size?: number
  sessionTokens?: number
}
export const SKILL_ACTIVITY_ACTIONS = [
  'added',
  'updated',
  'turned-on',
  'turned-off',
  'removed',
  'moved'
] as const
export type SkillActivityAction = (typeof SKILL_ACTIVITY_ACTIONS)[number]
export type SkillActivityActor =
  | 'user'
  | 'auto-update'
  | {
      kind: 'session'
      sessionId: string
      spaceId: string | null
      projectId: string | null
      taskId: string | null
      agent: AgentKind
    }
export interface SkillActivityPlace {
  label: string
  agent: AgentKind
}
export interface SkillActivity {
  time: string
  skill: string
  action: SkillActivityAction
  actor: SkillActivityActor
  place?: SkillActivityPlace
}

export interface SkillDetailData {
  markdown: string
  formatIssues: string[]
  runTokens: number
  long: boolean
}
export interface SkillFiles {
  path: string
  files: string[]
  // The walk stopped at its entry cap, so some files are not listed.
  truncated: boolean
}
export type SkillAdoptionResult =
  | { kind: 'exists'; name: string }
  | {
      kind: 'adopted'
      name: string
      placements: string[]
      different: string[]
      skipped: string[]
      failed: { path: string; message: string }[]
    }

export interface ForeignSkill {
  key?: string
  hash?: string
  oversized?: boolean
  name: string
  description: string
  path: string
  link?: string
}
export interface SkillSuite {
  name: string
  path: string
  count: number
}
export interface SyncedSkill extends ForeignSkill {
  copies: number
}
export interface SkillsTarget {
  id: string
  vendor: AgentKind
  skillsDir: string
  states: Record<string, PlacementState>
  links: Record<string, AgentKind>
  foreign: ForeignSkill[]
  suites: SkillSuite[]
  synced: SyncedSkill[]
  legacy: ForeignSkill[]
}
export interface SkillsScope {
  scope: TargetScope
  label: string
  targets: SkillsTarget[]
}
// Who added a skill written for a project: you, or an agent working on a task.
export type ProjectSkillAuthor =
  { kind: 'you' } | { kind: 'task'; agent: AgentKind | null; task: string }
export interface ProjectSkill {
  name: string
  description: string
  by: ProjectSkillAuthor
  at: string
  // Set when the skill is only in a task's worktree, not yet in the repository's checkout.
  branch: string | null
  taskId: string | null
}
export interface SkillPreset {
  id: string
  name: string
  skills: string[]
}
export const SKILL_FLOW_KINDS = ['code', 'plan'] as const
// code: checks a task's changes. plan: checks the orchestrator's plan document.
export type SkillFlowKind = (typeof SKILL_FLOW_KINDS)[number]
export type SkillFlow = SkillPreset & { kind: SkillFlowKind }
// A flow as the library stores it: flows saved before kinds existed have none and are code.
export type StoredSkillFlow = SkillPreset & { kind?: SkillFlowKind }

// fresh: every check step runs in a session of its own that Moly starts, never in the session
// that wrote the work. document is a worktree-relative file those sessions check instead of the
// branch's changes.
export interface FreshChecks {
  document?: string
}

export type SessionSkillFlow = Omit<SkillFlow, 'id' | 'kind'> & { fresh?: FreshChecks }

// A session Moly started to run one check step on a work item of another session's chain.
export interface CheckerRole {
  chain: string
  item: string
  step: string
  reported?: true
  // Reminders sent after turns that ended without a report.
  reminders: number
}

export const WORK_STATES = ['building', 'checking', 'done', 'stuck'] as const
export type WorkState = (typeof WORK_STATES)[number]
export const WORK_STEP_STATUSES = ['waiting', 'passed', 'self-check', 'skipped'] as const
export const WORK_FIXES = ['none', 'waiting', 'passed'] as const

// The state.json summary of a work item; its findings and decisions live in the chain's checks file.
export interface WorkItem {
  id: string
  title: string
  ticket?: string
  state: WorkState
  steps: { skill: string; status: (typeof WORK_STEP_STATUSES)[number]; findings: number }[]
  fixes: (typeof WORK_FIXES)[number]
  counts: { found: number; outside: number; applied: number; rejected: number }
  // Nudges since the item last made progress.
  nudges: number
  // Rejected blocker findings the user has not looked at yet; absent when none.
  importantDeclined?: number
  // The user dismissed what needed a look while the item was stuck; any progress clears it.
  dismissed?: true
  // Why a check stopped the item, and what kind of stop it was; set with the stuck state, dropped
  // once the item carries on.
  stuckReason?: string
  stuckKind?: StopKind
  // The author closed the item with its findings so far; it is done but was never counted.
  closed?: true
  // Opened with a session made for a ticket and not yet taken by the builder's start_work.
  forTicket?: true
  // The commit the worktree was at when the last check of this item came in.
  checkedAt?: string
  // When Moly last accepted work_built, a check report or fixes for it; absent until the first.
  lastReportAt?: string
  // Set on an item that re-checks the fixes of an earlier one.
  recheck?: WorkRecheck
}

// What a re-check of fixes looks at: the changes since commit, and each earlier remark it must rule on.
// The remarks are kept here, not in the checks file, because the checker's rules are built from state.
// merge: commit is the merge that resolved a conflict, so the checker sees how it resolved it and what
// came after, not the work the merge took in.
export interface WorkRecheck {
  commit: string
  remarks: { id: string; where: string; finding: string; severity: 'blocker' | 'major' | 'minor' }[]
  merge?: true
}

export interface CommandCountRow {
  command: string
  plain: number
  orchestrator: number
  planner: number
  checker: number
  errors: number
  refusals: number
  toolUnavailable: number
}

// What one skill reported over the last 90 days, summed from the daily totals.
export interface SkillFlowTotals {
  skill: string
  items: number
  remarks: number
  outside: number
  fixed: number
  declined: number
  selfChecks: number
}

export interface SessionWork {
  // The first session of the successor chain; names checks/<chain>.json.
  chain: string
  items: WorkItem[]
  // Worktree-relative files changed while no work item was being built or checked.
  unchecked: string[]
  // The branch tip is reachable from the default branch; set at turn end.
  landed?: true
  // The flow the open items keep running under after the session's flow was turned off; read only
  // while one is open, and left in place once they are all done, since a done item never reopens.
  flow?: SessionSkillFlow
}

export interface WorkRemark {
  id: string
  text: string
  important: boolean
  // Outside the work item: needs no decision.
  outside: boolean
  outcome: 'fixed' | 'declined' | null
  reason?: string
  dismissed: boolean
}

export interface WorkStepChecks {
  skill: string
  remarks: WorkRemark[]
  // Earlier remarks a re-check confirmed fixed.
  confirmed?: number
}

// What each work item's checks reported, by item id; steps not reported yet are absent.
export type WorkChecks = Record<string, WorkStepChecks[]>

export interface PresetResult {
  changed: number
  skipped: number
  kept: number
  failed: { path: string; message: string }[]
}

export interface PlaceSkillsResult extends PresetResult {
  notes: string[]
}

export const SKILL_PACK_KINDS = [
  'plugin',
  'skillssh',
  'suite',
  'synced',
  'family',
  'single'
] as const
export type SkillPackKind = (typeof SKILL_PACK_KINDS)[number]
// Plugin and synced names belong to Claude, and a suite would bring an old name back on update.
export const canRenamePack = (kind: SkillPackKind): boolean =>
  kind === 'skillssh' || kind === 'family' || kind === 'single'
export interface PackSkill {
  name: string
  description: string
  path: string
  size: number
  estimatedTokens: number
  error?: string
  // When the skill's folder was created or Moly added it to the library, whichever is earlier, in ms.
  installedAt?: number
  // A copy Moly placed from its library; it keeps the library's name.
  fromLibrary?: boolean
}
// A renamed copy's folder now, with the name and folder it had before.
export interface SkillCopyName {
  path: string
  name: string
  folder: string
}
export interface SkillPack {
  id: string
  kind: SkillPackKind
  name: string
  source: string
  skills: PackSkill[]
  size: number
  oldVersionsSize: number
  // When the pack was installed, in ms (see PackSkill.installedAt); absent when nothing says.
  installedAt?: number
}
// What Moly needs to find a pack on disk; main checks every path before it moves anything.
export interface PackRef {
  kind: SkillPackKind
  source: string
  skills: { name: string; path: string }[]
}
// A file or folder Delete moves to the Trash; a link frees no space.
export interface PackDeletionItem {
  path: string
  size: number
  link: boolean
}
export interface PackDeletionPlan {
  items: PackDeletionItem[]
  size: number
  // Projects whose repository holds a copy, so the removal needs a commit there.
  repositories: string[]
  // The user's home folder, so paths can be shown as ~/…
  home: string
}
export interface DeletedPack {
  id: string
  size: number
}

export interface SkillsSnapshot {
  presets: SkillPreset[]
  skillFlows: SkillFlow[]
  skills: LibrarySkill[]
  scopes: SkillsScope[]
  packs: SkillPack[]
  packErrors: string[]
}

export interface SkillUse {
  name: string
  pack?: string
  calls: number
  lastCall: string
}
export interface SkillUsage {
  skills: SkillUse[]
  days: { day: string; calls: number }[]
  projects: { path: string; calls: number }[]
}

// A pack the author chose Keep all for on the Tidy board. `skills` names every skill the pack had
// then, so a skill added later brings the pack back to the board.
export interface KeptPack {
  keptAt: number
  skills: string[]
}
// Keyed by Tidy place key, then pack id.
export type TidyKept = Record<string, Record<string, KeptPack>>

// A Windows dialog shows either folders or files, so only macOS can offer both in one.
export const SKILL_SOURCE_PICKS = ['any', 'folder', 'zip'] as const
export type SkillSourcePick = (typeof SKILL_SOURCE_PICKS)[number]
export interface SkillImportInput {
  kind: 'folder' | 'git' | 'zip'
  location: string
}
export interface SkillCandidate {
  name: string
  description: string
  path: string
  exists: boolean
}

export interface SkillFileEdit {
  path: string
  before: string | null
  after: string | null
  beforeMode: boolean
  afterMode: boolean
}
export const SKILL_UPDATE_MODES = ['off', 'notify', 'auto'] as const
export type SkillUpdateMode = (typeof SKILL_UPDATE_MODES)[number]
export const SKILL_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000
export interface SkillUpdate {
  name: string
  kind: 'git' | 'folder'
  oldVersion: string
  newVersion: string
  before: string
  after: string
}
export interface SkillUpdatesSnapshot {
  mode: SkillUpdateMode
  lastCheck: string | null
  checking: boolean
  updates: SkillUpdate[]
  errors: { name: string; message: string }[]
  autoUpdated: string[]
  results: Record<string, SkillRefreshResult>
}

export interface SkillBackupVersion {
  id: string
  time: string
  count: number
  reason: string
}

export interface SkillBackupSnapshot {
  excluded: { name: string; message: string }[]
  pushError: string | null
  remote: string | null
  lastBackup: string | null
  versions: SkillBackupVersion[]
}
