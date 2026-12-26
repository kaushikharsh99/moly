import { DEFAULT_SIDEBAR_WIDTH, validSidebarWidth } from '../shared/sidebar-width'
import { dropRetiredIntegration, dropRetiredRoles } from './retired-integration'
import { sessionDeletionDate } from '../shared/sessions'
import { migrateAccountNames } from './accounts/names'
import { migrateWindowStart } from './accounts/window-start-migration'
import { migrateSpaceMergePolicy } from './merge-policy-migration'
import { migrateSpaceSkillFlow } from './skill-flow-migration'
import { CHAT_TEXT_DEFAULT, validChatTextSize } from '../shared/chat-text-size'
import { defaultShortcuts, normalizeShortcuts } from '../shared/shortcuts'
import { platform } from './platform'
import { randomUUID } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { SessionTokens, Settings } from '../shared/types'
import type { AgentTurn } from '../shared/checkpoint'
import { DEVICE_IDS } from '../shared/preview-device'
import { isAllowedPreviewUrl, savedPreviewUrl } from './preview/urls'
import { previewSessionIds } from '../shared/session-preview'
import { DEFAULT_SPACE_ICON, validSpaceColor, validSpaceIcon } from '../shared/space-look'
import { ownedMcpSecretRef } from './identity'
import { defaultSessionName } from './session-names'
import { MCP_HEADER_NAME, validHttpUrl } from './space-settings'
import { GOAL_COUNTERS, GOAL_STATUSES } from '../shared/goal'
import { rememberOpenedSession, validSelection } from '../shared/selection'
import { isPositiveInteger } from '../shared/numbers'
import { isMacLimit } from '../shared/task-limit'
import { STAR_SCENES } from '../shared/star-scenes'
import { dropBrokenComparisons } from '../shared/comparison'
import {
  ACCOUNT_LIMITS,
  DEFAULT_COMPARE_SETTINGS,
  validDefaultAgents
} from '../shared/comparison-limit'
import { validComparisons } from './compare/saved'
import {
  AGENT_KINDS,
  SKILL_AGENT_ACCESS,
  COMPACT_MODES,
  FAILED_TURN_ACTIONS,
  MIN_PREVIEW_WIDTH,
  PROMPT_IMAGE_TYPES,
  MERGE_POLICIES,
  LOCAL_MERGE_POLICIES,
  LOCAL_MERGE_REFUSALS,
  CONFIG_MODES,
  LIMIT_WINDOWS,
  TURN_ORIGINS,
  BUILT_IN_SPACE_SLUG,
  CONTINUE_REASONS,
  APPEARANCES,
  KEEP_AWAKE_MODES,
  LID_CLOSED_CHOICES,
  NOTIFICATION_KINDS,
  PERMISSION_POLICIES,
  SCHEDULE_OUTCOMES,
  TICKET_PROVIDERS,
  EMPTY_IDENTITY,
  SWEPT_AREAS,
  WORK_FIXES,
  WORK_STATES,
  WORK_STEP_STATUSES,
  type AppState,
  type CliUpdate,
  type McpServerConfig,
  type RememberedSelection,
  type SessionPatch
} from '../shared/types'
import { t, tEnglish } from '../renderer/src/strings/t'
import { isRecord } from '../shared/record'
import { SCHEDULE_TIME, validDays } from '../shared/schedule-time'
import { byId } from '../shared/by-id'
import {
  addBackup,
  backupFiles,
  newestBackupAt,
  replaceFlushed,
  replaceFlushedSync
} from './state-files'
import { codeOf, isHeld, fileFailed, hasCode, isPermissionDenied } from './errno'
import { stamped, writtenByNewer } from './written-by'
import { DEFAULT_STRICT_LINKS } from './strict/strict-lists'
import {
  CLEANUP_AGES,
  FREE_KINDS,
  KEEP_REASONS,
  KEPT_LABEL_LIMIT,
  CLEANUP_RUN_LIMIT,
  CLEANUP_ITEM_LIMIT,
  type CleanupRun
} from '../shared/storage'
import { APP_LANGUAGE_SETTINGS } from '../shared/app-language'
import { SUMMARY_LANGUAGES } from '../shared/summary-language'
import { STOP_KINDS } from '../shared/orchestrator/state'
import { MODEL_FAMILIES } from '../shared/model-family'
import { validProjectSecrets } from './secrets/project-secret-rules'

export const STATE_VERSION = 2
const BACKUP_GAP_MS = 10 * 60_000

export function defaultState(): AppState {
  return {
    version: STATE_VERSION,
    offeredClipboardImages: [],
    agentProcesses: [],
    mcpServers: [],
    outsideApps: { enabled: false, connections: [] },
    spaces: [
      {
        id: randomUUID(),
        name: t('space.defaultName'),
        slug: BUILT_IN_SPACE_SLUG,
        hidden: true,
        permissionPolicy: 'full',
        color: 0,
        icon: DEFAULT_SPACE_ICON,
        identity: structuredClone(EMPTY_IDENTITY),
        mcpServerIds: [],
        plugins: { disabled: [], enabled: [] },
        strictMode: false,
        configMode: 'shared',
        ownConfigDir: null,
        jiraFilter: null
      }
    ],
    projects: [],
    tasks: [],
    comparisons: [],
    sessions: [],
    pendingPrompts: [],
    linearAccounts: [],
    jiraAccounts: [],
    higgsfieldAccounts: [],
    aiAccounts: [],
    githubAccounts: [],
    settings: {
      offerClipboardScreenshots: true,
      startWindowForNewAccounts: true,
      windowStartMigrated: true,
      chatTextSize: CHAT_TEXT_DEFAULT,
      skillAgentAccess: 'ask',
      shortcuts: defaultShortcuts(platform),
      spaceId: null,
      boardSelected: true,
      openedSessions: [],
      previewWidth: null,
      sidebarWidth: DEFAULT_SIDEBAR_WIDTH,
      switching: { thresholdPct: 2, autoSwitchSameVendor: true, autoContinueAtReset: true },
      idleReaperMinutes: 15,
      tasksOnThisMac: 'auto',
      tasksOnThisMacMigrated: true,
      notifications: {
        waiting: true,
        finished: true,
        limits: true,
        spawned: true,
        scheduled: true
      },
      appearance: 'system',
      expandedPreviousSessions: [],
      sidebarCollapsed: false,
      keepAwake: 'agent',
      lidClosed: 'sleep',
      strictHomeLinks: [...DEFAULT_STRICT_LINKS],
      cliNoticeClosed: null,
      autoCleanup: { on: false, ageDays: 14, kinds: ['worktrees', 'packages'] },
      summaryLanguage: null,
      language: 'system',
      mergePolicy: 'pr',
      newSessionSkillFlowId: null,
      compare: { ...DEFAULT_COMPARE_SETTINGS },
      keepAgentsUpdated: true
    },
    cliVerified: { claude: null, codex: null },
    cliUpdates: { claude: { ...NO_CLI_UPDATE }, codex: { ...NO_CLI_UPDATE } },
    molyUpdateLater: null,
    ranRelease: null,
    githubStar: { starred: false, nextOfferAt: null, shown: [] },
    agentTurns: [],
    grokUsage: [],
    cleanupRuns: [],
    agentOffers: {},
    schedules: []
  }
}

const NO_CLI_UPDATE: CliUpdate = {
  checkedAt: null,
  installed: null,
  latest: null,
  later: null,
  untried: false,
  updatedAt: null,
  failure: null
}

const LEGACY_SPACE_COLORS = [0, 7, 8, 6, 3, 9] as const

export function normalizeState(raw: unknown): AppState {
  const state = structuredClone(raw) as AppState
  state.offeredClipboardImages ??= []
  state.outsideApps ??= { enabled: false, connections: [] }
  dropRetiredIntegration(state)
  dropRetiredRoles(state)
  const settings = state.settings as Settings & { selection?: unknown }
  const legacy = validSelection(settings.selection) ? settings.selection : null
  if (!stringList(settings.openedSessions))
    settings.openedSessions = legacy?.sessionId ? [legacy.sessionId] : []
  if (settings.spaceId === undefined) settings.spaceId = legacy?.spaceId ?? null
  if (typeof settings.boardSelected !== 'boolean') settings.boardSelected = !legacy?.sessionId
  delete settings.selection
  for (const space of state.spaces) {
    if (space.icon === undefined) {
      space.color = LEGACY_SPACE_COLORS[space.color ?? 0] ?? 0
      space.icon = DEFAULT_SPACE_ICON
    }
    space.color ??= 0
    space.identity = { ...structuredClone(EMPTY_IDENTITY), ...space.identity }
    space.mcpServerIds ??= []
    space.plugins = {
      disabled: space.plugins?.disabled ?? [],
      enabled: space.plugins?.enabled ?? []
    }
    space.strictMode ??= false
    space.configMode ??= 'shared'
    space.ownConfigDir ??= null
    space.jiraFilter ??= null
    Reflect.deleteProperty(space, 'maxConcurrentAgents')
    Reflect.deleteProperty(space, 'higgsfieldConnected')
    Reflect.deleteProperty(space, 'higgsfieldSignedOut')
  }
  for (const project of state.projects) {
    project.overrides ??= {}
    project.secrets ??= []
  }
  state.comparisons ??= []
  dropBrokenComparisons(state)
  migrateSpaceMergePolicy(state)
  state.settings.mergePolicy ??= 'pr'
  migrateSpaceSkillFlow(state)
  state.settings.newSessionSkillFlowId ??= null
  // Comparisons ran the preset of every new session before they had one of their own.
  state.settings.compare ??= {
    ...DEFAULT_COMPARE_SETTINGS,
    skillFlowId: state.settings.newSessionSkillFlowId
  }
  state.settings.lidClosed ??= 'sleep'
  for (const task of state.tasks) {
    task.adopted ??= false
    task.ticket ??= null
    task.baseCommit ??= null
    // A fix turn does not survive a restart: the author is asked instead.
    const trail = task.localMerge?.refused?.clash
    if (trail?.fixing) {
      delete trail.fixing
      trail.stopped = true
    }
  }
  for (const session of state.sessions) {
    // A session that already holds an ACP session id counts as having run a turn.
    session.removing ??= false
    session.hasRunTurn ??= session.acpSessionId !== null
    session.archivedAt ??= null
    session.supersededBy ??= null
    session.deleteAfter ??=
      session.archivedAt || session.supersededBy ? sessionDeletionDate() : null
    session.handoverFile ??= null
    session.promptOrigins ??= []
    session.spawnedBySessionId ??= null
    session.pausedUntil ??= null
    session.limitHit ??= null
    session.signInWait ??= null
    session.failedTurn ??= null
    if (session.limitHit)
      session.limitHit = {
        ...session.limitHit,
        at: session.limitHit.at ?? session.limitHit.resetsAt,
        kind: 'exhausted',
        error: t('limitPause.exhausted')
      }
    session.accountId ??= null
    session.modelName ??= null
    session.effortName ??= null
    session.frontend ??= false
    session.name ??= defaultSessionName(state, session.taskId)
    session.nameSetByHand ??= false
    // Sessions from before naming have had their first message.
    session.autoTitled ??= session.hasRunTurn
    // Nothing has reported a stored goal in this run yet.
    session.goal = session.goal ? { ...session.goal, confirmed: false } : null
  }
  const livePreviews = previewSessionIds(state)
  for (const task of state.tasks) {
    const legacyUrl: unknown = Reflect.get(task, 'previewUrl')
    Reflect.deleteProperty(task, 'previewUrl')
    if (typeof legacyUrl !== 'string') continue
    const owner = state.sessions
      .filter((session) => session.taskId === task.id && livePreviews.has(session.id))
      .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt))[0]
    if (owner && owner.preview === undefined && isAllowedPreviewUrl(legacyUrl)) {
      owner.preview = {
        url: savedPreviewUrl(legacyUrl),
        device: null,
        open: false,
        placement: 'panel'
      }
    }
  }
  for (const session of state.sessions) {
    session.preview ??= null
    if (!livePreviews.has(session.id) && (session.removing || session.supersededBy))
      session.preview = null
  }
  Reflect.deleteProperty(state, 'desktopMolyPlaces')
  Reflect.deleteProperty(state, 'writtenBy')
  state.mcpServers ??= []
  const legacyTurns: unknown = Reflect.get(state, 'frontendTurns')
  state.agentTurns ??= Array.isArray(legacyTurns)
    ? (legacyTurns as Omit<AgentTurn, 'frontend' | 'alongside'>[]).map((turn) => ({
        ...turn,
        frontend: true,
        alongside: []
      }))
    : []
  for (const turn of state.agentTurns) {
    turn.revertedTo ??= null
    turn.restore ??= null
  }
  Reflect.deleteProperty(state, 'frontendTurns')
  state.grokUsage ??= []
  state.agentProcesses ??= []
  state.settings.offerClipboardScreenshots ??= true
  state.settings.startWindowForNewAccounts ??= true
  state.settings.chatTextSize ??= CHAT_TEXT_DEFAULT
  state.settings.skillAgentAccess ??= 'ask'
  state.settings.shortcuts = normalizeShortcuts(state.settings.shortcuts, platform)
  Reflect.deleteProperty(state.settings, 'desktopMoly')
  state.settings.previewWidth ??= null
  state.settings.sidebarWidth ??= DEFAULT_SIDEBAR_WIDTH
  state.settings.switching ??= defaultState().settings.switching
  Reflect.deleteProperty(state.settings, 'memoryGuardGb')
  Reflect.deleteProperty(state.settings, 'boardSpaceFilter')
  state.linearAccounts ??= []
  state.jiraAccounts ??= []
  state.higgsfieldAccounts ??= []
  state.aiAccounts ??= []
  migrateAccountNames(state.aiAccounts)
  migrateWindowStart(state.aiAccounts, state.settings)
  state.githubAccounts ??= []
  state.settings.expandedPreviousSessions ??= []
  state.settings.strictHomeLinks ??= [...DEFAULT_STRICT_LINKS]
  state.settings.cliNoticeClosed ??= null
  state.settings.summaryLanguage ??= null
  state.settings.language ??= 'system'
  state.settings.autoCleanup ??= defaultState().settings.autoCleanup
  // null is Unlimited, so only a missing value gets the default.
  if (state.settings.tasksOnThisMac === undefined)
    state.settings.tasksOnThisMac = defaultState().settings.tasksOnThisMac
  // 6 was the default before Auto, so only that value is moved; any other number was chosen.
  if (!state.settings.tasksOnThisMacMigrated) {
    if (state.settings.tasksOnThisMac === 6) state.settings.tasksOnThisMac = 'auto'
    state.settings.tasksOnThisMacMigrated = true
  }
  const lastCleanup: unknown = Reflect.get(state, 'lastCleanup')
  // Older runs did not record their age; use the saved setting.
  state.cleanupRuns ??= validLegacyCleanupRun(lastCleanup)
    ? [{ ...lastCleanup, ageDays: state.settings.autoCleanup.ageDays, kept: [] }]
    : []
  Reflect.deleteProperty(state, 'lastCleanup')
  state.cleanupRuns = state.cleanupRuns.slice(0, CLEANUP_RUN_LIMIT).map((run) => ({
    ...run,
    items: run.items.slice(0, CLEANUP_ITEM_LIMIT),
    more: run.more + Math.max(0, run.items.length - CLEANUP_ITEM_LIMIT),
    kept: run.kept.map((group) => ({ ...group, labels: group.labels.slice(0, KEPT_LABEL_LIMIT) }))
  }))
  state.agentOffers ??= {}
  state.schedules ??= []
  state.settings.notifications.scheduled ??= true
  state.cliVerified ??= { claude: null, codex: null }
  state.cliUpdates ??= defaultState().cliUpdates
  for (const update of Object.values(state.cliUpdates)) {
    update.installed ??= null
    update.later ??= null
    update.untried ??= false
    if (update.failure) update.failure.duringUpdate ??= false
  }
  state.settings.keepAgentsUpdated ??= true
  state.molyUpdateLater = null
  state.ranRelease ??= null
  state.githubStar ??= defaultState().githubStar
  state.githubStar.shown = (state.githubStar.shown ?? []).filter((scene) =>
    oneOf(scene, STAR_SCENES)
  )
  for (const prompt of state.pendingPrompts) {
    prompt.images ??= []
    prompt.fromSessionId ??= null
    prompt.startsTurn ??= true
    prompt.origin ??= prompt.text === tEnglish('prompts.continue') ? 'continue' : 'user'
  }
  Reflect.deleteProperty(state.settings, 'openTabs')
  return state
}

// Thrown for a file that is valid JSON but not a state this build can use: a newer build most
// likely wrote it, so it stays exactly as it is for that build.
export class NewerDataError extends Error {
  constructor() {
    super(t('errors.dataNewer'))
    this.name = 'NewerDataError'
  }
}

// The state a parsed file holds, with every field a later build added filled in; null when this
// build cannot use it.
function usableState(value: unknown): AppState | null {
  return !writtenByNewer(value) && validState(value) ? normalizeState(value) : null
}

function newestUsable(backups: string[]): { state: AppState; savedAt: Date } | null {
  for (const path of backups) {
    let contents: string
    try {
      contents = readFileSync(path, 'utf8')
    } catch (error) {
      // A backup that is only held or locked may be the good one, so nothing is replaced.
      if (isPermissionDenied(error) || hasCode(error, 'EBUSY')) throw fileFailed(path, error)
      continue
    }
    let value: unknown
    try {
      value = JSON.parse(contents)
    } catch {
      continue
    }
    if (writtenByNewer(value)) throw new NewerDataError()
    const state = usableState(value)
    if (state) return { state, savedAt: statSync(path).mtime }
  }
  return null
}

export function parseState(contents: string): AppState | null {
  let value: unknown
  try {
    value = JSON.parse(contents)
  } catch {
    return null
  }
  return usableState(value)
}

export class StateStore {
  private state: AppState
  private listener: (state: AppState) => void = () => {}
  private writeFailed: (error: Error) => void = () => {}
  private saved: (state: AppState) => void = () => {}
  private saving: Promise<void> = Promise.resolve()
  private writeQueued = false
  private failure: Error | null = null
  // The unreadable file a recovery left on disk, so the app can tell the user.
  recoveredFrom: string | null = null
  // When the restored backup was made; null when nothing was restored.
  restoredAt: Date | null = null
  private backedUpAt: number | null = null

  constructor(private readonly filePath: string) {
    const loaded = this.load()
    this.state = loaded?.state ?? defaultState()
    if (!loaded || loaded.contents === null) this.writeNow(this.state)
    else if (stateFileText(this.state) !== loaded.contents) this.queueWrite()
  }

  get transcriptDirectory(): string {
    return join(dirname(this.filePath), 'transcripts')
  }

  get checksDirectory(): string {
    return join(dirname(this.filePath), 'checks')
  }

  get(): AppState {
    return structuredClone(this.state)
  }

  read<T>(select: (state: AppState) => T): T {
    return structuredClone(select(this.state))
  }

  // The file gets the change later; flush() waits for it.
  update(fn: (draft: AppState) => void): AppState {
    const draft = this.get()
    fn(draft)
    this.state = structuredClone(draft)
    this.queueWrite()
    this.listener(draft)
    return draft
  }

  rememberSelection(selection: RememberedSelection): void {
    this.state.settings.spaceId = selection.spaceId
    this.state.settings.boardSelected = selection.sessionId === null
    this.state.settings.openedSessions = rememberOpenedSession(
      this.state.settings.openedSessions,
      selection.sessionId
    ).filter((id) => this.state.sessions.some((session) => session.id === id))
    this.queueWrite()
  }

  // A chat that failed to show does not open by itself at the next start.
  forgetOpenedChat(sessionId: string): void {
    const { settings } = this.state
    settings.boardSelected = true
    settings.openedSessions = settings.openedSessions.filter((id) => id !== sessionId)
    this.queueWrite()
  }

  // The next load opens the board; the chats stay in openedSessions.
  selectBoard(): void {
    this.state.settings.boardSelected = true
    this.queueWrite()
  }

  // Neither clones the state nor tells the listener; the file gets it with the next update.
  patchSession(sessionId: string, patch: SessionPatch): void {
    Object.assign(byId(this.state.sessions, sessionId, 'session'), structuredClone(patch))
  }

  // Resolves once every update made so far is in the file; rejects while the last write failed.
  async flush(): Promise<void> {
    await this.saving
    if (this.failure) throw this.failure
  }

  onChange(listener: (state: AppState) => void): void {
    this.listener = listener
  }

  onWriteFailed(listener: (error: Error) => void): void {
    this.writeFailed = listener
  }

  // Told the state each write put in the file, once it is there; never for a write that failed.
  onSaved(listener: (state: AppState) => void): void {
    this.saved = listener
  }

  private queueWrite(): void {
    if (this.writeQueued) return
    this.writeQueued = true
    this.saving = this.saving.then(() => this.writeLatest())
  }

  // One write at a time, each of the state as it is when the write starts.
  private async writeLatest(): Promise<void> {
    this.writeQueued = false
    const written = this.get()
    try {
      await writeStateFile(this.filePath, stamped(written))
      this.failure = null
    } catch (error) {
      const key = isHeld(error, platform) ? 'errors.stateSaveHeld' : 'errors.stateSaveFailed'
      this.failure = new Error(t(key, { path: this.filePath, code: codeOf(error) }), {
        cause: error
      })
      this.writeFailed(this.failure)
      return
    }
    this.saved(written)
    await this.backUp(written)
  }

  private async backUp(state: AppState): Promise<void> {
    try {
      const now = Date.now()
      this.backedUpAt ??= newestBackupAt(this.filePath)
      if (this.backedUpAt !== null && Math.abs(now - this.backedUpAt) < BACKUP_GAP_MS) return
      this.backedUpAt = now
      const contents = stateFileText(state)
      if (!parseState(contents)) throw new Error('The saved state would not load again')
      await addBackup(this.filePath, contents)
    } catch (error) {
      console.error('Backing up the state failed', error)
    }
  }

  private load(): { state: AppState; contents: string | null } | null {
    const contents = existsSync(this.filePath) ? readFileSync(this.filePath, 'utf8') : null
    const backups = backupFiles(this.filePath)
    if (contents === null) {
      return backups.length === 0 ? null : { state: this.recover(false, backups), contents: null }
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(contents)
    } catch {
      return { state: this.recover(true, backups), contents: null }
    }
    const state = usableState(parsed)
    if (!state) throw new NewerDataError()
    return { state, contents }
  }

  // The damaged file is copied, not moved: a crash before the recovered state replaces it leaves it
  // in place, and the next start recovers again.
  private recover(damaged: boolean, backups: string[]): AppState {
    const backup = newestUsable(backups)
    if (damaged) {
      this.recoveredFrom = `${this.filePath}.corrupt-${Date.now()}`
      replaceFlushedSync(this.recoveredFrom, readFileSync(this.filePath))
      // Windows can refuse to replace a read-only file.
      if (platform === 'windows') chmodSync(this.filePath, 0o600)
    } else if (!backup) this.recoveredFrom = backups[0]
    this.restoredAt = backup?.savedAt ?? null
    const state = backup?.state ?? defaultState()
    state.recovery = { kept: {} }
    // Automatic cleanup takes chat logs and rewind points the state does not list for leftovers.
    state.settings.autoCleanup.on = false
    return state
  }

  private writeNow(state: AppState): void {
    mkdirSync(dirname(this.filePath), { recursive: true, mode: 0o700 })
    replaceFlushedSync(this.filePath, stateFileText(state))
  }
}

function rows(value: unknown, fields: string[]): value is Record<string, unknown>[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) => isRecord(item) && fields.every((field) => typeof item[field] === 'string')
    )
  )
}

function oneOf(value: unknown, choices: readonly string[]): boolean {
  return typeof value === 'string' && choices.includes(value)
}

function validCliVersions(value: unknown): boolean {
  return isRecord(value) && nullableString(value['claude']) && nullableString(value['codex'])
}

function validCliUpdates(value: unknown): boolean {
  return isRecord(value) && validCliUpdate(value['claude']) && validCliUpdate(value['codex'])
}

function validCliUpdate(value: unknown): boolean {
  if (!isRecord(value)) return false
  const { checkedAt, installed, latest, later, untried, updatedAt, failure } = value
  return (
    nullableString(checkedAt) &&
    optional(installed, nullableString) &&
    nullableString(latest) &&
    optional(later, nullableString) &&
    optional(untried, (flag) => typeof flag === 'boolean') &&
    nullableString(updatedAt) &&
    (failure === null ||
      (isRecord(failure) &&
        typeof failure['at'] === 'string' &&
        typeof failure['reason'] === 'string' &&
        optional(failure['duringUpdate'], (flag) => typeof flag === 'boolean')))
  )
}

function nullableString(value: unknown): boolean {
  return value === null || typeof value === 'string'
}

function validRecovery(recovery: unknown): boolean {
  if (!isRecord(recovery)) return false
  const kept = recovery['kept']
  return isRecord(kept) && SWEPT_AREAS.every((area) => optional(kept[area], stringList))
}

function validOutsideProcesses(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        isRecord(entry) &&
        isPositiveInteger(entry['pid']) &&
        Number(entry['pid']) > 1 &&
        isPositiveInteger(entry['startedAt'])
    )
  )
}

function optional(value: unknown, valid: (value: unknown) => boolean): boolean {
  return value === undefined || valid(value)
}

function validAgentOffers(value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([agent, offer]) =>
        oneOf(agent, AGENT_KINDS) &&
        isRecord(offer) &&
        rows(offer['models'], ['value', 'name']) &&
        rows(offer['efforts'], ['value', 'name'])
    )
  )
}

function stringList(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function validChecker(checker: unknown): boolean {
  return (
    isRecord(checker) &&
    ['chain', 'item', 'step'].every((key) => typeof checker[key] === 'string') &&
    optional(checker['reported'], (reported) => reported === true) &&
    isNonNegativeInteger(checker['reminders'])
  )
}

const TOKEN_KEYS = [
  'input',
  'output',
  'cacheRead',
  'cacheWrite'
] as const satisfies readonly (keyof SessionTokens)[]

function nonNegative(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function validCost(cost: unknown): boolean {
  return (
    isRecord(cost) &&
    optional(cost['usd'], Number.isFinite) &&
    Number.isFinite(cost['reported']) &&
    Number.isFinite(cost['todayUsd']) &&
    typeof cost['day'] === 'string' &&
    optional(cost['model'], (model) => typeof model === 'string') &&
    optional(cost['workMs'], nonNegative) &&
    optional(
      cost['tokens'],
      (tokens) => isRecord(tokens) && TOKEN_KEYS.every((key) => nonNegative(tokens[key]))
    )
  )
}

function validSessionFlow(flow: unknown): boolean {
  return (
    isRecord(flow) &&
    typeof flow['name'] === 'string' &&
    stringList(flow['skills']) &&
    optional(
      flow['fresh'],
      (fresh) =>
        isRecord(fresh) && optional(fresh['document'], (document) => typeof document === 'string')
    )
  )
}

function validWork(work: unknown): boolean {
  return (
    isRecord(work) &&
    typeof work['chain'] === 'string' &&
    stringList(work['unchecked']) &&
    optional(work['landed'], (landed) => landed === true) &&
    optional(work['flow'], validSessionFlow) &&
    rows(work['items'], ['id', 'title']) &&
    work['items'].every(
      (item) =>
        optional(item['ticket'], (ticket) => typeof ticket === 'string') &&
        oneOf(item['state'], WORK_STATES) &&
        oneOf(item['fixes'], WORK_FIXES) &&
        isNonNegativeInteger(item['nudges']) &&
        optional(item['importantDeclined'], isNonNegativeInteger) &&
        optional(item['dismissed'], (dismissed) => dismissed === true) &&
        optional(item['stuckReason'], (reason) => typeof reason === 'string') &&
        optional(item['stuckKind'], (kind) => oneOf(kind, STOP_KINDS)) &&
        optional(item['forTicket'], (forTicket) => forTicket === true) &&
        optional(item['closed'], (closed) => closed === true) &&
        optional(item['lastReportAt'], validDate) &&
        rows(item['steps'], ['skill']) &&
        item['steps'].every(
          (step) =>
            oneOf(step['status'], WORK_STEP_STATUSES) && isNonNegativeInteger(step['findings'])
        ) &&
        validCounts(item['counts'])
    )
  )
}

function validDate(value: unknown): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function validRanRelease(value: unknown): boolean {
  return (
    value === null ||
    (isRecord(value) &&
      typeof value['version'] === 'string' &&
      nullableString(value['updatedFrom']))
  )
}

function validGithubStar(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value['starred'] === 'boolean' &&
    (value['nextOfferAt'] === null || validDate(value['nextOfferAt'])) &&
    // Any names: a newer build may have saved scenes this one lacks, and normalizeState drops them.
    optional(value['shown'], stringList)
  )
}

function validCounts(counts: unknown): boolean {
  return (
    isRecord(counts) &&
    ['found', 'outside', 'applied', 'rejected'].every((key) => isNonNegativeInteger(counts[key]))
  )
}

function isNonNegativeInteger(value: unknown): boolean {
  return Number.isInteger(value) && Number(value) >= 0
}

function ranges(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every(
      (range) =>
        Array.isArray(range) &&
        range.length === 2 &&
        range.every((offset) => Number.isInteger(offset) && offset >= 0)
    )
  )
}

function validIdentity(value: unknown, overrides = false): boolean {
  return (
    isRecord(value) &&
    (overrides ||
      ['linearAccountId', 'jiraAccountId', 'higgsfieldAccountId'].every((key) =>
        optional(value[key], nullableString)
      )) &&
    ['claudeAccountIds', 'codexAccountIds'].every((key) =>
      optional(value[key], (list) => (overrides && list === null) || stringList(list))
    ) &&
    ['grokAccountId', 'githubAccountId', 'commitName', 'commitEmail', 'sshKeyPath'].every((key) =>
      optional(value[key], nullableString)
    )
  )
}

// owns tells whether a secret ref belongs to the server that names it.
export function validMcpServers(
  value: unknown,
  owns: (serverId: string, ref: string) => boolean
): value is McpServerConfig[] {
  const owned = (serverId: unknown, ref: unknown): boolean =>
    typeof serverId === 'string' && typeof ref === 'string' && owns(serverId, ref)
  return (
    rows(value, ['id', 'name']) &&
    value.every(
      (server) =>
        oneOf(server['transport'], ['http', 'stdio']) &&
        (server['transport'] === 'http'
          ? typeof server['url'] === 'string' && validHttpUrl(server['url'])
          : typeof server['command'] === 'string' && server['command'].trim().length > 0) &&
        ['url', 'command'].every((key) =>
          optional(server[key], (value) => typeof value === 'string')
        ) &&
        optional(server['headerSecretRef'], (ref) => owned(server['id'], ref)) &&
        optional(
          server['headerName'],
          (value) => typeof value === 'string' && MCP_HEADER_NAME.test(value)
        ) &&
        optional(server['args'], stringList) &&
        optional(
          server['envSecretRefs'],
          (value) =>
            isRecord(value) && Object.values(value).every((ref) => owned(server['id'], ref))
        ) &&
        optional(
          server['revision'],
          (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
        )
    )
  )
}

function validMergePolicy(value: unknown): boolean {
  return oneOf(value, MERGE_POLICIES)
}

function validLocalMerge(value: unknown): boolean {
  return oneOf(value, LOCAL_MERGE_POLICIES)
}

function validClashTrail(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value['sessionId'] === 'string' &&
    typeof value['fixTurns'] === 'number' &&
    Number.isSafeInteger(value['fixTurns']) &&
    value['fixTurns'] >= 0 &&
    optional(value['fixing'], (fixing) => fixing === true) &&
    optional(value['stopped'], (stopped) => stopped === true)
  )
}

function validLocalMergeRecord(value: unknown): boolean {
  return (
    isRecord(value) &&
    optional(
      value['merge'],
      (merge) =>
        isRecord(merge) &&
        ['before', 'commit', 'tip'].every((key) => typeof merge[key] === 'string') &&
        optional(merge['sessionId'], (id) => typeof id === 'string') &&
        optional(merge['hidden'], (hidden) => typeof hidden === 'boolean')
    ) &&
    optional(value['notNowAt'], (tip) => typeof tip === 'string') &&
    optional(value['triedAt'], (tip) => typeof tip === 'string') &&
    optional(
      value['refused'],
      (refused) =>
        isRecord(refused) &&
        oneOf(refused['kind'], LOCAL_MERGE_REFUSALS) &&
        stringList(refused['files']) &&
        typeof refused['tip'] === 'string' &&
        optional(refused['targetTip'], (tip) => typeof tip === 'string') &&
        optional(refused['clash'], validClashTrail)
    ) &&
    optional(value['given'], (given) => given === true)
  )
}

function nonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function validLimitHit(value: unknown): boolean {
  return (
    value === null ||
    (isRecord(value) &&
      optional(value['kind'], (kind) => kind === 'exhausted') &&
      optional(value['stoppedWork'], stringList) &&
      optional(value['family'], (family) => oneOf(family, MODEL_FAMILIES)) &&
      typeof value['limitId'] === 'string' &&
      // Hits saved before 'at' lack it; normalizeState fills it in.
      optional(value['at'], (at) => typeof at === 'string') &&
      (value['window'] === null || oneOf(value['window'], LIMIT_WINDOWS)) &&
      typeof value['resetsAt'] === 'string' &&
      typeof value['estimated'] === 'boolean' &&
      typeof value['error'] === 'string')
  )
}

function validAutoCleanup(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value['on'] === 'boolean' &&
    CLEANUP_AGES.some((age) => age === value['ageDays']) &&
    Array.isArray(value['kinds']) &&
    value['kinds'].every((kind) => oneOf(kind, FREE_KINDS))
  )
}

function validLegacyCleanupRun(
  value: unknown
): value is Pick<CleanupRun, 'at' | 'bytes' | 'items' | 'more'> {
  return (
    isRecord(value) &&
    typeof value['at'] === 'string' &&
    nonNegativeNumber(value['bytes']) &&
    stringList(value['items']) &&
    nonNegativeNumber(value['more'])
  )
}

function validCleanupRun(value: unknown): boolean {
  return (
    isRecord(value) &&
    CLEANUP_AGES.some((age) => age === value['ageDays']) &&
    Array.isArray(value['kept']) &&
    value['kept'].every(
      (group: unknown) =>
        isRecord(group) &&
        oneOf(group['kind'], FREE_KINDS) &&
        oneOf(group['reason'], KEEP_REASONS) &&
        isPositiveInteger(group['count']) &&
        stringList(group['labels'])
    ) &&
    validLegacyCleanupRun(value)
  )
}

function validSwitching(value: unknown): boolean {
  return (
    isRecord(value) &&
    nonNegativeNumber(value['thresholdPct']) &&
    Number(value['thresholdPct']) <= 100 &&
    typeof value['autoSwitchSameVendor'] === 'boolean' &&
    typeof value['autoContinueAtReset'] === 'boolean'
  )
}

function validCompareSettings(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value['agents']) &&
    validDefaultAgents(value['agents']) &&
    value['agents'].every((agent) => oneOf(agent, AGENT_KINDS)) &&
    typeof value['needsPreset'] === 'boolean' &&
    nullableString(value['skillFlowId']) &&
    ACCOUNT_LIMITS.some((limit) => limit === value['maxAccounts'])
  )
}

function validSpaceFields(space: Record<string, unknown>): boolean {
  return (
    optional(space['color'], validSpaceColor) &&
    optional(space['icon'], validSpaceIcon) &&
    (space['icon'] !== undefined ||
      space['color'] === undefined ||
      Number(space['color']) < LEGACY_SPACE_COLORS.length) &&
    optional(space['mergePolicy'], validMergePolicy) &&
    optional(space['skillFlowId'], nullableString) &&
    optional(space['identity'], validIdentity) &&
    optional(
      space['plugins'],
      (plugins) =>
        isRecord(plugins) &&
        optional(plugins['disabled'], stringList) &&
        optional(plugins['enabled'], stringList)
    ) &&
    optional(space['strictMode'], (value) => typeof value === 'boolean') &&
    optional(space['configMode'], (value) => oneOf(value, CONFIG_MODES)) &&
    optional(space['ownConfigDir'], nullableString) &&
    optional(space['jiraFilter'], nullableString)
  )
}

function validOverrides(value: unknown): boolean {
  return (
    validIdentity(value, true) &&
    isRecord(value) &&
    optional(value['mergePolicy'], validMergePolicy) &&
    optional(value['localMerge'], validLocalMerge)
  )
}

function validMcpOverlay(value: unknown): boolean {
  return isRecord(value) && stringList(value['enabled']) && stringList(value['disabled'])
}

// The servers in Settings and where they are switched on; a state of an older version holds them
// per space and project, and migrateMcpState checks those.
function validMcpSettings(state: Record<string, unknown>): boolean {
  const spaces = Array.isArray(state['spaces']) ? state['spaces'] : []
  const projects = Array.isArray(state['projects']) ? state['projects'] : []
  return (
    state['version'] !== STATE_VERSION ||
    (optional(state['mcpServers'], (servers) =>
      validMcpServers(servers, (serverId, ref) => ownedMcpSecretRef(serverId, ref) === ref)
    ) &&
      spaces.every((space) => isRecord(space) && optional(space['mcpServerIds'], stringList)) &&
      projects.every(
        (project) =>
          isRecord(project) &&
          optional(
            project['overrides'],
            (overrides) => isRecord(overrides) && optional(overrides['mcpOverlay'], validMcpOverlay)
          )
      ))
  )
}

function validFreeze(value: unknown): boolean {
  return (
    isRecord(value) &&
    nullableString(value['spaceId']) &&
    nullableString(value['until']) &&
    (value['until'] === null || !Number.isNaN(Date.parse(String(value['until']))))
  )
}

function validAccounts(state: Record<string, unknown>): boolean {
  return (
    optional(
      state['aiAccounts'],
      (accounts) =>
        rows(accounts, ['id', 'label', 'configDir', 'createdAt']) &&
        accounts.every(
          (account) =>
            oneOf(account['vendor'], AGENT_KINDS) &&
            nullableString(account['email']) &&
            optional(account['startWindow'], (value) => typeof value === 'boolean') &&
            optional(account['freeze'], validFreeze) &&
            optional(account['nameVersion'], (value) => value === 1)
        )
    ) &&
    optional(
      state['linearAccounts'],
      (accounts) =>
        rows(accounts, ['id', 'label', 'secretRef', 'createdAt']) &&
        accounts.every((account) => nullableString(account['email']))
    ) &&
    optional(state['jiraAccounts'], (accounts) =>
      rows(accounts, ['id', 'label', 'site', 'email', 'secretRef', 'createdAt'])
    ) &&
    optional(
      state['higgsfieldAccounts'],
      (accounts) =>
        rows(accounts, ['id', 'label', 'createdAt']) &&
        accounts.every((account) => typeof account['signedOut'] === 'boolean')
    ) &&
    optional(state['githubAccounts'], (accounts) =>
      rows(accounts, ['id', 'login', 'ghConfigDir', 'createdAt'])
    )
  )
}

function validGoal(value: unknown): boolean {
  if (value === undefined || value === null) return true
  return (
    isRecord(value) &&
    typeof value['objective'] === 'string' &&
    oneOf(value['status'], GOAL_STATUSES) &&
    GOAL_COUNTERS.every((key) => value[key] === undefined || Number.isFinite(value[key]))
  )
}

function validSavedPreview(value: unknown): boolean {
  const url = isRecord(value) && typeof value.url === 'string' ? URL.parse(value.url) : null
  return (
    value === null ||
    (isRecord(value) &&
      (value.url === null ||
        (typeof value.url === 'string' &&
          url !== null &&
          savedPreviewUrl(value.url) !== null &&
          !url.username &&
          !url.password &&
          !url.search &&
          !url.hash)) &&
      (value.device === null || oneOf(value.device, DEVICE_IDS)) &&
      typeof value.open === 'boolean' &&
      oneOf(value.placement, ['panel', 'window']))
  )
}

function validOutsideApps(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.enabled === 'boolean' &&
    rows(value.connections, ['id', 'label', 'spaceId', 'tokenHash', 'createdAt']) &&
    value.connections.every(
      (connection) =>
        /^[a-f0-9]{64}$/.test(String(connection.tokenHash)) &&
        validDate(connection.createdAt) &&
        (connection.lastCalledAt === null || validDate(connection.lastCalledAt)) &&
        Object.keys(connection).every((key) =>
          ['id', 'label', 'spaceId', 'tokenHash', 'createdAt', 'lastCalledAt'].includes(key)
        )
    )
  )
}

function validTurnRows(turns: unknown): turns is Record<string, unknown>[] {
  return (
    rows(turns, ['id', 'taskId', 'sessionId']) &&
    turns.every((turn) => nullableString(turn['before']))
  )
}

function validSchedules(value: unknown): boolean {
  return (
    rows(value, ['taskId', 'agent', 'prompt', 'time']) &&
    value.every(
      (schedule) =>
        oneOf(schedule['agent'], AGENT_KINDS) &&
        Array.isArray(schedule['days']) &&
        validDays(schedule['days']) &&
        SCHEDULE_TIME.test(String(schedule['time'])) &&
        (schedule['pausedAt'] === null || validDate(schedule['pausedAt'])) &&
        (schedule['resumedAt'] === null || validDate(schedule['resumedAt'])) &&
        rows(schedule['runs'], ['at', 'outcome']) &&
        schedule['runs'].every(
          (run) =>
            validDate(run['at']) &&
            oneOf(run['outcome'], SCHEDULE_OUTCOMES) &&
            nullableString(run['sessionId'])
        )
    )
  )
}

export function validStateShape(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false
  const { spaces, projects, tasks, sessions, pendingPrompts, settings, cliVerified, cliUpdates } =
    value
  if (
    !rows(spaces, ['id', 'name', 'slug']) ||
    spaces.length === 0 ||
    !rows(projects, ['id', 'spaceId', 'name', 'slug', 'repoPath']) ||
    !rows(tasks, ['id', 'projectId', 'title', 'branch', 'worktreePath', 'baseRef', 'createdAt']) ||
    !rows(sessions, ['id', 'taskId', 'createdAt', 'lastActiveAt']) ||
    !rows(pendingPrompts, ['id', 'sessionId', 'text', 'createdAt']) ||
    !isRecord(settings)
  )
    return false
  if (
    ![...spaces, ...projects, ...tasks, ...sessions].every((item) =>
      optional(
        item['sidebarOrder'],
        (order) => typeof order === 'number' && Number.isSafeInteger(order) && order >= 0
      )
    )
  )
    return false
  const notifications = settings['notifications']
  return (
    tasks.every(
      (task) =>
        optional(task['autoTitleSessionId'], (id) => typeof id === 'string') &&
        optional(task['builderSessionId'], (id) => typeof id === 'string') &&
        optional(task['orchestratorHome'], (home) => home === true) &&
        optional(task['baseCommit'], (commit) => commit === null || typeof commit === 'string') &&
        optional(task['packagesFreed'], (freed) => freed === true) &&
        optional(task['localMerge'], validLocalMergeRecord) &&
        (task['adopted'] === undefined || typeof task['adopted'] === 'boolean') &&
        optional(
          task['ticket'],
          (ticket) =>
            ticket === null ||
            (isRecord(ticket) &&
              oneOf(ticket['provider'], TICKET_PROVIDERS) &&
              ['id', 'title', 'url'].every((key) => typeof ticket[key] === 'string'))
        )
    ) &&
    spaces.every(
      (space) =>
        typeof space['hidden'] === 'boolean' &&
        oneOf(space['permissionPolicy'], PERMISSION_POLICIES) &&
        validSpaceFields(space)
    ) &&
    projects.every(
      (project) =>
        optional(project['overrides'], validOverrides) &&
        // A reserved or malformed name refuses the whole file, so no launch ever reads one.
        optional(project['secrets'], validProjectSecrets)
    ) &&
    validMcpSettings(value) &&
    optional(value['offeredClipboardImages'], stringList) &&
    optional(value['outsideApps'], validOutsideApps) &&
    optional(value['comparisons'], validComparisons) &&
    optional(value['schedules'], validSchedules) &&
    optional(
      value['agentProcesses'],
      (processes) =>
        rows(processes, ['token']) &&
        processes.every(
          (entry) =>
            isPositiveInteger(entry['pid']) &&
            Number(entry['pid']) > 1 &&
            /^[a-zA-Z0-9-]+$/.test(String(entry['token'])) &&
            optional(entry['startedAt'], isPositiveInteger) &&
            optional(entry['outside'], validOutsideProcesses)
        )
    ) &&
    validAccounts(value) &&
    optional(value['closedByQuit'], (closed) => typeof closed === 'boolean') &&
    optional(value['recovery'], validRecovery) &&
    optional(value['frontendTurns'], validTurnRows) &&
    optional(
      value['agentTurns'],
      (turns) =>
        validTurnRows(turns) &&
        turns.every(
          (turn) => typeof turn['frontend'] === 'boolean' && stringList(turn['alongside'])
        )
    ) &&
    optional(
      value['grokUsage'],
      (turns) =>
        rows(turns, ['accountId', 'endedAt']) &&
        turns.every(
          (turn) => Number.isFinite(turn['costUsdTicks']) && Number.isFinite(turn['tokens'])
        )
    ) &&
    sessions.every(
      (session) =>
        optional(session['backgroundWork'], (value) => typeof value === 'boolean') &&
        optional(session['restartWork'], stringList) &&
        optional(session['quitWork'], stringList) &&
        optional(session['continuationBlocked'], (value) => typeof value === 'boolean') &&
        optional(session['waitingForConnection'], (value) => typeof value === 'boolean') &&
        optional(session['recoveryExhausted'], (value) => typeof value === 'boolean') &&
        optional(session['preview'], validSavedPreview) &&
        optional(session['skillFlow'], validSessionFlow) &&
        optional(session['cost'], validCost) &&
        optional(session['work'], validWork) &&
        optional(session['checker'], validChecker) &&
        oneOf(session['agent'], AGENT_KINDS) &&
        oneOf(session['policy'], PERMISSION_POLICIES) &&
        oneOf(session['status'], ['idle', 'running', 'error', 'stopped', 'queued']) &&
        typeof session['unread'] === 'boolean' &&
        nullableString(session['acpSessionId']) &&
        optional(session['removing'], (value) => typeof value === 'boolean') &&
        optional(session['hasRunTurn'], (value) => typeof value === 'boolean') &&
        optional(session['frontend'], (value) => typeof value === 'boolean') &&
        optional(session['planner'], (value) => value === true) &&
        optional(session['name'], (value) => typeof value === 'string') &&
        optional(session['nameSetByHand'], (value) => typeof value === 'boolean') &&
        optional(session['autoTitled'], (value) => typeof value === 'boolean') &&
        [
          'spawnedBySessionId',
          'pausedUntil',
          'archivedAt',
          'deleteAfter',
          'supersededBy',
          'handoverFile'
        ].every((key) => optional(session[key], nullableString)) &&
        optional(
          session['promptOrigins'],
          (entries) =>
            rows(entries, ['hash', 'origin']) &&
            entries.every(
              (entry) =>
                oneOf(entry['origin'], TURN_ORIGINS) &&
                optional(entry['reason'], (reason) => oneOf(reason, CONTINUE_REASONS)) &&
                optional(
                  entry['display'],
                  (display) =>
                    isRecord(display) && ranges(display['texts']) && ranges(display['context'])
                )
            )
        ) &&
        optional(session['limitHit'], validLimitHit) &&
        optional(
          session['signInWait'],
          (wait) => wait === null || (isRecord(wait) && nullableString(wait['accountId']))
        ) &&
        optional(
          session['failedTurn'],
          (failed) =>
            failed === null ||
            (isRecord(failed) &&
              typeof failed['id'] === 'string' &&
              oneOf(failed['action'], FAILED_TURN_ACTIONS))
        ) &&
        optional(session['accountId'], nullableString) &&
        (session['effortName'] === undefined || nullableString(session['effortName'])) &&
        (session['modelName'] === undefined || nullableString(session['modelName'])) &&
        validGoal(session['goal']) &&
        isRecord(session['options']) &&
        Object.values(session['options']).every((option) => typeof option === 'string') &&
        (session['context'] === null ||
          (isRecord(session['context']) &&
            Number.isFinite(session['context']['used']) &&
            Number.isFinite(session['context']['size'])))
    ) &&
    pendingPrompts.every(
      (prompt) =>
        optional(
          prompt['images'],
          (images) =>
            rows(images, ['file', 'mimeType']) &&
            images.every(
              (image) =>
                Object.keys(image).length === 2 && oneOf(image['mimeType'], PROMPT_IMAGE_TYPES)
            )
        ) &&
        optional(prompt['fromSessionId'], nullableString) &&
        optional(prompt['kind'], (value) => oneOf(value, COMPACT_MODES)) &&
        optional(prompt['startsTurn'], (value) => typeof value === 'boolean') &&
        oneOf(prompt['status'], ['queued', 'dispatched', 'failed']) &&
        optional(prompt['reason'], (reason) => oneOf(reason, CONTINUE_REASONS)) &&
        (prompt['origin'] === undefined || oneOf(prompt['origin'], TURN_ORIGINS))
    ) &&
    optional(
      settings['previewWidth'],
      (value) => value === null || (nonNegativeNumber(value) && value >= MIN_PREVIEW_WIDTH)
    ) &&
    optional(settings['sidebarWidth'], validSidebarWidth) &&
    optional(settings['startWindowForNewAccounts'], (value) => typeof value === 'boolean') &&
    optional(settings['windowStartMigrated'], (value) => typeof value === 'boolean') &&
    optional(settings['chatTextSize'], validChatTextSize) &&
    optional(settings['switching'], validSwitching) &&
    optional(settings['skillAgentAccess'], (value) => oneOf(value, SKILL_AGENT_ACCESS)) &&
    optional(settings['strictHomeLinks'], stringList) &&
    optional(settings['expandedPreviousSessions'], stringList) &&
    optional(settings['cliNoticeClosed'], (value) => value === null || validCliVersions(value)) &&
    optional(settings['autoCleanup'], validAutoCleanup) &&
    optional(settings['tasksOnThisMac'], isMacLimit) &&
    optional(settings['tasksOnThisMacMigrated'], (value) => typeof value === 'boolean') &&
    optional(
      settings['summaryLanguage'],
      (value) => value === null || oneOf(value, SUMMARY_LANGUAGES)
    ) &&
    optional(settings['offerClipboardScreenshots'], (value) => typeof value === 'boolean') &&
    optional(settings['language'], (value) => oneOf(value, APP_LANGUAGE_SETTINGS)) &&
    optional(settings['mergePolicy'], validMergePolicy) &&
    optional(settings['newSessionSkillFlowId'], nullableString) &&
    optional(settings['compare'], validCompareSettings) &&
    optional(settings['keepAgentsUpdated'], (value) => typeof value === 'boolean') &&
    optional(cliUpdates, validCliUpdates) &&
    optional(settings['lidClosed'], (value) => oneOf(value, LID_CLOSED_CHOICES)) &&
    optional(value['lastCleanup'], (run) => run === null || validLegacyCleanupRun(run)) &&
    optional(value['cleanupRuns'], (runs) => Array.isArray(runs) && runs.every(validCleanupRun)) &&
    optional(value['agentOffers'], validAgentOffers) &&
    optional(value['githubStar'], validGithubStar) &&
    optional(value['ranRelease'], validRanRelease) &&
    isPositiveInteger(settings['idleReaperMinutes']) &&
    typeof settings['sidebarCollapsed'] === 'boolean' &&
    oneOf(settings['appearance'], APPEARANCES) &&
    oneOf(settings['keepAwake'], KEEP_AWAKE_MODES) &&
    isRecord(notifications) &&
    NOTIFICATION_KINDS.every((key) =>
      // Files from before scheduled runs lack the key; normalizeState fills it in.
      key === 'scheduled'
        ? optional(notifications[key], (value) => typeof value === 'boolean')
        : typeof notifications[key] === 'boolean'
    ) &&
    (cliVerified == null || validCliVersions(cliVerified))
  )
}

function validState(value: unknown): value is AppState {
  return validStateShape(value) && value['version'] === STATE_VERSION
}

function stateFileText(state: AppState): string {
  return JSON.stringify(stamped(state), null, 2)
}

export async function writeStateFile(filePath: string, value: unknown): Promise<void> {
  await replaceFlushed(filePath, JSON.stringify(value, null, 2))
}
