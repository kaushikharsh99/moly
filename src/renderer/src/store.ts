import type { ClipboardImage } from '../../shared/types'
import type { MachineStatus } from '../../shared/core-budget'
import { NO_PULL_REQUESTS, type PullRequestsView } from '../../shared/pull-requests'
import { nextChatTextSize, type ChatTextAction } from '../../shared/chat-text-size'
import type {
  LidPutBack,
  LidStatus,
  LiveSessionActivity,
  SessionsContinuedEvent
} from '../../shared/types'
import { settingsScope } from './settings-scope'
import { needsAccountSignIn } from './account-health'
import type { ComparisonInput } from '../../shared/comparison'
import { projectOfSession } from '../../shared/sessions'
import { previewSessionIds } from '../../shared/session-preview'
import {
  currentSpace,
  sessionAfterArchive,
  sessionAfterRemoval,
  spaceSwitchTarget
} from './space-navigation'
import { sidebarItems } from '../../shared/sidebar-order'
import type { SessionConfigOption } from '@agentclientprotocol/sdk'
import { create } from 'zustand'
import {
  resolveAppLanguage,
  type AppLanguage,
  type AppLanguageSetting
} from '../../shared/app-language'
import { lastOpenedSession, rememberOpenedSession } from '../../shared/selection'
import { textOf } from '../../shared/content'
import { givenToAgents } from '../../shared/mcp-assignment'
import { findDevServerUrl } from '../../shared/dev-url'
import { hasWorkRunning, otherRunningSessions } from '../../shared/sessions'
import type {
  AiAccount,
  QuickReplyState,
  AccountHealth,
  AccountKind,
  AccountLoginOptions,
  AgentKind,
  AppState,
  CliInstallEvent,
  CliUpdateStatus,
  BackgroundItem,
  ChatItem,
  CliCheck,
  DeletionPreview,
  DeletionTarget,
  ConsoleWindow,
  LimitSnapshot,
  LoginStatus,
  LoginPrompt,
  McpSecretStatus,
  McpServerConfig,
  MolyEvent,
  PreviewState,
  PromptImage,
  PromptReceipt,
  SchemeState,
  ScopeKey,
  MolyApi,
  NewTaskInput,
  TicketTaskInput,
  AdoptTaskInput,
  PermissionRequest,
  Project,
  PermissionPolicy,
  Session,
  SessionIdentityView,
  SettingsView,
  SwitchOffer,
  SpaceSwitchOffer,
  StarOffer,
  Vendor
} from '../../shared/types'
import type { BatchInput, PinsState } from '../../shared/frontend-mode'
import type { OrchestratorState } from '../../shared/orchestrator/state'
import { NO_TEST_PROGRESS, type TestProgress } from '../../shared/orchestrator/test-progress'
import type { StorageAdvice, StorageReport } from '../../shared/storage'
import type { EditState } from '../../shared/direct-edit'
import { sessionErrorsAfter } from '../../shared/session-errors'
import { TOOL_OUTPUT_LIMIT } from '../../shared/tool-output'
import {
  applyDeltas,
  lastLineOf,
  historyLastLine,
  historyPreview,
  updatePreview,
  type ChatDelta,
  type ChatPreview
} from './chat-deltas'
import { dialogOpen } from './dom'
import { errorMessage } from './format'
import { installFixesSignIn } from './cli-install-view'
import { currentPlatform } from './platform'
import type { ReplyDrafts } from './reply-drafts'
import {
  insertChips,
  placingChips,
  pruneChips,
  remapChips,
  shiftChips,
  withoutChips,
  type TextRange
} from '../../shared/image-chips'
import { base64Bytes, MAX_IMAGES, messageImagesFit } from '../../shared/prompt-images'
import { mergeRemovals, pasteClean, type Removed } from '../../shared/hidden-characters'
import {
  draftImagesProblem,
  readPromptImage,
  readyImageBytes,
  type DraftImage
} from './prompt-images'
import { setLanguage, t } from './strings/t'
import { offerFor, shouldCheckClipboard, type ClipboardOffer } from './clipboard-offer'
import { rememberClipboardImage } from '../../shared/clipboard-image'
import type { ChatFindState } from './chat-find'
import type { MachineHold } from '../../shared/core-budget'
import {
  BOARD_HOME,
  filterBoardBy,
  openBoardPage,
  type BoardPageId,
  type BoardView
} from './board-menu'

// "starting" is the renderer's own wait for main to accept the start, and "cli-missing" a start main
// refused because the agent's CLI is missing, which Install can fix; main reports the rest.
export type AccountLogin =
  | { status: 'starting' }
  | {
      status: 'cli-missing'
      agent: AgentKind
      message: string
      retry: AccountLoginOptions
    }
  | { loginId: string; status: 'waiting'; prompt?: LoginPrompt; message?: string; detail?: string }
  | {
      loginId: string
      status: Exclude<LoginStatus, 'waiting'>
      existingAccountId?: string
      message?: string
      detail?: string
    }

export const accountLoginBusy = (login: AccountLogin | null): boolean =>
  login?.status === 'starting' || login?.status === 'waiting'

export const loginNoticeKey = (login: AccountLogin): string =>
  'loginId' in login ? login.loginId + login.status : login.status

export function offerHolds(session: Session, fromAccountId: string | null): boolean {
  return (
    session.accountId === fromAccountId &&
    !session.limitHit &&
    !session.pausedUntil &&
    !session.supersededBy
  )
}

export function handOff(session: Session, vendor: Vendor): Promise<void> {
  return window.moly
    .transferToVendor(session.id, vendor)
    .then(({ session: next }) => selectCreated(next.id))
}

export function switchAccount(
  session: Session,
  account: AiAccount,
  stopWork: boolean,
  onSwitched?: (label: string) => void
): void {
  run(
    window.moly.switchAccount(session.id, account.id, stopWork).then(({ sessionId }) => {
      if (sessionId !== session.id) selectCreated(sessionId)
      onSwitched?.(account.label)
    }),
    session.id
  )
}

export async function moveSessions(sessions: Session[], account: AiAccount): Promise<void> {
  const results = await Promise.allSettled(
    sessions.map((session) =>
      window.moly.switchAccount(session.id, account.id, hasWorkRunning(session))
    )
  )
  const selected = useMoly.getState().selectedSessionId
  const failures: string[] = []
  results.forEach((result, index) => {
    if (result.status === 'rejected') failures.push(errorMessage(result.reason))
    else if (sessions[index].id === selected && result.value.sessionId !== selected)
      selectCreated(result.value.sessionId)
  })
  if (failures.length)
    throw new Error(t('limits.freeze.moveFailed', { message: failures.join('; ') }))
}

export type NewTaskRequest = { projectId: string | null; from?: 'ticket'; spaceId?: string }

export type SettingsFocus = 'identity' | 'self-check' | { accountId: string } | null

interface SettingsLocation {
  settingsView: SettingsView | null
  settingsSpaceId: string | null
  settingsProjectId: string | null
  settingsFocus: SettingsFocus
}

export type OrchestratorPanelView = 'work' | 'settings'

// The work panel beside a project's orchestrator conversation, the task open in place in it, and
// the task it last showed.
export interface OrchestratorPanelState {
  open: boolean
  view: OrchestratorPanelView
  openTaskId: string | null
  shown: { taskId: string } | null
}

interface PendingReveal {
  sessionId: string
  itemId: string
  query: string
  loaded: boolean
}

// How the author answers the star question on screen. accountId is null until one is chosen.
export interface StarAnswer {
  accountId: string | null
  busy: boolean
  error: string | null
  given: boolean
}

export const NO_STAR_ANSWER: StarAnswer = {
  accountId: null,
  busy: false,
  error: null,
  given: false
}

interface MolyStore {
  // The GitHub star question not yet answered; here so it outlives a language remount.
  starOffer: StarOffer | null
  // The starOffer on screen, the same object; any other one still waits.
  shownStarOffer: StarOffer | null
  starAnswer: StarAnswer
  orchestrators: Record<string, OrchestratorState>
  orchestratorsLoaded: boolean
  // The project whose orchestrator was asked for last and has not opened yet.
  openingOrchestrator: string | null
  // What on this Mac, full memory or load, kept each project's queued tasks from starting at its
  // last try.
  machineHeld: Record<string, MachineHold | null>
  // What Auto allows on this Mac now, resolved in main so both sides count the same number.
  machineStatus: MachineStatus | null
  autoCeiling: number | null
  // What Moly has done to Windows' lid action or to Mac sleep.
  lidStatus: LidStatus
  // What Moly put back at start, after it ended without putting it back.
  lidNotice: LidPutBack | null
  // The test runs going now.
  testProgress: TestProgress
  orchestratorPanels: Record<string, OrchestratorPanelState>
  chatTextNotice: { size: number } | null
  skillsPage: SkillsPage
  // The id of a page section to scroll to once the page shows.
  skillsSection: string | null
  resumeNotices: SessionsContinuedEvent[]
  devServerUrls: Record<string, string>
  previews: Record<string, PreviewState>
  // Sessions whose right-hand panel shows the Skill flow tab instead of the preview.
  skillFlowPanels: Record<string, true>
  schemes: Record<string, SchemeState>
  frontendPins: Record<string, PinsState>
  // The direct edit of each task, as main last published it.
  frontendEdits: Record<string, EditState | null>
  frontendConsole: Record<string, ConsoleWindow>
  // Notes and images by task, then pin; they stay here until the pin is sent.
  pinDrafts: Record<string, Record<string, PinDraft>>
  sendingPins: Record<string, true>
  spaceSwitchOffers: Record<string, SpaceSwitchOffer>
  switchOffers: Record<string, SwitchOffer>
  limits: LimitSnapshot[]
  devServers: Record<string, number[]>
  storage: StorageReport | null
  storageAdvice: StorageAdvice | null
  pendingFocusSessionId: string | null
  emptySpaceId: string | null
  // The comparison page shows while no session is selected.
  comparisonId: string | null
  boardView: BoardView
  selectedSpaceId: string | null
  revealProjectId: string | null
  newProject: { repoPath?: string; isRepository?: boolean } | null
  paletteOpen: boolean
  backgroundOpen: boolean
  settingsProjectId: string | null
  settingsFocus: SettingsFocus
  settingsSpaceId: string | null
  fullScreen: boolean
  windowActive: boolean
  settingsView: SettingsView | null
  settingsHistory: SettingsLocation[]
  // The session that was open when Settings took over, which Close returns to.
  sessionBeforeSettings: string | null
  state: AppState | null
  // Null until the main process says, which Moly waits for before it loads the state.
  systemLocale: string | null
  language: AppLanguage
  cliCheck: CliCheck | null
  // Why the installed CLI versions could not be read, shown with the self-check notice until a
  // check arrives.
  cliCheckError: string | null
  // The last install event of each agent's CLI this run; absent until an install starts.
  cliInstalls: Partial<Record<AgentKind, CliInstallEvent>>
  cliUpdateStatus: CliUpdateStatus | null
  accountHealth: Record<string, AccountHealth>
  // Keychain state of each MCP server's secrets, by server id; absent until it has been read.
  mcpSecrets: Record<string, McpSecretStatus>
  // Why Keychain could not be read for a server, by server id, until it is read again.
  mcpSecretErrors: Record<string, string>
  accountLogin: AccountLogin | null
  accountLoginAccountId: string | null
  accountLoginKind: AccountKind | null
  // The identity each session's process was launched with, as main last published it.
  identities: Record<string, SessionIdentityView>
  chatPreviews: Record<string, ChatPreview>
  chats: Record<string, ChatItem[]>
  background: Record<string, BackgroundItem[]>
  liveActivities: Record<string, LiveSessionActivity>
  runningPolicies: Record<string, PermissionPolicy>
  quickReplies: Record<string, QuickReplyState>
  quickRepliesCollapsed: Record<string, boolean>
  // Ids of the folded blocks the author opened, per session; gone with the window.
  openFolds: Record<string, string[]>
  requests: PermissionRequest[]
  steering: Record<string, boolean>
  lastLine: Record<string, string>
  // The live adapter's choices for the pickers; empty while a session has no running adapter.
  options: Record<string, SessionConfigOption[]>
  errors: Record<string, string>
  // The failure of the last action taken in a session (prompt, Stop, Compact, option or permission
  // answer), shown with that session until it is dismissed or its next turn starts.
  actionErrors: Record<string, string>
  imageDrafts: Record<string, DraftImage[]>
  // An image found in the clipboard when the window came to the front, offered to the open chat.
  clipboardOffer: ClipboardOffer | null
  drafts: Record<string, string>
  // Hidden characters taken out of text pasted or dropped into a draft, until the draft is sent,
  // emptied or the notice dismissed.
  hiddenRemovals: Record<string, Removed>
  // Board answers by card key, kept across restarts; the error of a reply that was not sent.
  replyDrafts: ReplyDrafts
  replyErrors: Record<string, string>
  // Results and pull requests hidden from Needs you, by resultKey or pullKey.
  hiddenResults: string[]
  pullRequests: PullRequestsView
  // The agent asked to fix a pull request, by pullKey.
  askedPulls: Record<string, string>
  // Sessions picked on the Board to get one reply together.
  boardPicks: string[]
  // Sessions whose last prompt reported another agent working in the same task.
  warned: string[]
  // Sessions in the order the author viewed them since launch, the open one first. It starts from
  // the session on screen at launch alone (none when launch shows the board), so after a restart
  // the rest of the space follows by agent activity.
  viewedSessions: string[]
  selectedSessionId: string | null
  composerFocusFor: string | null
  pendingReveal: PendingReveal | null
  chatFind: ChatFindState | null
  newTask: NewTaskRequest | null
  appError: string | null
}

export const useMoly = create<MolyStore>(() => ({
  starOffer: null,
  shownStarOffer: null,
  starAnswer: NO_STAR_ANSWER,
  skillsPage: 'overview',
  skillsSection: null,
  resumeNotices: [],
  devServerUrls: {},
  previews: {},
  skillFlowPanels: {},
  orchestrators: {},
  orchestratorsLoaded: false,
  openingOrchestrator: null,
  machineHeld: {},
  machineStatus: null,
  autoCeiling: null,
  lidStatus: { state: 'untouched' },
  lidNotice: null,
  testProgress: NO_TEST_PROGRESS,
  orchestratorPanels: {},
  schemes: {},
  frontendPins: {},
  frontendEdits: {},
  frontendConsole: {},
  pinDrafts: {},
  sendingPins: {},
  spaceSwitchOffers: {},
  switchOffers: {},
  limits: [],
  devServers: {},
  storage: null,
  storageAdvice: null,
  pendingFocusSessionId: null,
  emptySpaceId: null,
  comparisonId: null,
  boardView: BOARD_HOME,
  selectedSpaceId: null,
  revealProjectId: null,
  newProject: null,
  paletteOpen: false,
  backgroundOpen: false,
  settingsProjectId: null,
  settingsSpaceId: null,
  settingsFocus: null,
  fullScreen: false,
  windowActive: false,
  settingsView: null,
  settingsHistory: [],
  chatTextNotice: null,
  sessionBeforeSettings: null,
  state: null,
  systemLocale: null,
  language: 'en',
  cliCheck: null,
  cliCheckError: null,
  cliInstalls: {},
  cliUpdateStatus: null,
  accountHealth: {},
  mcpSecrets: {},
  mcpSecretErrors: {},
  accountLogin: null,
  accountLoginAccountId: null,
  accountLoginKind: null,
  identities: {},
  chatPreviews: {},
  chats: {},
  background: {},
  liveActivities: {},
  runningPolicies: {},
  quickReplies: {},
  quickRepliesCollapsed: {},
  openFolds: {},
  requests: [],
  steering: {},
  lastLine: {},
  options: {},
  errors: {},
  actionErrors: {},
  imageDrafts: {},
  clipboardOffer: null,
  drafts: {},
  hiddenRemovals: {},
  replyDrafts: {},
  replyErrors: {},
  hiddenResults: [],
  pullRequests: NO_PULL_REQUESTS,
  askedPulls: {},
  boardPicks: [],
  warned: [],
  viewedSessions: [],
  selectedSessionId: null,
  composerFocusFor: null,
  pendingReveal: null,
  chatFind: null,
  newTask: null,
  appError: null
}))

export type StatusSource = Pick<
  MolyApi,
  'getState' | 'getPendingAttention' | 'getLimits' | 'getTheme' | 'onEvent'
>

// Called once before the first render, so events sent while React mounts are not lost.
export function connectStatus(source: StatusSource): Promise<void> {
  // Events that arrive while the snapshot is on its way are replayed over it: only these change
  // attention and switch offers, and each is safe to apply twice.
  let buffered: MolyEvent[] | null = []
  let themeChanged = false
  source.onEvent((event) => {
    if (event.type === 'theme') themeChanged = true
    apply(event)
    if (
      event.type === 'quick-replies' ||
      event.type === 'space-switch-offer' ||
      event.type === 'switch-offer' ||
      event.type === 'permission-request' ||
      event.type === 'permission-resolved' ||
      event.type === 'session-status' ||
      event.type === 'session-activity' ||
      event.type === 'session-capabilities' ||
      event.type === 'session-running-policy'
    )
      buffered?.push(event)
  })
  const restored = Promise.all([source.getPendingAttention(), loadState(source)])
    .then(([snapshot]) => {
      useMoly.setState({
        quickReplies: pickSessions(snapshot.quickReplies, sessionPresent),
        requests: snapshot.requests.filter(({ sessionId }) => sessionPresent(sessionId)),
        errors: pickSessions(snapshot.errors, sessionPresent),
        liveActivities: pickSessions(snapshot.liveActivities ?? {}, sessionPresent),
        steering: pickSessions(snapshot.steering, sessionPresent),
        runningPolicies: pickSessions(snapshot.runningPolicies, sessionPresent)
      })
      for (const [sessionId, offer] of Object.entries(snapshot.spaceSwitchOffers))
        apply({ type: 'space-switch-offer', sessionId, offer })
      for (const [sessionId, offer] of Object.entries(snapshot.switchOffers))
        apply({ type: 'switch-offer', sessionId, ...offer })
      buffered?.forEach(apply)
    })
    .finally(() => {
      buffered = null
    })
  run(restored)
  run(
    source.getTheme().then((resolved) => {
      if (!themeChanged) apply({ type: 'theme', resolved })
    })
  )
  const initialLimits = useMoly.getState().limits
  run(
    source.getLimits().then((snapshots) => {
      if (useMoly.getState().limits === initialLimits) apply({ type: 'limits', snapshots })
    })
  )
  return restored
}

export function connectStore(): Promise<void> {
  const restored = connectStatus(window.moly)
  run(loadPreviews())
  run(loadTestProgress())
  loadCliCheck()
  loadCliUpdates()
  return restored
}

// t() reads a module-level language, so it is set before the store change that re-renders the
// window.
function showLanguage(setting: AppLanguageSetting, systemLocale: string | null): AppLanguage {
  const language = resolveAppLanguage(setting, systemLocale ?? 'en')
  setLanguage(language)
  return language
}

export async function loadSystemLocale(): Promise<void> {
  const systemLocale = await window.moly.getSystemLocale()
  const { state } = useMoly.getState()
  useMoly.setState({
    systemLocale,
    language: showLanguage(state?.settings.language ?? 'system', systemLocale)
  })
}

export async function loadState(source: Pick<MolyApi, 'getState'> = window.moly): Promise<void> {
  const before = useMoly.getState().state
  useMoly.setState({ appError: null })
  try {
    const state = await source.getState()
    if (useMoly.getState().state === before) apply({ type: 'state', state })
  } catch (failure) {
    if (useMoly.getState().state === before) {
      useMoly.setState({ appError: errorMessage(failure) })
    }
  }
}

// A progress sent while the window asked is newer than the answer.
async function loadTestProgress(): Promise<void> {
  const before = useMoly.getState().testProgress
  const progress = await window.moly.getTestProgress()
  if (useMoly.getState().testProgress === before) useMoly.setState({ testProgress: progress })
}

export async function loadPreviews(): Promise<void> {
  const previewsBefore = useMoly.getState().previews
  try {
    const previews = await window.moly.getPreviews()
    useMoly.setState((store) => ({
      previews: {
        ...Object.fromEntries(previews.map((preview) => [preview.sessionId, preview])),
        ...Object.fromEntries(
          Object.entries(store.previews).filter(([id, preview]) => previewsBefore[id] !== preview)
        )
      }
    }))
  } catch (failure) {
    useMoly.setState({ appError: errorMessage(failure) })
  }
}

let pendingDeltas: ChatDelta[] = []
let pendingLength = 0
let pendingFrame: number | null = null

function flushDeltas(): void {
  if (pendingFrame !== null) cancelAnimationFrame(pendingFrame)
  pendingFrame = null
  if (!pendingDeltas.length) return
  const deltas = pendingDeltas
  pendingDeltas = []
  pendingLength = 0
  useMoly.setState((store) => applyDeltas(store, deltas))
}

function historyDevUrl(items: ChatItem[]): string | null {
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index]
    const url = item.kind === 'agent' ? findDevServerUrl(textOf(item.content)) : null
    if (url) return url
  }
  return null
}

// Every status read goes to Keychain, so a server is read only when it is new or its revision
// moved. Moly moves the revision whenever it writes a secret, and secret names only appear with a
// written value; a Keychain item changed outside Moly shows after the next restart.
function unreadMcpServers(before: McpServerConfig[], after: McpServerConfig[]): McpServerConfig[] {
  return after.filter(
    (server) =>
      givenToAgents(server) &&
      !before.some(({ id, revision }) => id === server.id && revision === server.revision)
  )
}

// Keeps the entries of servers still present that are not about to be read again.
function pickMcpServers<T>(
  entries: Record<string, T>,
  servers: McpServerConfig[],
  unread: McpServerConfig[]
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(entries).filter(
      ([id]) =>
        servers.some((server) => server.id === id) && !unread.some((server) => server.id === id)
    )
  )
}

function readMcpSecrets(servers: McpServerConfig[]): void {
  const stillCurrent = (server: McpServerConfig): boolean =>
    useMoly
      .getState()
      .state?.mcpServers.some(
        ({ id, revision }) => id === server.id && revision === server.revision
      ) ?? false
  for (const server of servers) {
    window.moly.mcpSecretStatus(server.id).then(
      (status) => {
        if (stillCurrent(server))
          useMoly.setState((store) => ({
            mcpSecrets: { ...store.mcpSecrets, [server.id]: status }
          }))
      },
      (error: unknown) => {
        if (stillCurrent(server))
          useMoly.setState((store) => ({
            mcpSecretErrors: { ...store.mcpSecretErrors, [server.id]: errorMessage(error) }
          }))
      }
    )
  }
}

function pickSessions<T>(
  entries: Record<string, T>,
  has: (id: string) => boolean
): Record<string, T> {
  return Object.fromEntries(Object.entries(entries).filter(([id]) => has(id)))
}

function sessionPresent(sessionId: string): boolean {
  const state = useMoly.getState().state
  return state === null || state.sessions.some(({ id }) => id === sessionId)
}

function sessionPresentForPreview(sessionId: string): boolean {
  const state = useMoly.getState().state
  return state === null || previewSessionIds(state).has(sessionId)
}

function frontendSessionId(event: MolyEvent): string | null {
  switch (event.type) {
    case 'preview':
      return event.preview.sessionId
    case 'preview-scheme':
      return event.scheme.sessionId
    case 'frontend-pins':
      return event.pins.sessionId
    case 'frontend-console':
      return event.window.sessionId
    case 'frontend-edit':
      return event.sessionId
    default:
      return null
  }
}

function keepHistory(store: MolyStore, sessionId: string): boolean {
  const state = store.state
  if (!state) return true
  return (
    store.selectedSessionId === sessionId ||
    (store.settingsView !== null && store.sessionBeforeSettings === sessionId) ||
    state.sessions.some(
      (session) =>
        session.id === sessionId && (session.status === 'running' || session.status === 'queued')
    ) ||
    (store.background[sessionId]?.length ?? 0) > 0
  )
}

function pruneHistories(
  before: MolyStore,
  after: MolyStore
): Pick<MolyStore, 'chats' | 'chatPreviews'> {
  if (!after.state) return { chats: after.chats, chatPreviews: after.chatPreviews }
  const sessions = new Set(after.state.sessions.map(({ id }) => id))
  const chatPreviews = pickSessions(
    after.chatPreviews,
    (id) => sessions.has(id) && id !== after.selectedSessionId
  )
  const chats: Record<string, ChatItem[]> = {}
  for (const [id, items] of Object.entries(after.chats)) {
    if (!sessions.has(id)) continue
    if (keepHistory(before, id) && !keepHistory(after, id)) {
      chatPreviews[id] = after.chatPreviews[id] ?? historyPreview(items)
    } else chats[id] = items
  }
  return { chats, chatPreviews }
}

export function apply(event: MolyEvent): void {
  if ('sessionId' in event && !sessionPresent(event.sessionId)) return
  const previewSessionId = frontendSessionId(event)
  if (previewSessionId !== null && !sessionPresentForPreview(previewSessionId)) return
  if (
    event.type === 'chat' ||
    event.type === 'chat-replace' ||
    event.type === 'session-status' ||
    event.type === 'background' ||
    event.type === 'state'
  )
    flushDeltas()
  const store = useMoly.getState()
  if (event.type === 'chat' || event.type === 'chat-replace') {
    const url = historyDevUrl(event.type === 'chat' ? [event.item] : event.items)
    if (url) useMoly.setState({ devServerUrls: { ...store.devServerUrls, [event.sessionId]: url } })
  }
  const usesPreview =
    (event.type === 'chat-replace' || (event.type === 'chat' && event.item.kind !== 'notice')) &&
    (store.chatPreviews[event.sessionId] !== undefined || !keepHistory(store, event.sessionId))
  if (usesPreview) {
    const previous = store.chatPreviews[event.sessionId]
    const preview = updatePreview(previous ?? historyPreview([]), event)
    if (
      !previous ||
      preview.itemId !== previous.itemId ||
      preview.tail !== previous.tail ||
      preview.line !== previous.line
    ) {
      useMoly.setState({
        chatPreviews: { ...store.chatPreviews, [event.sessionId]: preview },
        lastLine:
          (event.type === 'chat-replace' || preview.line) &&
          preview.line !== store.lastLine[event.sessionId]
            ? { ...store.lastLine, [event.sessionId]: preview.line }
            : store.lastLine
      })
    }
    return
  }
  switch (event.type) {
    case 'orchestrator':
      setOrchestrator(event.state)
      return
    case 'machine-status':
      useMoly.setState({ machineStatus: event.status })
      return
    case 'auto-ceiling':
      useMoly.setState({ autoCeiling: event.ceiling })
      return
    case 'lid-status':
      useMoly.setState({ lidStatus: event.status })
      return
    case 'lid-put-back':
      useMoly.setState({ lidNotice: event.putBack })
      return
    case 'test-progress':
      useMoly.setState({ testProgress: event.progress })
      return
    case 'orchestrator-held':
      if ((store.machineHeld[event.projectId] ?? null) !== event.hold)
        useMoly.setState({ machineHeld: { ...store.machineHeld, [event.projectId]: event.hold } })
      return
    case 'preview':
      useMoly.setState((store) => ({
        previews: { ...store.previews, [event.preview.sessionId]: event.preview }
      }))
      return
    case 'preview-scheme':
      useMoly.setState((store) => ({
        schemes: { ...store.schemes, [event.scheme.sessionId]: event.scheme }
      }))
      return
    case 'space-switch-offer':
      useMoly.setState((store) => {
        const spaceSwitchOffers = { ...store.spaceSwitchOffers }
        if (event.offer) spaceSwitchOffers[event.sessionId] = event.offer
        else delete spaceSwitchOffers[event.sessionId]
        return { spaceSwitchOffers }
      })
      return
    case 'switch-offer': {
      const { toAccountId, fromAccountId, usedPct } = event
      const session = store.state?.sessions.find(({ id }) => id === event.sessionId)
      if (
        session &&
        offerHolds(session, fromAccountId) &&
        !needsAccountSignIn(store.accountHealth[toAccountId])
      )
        useMoly.setState({
          switchOffers: {
            ...store.switchOffers,
            [event.sessionId]: { toAccountId, fromAccountId, usedPct }
          }
        })
      else clearSwitchOffer(event.sessionId)
      return
    }
    case 'limits':
      useMoly.setState({ limits: event.snapshots })
      return
    case 'dev-servers':
      useMoly.setState({ devServers: event.ports })
      return
    case 'storage':
      useMoly.setState({ storage: event.report })
      return
    case 'storage-advice':
      useMoly.setState({ storageAdvice: event.advice })
      return
    case 'pull-requests':
      useMoly.setState({ pullRequests: event.view })
      return
    case 'window': {
      const cameToFront = event.active && !useMoly.getState().windowActive
      useMoly.setState({
        fullScreen: event.fullScreen,
        windowActive: event.active
      })
      markSelectedSeen()
      if (cameToFront) checkClipboard()
      return
    }
    case 'close': {
      if (dialogOpen()) return
      const { settingsView } = useMoly.getState()
      if (settingsView) closeSettings()
      else run(window.moly.hideWindow())
      return
    }
    case 'sessions-continued':
      useMoly.setState(({ resumeNotices }) => ({
        resumeNotices: [...resumeNotices.filter(({ reason }) => reason !== event.reason), event]
      }))
      break
    case 'theme':
      document.documentElement.dataset.theme = event.resolved
      return
    case 'reset-chat-text-size':
      changeChatTextSize('chatTextReset')
      return
    case 'open-settings':
      openSettings(event.view)
      return
    case 'state': {
      const sessions = new Set(event.state.sessions.map(({ id }) => id))
      const has = (id: string): boolean => sessions.has(id)
      const livePreviews = previewSessionIds(event.state)
      const hasPreview = (id: string): boolean => livePreviews.has(id)
      const movePreviews = <T>(entries: Record<string, T>): Record<string, T> => {
        const moved = { ...entries }
        for (const session of event.state.sessions) {
          if (session.supersededBy && moved[session.id] !== undefined) {
            const entry = moved[session.id]
            moved[session.supersededBy] =
              entry && typeof entry === 'object' && 'sessionId' in entry
                ? { ...entry, sessionId: session.supersededBy }
                : entry
            delete moved[session.id]
          }
        }
        return pickSessions(moved, hasPreview)
      }
      const known = (id: string | null): string | null =>
        id !== null && sessions.has(id) ? id : null
      const before = useMoly.getState()
      const previous = before.state
      const unread = unreadMcpServers(previous?.mcpServers ?? [], event.state.mcpServers)
      const follow = (id: string | null): string | null => {
        const successor = event.state.sessions.find((session) => session.id === id)?.supersededBy
        const wasSuperseded = previous?.sessions.find((session) => session.id === id)?.supersededBy
        return known(successor && !wasSuperseded ? successor : id)
      }
      const language = showLanguage(event.state.settings.language, before.systemLocale)
      useMoly.setState((store) => {
        const selectedSessionId = follow(store.selectedSessionId)
        return {
          language,
          state: store.state
            ? {
                ...event.state,
                settings: {
                  ...event.state.settings,
                  openedSessions: store.state.settings.openedSessions.filter(has)
                }
              }
            : event.state,
          switchOffers: Object.fromEntries(
            Object.entries(store.switchOffers).filter(([id, offer]) => {
              const session = event.state.sessions.find((session) => session.id === id)
              return session && offerHolds(session, offer.fromAccountId)
            })
          ),
          ...pruneHistories(store, {
            ...store,
            state: store.state
              ? {
                  ...event.state,
                  settings: {
                    ...event.state.settings,
                    openedSessions: store.state.settings.openedSessions.filter(has)
                  }
                }
              : event.state,
            selectedSessionId
          }),
          previews: movePreviews(store.previews),
          schemes: movePreviews(store.schemes),
          frontendPins: movePreviews(store.frontendPins),
          frontendEdits: movePreviews(store.frontendEdits),
          frontendConsole: movePreviews(store.frontendConsole),
          pinDrafts: movePreviews(store.pinDrafts),
          devServerUrls: pickSessions(store.devServerUrls, has),
          quickReplies: pickSessions(store.quickReplies, has),
          quickRepliesCollapsed: pickSessions(store.quickRepliesCollapsed, has),
          openFolds: pickSessions(store.openFolds, has),
          background: pickSessions(store.background, has),
          drafts: pickSessions(store.drafts, has),
          hiddenRemovals: pickSessions(store.hiddenRemovals, has),
          imageDrafts: pickSessions(store.imageDrafts, has),
          identities: pickSessions(store.identities, has),
          liveActivities: pickSessions(store.liveActivities, has),
          runningPolicies: pickSessions(store.runningPolicies, has),
          options: pickSessions(store.options, has),
          errors: pickSessions(store.errors, has),
          actionErrors: pickSessions(store.actionErrors, has),
          steering: pickSessions(store.steering, has),
          lastLine: pickSessions(store.lastLine, has),
          requests: store.requests.filter(({ sessionId }) => has(sessionId)),
          selectedSessionId,
          selectedSpaceId: event.state.spaces.some(({ id }) => id === store.selectedSpaceId)
            ? store.selectedSpaceId
            : null,
          composerFocusFor:
            selectedSessionId !== store.selectedSessionId
              ? selectedSessionId
              : known(store.composerFocusFor),
          comparisonId: event.state.comparisons.some(({ id }) => id === store.comparisonId)
            ? store.comparisonId
            : null,
          sessionBeforeSettings: follow(store.sessionBeforeSettings),
          warned: store.warned.filter((id) => otherRunningBeside(event.state, id)),
          viewedSessions: store.viewedSessions.filter(has),
          mcpSecrets: pickMcpServers(store.mcpSecrets, event.state.mcpServers, unread),
          mcpSecretErrors: pickMcpServers(store.mcpSecretErrors, event.state.mcpServers, unread)
        }
      })
      readMcpSecrets(unread)
      const current = useMoly.getState()
      const beforeSession = sessionUnderSettings(before)
      const currentSession = sessionUnderSettings(current)
      if (previous && currentSession && currentSession !== beforeSession) rememberSelection()
      if (!previous) {
        const { pendingFocusSessionId, selectedSessionId, settingsView } = current
        const spaceId = event.state.spaces.some(({ id }) => id === event.state.settings.spaceId)
          ? event.state.settings.spaceId
          : null
        const restored = {
          spaceId,
          sessionId:
            spaceId && !event.state.settings.boardSelected
              ? lastOpenedSession(event.state, event.state.settings.openedSessions, { spaceId })
              : null
        }
        if (!selectedSessionId) {
          useMoly.setState({ selectedSpaceId: restored.spaceId, pendingFocusSessionId: null })
          const sessionId =
            pendingFocusSessionId && has(pendingFocusSessionId)
              ? pendingFocusSessionId
              : restored.sessionId
          if (sessionId && !settingsView) {
            show(sessionId)
            openSession(sessionId)
            if (sessionId === pendingFocusSessionId) rememberSelection()
          }
        }
        const launched = sessionUnderSettings(useMoly.getState())
        useMoly.setState({ viewedSessions: launched ? [launched] : [] })
      }
      markSelectedSeen()
      return
    }
    case 'chat':
      useMoly.setState((store) => {
        const items = store.chats[event.sessionId] ?? []
        // A streaming item sits at or near the end.
        const index = items.findLastIndex(({ id }) => id === event.item.id)
        const next = index < 0 ? [...items, event.item] : items.with(index, event.item)
        const line = lastLineOf(event.item)
        return {
          chats: { ...store.chats, [event.sessionId]: next },
          lastLine:
            line && line !== store.lastLine[event.sessionId]
              ? { ...store.lastLine, [event.sessionId]: line }
              : store.lastLine
        }
      })
      return
    case 'chat-append':
    case 'chat-tool-output': {
      const last = pendingDeltas.at(-1)
      // Tool output chunks stay apart: main cuts the output after each chunk, and where it cuts
      // depends on where each chunk ends.
      if (
        event.type === 'chat-append' &&
        last?.type === 'chat-append' &&
        last.sessionId === event.sessionId &&
        last.itemId === event.itemId
      )
        last.text += event.text
      else pendingDeltas.push({ ...event })
      pendingLength += event.text.length
      // A hidden window runs no animation frames, so a long stream also flushes by size.
      if (pendingLength > TOOL_OUTPUT_LIMIT) flushDeltas()
      else pendingFrame ??= requestAnimationFrame(flushDeltas)
      return
    }
    case 'chat-replace':
      useMoly.setState((store) => ({
        pendingReveal:
          store.pendingReveal?.sessionId === event.sessionId
            ? { ...store.pendingReveal, loaded: true }
            : store.pendingReveal,
        chats: { ...store.chats, [event.sessionId]: event.items },
        lastLine: {
          ...store.lastLine,
          [event.sessionId]: historyLastLine(event.items)
        }
      }))
      return
    case 'session-patch':
      useMoly.setState(({ state }) =>
        state
          ? {
              state: {
                ...state,
                sessions: state.sessions.map((session) =>
                  session.id === event.sessionId ? { ...session, ...event.patch } : session
                )
              }
            }
          : {}
      )
      return
    case 'session-status':
      useMoly.setState((store) => ({ errors: sessionErrorsAfter(store.errors, event) }))
      return
    case 'session-running-policy':
      useMoly.setState((store) => {
        const runningPolicies = { ...store.runningPolicies }
        if (event.policy === null) delete runningPolicies[event.sessionId]
        else runningPolicies[event.sessionId] = event.policy
        return { runningPolicies }
      })
      return
    case 'quick-replies':
      useMoly.setState((store) => {
        const quickReplies = { ...store.quickReplies }
        const quickRepliesCollapsed = { ...store.quickRepliesCollapsed }
        if (!event.value || event.value.id !== quickReplies[event.sessionId]?.id)
          delete quickRepliesCollapsed[event.sessionId]
        if (event.value) quickReplies[event.sessionId] = event.value
        else delete quickReplies[event.sessionId]
        return { quickReplies, quickRepliesCollapsed }
      })
      return
    case 'session-options':
      useMoly.setState((store) => ({
        options: { ...store.options, [event.sessionId]: event.options }
      }))
      return
    case 'session-activity':
      useMoly.setState((store) => ({
        liveActivities: { ...store.liveActivities, [event.sessionId]: event.activity }
      }))
      break
    case 'session-capabilities':
      useMoly.setState((store) => ({
        steering: { ...store.steering, [event.sessionId]: event.steering }
      }))
      return
    case 'background':
      useMoly.setState((store) => {
        const background = { ...store.background, [event.sessionId]: event.items }
        return {
          background,
          ...pruneHistories(store, { ...store, background })
        }
      })
      return
    case 'permission-request':
      useMoly.setState((store) => ({
        requests: [
          ...store.requests.filter(({ requestId }) => requestId !== event.requestId),
          event
        ]
      }))
      return
    case 'permission-resolved':
      useMoly.setState((store) => ({
        requests: store.requests.filter(({ requestId }) => requestId !== event.requestId)
      }))
      return
    case 'focus-session':
      if (!useMoly.getState().state) {
        useMoly.setState({ pendingFocusSessionId: event.sessionId })
        return
      }
      select(event.sessionId)
      return
    case 'cli-check':
      useMoly.setState({ cliCheck: event.check })
      return
    case 'cli-updates':
      useMoly.setState({ cliUpdateStatus: event.status })
      return
    case 'cli-install':
      useMoly.setState((store) => ({
        cliInstalls: { ...store.cliInstalls, [event.agent]: event }
      }))
      return
    case 'accounts-health': {
      const accountHealth = Object.fromEntries(event.health.map((health) => [health.id, health]))
      useMoly.setState({
        accountHealth,
        switchOffers: Object.fromEntries(
          Object.entries(store.switchOffers).filter(
            ([, offer]) => !needsAccountSignIn(accountHealth[offer.toAccountId])
          )
        )
      })
      return
    }
    case 'frontend-pins':
      useMoly.setState((store) => {
        const { sessionId, pins } = event.pins
        const drafts = store.pinDrafts[sessionId] ?? {}
        return {
          frontendPins: { ...store.frontendPins, [sessionId]: event.pins },
          pinDrafts: {
            ...store.pinDrafts,
            [sessionId]: Object.fromEntries(
              pins.flatMap(({ id }) => (drafts[id] ? [[id, drafts[id]]] : []))
            )
          }
        }
      })
      return
    case 'frontend-console':
      useMoly.setState((store) => ({
        frontendConsole: { ...store.frontendConsole, [event.window.sessionId]: event.window }
      }))
      return
    case 'frontend-edit':
      useMoly.setState((store) => ({
        frontendEdits: { ...store.frontendEdits, [event.sessionId]: event.edit }
      }))
      return
    case 'session-identity':
      useMoly.setState((store) => ({
        identities: { ...store.identities, [event.sessionId]: event.identity }
      }))
      return
    case 'login-status':
      useMoly.setState((state) => {
        const previous = state.accountLogin
        const waiting = event.status === 'waiting'
        const same =
          previous?.status === 'waiting' && previous.loginId === event.loginId
            ? previous
            : undefined
        return {
          accountLogin: {
            loginId: event.loginId,
            status: event.status,
            message: event.message ?? (waiting ? same?.message : undefined),
            detail: event.detail,
            existingAccountId: event.existingAccountId,
            ...(waiting ? { prompt: event.prompt ?? same?.prompt } : {})
          }
        }
      })
      return
  }
}

export function showSkillFlowPanel(sessionId: string, shown: boolean): void {
  useMoly.setState(({ skillFlowPanels }) => {
    const others = Object.fromEntries(
      Object.entries(skillFlowPanels).filter(([id]) => id !== sessionId)
    )
    return { skillFlowPanels: shown ? { ...others, [sessionId]: true } : others }
  })
}

export function select(sessionId: string | null): void {
  show(sessionId)
  rememberSelection()
  openSession(sessionId)
}

// Opens the worktree's chat with its preview beside it.
export function tryOut(sessionId: string): void {
  select(sessionId)
  showSkillFlowPanel(sessionId, false)
  run(window.moly.openPreview(sessionId), sessionId)
}

export function revealConversation(sessionId: string, itemId: string, query: string): void {
  const { chatFind } = useMoly.getState()
  if (chatFind) closeChatFind(chatFind)
  useMoly.setState({ pendingReveal: { sessionId, itemId, query, loaded: false } })
  select(sessionId)
}

export async function archiveSession(sessionId: string): Promise<void> {
  await window.moly.archiveSession(sessionId)
  const { state, selectedSessionId } = useMoly.getState()
  if (!state || selectedSessionId !== sessionId) return
  const session = state.sessions.find(({ id }) => id === sessionId)
  const project = projectOfSession(state, session)
  if (!project) return
  selectInSpace(project.spaceId, sessionAfterArchive(state, project.spaceId, sessionId))
}

export function deleteTarget(
  target: DeletionTarget,
  seenFingerprint: string
): Promise<DeletionPreview | null> {
  return stayInSpace(() => window.moly.deleteTarget(target, seenFingerprint))
}

export function removeSession(sessionId: string): Promise<void> {
  return stayInSpace(() => window.moly.removeSession(sessionId))
}

// Sessions leave one state event at a time, so the next session is picked once the whole removal
// is over, never a sibling about to go.
async function stayInSpace<T>(remove: () => Promise<T>): Promise<T> {
  const { state, selectedSessionId } = useMoly.getState()
  try {
    return await remove()
  } finally {
    const current = useMoly.getState()
    if (state && current.state && selectedSessionId && !current.selectedSessionId) {
      const after = sessionAfterRemoval(state, current.state, selectedSessionId)
      if (after) selectInSpace(after.spaceId, after.sessionId)
    }
  }
}

// With no session left to open, the space's empty screen shows instead of the Board.
function selectInSpace(spaceId: string, sessionId: string | null): void {
  select(sessionId)
  if (sessionId === null) useMoly.setState({ emptySpaceId: spaceId })
}

function cancelReveal(sessionId: string): void {
  const { pendingReveal } = useMoly.getState()
  if (pendingReveal?.sessionId !== sessionId) return
  useMoly.setState({
    pendingReveal: null,
    chatFind: { sessionId, query: pendingReveal.query, index: 0, opened: [] }
  })
}

function openSession(sessionId: string | null): void {
  if (!sessionId) return
  if (useMoly.getState().state?.sessions.find(({ id }) => id === sessionId)?.removing) {
    cancelReveal(sessionId)
    return
  }
  // Main publishes chat-replace before later chunks; a pending reveal waits for that snapshot.
  run(
    window.moly
      .openSession(sessionId)
      .then(() => {
        loadOptions(sessionId)
        loadIdentity(sessionId)
      })
      .catch((error: unknown) => {
        cancelReveal(sessionId)
        throw error
      }),
    sessionId
  )
}

// Main starts the session it created, or shows why it could not; opening it here would start it a
// second time.
export function selectCreated(sessionId: string): void {
  show(sessionId)
  rememberSelection()
}

let selectionCount = 0

function show(sessionId: string | null): void {
  selectionCount += 1
  flushDeltas()
  useMoly.setState((store) => {
    const next = {
      ...store,
      emptySpaceId: null,
      comparisonId: null,
      selectedSessionId: sessionId,
      pendingReveal: store.pendingReveal?.sessionId === sessionId ? store.pendingReveal : null,
      selectedSpaceId:
        sessionId && store.state
          ? (currentSpace(store.state, store.selectedSpaceId, sessionId)?.id ?? null)
          : store.selectedSpaceId,
      composerFocusFor: sessionId,
      settingsView: null,
      settingsHistory: [],
      backgroundOpen: false,
      appError: null,
      openingOrchestrator: null
    }
    return { ...next, ...pruneHistories(store, next) }
  })
}

export function selectSpace(spaceId: string): void {
  useMoly.setState({ selectedSpaceId: spaceId })
  const { state, requests, quickReplies, lastLine, background, orchestrators } = useMoly.getState()
  select(
    state
      ? spaceSwitchTarget(state, state.settings.openedSessions, spaceId, {
          requests,
          quickReplies,
          lastLine,
          background,
          orchestrators
        })
      : null
  )
  if (useMoly.getState().selectedSessionId === null) useMoly.setState({ emptySpaceId: spaceId })
}

export function openComparison(comparisonId: string): void {
  const { state } = useMoly.getState()
  const comparison = state?.comparisons.find(({ id }) => id === comparisonId)
  const project = state?.projects.find(({ id }) => id === comparison?.projectId)
  if (!project) return
  select(null)
  useMoly.setState({ comparisonId, selectedSpaceId: project.spaceId })
}

export function selectTask(taskId: string): void {
  const { state } = useMoly.getState()
  if (!state) return
  const task = state.tasks.find(({ id }) => id === taskId)
  const project = state.projects.find(({ id }) => id === task?.projectId)
  if (!project) return
  useMoly.setState({ selectedSpaceId: project.spaceId })
  select(lastOpenedSession(state, state.settings.openedSessions, { taskId }))
}

function sessionUnderSettings(store: MolyStore): string | null {
  return store.settingsView ? store.sessionBeforeSettings : store.selectedSessionId
}

function rememberSelection(): void {
  const current = useMoly.getState()
  const { state, selectedSpaceId } = current
  if (!state) return
  const sessionId = sessionUnderSettings(current)
  const session = state.sessions.find(({ id }) => id === sessionId)
  const project = projectOfSession(state, session)
  const selection = {
    spaceId: session
      ? (project?.spaceId ?? null)
      : (selectedSpaceId ?? sidebarItems(state.spaces)[0]?.id ?? null),
    sessionId: session?.id ?? null,
    taskId: session?.taskId ?? null
  }
  useMoly.setState({
    state: {
      ...state,
      settings: {
        ...state.settings,
        spaceId: selection.spaceId,
        boardSelected: selection.sessionId === null,
        openedSessions: rememberOpenedSession(state.settings.openedSessions, selection.sessionId)
      }
    },
    viewedSessions: rememberOpenedSession(current.viewedSessions, selection.sessionId)
  })
  run(window.moly.rememberSelection(selection))
}

export function loadOptions(sessionId: string): void {
  const before = useMoly.getState().options[sessionId]
  run(
    window.moly
      .getOptions(sessionId)
      .then((loaded) =>
        useMoly.setState((store) =>
          sessionPresent(sessionId) && store.options[sessionId] === before
            ? { options: { ...store.options, [sessionId]: loaded } }
            : store
        )
      ),
    sessionId
  )
}

// A reloaded window missed the identity events of sessions that were already running.
function loadIdentity(sessionId: string): void {
  run(
    window.moly.getSessionIdentity(sessionId).then((identity) => {
      if (!identity || !sessionPresent(sessionId)) return
      useMoly.setState((store) => ({ identities: { ...store.identities, [sessionId]: identity } }))
    }),
    sessionId
  )
}

export function noteWarning(sessionId: string, warning: 'another-agent-active' | undefined): void {
  useMoly.setState((store) => {
    const others = store.warned.filter((id) => id !== sessionId)
    const active = warning && store.state && otherRunningBeside(store.state, sessionId)
    return { warned: active ? [...others, sessionId] : others }
  })
}

export function openNewTask(
  projectId: string | null,
  options?: Omit<NewTaskRequest, 'projectId'>
): void {
  useMoly.setState({ newTask: { projectId, ...options } })
}

export function closeNewTask(): void {
  useMoly.setState({ newTask: null })
}

// Creating a task can outlast the dialog that asked for it. The created session opens either way;
// a failure with the dialog closed shows in the banner, and one with the dialog open is thrown
// back to it.
export async function submitNewTask(
  input: NewTaskInput | AdoptTaskInput | TicketTaskInput
): Promise<void> {
  await submitDialog(
    () =>
      'ticket' in input
        ? window.moly.createTaskFromTicket(input)
        : 'source' in input
          ? window.moly.adoptTask(input)
          : window.moly.createTask(input),
    ({ session }) => selectCreated(session.id)
  )
}

async function submitDialog<T>(make: () => Promise<T>, show: (made: T) => void): Promise<void> {
  const dialog = useMoly.getState().newTask
  const stillOpen = (): boolean => useMoly.getState().newTask === dialog
  try {
    const made = await make()
    if (stillOpen()) closeNewTask()
    show(made)
  } catch (failure) {
    if (stillOpen()) throw failure
    useMoly.setState({ appError: errorMessage(failure) })
  }
}

export async function submitComparison(input: ComparisonInput): Promise<void> {
  await submitDialog(() => window.moly.startComparison(input), openComparison)
}

export function dismissError(): void {
  useMoly.setState({ appError: null })
}

export function startAccountLogin(kind: AccountKind, opts: AccountLoginOptions): void {
  const { accountLogin, accountLoginKind, accountLoginAccountId } = useMoly.getState()
  const starting: AccountLogin = { status: 'starting' }
  useMoly.setState({
    accountLogin: starting,
    accountLoginKind: kind,
    accountLoginAccountId: opts.accountId ?? null
  })
  window.moly.startAccountLogin(kind, opts).catch((failure: unknown) => {
    const message = errorMessage(failure)
    useMoly.setState((store) => {
      if (store.accountLogin !== starting) return { appError: message }
      if (
        !accountLoginBusy(accountLogin) &&
        installFixesSignIn(kind, message, store.cliCheck, currentPlatform())
      )
        return { accountLogin: { status: 'cli-missing', agent: kind, message, retry: opts } }
      // A rejected start changed nothing in main, so the login this click replaced stays.
      return { appError: message, accountLogin, accountLoginKind, accountLoginAccountId }
    })
  })
}

export function dismissAccountLogin(): void {
  useMoly.setState({ accountLogin: null })
}

export function dismissActionError(sessionId: string): void {
  useMoly.setState((store) => {
    const actionErrors = { ...store.actionErrors }
    delete actionErrors[sessionId]
    return { actionErrors }
  })
}

export function changeChatTextSize(action: ChatTextAction): void {
  const { state } = useMoly.getState()
  if (!state) return
  const size = nextChatTextSize(state.settings.chatTextSize, action)
  useMoly.setState({
    state: { ...state, settings: { ...state.settings, chatTextSize: size } },
    chatTextNotice: { size }
  })
  window.moly.updateSettings({ chatTextSize: size }).catch((error: unknown) => {
    useMoly.setState((store) => ({
      state:
        store.state?.settings.chatTextSize === size
          ? {
              ...store.state,
              settings: { ...store.state.settings, chatTextSize: state.settings.chatTextSize }
            }
          : store.state,
      appError: errorMessage(error)
    }))
  })
}

// Settings and Agent config bring their own sidebar, so the rail never stands in for it there.
export const railShown = (state: AppState, view: SettingsView | null): boolean =>
  state.settings.sidebarCollapsed && view === null

export const SKILLS_PAGES = [
  'overview',
  'tidy',
  'flows',
  'library',
  'updates',
  'activity',
  'backup',
  'agents',
  'config'
] as const
export type NamedSkillsPage = (typeof SKILLS_PAGES)[number]
export type SkillsPage = NamedSkillsPage | `preset:${string}` | ScopeKey

export const isNamedSkillsPage = (page: string): page is NamedSkillsPage =>
  (SKILLS_PAGES as readonly string[]).includes(page)

export const NEW_SKILLS_SECTION = 'new-skills'

export function openSkillsPage(page: SkillsPage, section: string | null = null): void {
  useMoly.setState({ skillsPage: page, skillsSection: section })
}

export function toggleSidebar(): void {
  if (useMoly.getState().settingsView) return
  const collapsed = useMoly.getState().state?.settings.sidebarCollapsed ?? false
  run(window.moly.updateSettings({ sidebarCollapsed: !collapsed }))
}

export function showActionError(sessionId: string, message: string): void {
  if (sessionPresent(sessionId))
    useMoly.setState((store) => ({ actionErrors: { ...store.actionErrors, [sessionId]: message } }))
}

export function run(action: Promise<unknown>, sessionId?: string): void {
  action.catch((error: unknown) => {
    if (sessionId) showActionError(sessionId, errorMessage(error))
    else useMoly.setState({ appError: errorMessage(error) })
  })
}

// A session's action error stays until dismissed or until the user starts a turn there; turns
// the queue or the agent start do not clear it.
export function runUserTurn(action: Promise<unknown>, sessionId: string): void {
  dismissActionError(sessionId)
  run(action, sessionId)
}

function markSelectedSeen(): void {
  const { state, selectedSessionId, windowActive } = useMoly.getState()
  const selected = state?.sessions.find(({ id }) => id === selectedSessionId)
  if (selected?.unread && windowActive) {
    run(window.moly.markSeen(selected.id), selected.id)
  }
}

export function showBoardPage(page: BoardPageId): void {
  useMoly.setState((store) => ({ boardView: openBoardPage(store.boardView, page) }))
}

// Picks hidden by a new filter would be sent unseen, so a filter change drops them all.
export function filterBoard(spaceId: string | null): void {
  useMoly.setState((store) => ({
    boardView: filterBoardBy(store.boardView, spaceId),
    boardPicks: []
  }))
}

export function togglePick(sessionId: string): void {
  useMoly.setState(({ boardPicks }) => ({
    boardPicks: boardPicks.includes(sessionId)
      ? boardPicks.filter((id) => id !== sessionId)
      : [...boardPicks, sessionId]
  }))
}

export function clearPicks(): void {
  useMoly.setState({ boardPicks: [] })
}

export function keepPicks(sessionIds: string[]): void {
  useMoly.setState({ boardPicks: sessionIds })
}

export const isBoardSelected = ({
  selectedSessionId,
  settingsView,
  emptySpaceId,
  comparisonId
}: Pick<
  MolyStore,
  'selectedSessionId' | 'settingsView' | 'emptySpaceId' | 'comparisonId'
>): boolean =>
  selectedSessionId === null &&
  settingsView === null &&
  emptySpaceId === null &&
  comparisonId === null

function currentLocation(store: MolyStore): SettingsLocation {
  const { settingsView, settingsSpaceId, settingsProjectId, settingsFocus } = store
  return { settingsView, settingsSpaceId, settingsProjectId, settingsFocus }
}

function sameLocation(
  state: AppState | null,
  left: SettingsLocation,
  right: SettingsLocation
): boolean {
  if (left.settingsView !== right.settingsView) return false
  if (state && left.settingsView === 'general') {
    const a = settingsScope(state, left.settingsSpaceId, left.settingsProjectId)
    const b = settingsScope(state, right.settingsSpaceId, right.settingsProjectId)
    if (a.kind === 'project' && b.kind === 'project') return a.project.id === b.project.id
    if (a.kind === 'space' && b.kind === 'space') return a.space.id === b.space.id
    return a.kind === 'general' && b.kind === 'general'
  }
  return (
    left.settingsSpaceId === right.settingsSpaceId &&
    left.settingsProjectId === right.settingsProjectId
  )
}

export function toggleBackground(): void {
  useMoly.setState((store) => ({ backgroundOpen: !store.backgroundOpen }))
}

export function setChatFind(chatFind: ChatFindState | null): void {
  useMoly.setState({ chatFind })
}

// Find opens in one chat at a time; the blocks it opened in another chat fold again.
export function openChatFind(sessionId: string): void {
  const { chatFind } = useMoly.getState()
  if (chatFind?.sessionId === sessionId) return
  if (chatFind) closeChatFind(chatFind)
  setChatFind({ sessionId, query: '', index: 0, opened: [] })
}

export function closeChatFind({ sessionId, opened }: ChatFindState): void {
  for (const id of opened)
    if (useMoly.getState().openFolds[sessionId]?.includes(id)) toggleFold(sessionId, id)
  setChatFind(null)
}

export function openPalette(): void {
  useMoly.setState({ paletteOpen: true })
}

export function openSettings(
  view: SettingsView = 'general',
  spaceId: string | null = null,
  projectId: string | null = null,
  focus: SettingsFocus = null,
  history: 'reset' | 'push' = 'reset'
): void {
  const store = useMoly.getState()
  const current = currentLocation(store)
  const next = {
    settingsView: view,
    settingsSpaceId: spaceId,
    settingsProjectId: projectId,
    settingsFocus: focus
  }
  useMoly.setState({
    ...next,
    selectedSessionId: null,
    sessionBeforeSettings: sessionUnderSettings(store),
    settingsHistory:
      history === 'reset' || !current.settingsView
        ? []
        : sameLocation(store.state, current, next)
          ? store.settingsHistory
          : [...store.settingsHistory, current]
  })
}

export function backSettings(): void {
  useMoly.setState((store) => {
    const current = currentLocation(store)
    const history = [...store.settingsHistory]
    while (history.length > 0) {
      const previous = history.pop()
      if (previous && !sameLocation(store.state, current, previous)) {
        return { ...previous, settingsHistory: history }
      }
    }
    return { settingsHistory: history }
  })
}

export function closeSettings(): void {
  const { state, sessionBeforeSettings, comparisonId } = useMoly.getState()
  if (comparisonId) {
    openComparison(comparisonId)
    return
  }
  const stillExists =
    sessionBeforeSettings && state?.sessions.some(({ id }) => id === sessionBeforeSettings)
  select(stillExists ? sessionBeforeSettings : null)
}

function foldsOnTyping(
  previousDraft: string,
  text: string,
  hasQuestion: boolean,
  collapsed: boolean | undefined
): boolean {
  return text !== '' && hasQuestion && (previousDraft === '' || collapsed === undefined)
}

function setDraft(sessionId: string, text: string): void {
  if (!sessionPresent(sessionId)) return
  useMoly.setState((store) => withDraft(store, sessionId, text) ?? store)
}

function withDraft(store: MolyStore, sessionId: string, text: string): Partial<MolyStore> | null {
  if ((store.drafts[sessionId] ?? '') === text) return null
  const drafts = { ...store.drafts }
  if (text) drafts[sessionId] = text
  else delete drafts[sessionId]
  const fold = foldsOnTyping(
    store.drafts[sessionId] ?? '',
    text,
    store.quickReplies[sessionId] !== undefined,
    store.quickRepliesCollapsed[sessionId]
  )
  return {
    drafts,
    ...(fold && {
      quickRepliesCollapsed: { ...store.quickRepliesCollapsed, [sessionId]: true }
    }),
    ...(!text && {
      hiddenRemovals: pickSessions(store.hiddenRemovals, (id) => id !== sessionId)
    })
  }
}

/** Puts pasted or dropped text into the draft over `selection` when hidden characters had to come
 *  out of it, and returns the caret after it; null leaves a clean text to the input itself. */
export function pasteDraftText(
  sessionId: string,
  pasted: string,
  selection: TextRange
): number | null {
  if (!sessionPresent(sessionId)) return null
  const { value, caret, removed } = pasteClean(
    useMoly.getState().drafts[sessionId] ?? '',
    selection,
    pasted
  )
  if (removed === null) return null
  useMoly.setState((store) => ({
    ...(withDraft(store, sessionId, value) ?? {}),
    hiddenRemovals: {
      ...store.hiddenRemovals,
      [sessionId]: mergeRemovals(store.hiddenRemovals[sessionId] ?? null, removed) ?? removed
    }
  }))
  return caret
}

export function dismissHiddenRemovals(sessionId: string): void {
  useMoly.setState((store) => ({
    hiddenRemovals: pickSessions(store.hiddenRemovals, (id) => id !== sessionId)
  }))
}

export function toggleFold(sessionId: string, foldId: string): void {
  useMoly.setState((store) => {
    const open = store.openFolds[sessionId] ?? []
    const next = open.includes(foldId) ? open.filter((id) => id !== foldId) : [...open, foldId]
    return { openFolds: { ...store.openFolds, [sessionId]: next } }
  })
}

export function setQuickRepliesCollapsed(sessionId: string, collapsed: boolean): void {
  useMoly.setState((store) => ({
    quickRepliesCollapsed: { ...store.quickRepliesCollapsed, [sessionId]: collapsed }
  }))
}

// Putting a failed answer back into the draft must not fold a card the operator had open.
function restoreFold(sessionId: string, collapsed: boolean | undefined): void {
  useMoly.setState((store) => {
    if (!store.quickReplies[sessionId] || store.quickRepliesCollapsed[sessionId] === collapsed)
      return store
    const quickRepliesCollapsed = { ...store.quickRepliesCollapsed }
    if (collapsed === undefined) delete quickRepliesCollapsed[sessionId]
    else quickRepliesCollapsed[sessionId] = collapsed
    return { quickRepliesCollapsed }
  })
}

function removeQuickReplies(sessionId: string): void {
  useMoly.setState((store) => {
    const quickReplies = { ...store.quickReplies }
    const quickRepliesCollapsed = { ...store.quickRepliesCollapsed }
    delete quickReplies[sessionId]
    delete quickRepliesCollapsed[sessionId]
    return { quickReplies, quickRepliesCollapsed }
  })
}

export function dismissQuickReplies(sessionId: string): void {
  const value = useMoly.getState().quickReplies[sessionId]
  if (!value) return
  removeQuickReplies(sessionId)
  run(window.moly.dismissQuickReplies(sessionId, value.id), sessionId)
}

export async function submitQuickReply(
  sessionId: string,
  id: string,
  choice: number[]
): Promise<void> {
  const { quickReplies, quickRepliesCollapsed } = useMoly.getState()
  const replies = quickReplies[sessionId]?.replies ?? []
  try {
    const { warning } = await window.moly.sendQuickReply(sessionId, id, choice)
    removeQuickReplies(sessionId)
    noteWarning(sessionId, warning)
  } catch (error) {
    setDraft(sessionId, choice.map((index) => replies[index]?.text ?? '').join(', '))
    restoreFold(sessionId, quickRepliesCollapsed[sessionId])
    throw error
  }
}

export interface DraftComposer {
  getState(): { text: string }
  setText(text: string): void
  subscribe(listener: () => void): () => void
}

// Keeps a composer and its session's draft equal in both directions, so the draft outlives the
// composer and a text put back into the draft (a failed send) shows up in the composer.
export function bindDraft(sessionId: string, composer: DraftComposer): () => void {
  const pull = (): void => {
    const draft = useMoly.getState().drafts[sessionId] ?? ''
    if (composer.getState().text !== draft) composer.setText(draft)
  }
  pull()
  const stopStore = useMoly.subscribe((store, previous) => {
    if (store.drafts[sessionId] !== previous.drafts[sessionId]) pull()
  })
  const stopComposer = composer.subscribe(() => setDraft(sessionId, composer.getState().text))
  return () => {
    stopStore()
    stopComposer()
  }
}

// Typing while a request is open denies it, and the text goes to the agent as its reason. A prompt
// that does not get there returns to the session's draft; a deny reason or answer images that could
// not be steered stay queued, so they only warn. Answer images that could not be queued return to
// the draft without the answer, which has already gone.
export async function submitPrompt(
  sessionId: string,
  text: string,
  request: PermissionRequest | null
): Promise<void> {
  const folded = useMoly.getState().quickRepliesCollapsed[sessionId]
  let taken: DraftImage[] = []
  let answered = false
  try {
    const drafts = useMoly.getState().imageDrafts[sessionId] ?? []
    const problem = draftImagesProblem(drafts)
    if (problem) throw new Error(t(problem))
    taken = drafts
    setImageDrafts(sessionId, [])
    const images = taken.flatMap(({ image }) => (image ? [image] : []))
    const { warning, steerError, imagesError }: PromptReceipt = request
      ? await window.moly.denyWithReason(sessionId, request.requestId, text, images)
      : await window.moly.sendPrompt(sessionId, text, images)
    dismissClipboardOffer()
    if (useMoly.getState().quickReplies[sessionId]?.kind === 'generated')
      dismissQuickReplies(sessionId)
    noteWarning(sessionId, warning)
    if (steerError) showActionError(sessionId, steerError)
    answered = imagesError !== undefined
    if (imagesError) throw new Error(imagesError)
  } catch (failure) {
    const added = useMoly.getState().imageDrafts[sessionId] ?? []
    if (text && !answered) {
      const draft = useMoly.getState().drafts[sessionId]
      setDraft(
        sessionId,
        draft ? `${text}\n${shiftChips(draft, taken.length, added.length)}` : text
      )
      restoreFold(sessionId, folded)
    }
    if (taken.length && sessionPresent(sessionId)) {
      const restored = [...taken, ...added]
      setImageDrafts(sessionId, restored)
      const problem = draftImagesProblem(restored)
      if (problem === 'images.tooMany' || problem === 'images.messageTooLarge')
        throw new Error(t(problem), { cause: failure })
    }
    throw failure
  }
}

function setImageDrafts(sessionId: string, images: DraftImage[]): void {
  if (!sessionPresent(sessionId)) return
  useMoly.setState((store) => {
    const imageDrafts = { ...store.imageDrafts }
    if (images.length) imageDrafts[sessionId] = images
    else delete imageDrafts[sessionId]
    return { imageDrafts }
  })
}

export function removeDraftImage(sessionId: string, id: string): void {
  const images = useMoly.getState().imageDrafts[sessionId] ?? []
  const index = images.findIndex((image) => image.id === id)
  if (index < 0) return
  const text = withoutChips(useMoly.getState().drafts[sessionId] ?? '', index + 1)
  const kept = pruneChips(text, images)
  setImageDrafts(sessionId, kept.items)
  setDraft(sessionId, kept.text)
}

// An image whose chip is gone from the draft goes with it, and the rest are renumbered.
// Returns the text the draft ends up with.
function pruneDraftImages(sessionId: string, text: string): string {
  const images = useMoly.getState().imageDrafts[sessionId] ?? []
  const kept = pruneChips(text, images)
  if (kept.items.length === images.length) return text
  setImageDrafts(sessionId, kept.items)
  setDraft(sessionId, kept.text)
  return kept.text
}

// Puts a text that did not get sent into an empty composer, where it is not lost.
export function keepUnsent(sessionId: string, text: string): void {
  const { drafts, imageDrafts } = useMoly.getState()
  if (!drafts[sessionId] && !imageDrafts[sessionId]?.length) setDraft(sessionId, text)
}

export function editDraft(sessionId: string, text: string): void {
  setDraft(sessionId, text)
  pruneDraftImages(sessionId, text)
}

// Only text the draft already holds is judged: a composer still filling in has not caught up yet.
export function pruneDraft(sessionId: string, text: string): string {
  return (useMoly.getState().drafts[sessionId] ?? '') === text
    ? pruneDraftImages(sessionId, text)
    : text
}

export const IMAGE_CONVERSIONS = 2
const conversions: { sessionId: string; id: string; file: File }[] = []
let converting = 0

function convertImages(): void {
  while (converting < IMAGE_CONVERSIONS) {
    const next = conversions.shift()
    if (!next) return
    const { sessionId, id, file } = next
    const exists = (): boolean =>
      sessionPresent(sessionId) &&
      Boolean(useMoly.getState().imageDrafts[sessionId]?.some((draft) => draft.id === id))
    if (!exists()) continue
    converting++
    void readPromptImage(file)
      .then(
        (image) => {
          if (!exists()) return
          const drafts = useMoly.getState().imageDrafts[sessionId]
          if (
            messageImagesFit([...readyImageBytes(drafts), base64Bytes(image.data)]).reason ===
            'bytes'
          ) {
            removeDraftImage(sessionId, id)
            showActionError(sessionId, t('images.messageTooLarge'))
          } else
            setImageDrafts(
              sessionId,
              drafts.map((draft) => (draft.id === id ? { ...draft, image } : draft))
            )
        },
        (error: unknown) => {
          if (!exists()) return
          removeDraftImage(sessionId, id)
          showActionError(sessionId, errorMessage(error))
        }
      )
      .finally(() => {
        converting--
        convertImages()
      })
  }
}

export function pasteClipboardFile(
  sessionId: string,
  selection: () => TextRange,
  onInserted: (caret: number) => void
): void {
  run(
    window.moly.readClipboardFile().then((file) => {
      if (!file) return
      const caret = attachImages(
        sessionId,
        [new File([new Uint8Array(file.bytes)], file.name)],
        selection()
      )
      if (caret !== null) onInserted(caret)
    }),
    sessionId
  )
}

// Focus events and timer ticks share one in-flight read.
let checkingClipboard = false
let clipboardFailed = false

function checkClipboard(): void {
  if (checkingClipboard || !clipboardCheckAllowed()) return
  checkingClipboard = true
  void offerClipboardImage()
    .then(() => {
      clipboardFailed = false
    })
    .catch((error: unknown) => {
      if (!clipboardFailed) useMoly.setState({ appError: errorMessage(error) })
      clipboardFailed = true
    })
    .finally(() => {
      checkingClipboard = false
    })
}

function chatOpen(): boolean {
  const { selectedSessionId, settingsView } = useMoly.getState()
  return Boolean(selectedSessionId && !settingsView)
}

function clipboardCheckAllowed(): boolean {
  const { windowActive, state } = useMoly.getState()
  return shouldCheckClipboard({
    focused: windowActive,
    chatOpen: chatOpen(),
    enabled: state?.settings.offerClipboardScreenshots ?? false
  })
}

let clipboardTimer: ReturnType<typeof setInterval> | undefined
const stopClipboardSubscription = useMoly.subscribe(() => {
  if (clipboardCheckAllowed()) {
    clipboardTimer ??= setInterval(checkClipboard, 1000)
  } else if (clipboardTimer !== undefined) {
    clearInterval(clipboardTimer)
    clipboardTimer = undefined
  }
})

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    stopClipboardSubscription()
    clearInterval(clipboardTimer)
  })
}

async function offerClipboardImage(): Promise<void> {
  const peek = await window.moly.peekClipboardImage()
  if (!clipboardCheckAllowed()) return
  const offer = unseenClipboardImage(peek)
  if (!offer) return
  // Null when the clipboard changed since the peek; the image it held is simply not offered.
  const bytes = await window.moly.readClipboardImage(offer.key)
  if (!bytes || !clipboardCheckAllowed() || !unseenClipboardImage(offer)) return
  useMoly.setState({ clipboardOffer: { ...offer, bytes } })
  run(rememberHandledClipboardImage(offer.key))
}

function unseenClipboardImage(peek: ClipboardImage | null): ClipboardImage | null {
  const { state, clipboardOffer } = useMoly.getState()
  const handled = [...(state?.offeredClipboardImages ?? [])]
  if (clipboardOffer) handled.push(clipboardOffer.key)
  return offerFor({ peek, chatOpen: chatOpen(), handled })
}

export async function handleClipboardImagePaste(): Promise<void> {
  if (!useMoly.getState().state?.settings.offerClipboardScreenshots) return
  const peek = await window.moly.peekClipboardImage()
  if (!peek) return
  if (useMoly.getState().clipboardOffer?.key === peek.key) dismissClipboardOffer()
  await rememberHandledClipboardImage(peek.key)
}

async function rememberHandledClipboardImage(key: string): Promise<void> {
  useMoly.setState((store) => ({
    state: store.state && {
      ...store.state,
      offeredClipboardImages: rememberClipboardImage(store.state.offeredClipboardImages, key)
    }
  }))
  await window.moly.rememberClipboardImage(key)
}

export function dismissClipboardOffer(): void {
  useMoly.setState({ clipboardOffer: null })
}

export function attachClipboardOffer(sessionId: string, selection: TextRange): number | null {
  const offer = useMoly.getState().clipboardOffer
  if (!offer) return null
  dismissClipboardOffer()
  return attachImages(sessionId, [new File([new Uint8Array(offer.bytes)], 'image.png')], selection)
}

// Puts a chip for each new image into the draft at the selection; returns where the caret goes.
function insertDraftImages(sessionId: string, added: DraftImage[], selection: TextRange): number {
  const drafts = useMoly.getState().imageDrafts[sessionId] ?? []
  const inserted = insertChips(
    useMoly.getState().drafts[sessionId] ?? '',
    selection,
    drafts.length + 1,
    added.length
  )
  setImageDrafts(sessionId, [...drafts, ...added])
  setDraft(sessionId, inserted.text)
  return inserted.caret
}

export function attachImages(
  sessionId: string,
  files: readonly File[],
  selection: TextRange
): number | null {
  if (!sessionPresent(sessionId)) return null
  const drafts = useMoly.getState().imageDrafts[sessionId] ?? []
  const room = Math.max(0, MAX_IMAGES - drafts.length)
  if (files.length > room) showActionError(sessionId, t('images.tooMany'))
  const accepted = files
    .slice(0, room)
    .map((file) => ({ sessionId, file, id: crypto.randomUUID() }))
  if (accepted.length === 0) return null
  const caret = insertDraftImages(
    sessionId,
    accepted.map(({ id, file }) => ({ id, name: file.name, image: null })),
    selection
  )
  conversions.push(...accepted)
  convertImages()
  return caret
}

// What the last copy or cut of chips took with it, so pasting the text brings the images back.
let heldChips: { text: string; images: { number: number; image: DraftImage }[] } | null = null

export function holdChips(sessionId: string, selected: string): void {
  const drafts = useMoly.getState().imageDrafts[sessionId] ?? []
  const images = placingChips(selected, drafts.length).map(({ number }) => ({
    number,
    image: drafts[number - 1]
  }))
  const ready = images.every(({ image }) => image.image)
  heldChips = images.length > 0 && ready ? { text: selected, images } : null
}

export function pasteHeldChips(
  sessionId: string,
  pasted: string,
  selection: TextRange
): number | null {
  if (!heldChips || heldChips.text !== pasted || !sessionPresent(sessionId)) return null
  const { text, images } = heldChips
  const drafts = useMoly.getState().imageDrafts[sessionId] ?? []
  if (drafts.length + images.length > MAX_IMAGES) {
    showActionError(sessionId, t('images.tooMany'))
    return null
  }
  const numbers = new Map(images.map(({ number }, index) => [number, drafts.length + index + 1]))
  const added = images.map(({ image }) => ({ ...image, id: crypto.randomUUID() }))
  const chips = remapChips(text, MAX_IMAGES, numbers)
  const current = useMoly.getState().drafts[sessionId] ?? ''
  setImageDrafts(sessionId, [...drafts, ...added])
  setDraft(sessionId, current.slice(0, selection.start) + chips + current.slice(selection.end))
  return selection.start + chips.length
}

function otherRunningBeside(state: AppState, sessionId: string): boolean {
  const taskId = state.sessions.find(({ id }) => id === sessionId)?.taskId
  return taskId !== undefined && otherRunningSessions(state.sessions, taskId, sessionId).length > 0
}

// A space without live sessions shows its empty screen, where New worktree is the next step.
export function revealProject(project: Project): void {
  selectSpace(project.spaceId)
  useMoly.setState({ newProject: null, revealProjectId: project.id })
  if (useMoly.getState().state?.settings.sidebarCollapsed)
    run(window.moly.updateSettings({ sidebarCollapsed: false }))
}

export function openNewProject(): void {
  useMoly.setState({ newProject: {} })
}

export async function pickProject(): Promise<void> {
  const picked = await window.moly.pickRepo()
  if (!picked) return
  const state = useMoly.getState().state
  if (!state) return
  if (!picked.isRepository || state.spaces.length > 1) useMoly.setState({ newProject: picked })
  else if (state.spaces[0]) {
    const project = await window.moly.addProject({
      repoPath: picked.repoPath,
      spaceId: state.spaces[0].id
    })
    revealProject(project)
  }
}

export function clearSwitchOffer(sessionId: string): void {
  useMoly.setState((store) => {
    const switchOffers = { ...store.switchOffers }
    delete switchOffers[sessionId]
    return { switchOffers }
  })
}

export interface PinImage {
  id: string
  name: string
  image: PromptImage
}

export interface PinDraft {
  note: string
  images: PinImage[]
}

const EMPTY_PIN_DRAFT: PinDraft = { note: '', images: [] }

function updatePinDraft(
  sessionId: string,
  pinId: string,
  change: (draft: PinDraft) => PinDraft
): void {
  useMoly.setState((store) => {
    if (store.sendingPins[sessionId]) return {}
    if (!store.frontendPins[sessionId]?.pins.some(({ id }) => id === pinId)) return {}
    const drafts = store.pinDrafts[sessionId] ?? {}
    return {
      pinDrafts: {
        ...store.pinDrafts,
        [sessionId]: { ...drafts, [pinId]: change(drafts[pinId] ?? EMPTY_PIN_DRAFT) }
      }
    }
  })
}

export function setPinNote(sessionId: string, pinId: string, note: string): void {
  updatePinDraft(sessionId, pinId, (draft) => ({ ...draft, note }))
}

export async function attachPinImages(
  sessionId: string,
  pinId: string,
  files: readonly File[]
): Promise<void> {
  const images = await Promise.all(
    files.map(async (file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      image: await readPromptImage(file)
    }))
  )
  if (useMoly.getState().sendingPins[sessionId]) throw new Error(t('frontend.editWhileSending'))
  const held = useMoly.getState().pinDrafts[sessionId]?.[pinId]?.images ?? []
  const all = [...held, ...images]
  const { fit, reason } = messageImagesFit(all.map(({ image }) => base64Bytes(image.data)))
  updatePinDraft(sessionId, pinId, (draft) => ({ ...draft, images: all.slice(0, fit) }))
  if (reason) throw new Error(t(reason === 'count' ? 'images.tooMany' : 'images.messageTooLarge'))
}

export function removePinImage(sessionId: string, pinId: string, imageId: string): void {
  updatePinDraft(sessionId, pinId, (draft) => ({
    ...draft,
    images: draft.images.filter(({ id }) => id !== imageId)
  }))
}

// Main clears the pins it sent, and their drafts go with them, so drafts are frozen until it answers.
export function sendPins(sessionId: string): Promise<PromptReceipt> {
  const { frontendPins, pinDrafts } = useMoly.getState()
  const input: BatchInput = {
    pins: (frontendPins[sessionId]?.pins ?? []).map(({ id }) => {
      const { note, images } = pinDrafts[sessionId]?.[id] ?? EMPTY_PIN_DRAFT
      return { pinId: id, note, images: images.map(({ image }) => image) }
    })
  }
  useMoly.setState((store) => ({ sendingPins: { ...store.sendingPins, [sessionId]: true } }))
  return window.moly
    .sendFrontendBatch(sessionId, input)
    .then((receipt) => {
      const error = receipt.steerError ?? receipt.imagesError
      if (error) showActionError(sessionId, error)
      return receipt
    })
    .finally(() =>
      useMoly.setState((store) => ({
        sendingPins: pickSessions(store.sendingPins, (id) => id !== sessionId)
      }))
    )
}

function loadCliCheck(): void {
  run(
    window.moly.getCliCheck().then(
      (check) => apply({ type: 'cli-check', check }),
      (failure: unknown) => useMoly.setState({ cliCheckError: errorMessage(failure) })
    )
  )
}

// A push that lands before the first read is newer, so the read never replaces it.
function loadCliUpdates(): void {
  run(
    window.moly.getCliUpdates().then((status) => {
      if (!useMoly.getState().cliUpdateStatus) apply({ type: 'cli-updates', status })
    })
  )
}

export function setPreviousSessionsExpanded(taskId: string, expanded: boolean): void {
  const state = useMoly.getState().state
  if (!state) return
  const ids = state.settings.expandedPreviousSessions.filter((id) => id !== taskId)
  if (expanded) ids.push(taskId)
  run(window.moly.updateSettings({ expandedPreviousSessions: ids }))
}

export async function loadOrchestrators(): Promise<void> {
  const loaded = await window.moly.listOrchestrators()
  useMoly.setState((store) => ({
    orchestratorsLoaded: true,
    orchestrators: {
      ...Object.fromEntries(loaded.map((orchestrator) => [orchestrator.projectId, orchestrator])),
      ...store.orchestrators
    }
  }))
}

export const OPEN_PANEL: OrchestratorPanelState = {
  open: true,
  view: 'work',
  openTaskId: null,
  shown: null
}

const orchestratorRequests = new Map<string, ReturnType<typeof window.moly.openOrchestrator>>()

// Asks for one project share a request while Main has not answered, so the last of them still hears
// that the conversation is new.
function requestOrchestrator(projectId: string): ReturnType<typeof window.moly.openOrchestrator> {
  let request = orchestratorRequests.get(projectId)
  if (!request) {
    request = window.moly
      .openOrchestrator(projectId)
      .finally(() => orchestratorRequests.delete(projectId))
    orchestratorRequests.set(projectId, request)
  }
  return request
}

// The orchestrator's conversation opens like a session; the first time, Moly Lab creates it. Asking
// counts as a selection, and a later one wins: the late answer neither takes the view back nor
// reports that it opened.
export async function openOrchestrator(projectId: string): Promise<boolean> {
  const asked = ++selectionCount
  useMoly.setState({ openingOrchestrator: projectId })
  try {
    const { sessionId, created } = await requestOrchestrator(projectId)
    if (selectionCount !== asked) return false
    if (created) selectCreated(sessionId)
    else select(sessionId)
    return true
  } finally {
    if (selectionCount === asked) useMoly.setState({ openingOrchestrator: null })
  }
}

// From anywhere: the project's orchestrator opens with the task shown in its work panel.
export async function openOrchestratorTask(projectId: string, taskId: string): Promise<void> {
  if (await openOrchestrator(projectId)) showOrchestratorTask(projectId, taskId)
}

export async function openOrchestratorTasksPanel(projectId: string): Promise<void> {
  if (await openOrchestrator(projectId)) showOrchestratorView(projectId, 'work')
}

export function toggleOrchestratorPanel(projectId: string): void {
  useMoly.setState(({ orchestratorPanels }) => {
    const panel = orchestratorPanels[projectId] ?? OPEN_PANEL
    return {
      orchestratorPanels: { ...orchestratorPanels, [projectId]: { ...panel, open: !panel.open } }
    }
  })
}

// Opens the work panel on the task, open in place, and marks it for a moment; a new shown object
// marks it again.
export function showOrchestratorTask(projectId: string, taskId: string): void {
  useMoly.setState(({ orchestratorPanels }) => ({
    orchestratorPanels: {
      ...orchestratorPanels,
      [projectId]: { open: true, view: 'work', openTaskId: taskId, shown: { taskId } }
    }
  }))
}

export function toggleOrchestratorTask(projectId: string, taskId: string): void {
  useMoly.setState(({ orchestratorPanels }) => {
    const panel = orchestratorPanels[projectId] ?? OPEN_PANEL
    const openTaskId = panel.openTaskId === taskId ? null : taskId
    return { orchestratorPanels: { ...orchestratorPanels, [projectId]: { ...panel, openTaskId } } }
  })
}

export function showOrchestratorView(projectId: string, view: OrchestratorPanelView): void {
  useMoly.setState(({ orchestratorPanels }) => ({
    orchestratorPanels: {
      ...orchestratorPanels,
      [projectId]: { ...(orchestratorPanels[projectId] ?? OPEN_PANEL), open: true, view }
    }
  }))
}

export function setOrchestrator(orchestrator: OrchestratorState): void {
  useMoly.setState((store) => ({
    orchestrators: { ...store.orchestrators, [orchestrator.projectId]: orchestrator }
  }))
}
