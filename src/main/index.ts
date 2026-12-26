import { appendCleanupRun } from '../shared/storage'
import { CommandStats } from './comms/command-stats'
import { sessionKind } from './comms/session-kind'
import { readSkillFlows } from './skills/skill-flows'
import { InstalledBuild, readBuild } from './installed-build'
import { limitUpdaterSilence } from './self-update/silent-requests'
import { updateSource } from './self-update/update-source'
import { releaseFeed } from './self-update/release-feed'
import { RELEASE_CHECK_INTERVAL_MS, ReleaseUpdates } from './self-update/release-updates'
import { forgetInstalled, leaveIntoRelease } from './self-update/release-exit'
import { ranRelease } from './self-update/ran-release'
import { macInstaller } from './self-update/mac-installer'
import { windowsInstaller } from './self-update/windows-installer'
import { FailedInstall } from './self-update/failed-install'
import {
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  windowPlacement,
  type SavedWindow
} from './window-placement'
import { readSavedWindow, rememberWindow } from './window-memory'
import { RUNNING_BUILD, RUNNING_COMMIT } from './written-by'
import { openRestartWindow, type RestartWindow } from './restart-window'
import {
  QuitController,
  STEP_LIMIT_MS,
  bounded,
  type ExitKind,
  type StopProblem
} from './soft-restart'
import { startSessionExpiry } from './session-expiry'
import { EMPTY_IDENTITY, SKILL_CHECK_INTERVAL_MS } from '../shared/types'
import { spaceAgents, startableAgents } from '../shared/start-accounts'
import { anyClashFixing, endClashFixesAtLaunch } from '../shared/local-merge'
import { agentsSeeingSkills } from './skills/skill-reach'
import type { Run } from '../shared/orchestrator/builders'
import { gitIdentityEnv } from './git-env'
import { SkillAgentTools } from './skills/agent-tools'
import { SkillStats } from './work/skill-stats'
import { WorkPanel } from './work/work-panel'
import { CheckSessions } from './work/check-sessions'
import { TaskChecks } from './work/task-checks'
import { WorkTools } from './work/work-tools'
import { WorkWatch } from './work/work-watch'
import { placementService } from './skills/placement-service'
import { scheduleChecks } from './check-schedule'
import { lastOpenedSession } from '../shared/selection'
import { openBrowserLink } from './open-browser-link'
import { previewSessionIds } from '../shared/session-preview'
import { LinearAccounts } from './linear/accounts'
import { JiraAccounts } from './jira/accounts'
import { ProjectSecrets } from './secrets/project-secrets'
import { SecretRequests } from './secrets/secret-requests'
import {
  app,
  clipboard,
  BrowserWindow,
  dialog,
  Menu,
  nativeImage,
  nativeTheme,
  net,
  safeStorage,
  session,
  Notification,
  powerMonitor,
  powerSaveBlocker,
  protocol,
  screen,
  shell,
  Tray,
  autoUpdater as systemUpdater,
  type NativeImage
} from 'electron'
import { autoUpdater } from 'electron-updater'
import os from 'node:os'
import { randomUUID } from 'node:crypto'
import { basename, dirname, join } from 'node:path'
import { platformArg, rendererPlatform } from '../shared/platform'
import { platform, systemSupported } from './platform'
import { startRefusal } from './start-refusal'
import { platformSupport } from '../shared/platform-support'
import { appendStartLog, startLogPath } from './start-log'
import {
  openExternalLogged,
  openFolderLogged,
  recordOpen,
  showFileLogged,
  UNKNOWN_APP
} from './open-log'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { agentLogTarget, claudeHomes } from './agents/agent-log'
import { deleteGrokSession } from './grok/session-delete'
import { listClaudeAccountDirs, removeClaudeLog } from './agents/claude-log'
import { deleteCodexThread } from './codex/thread-delete'
import { messageOf } from '../shared/errors'
import { openConversationIndex } from './conversations/conversation-index'
import { registerConversationCommands } from './conversations/commands'
import { shortCommit } from '../shared/commit'
import type { OrchestratorEvent } from '../shared/orchestrator/state'
import { type InstallReport, renamedInstall, type Journal } from './self-update/install-plan'
import type {
  MolyEvent,
  PreviewState,
  ReadyUpdate,
  ResolvedTheme,
  SettingsView
} from '../shared/types'
import { setCopyPlatform, setLanguage, t, tEnglish } from '../renderer/src/strings/t'
import { allowedHiggsfieldTool, finishedHiggsfieldResults } from '../shared/higgsfield'
import { HiggsfieldConnections } from './higgsfield/connection'
import { MEDIA_SCHEME } from './higgsfield/media'
import { MediaStore } from './higgsfield/media-store'
import { AccountService } from './accounts/account-service'
import { GithubStar } from './github-star'
import { ghAuthToken, renewClaudeSignIn } from './accounts/cli'
import { recentGhTokens } from './accounts/recent-gh-tokens'
import {
  findCliOnPath,
  findGitBashOnPath,
  minimumVersion,
  readCliVersion,
  requireCli,
  requireGh,
  resolvePackageBin
} from './agents/adapters'
import { processChannelRunner } from './agents/channel-runner'
import type { CliCommand } from './agents/cli-command'
import { CliInstallService } from './agents/cli-install'
import { readOneCli } from './agents/cli-check'
import { CliUpdater, pausedAgent } from './agents/cli-updater'
import { installerCommand } from './agents/cli-installers'
import { PromptImageStash } from './agents/prompt-images'
import { SessionManager } from './agents/session-manager'
import { memoryProbe } from './agents/start-gate'
import { cpuLoad, MachineProbe, osLoad, readMachine } from './machine-probe'
import { MachineStatusPublisher } from './machine-status'
import { HeavyWork } from './heavy-work'
import { refreshShellPath, resolveShellEnv, resolveShellPath } from './agents/shell-path'
import { appMenuTemplate } from './app-menu'
import { WINDOW_BACKGROUND, hideMenuBar, paintCaption, windowChrome } from './window-chrome'
import { projectGitEnv } from './git-env'
import type { LaunchDeps } from './launch'
import { registerIpc } from './ipc'
import { nodeRunner } from './process/node-runner'
import { McpChanges } from './mcp-changes'
import { migrateMcpState } from './mcp-migration'
import { blockerHold, caffeinateHold, KeepAwake, sessionsKeepAwake } from './keep-awake'
import { systemLidHold } from './lid/system-lid-hold'
import { macSleepMarker } from './lid/mac-sleep-hold'
import { systemRunProgram } from './lid/sleep-permission'
import { macSleepSwitch } from './lid/sleep-switch'
import { spawnProcess } from './process/spawn'
import { setOwnedSecretStore } from './secrets/owned'
import { setClaudeCredentials } from './secrets/claude-credentials'
import { secretsFor } from './secrets/select'
import { SwitchController } from './limits/switch-controller'
import { SignInRecoveryController } from './accounts/sign-in-recovery-controller'
import { LimitHistoryStore } from './limits/limit-history-store'
import { LimitPause, PAUSE_TICK_MS } from './limits/limit-pause'
import { sendWindowMessage } from './limits/window-message'
import { LimitService } from './limits/limit-service'
import { diskFs } from './storage/disk-fs'
import { measureStorage } from './storage/measure'
import { StorageMeter } from './storage/storage-meter'
import { heldDeletes, holdingRoot, recycler } from './held-deletes'
import { renameHeld } from './busy-file'
import { moveToTrash } from './trash'
import { withTilde } from '../shared/home-path'
import { storageFolders } from './storage/storage-folders'
import { buildAdvice } from './storage/advice'
import { branchFacts } from './storage/branch-facts'
import { freeTarget, type FreeDeps } from './storage/free-targets'
import { installHint } from './storage/install-hint'
import { ConsoleDigest } from './dev-server/console-digest'
import { AgentNotes } from './dev-server/agent-notes'
import { DevServerWatch, tcpProbe } from './dev-server/port-watch'
import { StorageCleaner } from './storage/storage-cleaner'
import { cleanupTask } from './finish/cleanup'
import {
  localMergeAtTurnEnd,
  localMergeAtTurnStart,
  type LocalMergeDeps
} from './finish/local-merge'
import { startIdlePull } from './finish/idle-pull'
import { KeyedQueue } from './keyed-queue'
import { stateReconciler } from './state-reconciler'
import { FreezeExpiry } from './accounts/freeze-expiry'
import { claudeSignInWorks, ClaudeUsageReader } from './limits/claude-usage'
import { readCodexUsage } from './limits/codex-usage'
import { usageFailure } from './limits/usage'
import { Notifier } from './notifier'
import { Scheduler } from './schedules/scheduler'
import { attentionBadge } from './attention-badge'
import { startTray, type AppTray } from './tray'
import { onSystemShutdown } from './system-shutdown'
import { installGuards, restoreLaunchers, type GuardLaunchers } from './finish/git-hooks'
import { appDiagnosticsDeps } from './diagnostics/app'
import { exportDiagnostics } from './diagnostics/export'
import { paths } from './paths'
import { CliCheckService } from './selfcheck/service'
import { normaliseEnvNames } from './env/env-names'
import {
  exitTestCopyOnUncaughtException,
  installExitLog,
  recordExit,
  recordRestartProblem,
  readRestartProblems,
  clearRestartProblems
} from './exit-log'
import { appUserModelId, hideTestWindow, present, testHidden } from './presence'
import { userDataFolder } from './user-data-folder'
import { runStartup } from './startup'
import { StartupQuit } from './startup-quit'
import { showBoxOrLog } from './report-box'
import { cleanRetiredSecret } from './retired-integration'
import { StateStore } from './store'
import { deletable, recoveryNotice } from './state-recovery'
import { sweepSpacePartitions } from './space-partitions'
import { systemLocale } from './system-locale'
import {
  languageFollower,
  resolveAppLanguage,
  summaryLanguageName,
  type AppLanguage
} from '../shared/app-language'
import { Orchestrators } from './orchestrator/orchestrators'
import { commitsBetween, isAncestor } from './orchestrator/local-merge'
import { readIsMolyLabSource } from './orchestrator/molylab-source'
import { prepareUpdate, START_CHECK_ENV } from './self-update/prepare'
import { updateLogProjects } from './self-update/candidate'
import { UpdatePreparer } from './self-update/update-preparer'
import {
  beginInstall,
  installOutcome,
  installRecovery,
  keptInstall,
  resumeInstall,
  startGoingBack,
  type Helper
} from './self-update/install-launcher'
import { isQuiet, watchQuiet } from './self-update/quiet'
import { installedApp, updateApp } from './self-update/app-bundle'
import { exists } from './errno'
import { installOnExit } from './self-update/install-on-exit'
import { checkUpdateSignature } from './self-update/update-signature'
import { keptLessons } from '../shared/orchestrator/summaries'
import { OrchestratorWork } from './orchestrator/work'
import { OrchestratorTools } from './orchestrator/tools'
import type { CommandShell } from './orchestrator/command-shell'
import { runProjectTests } from './orchestrator/project-tests'
import { runFullRun } from './orchestrator/full-run'
import { linearSource } from './orchestrator/linear-source'
import { startOptions } from './start-options'
import { cleanAmbientEnv } from './env-hygiene'
import { git, gitRemotes } from './git'
import { flowSession } from './work/flow-session'
import { readRepositoryPulls, runGh } from './pull-requests/reader'
import { PullRequestWatcher } from './pull-requests/watcher'
import { projectGh } from './orchestrator/pull-request'
import { sweepAgentProcesses } from './agents/agent-processes'
import { responsibleBundleId, watchFolderRefusals } from './folder-access/refusal-watch'
import { testSecretStore } from './test-secrets'
import { installCdpGateway } from './preview/cdp/gateway'
import { PreviewTokens } from './preview/cdp/preview-tokens'
import { PreviewLeases } from './preview/cdp/preview-leases'
import { capturePreviewCrop } from './preview/capture'
import { PreviewManager } from './preview/preview-manager'
import { Picker } from './preview/picker/picker'
import { ColorSchemeOverride } from './preview/color-scheme'
import { PinBoard } from './frontend/pins'
import { FrontendBatches } from './frontend/batch'
import { AgentTurns } from './checkpoints/agent-turns'
import { ConsoleErrors } from './frontend/console-errors'
import { DirectEdits } from './frontend/edit-session'
import { ThemeService } from './theme'
import { TaskSources } from './preview/task-sources'
import { byId } from '../shared/by-id'
import type { CompareDeps } from './compare/deps'
import { recoverComparisons } from './compare/recover'
import { CompareTests } from './compare/tests'
import { comparedTurnEnded } from './compare/turns'
import { builtInSpaceRename } from './spaces'
import { LoopbackServer } from './comms/loopback-server'
import { Messenger, registerMessagingTools } from './comms/messenger'
import { isAppCaller, MolylabMcp } from './comms/molylab-mcp'
import { OutsideAppsEndpoint } from './outside-apps/endpoint'
import { OUTSIDE_APPS_ADDRESS_FILE } from '../shared/outside-apps'
import { SIGN_IN_CHECK_INTERVAL_MS } from '../shared/read-cadence'
import { readLinearTicket, registerLinearTools } from './linear/tools'
import { registerJiraTools } from './jira/tools'
import { registerSpaceTools } from './comms/space-tools'
import { registerScriptTools } from './comms/script-tools'
import { linearAccountFor } from './tickets/tickets'

setCopyPlatform(platform)

let quitting = false
const startupQuit = new StartupQuit()
const hidden = testHidden(process.env)
// Set when the app is started once to check that an update opens its window.
const startCheckMarker = process.env[START_CHECK_ENV]
const TICKET_POLL_MS = 2 * 60_000

function prepareWindow(window: BrowserWindow): void {
  if (hidden) hideTestWindow(window, platform)
}

function savedWindow(): SavedWindow | null {
  try {
    return readSavedWindow(paths.windowFile())
  } catch (error) {
    recordExit('Could not read the saved window place', error)
    return null
  }
}

function createWindow(): BrowserWindow {
  const placement = windowPlacement(
    savedWindow(),
    screen.getAllDisplays(),
    screen.getPrimaryDisplay()
  )
  const window = new BrowserWindow({
    ...placement.bounds,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    show: false,
    ...windowChrome(platform, nativeTheme.shouldUseDarkColors ? 'dark' : 'light'),
    title: t('app.name'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      additionalArguments: [
        platformArg(
          rendererPlatform(
            platform,
            app.isPackaged ? undefined : process.env['MOLY_RENDERER_PLATFORM']
          )
        )
      ]
    }
  })
  prepareWindow(window)
  hideMenuBar(window, platform)
  window.once('ready-to-show', () => {
    // Not earlier: on Windows maximize() also shows the window, before its page has painted.
    if (placement.maximized) window.maximize()
    present(window, hidden, platform)
    if (startCheckMarker)
      void writeFile(startCheckMarker, '').then(
        () => app.exit(0),
        () => app.exit(1)
      )
  })
  // The window shows only the app's own page. A reload of that page still goes through, so the dev
  // server can refresh it.
  window.webContents.on('will-navigate', (event) => {
    if (event.url !== window.webContents.getURL()) event.preventDefault()
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  const sendWindowState = (): void =>
    window.webContents.send('moly:event', {
      type: 'window',
      fullScreen: window.isFullScreen(),
      active: window.isVisible() && window.isFocused()
    } satisfies MolyEvent)
  window.webContents.on('did-finish-load', sendWindowState)
  window.on('enter-full-screen', sendWindowState)
  window.on('leave-full-screen', sendWindowState)
  window.on('show', sendWindowState)
  window.on('hide', sendWindowState)
  window.on('focus', sendWindowState)
  window.on('blur', sendWindowState)
  // Closing hides the window: agents keep running until Quit.
  window.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    window.hide()
  })
  return window
}

function loadRenderer(window: BrowserWindow): Promise<void> {
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  return devServerUrl
    ? window.loadURL(devServerUrl)
    : window.loadFile(join(__dirname, '../renderer/index.html'))
}

const NODE_RUNNER = nodeRunner(
  systemSupported && platform === 'mac',
  app.isPackaged,
  process.execPath
)

const INSTALL_HELPER: Helper = {
  script: join(__dirname, 'install-helper.js'),
  execPath: NODE_RUNNER
}

interface SettledInstall {
  // The marker this start writes once its window is up, for the update it is the new version of.
  started: { marker: string; commit: string } | null
  message: string | null
  event: OrchestratorEvent | null
  failed: InstallReport['failed']
}

// Runs before the state is read. A helper still installing keeps this copy out; one that stopped
// midway is started again to finish or undo the install; a finished rollback is told to the author.
// Release copies do this too, as an earlier copy from source may have left the install unfinished.
async function settleInstall(): Promise<'quit' | SettledInstall> {
  const ready = { started: null, message: null, event: null, failed: null }
  // Only a packaged app is installed, and only where Moly updates itself; a start check runs on a
  // throwaway data folder.
  if (!app.isPackaged || !platformSupport(platform).selfUpdate || startCheckMarker) return ready
  const work = paths.installDir()
  try {
    const found = await installRecovery(work)
    switch (found.kind) {
      case 'none':
        return ready
      case 'confirm-start':
        return { ...ready, started: { marker: found.marker, commit: found.commit } }
      case 'wait':
        await dialog.showMessageBox({
          type: 'info',
          message: t('orchestrator.update.install.installing')
        })
        app.exit(0)
        return 'quit'
      case 'resume':
        await resumeInstall({ work, ...INSTALL_HELPER })
        app.exit(0)
        return 'quit'
      case 'rolled-back':
      case 'stuck':
        return { ...ready, ...(await installOutcome(found, new Date().toISOString())) }
    }
  } catch (error) {
    return { ...ready, message: messageOf(error) }
  }
}

// Git for Windows' bash.exe, which Moly runs project commands and agents through there.
async function windowsGitBash(): Promise<string | null> {
  return platform === 'windows'
    ? ((await findGitBashOnPath(await resolveShellPath()))?.bash ?? null)
    : null
}

// After whenReady: before it, Electron on Linux prints an error box to stderr only. A refused start
// writes only its line to the exit log: no state is read, no guard is installed, no window opens.
async function refuseStart(): Promise<boolean> {
  // The state is not read yet, so the refusal speaks the system's language.
  setLanguage(resolveAppLanguage('system', systemLocale()))
  const refusal = startRefusal({
    supported: systemSupported,
    gitBashMissing: platform === 'windows' && (await windowsGitBash()) === null
  })
  if (refusal === null) return false
  const { link } = refusal
  const buttons = link ? [link.label, t('errors.start.quit')] : [t('errors.start.quit')]
  const box = { type: 'error', title: t('app.name'), message: refusal.message, buttons } as const
  if (hidden) await showBoxOrLog(box, hidden)
  else {
    recordExit(refusal.message)
    const { response } = await dialog.showMessageBox(box)
    if (link && response === 0) await openExternalLogged('start-error', 'web-link', link.url)
  }
  app.exit(1)
  return true
}

async function start(): Promise<void> {
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })
  await app.whenReady()
  // Before anything shows the name: the Keychain name set at the bottom of this file lasts until ready.
  app.setName(appName)
  if (await refuseStart()) return
  // The app bundle holds the camera and microphone entitlements for agents; its own pages never
  // capture, and Electron would otherwise grant them every media request.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) =>
    callback(permission !== 'media')
  )
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission !== 'media')
  if (hidden) app.dock?.hide()
  const secrets = secretsFor(platform, {
    vaultFile: paths.secretsVault(),
    crypto: {
      available: () => safeStorage.isEncryptionAvailable(),
      seal: (text) => safeStorage.encryptString(text),
      open: (sealed) => safeStorage.decryptString(sealed)
    },
    claudeBase: paths.claudeBase(),
    test: testSecretStore(process.env, paths.userData())
  })
  setOwnedSecretStore(secrets.owned)
  setClaudeCredentials(secrets.claude)
  const install = await settleInstall()
  if (install === 'quit') return
  const recycle = recycler((path) => shell.trashItem(path))
  const trash = (path: string): Promise<string> => moveToTrash(path, paths.trash())
  const held =
    platform === 'windows'
      ? heldDeletes({
          rootFor: (path) => holdingRoot(path, paths.molyHome()),
          homeRoot: holdingRoot(paths.molyHome(), paths.molyHome()),
          manifestFile: paths.heldDeletesFile(),
          recycle,
          rename: renameHeld,
          newSlot: randomUUID
        })
      : null
  // Before the window and the skills scan, so a pack deleted last run never shows again for a moment.
  await held?.recycleAll()
  const window = createWindow()
  const launchers: GuardLaunchers = {
    system:
      platform === 'windows'
        ? { platform, noPromptFile: paths.noPrompt(), noBrowserFile: paths.noBrowser() }
        : { platform },
    shimsDir: paths.shimsDir(),
    codexWrapperFile: paths.codexWrapper(),
    policy: { runner: NODE_RUNNER, script: join(__dirname, 'guard-policy.js') }
  }
  await installGuards({
    ...launchers,
    hooksDir: paths.gitHooksDir(),
    hookSource: join(app.getAppPath(), 'resources/git-hooks/molylab-hook'),
    codexRulesSource: join(app.getAppPath(), 'resources/codex/molylab.rules'),
    codexRulesFile: paths.codexRulesFile()
  })
  const mcpSecretsRetired = await migrateMcpState(paths.stateFile())
  const store = new StateStore(paths.stateFile())
  const startLanguage = store.get().settings.language
  const nameBuiltInSpace = (language: AppLanguage): void => {
    const rename = builtInSpaceRename(store.get().spaces, language)
    if (rename === null) return
    store.update((draft) => {
      byId(draft.spaces, rename.id, 'space').name = rename.name
    })
  }
  const startShown = resolveAppLanguage(startLanguage, systemLocale())
  setLanguage(startShown)
  nameBuiltInSpace(startShown)
  await sweepAgentProcesses(store, platform)
  await sweepSpacePartitions(store, platform).catch((error: unknown) =>
    recordExit('Could not clean up browser data folders', error)
  )
  const showWindow = (): void => present(window, hidden, platform)
  const paintWindow = (resolved: ResolvedTheme): void => {
    window.setBackgroundColor(WINDOW_BACKGROUND[resolved])
    paintCaption(window, platform, resolved)
  }
  let leaving = false
  const shownErrors = new Set<string>()
  function showError(message: string): void {
    // A sheet on the window: an app-modal box would freeze the main process, quit included.
    void showBoxOrLog({ type: 'error', title: t('app.name'), message }, hidden, (box) =>
      dialog.showMessageBox(window, box)
    )
  }
  function reportOnce(message: string): void {
    if (shownErrors.has(message)) return
    shownErrors.add(message)
    recordExit(message)
    if (leaving) {
      if (!keepRestartProblem(message)) {
        showError(`${t('restart.problemsSaveFailed')}\n\n${message}`)
      }
    } else showError(message)
  }
  function keepRestartProblem(message: string): boolean {
    try {
      recordRestartProblem(message)
      return true
    } catch (error) {
      recordExit(messageOf(error), error)
      return false
    }
  }
  await cleanRetiredSecret(paths.userData()).catch((error: unknown) => reportOnce(messageOf(error)))
  if (!mcpSecretsRetired) reportOnce(t('errors.mcp.migrationCleanupFailed'))
  if (install.message) reportOnce(install.message)
  store.onWriteFailed((error) => reportOnce(error.message))
  const windowMemory = rememberWindow({
    window,
    file: paths.windowFile(),
    displayIdOf: (bounds) => screen.getDisplayMatching(bounds).id,
    failed: (error) => reportOnce(t('errors.windowPlaceNotSaved', { detail: messageOf(error) }))
  })
  let updatePreparer: UpdatePreparer | null = null
  const failedInstall = new FailedInstall(join(paths.updatesDir(), 'install-failed'))
  await failedInstall.load().catch((error: unknown) => reportOnce(messageOf(error)))
  if (install.failed)
    await failedInstall
      .record(install.failed.commit, install.failed.reason)
      .catch((error: unknown) => reportOnce(messageOf(error)))
  const failedRelease = new FailedInstall(join(paths.updatesDir(), 'release-install-failed'))
  const readyUpdate = (): ReadyUpdate | null => {
    const ready = updatePreparer?.ready
    if (!ready) return null
    const failure = failedInstall.reasonFor(ready.commit)
    return { shortCommit: shortCommit(ready.commit), tasks: ready.tasks, failure }
  }
  const orchestrators = new Orchestrators({
    dir: paths.orchestratorsDir(),
    agentsOf: (projectId) => spaceAgents(store.get(), projectId),
    report: reportOnce,
    linearConnected: (projectId) => linearAccountFor(store.get(), projectId) !== null,
    changed: (state) => {
      emit({ type: 'orchestrator', state })
      updatePreparer?.changed(state)
    }
  })
  orchestrators.reconcile(store.get().projects.map(({ id }) => id))
  const logUpdate = (event: OrchestratorEvent): void => {
    for (const projectId of updateLogProjects(orchestrators.all()))
      orchestrators.dispatch(projectId, event)
  }
  if (install.event) logUpdate(install.event)
  const updates = updateSource({
    packaged: app.isPackaged,
    release: RUNNING_BUILD.release === true,
    selfUpdate: platformSupport(platform).selfUpdate
  })
  if (updates === 'source') {
    const runningApp = installedApp(process.execPath)
    updatePreparer = new UpdatePreparer({
      running: RUNNING_COMMIT,
      updatesDir: paths.updatesDir(),
      orchestrators,
      repoPath: (projectId) => byId(store.get().projects, projectId, 'project').repoPath,
      isOwnSource: readIsMolyLabSource,
      isAncestor,
      commitsBetween,
      env: async () => cleanAmbientEnv(await resolveShellEnv()),
      prepare: (job) => prepareUpdate({ ...job, runningApp }),
      report: reportOnce,
      offered: () => emit({ type: 'update-ready', update: readyUpdate() })
    })
  }
  const linearAccounts = new LinearAccounts({
    store,
    refreshIdentities: () => manager.refreshIdentities(),
    report: reportOnce
  })
  try {
    await linearAccounts.migrate()
  } catch {
    reportOnce(t('linear.accounts.migrationFailed'))
  }
  const jiraAccounts = new JiraAccounts({
    store,
    refreshIdentities: () => manager.refreshIdentities()
  })
  const projectSecrets = new ProjectSecrets({
    store,
    refreshIdentities: () => manager.refreshIdentities()
  })
  const keepAwake = new KeepAwake({
    hold: platform === 'windows' ? blockerHold(powerSaveBlocker) : caffeinateHold(spawnProcess),
    onError: reportOnce
  })
  keepAwake.setMode(store.get().settings.keepAwake)
  const lidHold = systemLidHold({
    platform,
    // Whole ms, as a holder file and the watchdog's arguments hold the start.
    self: { pid: process.pid, startedAt: Math.round(Date.now() - process.uptime() * 1000) },
    watchdogScript: join(__dirname, 'lid-watchdog.js'),
    nodeRunner: NODE_RUNNER,
    startLog: startLogPath(),
    writeLog: appendStartLog,
    powerSource: () => (powerMonitor.isOnBatteryPower() ? 'dc' : 'ac'),
    publish: (status) => emit({ type: 'lid-status', status }),
    onError: reportOnce
  })
  const sleepSwitch = macSleepSwitch({
    run: systemRunProgram,
    marker: macSleepMarker(),
    allowedNow: () => lidHold.retry(),
    removedNow: () => lidHold.putBack()
  })
  // Only a Mac's hold depends on the power source: Windows keeps a lid action for each.
  const lidOnBattery = (): void => lidHold.powerChanged('dc')
  const lidOnAdapter = (): void => lidHold.powerChanged('ac')
  if (platform === 'mac') {
    powerMonitor.on('on-battery', lidOnBattery)
    powerMonitor.on('on-ac', lidOnAdapter)
  }
  const readBusyCores = cpuLoad(os.cpus, Date.now)
  const machineReads = {
    load: platform === 'windows' ? readBusyCores : osLoad,
    busyCores: readBusyCores,
    memoryUsedPct: () => memoryProbe.usedPct()
  }
  const machine = readMachine()
  const machineStatus = new MachineStatusPublisher(machine, (status) =>
    emit({ type: 'machine-status', status })
  )
  const heavyWork = new HeavyWork(machine, machineReads)
  const machineProbe = new MachineProbe({
    ...machineReads,
    sampled: (reading) => {
      heavyWork.sampled(reading)
      machineStatus.sampled(reading)
    }
  })
  machineProbe.start()
  let appTray: AppTray | null = null
  // An image path that does not load gives an empty image, not an error.
  const windowsIcon = (file: string): NativeImage => {
    const image = nativeImage.createFromPath(join(app.getAppPath(), 'resources/windows', file))
    if (image.isEmpty()) reportOnce(t('errors.appFileMissing', { file }))
    return image
  }
  const notifier = new Notifier({
    store,
    // An unseen window is never focused; counting it as focused keeps native banners off the
    // author's screen.
    isFocused: () => hidden || window.isFocused(),
    setBadge: attentionBadge(platform, {
      dock: app.dock,
      window,
      dot: () => windowsIcon('attention.png'),
      tray: () => appTray
    }),
    show: ({ title, body, sessionId }) => {
      const notification = new Notification({ title, body })
      notification.once('click', () => {
        showWindow()
        if (sessionId) emit({ type: 'focus-session', sessionId })
      })
      notification.once('failed', () => {
        reportOnce(t('errors.notificationFailed'))
      })
      notification.show()
    }
  })
  const lateObservers: ((event: MolyEvent) => void)[] = []
  const emit = (event: MolyEvent): void => {
    for (const observe of lateObservers) observe(event)
    notifier.observe(event)
    if (event.type === 'theme') paintWindow(event.resolved)
    if (event.type === 'state') {
      keepAwake.onSessionsChanged(sessionsKeepAwake(event.state.sessions))
      keepAwake.setMode(event.state.settings.keepAwake)
      lidHold.onState(sessionsKeepAwake(event.state.sessions), event.state.settings)
    }
    if (!window.isDestroyed()) window.webContents.send('moly:event', event)
  }
  // Only once emit exists, which a restore publishes through.
  let lidPutBack = lidHold.restoreLeftOver()
  lidHold.onState(sessionsKeepAwake(store.get().sessions), store.get().settings)
  window.webContents.on('did-finish-load', () => {
    emit({ type: 'auto-ceiling', ceiling: heavyWork.autoCeiling() })
    const status = machineStatus.current()
    if (status) emit({ type: 'machine-status', status })
    emit({ type: 'lid-status', status: lidHold.current() })
    if (lidPutBack) emit({ type: 'lid-put-back', putBack: lidPutBack })
    lidPutBack = null
  })
  // Only once emit exists: an update prepared before the restart is offered at the first look.
  for (const state of orchestrators.all()) updatePreparer?.changed(state)
  const previews = new PreviewManager({
    store,
    emit,
    hostWindow: () => window,
    showWindow: (window) => {
      prepareWindow(window)
      present(window, hidden, platform)
    }
  })
  const taskOfSession = (sessionId: string): string =>
    byId(store.get().sessions, sessionId, 'session').taskId
  const sources = new TaskSources({
    task: (sessionId) => byId(store.get().tasks, taskOfSession(sessionId), 'task'),
    gitEnv: (projectId) => gitEnv(projectId),
    pageUrl: (sessionId) => previews.get(sessionId)?.url ?? null
  })
  const colorScheme = new ColorSchemeOverride({
    webContentsFor: (sessionId) => previews.webContentsFor(sessionId),
    emit
  })
  const picker = new Picker({
    webContentsFor: (sessionId) => previews.webContentsFor(sessionId),
    onPoll: (sessionId, poll, dropped) => pins.onPoll(sessionId, poll, dropped),
    onPatched: (sessionId, editId, generation) => edits.onPatched(sessionId, editId, generation),
    onReset: (sessionId, generation) => {
      sources.reset(sessionId)
      pins.onReset(sessionId, generation)
      edits.onReset(sessionId, generation)
    },
    onStall: (sessionId) => pins.onStall(sessionId),
    onClosed: (sessionId) => pins.onClosed(sessionId)
  })
  const pins = new PinBoard({
    picker,
    emit,
    focusPreview: (sessionId) => previews.webContentsFor(sessionId)?.focus(),
    locate: (sessionId, element, servedFrom) => sources.locate(sessionId, element, servedFrom),
    capture: (sessionId, box, viewport, max) => {
      const wc = previews.webContentsFor(sessionId)
      if (!wc) throw new Error(t('frontend.noPreview'))
      return capturePreviewCrop(wc, box, viewport, max)
    }
  })
  const theme = new ThemeService({ store, emit, native: nativeTheme })
  paintWindow(theme.resolved())
  app.on('will-quit', () => {
    theme.dispose()
    keepAwake.dispose()
    powerMonitor.removeListener('on-battery', lidOnBattery)
    powerMonitor.removeListener('on-ac', lidOnAdapter)
    sleepSwitch.dispose()
    lidHold.dispose()
    machineProbe.dispose()
  })
  // A failed lookup is not kept, so installing or updating gh needs no restart.
  let gh: Promise<CliCommand> | undefined
  const findGh = (): Promise<CliCommand> =>
    (gh ??= resolveShellPath()
      .then(requireGh)
      .catch((error: unknown) => {
        gh = undefined
        throw error
      }))
  const launchDeps: Partial<LaunchDeps> = {
    language: () => summaryLanguageName(store.get().settings, systemLocale()),
    lessons: (projectId) =>
      orchestrators.canAct(projectId) ? keptLessons(orchestrators.get(projectId)) : [],
    taskSpec: (molyTaskId) => {
      const molyTask = store.get().tasks.find(({ id }) => id === molyTaskId)
      if (!molyTask) return undefined
      const board = orchestrators.all().find(({ projectId }) => projectId === molyTask.projectId)
      if (!board) return undefined
      const task = board.tasks.find((task) => task.molyTaskId === molyTaskId)
      if (!task) return undefined
      const goal = board.goals.find(({ id }) => id === task.goalId)
      return {
        goal: goal?.text ?? '',
        ticket: goal?.source.kind === 'ticket' ? goal.source.ticket.id : undefined,
        outcome: task.outcome,
        approach: task.approach
      }
    },
    gh: findGh,
    ghToken: recentGhTokens(async (dir, login) =>
      ghAuthToken(await findGh(), dir, login, await resolveShellEnv())
    )
  }
  const gitEnv = (projectId: string): Promise<NodeJS.ProcessEnv> =>
    projectGitEnv(store.get(), projectId, launchDeps)
  const appVersion = app.getVersion()
  const renewClaudeLogin = async (
    configDir: string | null,
    signal?: AbortSignal
  ): Promise<void> => {
    const pathValue = await resolveShellPath()
    const cli = await requireCli('claude', pathValue)
    await renewClaudeSignIn(cli, configDir, { ...process.env, PATH: pathValue }, signal)
  }
  const claudeUsage = new ClaudeUsageReader({ appVersion, renewSignIn: renewClaudeLogin })
  const limits = new LimitService({
    store,
    emit,
    startWindow: async (account, signal) => {
      const pathValue = await resolveShellPath()
      const cli = await requireCli(account.vendor, pathValue)
      await sendWindowMessage(account, { cli, pathValue, signal })
    },
    needsSignIn: (id): boolean => accounts.needsSignIn(id),
    readClaude: (target, signal) => claudeUsage.read(target, signal),
    readCodex: async (target, signal) => {
      const pathValue = await resolveShellPath()
      const codex = await findCliOnPath('codex', pathValue)
      if (!codex) return usageFailure('codexMissing')
      const cwd = paths.probeCwd()
      await mkdir(cwd, { recursive: true })
      return readCodexUsage(target, {
        signal,
        appVersion,
        codex,
        pathValue,
        cwd
      })
    }
  })
  const folders = storageFolders(platform)
  const storage = new StorageMeter({
    measure: () => measureStorage(diskFs, folders.measure),
    places: folders.places,
    openTargets: folders.open,
    openPath: (path) => openFolderLogged('storage', path),
    stuckDeletes: () =>
      held?.stuck().map((path) => withTilde(path, paths.realHome(), platform)) ?? [],
    emit: (report) => emit({ type: 'storage', report })
  })
  const wakeWindows = (): void => limits.wake()
  powerMonitor.on('resume', wakeWindows)
  const images = new PromptImageStash(paths.promptImagesDir())
  const skillUpdatesAbort = new AbortController()
  const skillImportEnv = async (): Promise<NodeJS.ProcessEnv> =>
    gitIdentityEnv(await resolveShellEnv(), EMPTY_IDENTITY, { github: null })
  const skills = placementService(
    () => store.get(),
    skillImportEnv,
    (snapshot) => emit({ type: 'skill-updates', snapshot }),
    skillUpdatesAbort.signal,
    resolveShellEnv
  )
  const conversations = openConversationIndex(paths.conversationIndex())
  const manager = new SessionManager({
    conversations,
    agentLogs: {
      target: async (state, session) =>
        agentLogTarget(state, session, {
          claudeBase: paths.claudeBase(),
          codexBase: paths.codexBase()
        }),
      remove: async (target, o) => {
        if (target.agent === 'claude') {
          const accountDirs = await listClaudeAccountDirs(store.get())
          await removeClaudeLog(claudeHomes(target.historyBase, accountDirs), target.id, o)
          return
        }
        if (target.agent === 'grok') {
          await deleteGrokSession(target, o)
          return
        }
        const pathValue = await resolveShellPath()
        await deleteCodexThread(target, {
          ...o,
          codex: await findCliOnPath('codex', pathValue),
          pathValue,
          appVersion: app.getVersion(),
          cwd: paths.probeCwd()
        })
      }
    },
    isOnline: () => net.isOnline(),
    memoryUsedPct: () => memoryProbe.usedPct(),
    images,
    limits,
    skillFlows: () => readSkillFlows(paths.skillsLibrary()),
    placeInSpace: (spaceId, names) => skills.placeInSpace(spaceId, names),
    store,
    notifier,
    pathValue: resolveShellPath,
    restoreLaunchers: () => restoreLaunchers(launchers),
    worktreeRoot: paths.worktreeRoot(),
    handoffsDir: paths.handoffsDir(),
    emit,
    gitEnv,
    launchDeps,
    nodeRunner: NODE_RUNNER,
    startLog: appendStartLog
  })
  if (platform === 'mac') {
    const stopRefusalWatch = watchFolderRefusals({
      bundleId: responsibleBundleId(app.isPackaged),
      onRefusal: ({ service, accessingPath, loggedAt }, group) => {
        if (group === null || !manager.folderAccessRefused(group, { service, loggedAt }))
          console.warn('macOS refused a process outside any agent session', {
            service,
            program: basename(accessingPath)
          })
      }
    })
    app.on('will-quit', stopRefusalWatch)
  }
  const loopback = new LoopbackServer()
  await loopback.start()
  const previewTokens = new PreviewTokens()
  launchDeps.preview = {
    tokens: previewTokens,
    port: loopback.port,
    launcherPath: join(__dirname, 'preview-driver-launcher.js'),
    binPath: resolvePackageBin('chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js'),
    nodePath: NODE_RUNNER
  }
  const previewLeases = new PreviewLeases({
    onChange: (sessionId, holder) => previews.setDriver(sessionId, holder)
  })
  const stopPreviewRelease = manager.onTurnEnd(({ sessionId, started }) => {
    if (started) previewLeases.releaseSession(sessionId)
  })
  installCdpGateway(loopback, loopback.port, {
    previews,
    tokens: previewTokens,
    leases: previewLeases
  })
  const commandStats = new CommandStats(dirname(paths.stateFile()))
  await commandStats.load().catch((error: unknown) => reportOnce(messageOf(error)))
  const molylabMcp = new MolylabMcp({ server: loopback, store, sessions: manager })
  molylabMcp.commands.onDispatched((event) => {
    const caller = event.caller
    // Counters are per session kind; an app has no session.
    if (isAppCaller(caller)) return
    const state = store.get()
    const session = state.sessions.find(({ id }) => id === caller.callerSessionId)
    const task = state.tasks.find(({ id }) => id === session?.taskId)
    const recorded = task ? orchestrators.recordedSession(task.projectId) : null
    commandStats.record(event, sessionKind(state, session, recorded))
  })
  launchDeps.molylabMcp = molylabMcp
  const messenger = new Messenger({ store, sessions: manager, limits })
  registerConversationCommands(molylabMcp, store, conversations)
  registerMessagingTools(molylabMcp, messenger)
  registerLinearTools(molylabMcp, { store })
  registerJiraTools(molylabMcp, { store })
  registerScriptTools(molylabMcp, join(__dirname, 'script-worker.js'))
  const outsideApps = new OutsideAppsEndpoint({
    server: loopback,
    store,
    mcp: molylabMcp,
    addressFile: join(paths.userData(), OUTSIDE_APPS_ADDRESS_FILE),
    failed: (error) => reportOnce(t('outsideApps.addressFailed', { error: messageOf(error) }))
  })
  void outsideApps.reconcile(store.get().outsideApps.enabled)
  const higgsfield = new HiggsfieldConnections({
    store,
    openBrowser: (url) => openBrowserLink(url, 'sign-in'),
    changed: () => manager.refreshIdentities()
  })
  molylabMcp.registerRemoteTools({
    accepts: allowedHiggsfieldTool,
    list: (ctx) => higgsfield.list(ctx.spaceId),
    call: async (ctx, name, input, signal, toolCallId) => {
      const result = await higgsfield.call(ctx.spaceId, name, input, signal)
      if (toolCallId)
        manager.attachToolMedia(
          ctx.callerSessionId,
          toolCallId,
          finishedHiggsfieldResults(name, result)
        )
      return result
    }
  })
  const switchController = new SwitchController({
    store,
    sessions: manager,
    limits,
    needsSignIn: (id): boolean => accounts.needsSignIn(id),
    emit
  })
  const limitPause = new LimitPause({
    store,
    sessions: manager,
    limits,
    notifier,
    resumeElsewhere: (id) => switchController.resumeElsewhere(id)
  })
  const stopLimitPause = manager.onTurnEnd((event) => limitPause.onTurnEnd(event))
  const limitHistory = new LimitHistoryStore({
    file: paths.limitHistoryFile(),
    accountIds: () => store.get().aiAccounts.map(({ id }) => id),
    report: reportOnce
  })
  await limitHistory.load()
  const stopLimitRecheck = limits.onUpdate(() => {
    try {
      limitHistory.record(limits.all())
    } catch (error) {
      reportOnce(messageOf(error))
    }
    try {
      limitPause.recheck()
    } catch (error) {
      reportOnce(messageOf(error))
    }
  })
  const stopSwitchController = manager.onTurnEnd((event) => switchController.onTurnEnd(event))
  const stopSpawnedNotifications = manager.onTurnEnd((event) => notifier.onTurnEnd(event))
  // CI keeps test runners from staying on to watch for changes.
  const testEnv = async (): Promise<NodeJS.ProcessEnv> => ({
    ...cleanAmbientEnv(await resolveShellEnv()),
    CI: '1'
  })
  const commandShell = async (): Promise<CommandShell> => ({
    platform,
    bash: await windowsGitBash()
  })
  const orchestratorWork = new OrchestratorWork({
    log: recordExit,
    orchestrators,
    state: () => store.get(),
    sessions: manager,
    limits,
    startOptions: (projectId, agent) => startOptions(store.get(), limits, { projectId, agent }),
    gitEnv,
    testEnv,
    commandShell,
    runTests: runProjectTests,
    runFullRun,
    report: reportOnce,
    heavyWork,
    reportMachineHeld: (projectId, hold) => emit({ type: 'orchestrator-held', projectId, hold }),
    publishTestProgress: (progress) => emit({ type: 'test-progress', progress }),
    dropLimitWait: (sessionId) => limitPause.drop(sessionId),
    skillFlows: () => readSkillFlows(paths.skillsLibrary()),
    // Set up below, after the checker sessions, before any turn can end.
    checks: {
      built: (builderId, task, recheck) => taskChecks.built(builderId, task, recheck),
      round: (builderId) => taskChecks.round(builderId),
      testsFixed: (builderId) => taskChecks.testsFixed(builderId),
      resolved: (builderId, task, from) => taskChecks.resolved(builderId, task, from)
    },
    linear: linearSource({
      state: () => store.get(),
      // Only a test harness may point the key somewhere else.
      endpoint: hidden ? process.env['MOLY_LINEAR_ENDPOINT'] : undefined
    }),
    pullRequests: async (projectId) =>
      projectGh(
        byId(store.get().projects, projectId, 'project').repoPath,
        await gitEnv(projectId),
        async () => findCliOnPath('gh', await resolveShellPath())
      ),
    // Set up below, before any pull request can open.
    readPulls: (projectId) => pullRequests.readNow(projectId),
    // A task put aside and a stopped queue both wait for the author, so they go with the waiting banners.
    notify: (title, body) => notifier.notify({ type: 'waiting', sessionId: null, title, body })
  })
  const projectIds = (): string[] => store.get().projects.map(({ id }) => id)
  let awake = true
  let online = net.isOnline()
  const checkRecovery = (): void => {
    const nowOnline = net.isOnline()
    manager.setRecoveryAvailability(nowOnline, awake)
    if (nowOnline && !online) void orchestratorWork.connectionBack(projectIds())
    online = nowOnline
  }
  const suspendRecovery = (): void => {
    awake = false
    checkRecovery()
  }
  const wakeRecovery = (): void => {
    awake = true
    checkRecovery()
  }
  powerMonitor.on('suspend', suspendRecovery)
  powerMonitor.on('resume', wakeRecovery)
  const recoveryTimer = setInterval(checkRecovery, 2000)
  checkRecovery()
  const tickets = setInterval(() => {
    void orchestratorWork.checkSources(store.get().projects.map(({ id }) => id))
  }, TICKET_POLL_MS)
  // Before the tools exist, so the sweep never deletes the temporary file of a report being saved.
  await manager.checks
    .sweep(store.get().sessions, (names) => deletable(store, 'checks', names))
    .catch((error: unknown) => console.error('Sweeping checks files failed', error))
  void manager
    .indexConversations()
    .catch((error: unknown) => console.error('Indexing conversations failed', messageOf(error)))
  const skillStats = new SkillStats(store.checksDirectory)
  const continuing = (id: string): boolean =>
    manager.isContinuing(id) || switchController.isSwitching(id)
  const checkSessions = new CheckSessions({
    store,
    sessions: manager,
    startOptions: (projectId, agent) => startOptions(store.get(), limits, { projectId, agent }),
    continuing,
    fixingTests: (builderId: string): boolean => orchestratorWork.fixingTests(builderId),
    whoReviews: (builderId): Run | null => orchestratorWork.whoReviews(builderId),
    startableAgents: (projectId) => startableAgents(store.get(), projectId),
    agentsSeeing: (projectId, skills) => agentsSeeingSkills(store.get(), projectId, skills)
  })
  const stopCheckTurns = manager.onTurnEnd((event) => checkSessions.turnEnded(event))
  // After the checker sessions, so a checker that gave up at this turn end no longer holds its check.
  const stopOrchestratorTurns = manager.onTurnEnd((event) => orchestratorWork.onTurnEnd(event))
  lateObservers.push((event) => {
    if (event.type === 'session-status' && event.status !== 'running')
      orchestratorWork.sessionSettled(event.sessionId)
  })
  const stopFastStarts = manager.beforeStart((sessionId) =>
    orchestratorWork.fastStartOptions(sessionId)
  )
  const localMerge: LocalMergeDeps = {
    store,
    sessions: manager,
    orchestrators,
    handOver: (sessionId, way, built) => orchestratorWork.give(sessionId, way, built),
    gitEnv,
    report: reportOnce,
    queue: new KeyedQueue()
  }
  const stopLocalMergeStarts = manager.beforeDispatch(async (id) => {
    localMergeAtTurnStart(localMerge, id)
  })
  const stopLocalMergeTurns = manager.onTurnEnd((event) => {
    void localMergeAtTurnEnd(localMerge, event)
  })
  const compareTests = new CompareTests({
    store,
    gitEnv,
    report: reportOnce,
    runTests: runProjectTests,
    testEnv,
    commandShell,
    heavyWork
  })
  const compare: CompareDeps = {
    store,
    sessions: manager,
    localMerge,
    startOptions: (input) => startOptions(store.get(), limits, input),
    dropLimitWait: (sessionId) => limitPause.drop(sessionId),
    gitEnv,
    report: reportOnce,
    tests: compareTests,
    queue: new KeyedQueue()
  }
  const stopComparedTurns = manager.onTurnEnd((event) => {
    void comparedTurnEnded(compare, event)
  })
  const stopIdlePull = startIdlePull(localMerge, (message) =>
    console.error('Pulling the folder branch into an idle task failed', message)
  )
  const stopOrchestratorStarts = manager.beforeDispatch(async (id) =>
    orchestratorWork.turnStarted(id)
  )
  const stopOrchestratorQuestions = manager.onQuestionChange((sessionId, change) => {
    if ('asked' in change) orchestratorWork.questionAsked(sessionId, change.asked)
    else orchestratorWork.questionAnswered(change.answered.id, change.answered.answer)
  })
  const stopCheckRemoval = manager.onRemoved(() => void checkSessions.sweep())
  const worktreeHead = async (sessionId: string): Promise<string | null> => {
    const task = flowSession(store.get(), sessionId)?.task
    if (!task) return null
    try {
      const env = await gitEnv(task.projectId)
      // A snapshot of the tracked changes not committed yet, so the checks cover them; the head when there are none.
      const snapshot = (await git(task.worktreePath, ['stash', 'create'], env)).trim()
      return (
        snapshot || (await git(task.worktreePath, ['rev-parse', '--verify', 'HEAD'], env)).trim()
      )
    } catch (error) {
      console.error('Reading the worktree head failed', error)
      return null
    }
  }
  const taskChecks = new TaskChecks({
    store,
    checks: manager.checks,
    stats: skillStats,
    checkers: checkSessions,
    head: worktreeHead
  })
  new WorkTools({
    store,
    checks: manager.checks,
    stats: skillStats,
    head: worktreeHead,
    checkers: {
      start: (builderId, itemId) => checkSessions.start(builderId, itemId),
      // A plan's check moves its goal on before the remarks reach the planner, so the planner's new
      // plan always finds its goal waiting for one, and a plan held or used gets no remarks.
      reported: async (checkerId, builderId, changed) => {
        if (await orchestratorWork.planChecked(builderId))
          await checkSessions.reported(checkerId, builderId, changed)
      }
    }
  }).register(molylabMcp)
  const orchestratorTools = new OrchestratorTools({
    store,
    orchestrators,
    work: orchestratorWork,
    sessions: manager,
    readTicket: (projectId, key) => readLinearTicket({ store }, projectId, key),
    readyCommit: () => updatePreparer?.ready?.commit ?? null,
    softRestart: () => void quit.request('restart')
  })
  orchestratorTools.register(molylabMcp)
  const stopAuthorTurns = manager.beforeTurn((sessionId, origins) => {
    orchestratorTools.turnStarted(sessionId, origins.includes('user'))
    return []
  })
  const workPanel = new WorkPanel({
    store,
    checks: manager.checks,
    stats: skillStats,
    sessions: manager,
    checkers: checkSessions,
    fixingTests: (builderId) => orchestratorWork.fixingTests(builderId),
    placeInSpace: (spaceId, names) => skills.placeInSpace(spaceId, names),
    itemChanged: (sessionId) => orchestratorWork.itemChanged(sessionId)
  })
  const workWatch = new WorkWatch({
    store,
    sessions: manager,
    gitEnv,
    continuing,
    itemStuck: (sessionId) => orchestratorWork.itemChanged(sessionId)
  })
  // After the switch controller, so a switch it starts at this turn end holds the nudge back.
  const stopWorkTurns = manager.onTurnEnd((event) => workWatch.turnEnded(event))
  const stopWorkStarts = manager.beforeDispatch((id) => workWatch.turnStarted(id))
  const stopWorkCalls = manager.onToolCall(workWatch.toolCall)
  const stopWorkRemoval = manager.onRemoved((ids) => workWatch.forget(ids))
  const media = new MediaStore({
    root: paths.mediaDir(),
    sessionExists: (id) => store.get().sessions.some((session) => session.id === id)
  })
  protocol.handle(MEDIA_SCHEME, (request) => media.serve(request))
  void media.sweep(new Set(store.get().sessions.map(({ id }) => id)), (names) =>
    deletable(store, 'media', names)
  )
  const stopMediaRemoval = manager.onRemoved((ids) => void media.forget(ids))
  const pullRequests = new PullRequestWatcher({
    state: () => store.get(),
    read: (project) =>
      readRepositoryPulls(project, {
        remotes: async (repoPath) => gitRemotes(repoPath, cleanAmbientEnv(await resolveShellEnv())),
        gh: async () => findCliOnPath('gh', await resolveShellPath()),
        gitEnv,
        run: runGh
      }),
    focused: () => window.isFocused(),
    followed: (projectId) => orchestratorWork.sentBranches(projectId),
    emit: (view) => {
      emit({ type: 'pull-requests', view })
      void orchestratorWork.pullsRead(view)
    }
  })
  registerSpaceTools(molylabMcp, {
    store,
    attention: manager,
    pulls: () => pullRequests.current()
  })
  const stopPullTurns = manager.onTurnEnd(({ sessionId }) => pullRequests.turnEnded(sessionId))
  const stopPullCalls = manager.onToolCall((sessionId, update) =>
    pullRequests.toolCalled(sessionId, update.rawInput)
  )
  const pullFocus = (): void => pullRequests.focusChanged()
  window.on('focus', pullFocus)
  window.on('blur', pullFocus)
  window.webContents.on('did-finish-load', () => pullRequests.publish())
  pullRequests.start()
  const checkPaused = (): void => {
    void limitPause.tick().catch((error: unknown) => reportOnce(messageOf(error)))
  }
  const stopSessionExpiry = startSessionExpiry(
    () => manager.expirePreviousSessions(),
    (error) => reportOnce(messageOf(error))
  )
  const pauseTimer = setInterval(checkPaused, PAUSE_TICK_MS)
  powerMonitor.on('resume', checkPaused)
  const scheduler = new Scheduler({
    store,
    sessions: manager,
    limits,
    notify: (notification) => notifier.notify(notification),
    power: powerMonitor,
    failed: (error) => reportOnce(messageOf(error))
  })
  scheduler.start()
  // A reloaded renderer starts with no chats, and the append events only extend an item it holds.
  const releasePromptEdits = (): void => {
    void manager.releasePromptEdits().catch((error: unknown) => reportOnce(messageOf(error)))
  }
  window.webContents.on('did-finish-load', () => {
    releasePromptEdits()
    manager.publishTranscripts()
  })
  window.webContents.on('render-process-gone', releasePromptEdits)
  const cliCheck = new CliCheckService({
    store,
    pathValue: resolveShellPath,
    freshPathValue: refreshShellPath,
    nodeRunner: NODE_RUNNER,
    emit,
    health: () => accounts.checkHealth(),
    limits,
    molylabMcp
  })
  const cliInstall = new CliInstallService({
    platform,
    installer: (agent) => installerCommand(agent, normaliseEnvNames(process.env, platform)),
    refresh: (agent) => cliCheck.refresh(agent),
    emit
  })
  // A test run starts the fake agent and must never touch the machine's real CLIs.
  const cliUpdater = process.env['MOLY_AGENT_COMMAND']?.trim()
    ? null
    : new CliUpdater({
        platform,
        store,
        runner: processChannelRunner(),
        shellEnv: async () => ({
          ...cleanAmbientEnv(await resolveShellEnv()),
          PATH: await refreshShellPath()
        }),
        findCli: findCliOnPath,
        readVersion: readCliVersion,
        minimumVersion,
        installedVersion: async (agent) =>
          (await readOneCli(agent, await resolveShellPath())).version,
        busy: (agent) =>
          manager.agentBusy(agent) || cliCheck.isRunning() || cliInstall.installing(agent),
        whenCliFree: async (agent) => {
          await Promise.all([cliCheck.settled(), cliInstall.settled(agent)])
        },
        restartSessions: (agent, install, deadlineMs) =>
          manager.restartAgentForUpdate(agent, install, deadlineMs),
        holdStarts: (agent, settled, deadlineMs) => manager.holdStarts(agent, settled, deadlineMs),
        refresh: (agent) => cliCheck.refresh(agent),
        releaseAtIdle: (agent) => manager.releaseAtIdle(agent),
        lockFolder: os.tmpdir(),
        publish: (status) => emit({ type: 'cli-updates', status })
      })
  window.webContents.on('did-finish-load', () => {
    if (cliUpdater) emit({ type: 'cli-updates', status: cliUpdater.status() })
  })
  // Not at a turn's end: its handlers run while the session still counts as busy.
  lateObservers.push((event) => {
    if (event.type === 'session-status' || event.type === 'background')
      cliUpdater?.sessionsChanged()
    const paused = store.read((state) => pausedAgent(event, state.sessions))
    if (paused) void cliUpdater?.lookAtInstalled(paused)
  })
  void cliUpdater?.start()
  const accounts = new AccountService({
    shellEnv: resolveShellEnv,
    openUrl: (url) => openBrowserLink(url, 'sign-in'),
    copyText: (text) => clipboard.writeText(text),
    store,
    emit,
    forgetLimitHistory: (accountId) => limitHistory.forget(accountId),
    pathValue: resolveShellPath,
    isInUse: (accountId) => manager.isAccountInUse(accountId),
    signedInAgain: (accountId, source) => {
      signInRecovery.signedInAgain(accountId, source)
      limits.refresh(accountId, { manual: true }).catch((error: unknown) => {
        console.error('Reading usage after a sign-in failed', error)
      })
    },
    refusesSignIn: (accountId): boolean => signInRecovery.refuses(accountId)
  })
  const signInRecovery = new SignInRecoveryController({
    store,
    sessions: manager,
    accounts,
    limits,
    renew: async (configDir, signal) => {
      await renewClaudeLogin(configDir, signal)
      return claudeSignInWorks(configDir, appVersion, signal)
    }
  })
  const stopSignInRecovery = manager.onTurnEnd((event) => signInRecovery.onTurnEnd(event))
  const healthTimer = setInterval(() => {
    accounts.checkHealth().catch((error: unknown) => {
      console.error('Periodic account check failed', error)
    })
  }, SIGN_IN_CHECK_INTERVAL_MS)
  const freezeExpiry = new FreezeExpiry({ store })
  const mcp = new McpChanges({ store, refreshIdentities: () => manager.refreshIdentities() })
  // Before any window can start a sign-in, so a new record never overwrites the one a crash left.
  await accounts.recoverSignIn().catch((error: unknown) => {
    console.error('Cleaning up a sign-in a crash left failed', error)
  })
  const agentTurns = new AgentTurns({
    store,
    sessions: manager,
    checkpointsDir: paths.checkpointsDir(),
    gitEnv
  })
  const worktreeOf = (sessionId: string): string =>
    byId(store.get().tasks, taskOfSession(sessionId), 'task').worktreePath
  const batches = new FrontendBatches({
    pins,
    sessions: manager,
    previews,
    worktreeOf
  })
  const edits = new DirectEdits({
    pins,
    picker,
    sessions: {
      withTaskWrite: (sessionId, operation) =>
        manager.withTaskWrite(taskOfSession(sessionId), operation)
    },
    batches,
    emit,
    worktreeOf
  })
  const consoleErrors = new ConsoleErrors({
    webContentsFor: (sessionId) => previews.webContentsFor(sessionId),
    emit,
    sessions: manager,
    edits,
    store,
    batches
  })
  const stopTaskRemoval = manager.onTaskRemoved((taskId) => {
    agentTurns.forget(taskId).catch((error: unknown) => {
      console.error("Removing a task's checkpoints failed", error)
    })
  })
  agentTurns.closeInterrupted()
  const adviceFolders = {
    worktrees: paths.worktreeRoot(),
    accounts: paths.accountsRoot(),
    spaces: paths.spacesRoot(),
    checkpoints: paths.checkpointsDir()
  }
  const freeDeps: FreeDeps = {
    state: () => store.get(),
    live: () => manager.liveSessions(),
    now: Date.now,
    folders: adviceFolders,
    trash: held ? recycle : trash,
    home: paths.realHome(),
    platform,
    removeWorktree: (taskId) => cleanupTask({ store, sessions: manager, gitEnv }, taskId),
    withTaskWrite: (taskId, fn) => manager.withTaskWrite(taskId, fn),
    packagesFreed: (taskId) =>
      store.update((draft) => {
        byId(draft.tasks, taskId, 'task').packagesFreed = true
      })
  }
  const cleaner = new StorageCleaner({
    advise: (ages) =>
      buildAdvice(
        {
          fs: diskFs,
          branch: async (task) => {
            try {
              return await branchFacts(store.get(), task, await gitEnv(task.projectId))
            } catch (error) {
              console.error(t('storage.adviceFailed'), error)
              return null
            }
          }
        },
        {
          state: store.get(),
          live: manager.liveSessions(),
          now: Date.now(),
          ages,
          folders: adviceFolders,
          home: paths.realHome(),
          platform
        }
      ),
    free: (kind, id, ages) => freeTarget(freeDeps, kind, id, ages),
    label: (kind, id) =>
      kind === 'worktrees' || kind === 'packages'
        ? (store.get().tasks.find((task) => task.id === id)?.title ?? id)
        : withTilde(id, paths.realHome(), platform),
    settings: () => store.get().settings.autoCleanup,
    lastRun: () => store.get().cleanupRuns[0] ?? null,
    record: (run) =>
      store.update((draft) => {
        draft.cleanupRuns = appendCleanupRun(draft.cleanupRuns, run)
      }),
    freed: () => storage.open(),
    emit: (advice) => emit({ type: 'storage-advice', advice }),
    now: Date.now,
    idleMs: () => powerMonitor.getSystemIdleTime() * 1000
  })
  window.webContents.on('did-finish-load', () => cleaner.publish())
  const stopInstallHint = manager.beforeTurn((sessionId) => installHint(store, sessionId))
  const agentNotes = new AgentNotes(manager)
  const consoleDigest = new ConsoleDigest({
    state: () => store.get(),
    notes: agentNotes
  })
  const stopConsoleDigest = previews.onConsoleError((id, url, message) =>
    consoleDigest.record(id, url, message)
  )
  const devServers = new DevServerWatch({
    emit: (ports) => emit({ type: 'dev-servers', ports }),
    probe: tcpProbe,
    stopped: (sessionIds, address) => {
      for (const id of sessionIds)
        agentNotes.deliver(id, tEnglish('prompts.devServerStopped', { address }))
    },
    answering: (sessionIds, address) => {
      for (const id of sessionIds)
        agentNotes.withdraw(id, tEnglish('prompts.devServerStopped', { address }))
    }
  })
  window.webContents.on('did-finish-load', () => devServers.publish())
  devServers.reconcile(store.get())
  cleaner.start()
  await skills.drain()
  const skillAgents = new SkillAgentTools({
    state: () => store.get(),
    skills,
    emit,
    deliver: (id, text) =>
      manager.enqueue(id, { origin: 'message', text, startsTurn: true }).then(() => {}),
    env: skillImportEnv
  })
  skillAgents.register(molylabMcp)
  molylabMcp.onRevoke((id) => skillAgents.cancelSession(id))
  const secretRequests = new SecretRequests({
    state: () => store.get(),
    secrets: projectSecrets,
    emit,
    deliver: (id, text) =>
      manager.enqueue(id, { origin: 'message', text, startsTurn: true }).then(() => {})
  })
  secretRequests.register(molylabMcp)
  molylabMcp.onRevoke((id) => secretRequests.cancelSession(id))
  lateObservers.push((event) => {
    if (event.type !== 'state') return
    skillAgents.reconcile()
    secretRequests.reconcile()
  })
  const skillChecks = scheduleChecks({
    everyMs: SKILL_CHECK_INTERVAL_MS,
    allowed: async () => (await skills.api.readSkillUpdates()).mode !== 'off',
    check: skills.api.checkSkillUpdates,
    onError: (error) => console.error(t('skills.updatesFailed'), error)
  })
  powerMonitor.on('resume', skillChecks.wake)
  const releaseUpdates = updates === 'release' ? await followReleases() : null
  const releaseChecks =
    releaseUpdates &&
    scheduleChecks({
      everyMs: RELEASE_CHECK_INTERVAL_MS,
      check: () => releaseUpdates.check('schedule'),
      onError: (error) => reportOnce(messageOf(error))
    })
  if (releaseChecks) powerMonitor.on('resume', releaseChecks.wake)
  const installedBuild = new InstalledBuild({
    running: RUNNING_BUILD,
    read: () => readBuild(join(app.getAppPath(), 'out/main/build.json')),
    changed: () => emit({ type: 'installed-build', version: installedBuild.version }),
    report: (error) => reportOnce(messageOf(error))
  })
  const stopInstalledBuild = app.isPackaged
    ? installedBuild.watch(window)
    : () => installedBuild.dispose()
  let restartWindow: RestartWindow | null = null
  // The install to undo when the restart under way ends.
  let goingBack: Journal | null = null
  const quit = new QuitController({
    working: () => manager.workingSessions(),
    choose: async (sessions, signal) => {
      showWindow()
      const { response } = await dialog.showMessageBox(window, {
        type: 'question',
        title: t('app.name'),
        message: t('quit.title'),
        detail: sessions
          .map((session) => `${session.space} · ${session.name}\n${session.work.join(' · ')}`)
          .join('\n\n'),
        buttons: [t('quit.soft'), t('quit.now'), t('quit.cancel')],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
        signal
      })
      return response === 0 ? 'soft-quit' : response === 1 ? 'quit' : 'cancel'
    },
    prepare: (mode, hooks) => manager.prepareRestart(mode, hooks),
    recordQuit: () => manager.recordQuit(),
    stop,
    exit,
    present: (progress) => {
      if (!progress) {
        if (!restartWindow) return
        restartWindow.close()
        restartWindow = null
        emit({ type: 'restart-state', running: null })
        return
      }
      if (!restartWindow) {
        restartWindow = openRestartWindow(
          window,
          hidden,
          progress,
          { restartNow: () => quit.restartNow(), cancel: () => quit.cancel() },
          (error) => reportOnce(messageOf(error))
        )
      }
      emit({ type: 'restart-state', running: progress.quit ? 'quit' : 'restart' })
      restartWindow.update(progress)
    },
    focus: () => restartWindow?.focus(),
    log: recordExit,
    report: (error) => reportOnce(messageOf(error))
  })
  let unsentDraft = false
  const stopQuietWatch = watchQuiet({
    ready: () => {
      const commit = updatePreparer?.ready?.commit ?? null
      return (
        commit !== null &&
        commit !== failedInstall.held &&
        shortCommit(commit) !== store.get().molyUpdateLater &&
        !quit.running
      )
    },
    quiet: () =>
      isQuiet({
        tasks: orchestrators.all().flatMap((state) => state.tasks),
        lastActiveAt: store
          .get()
          .sessions.filter((session) => !session.removing && !session.archivedAt)
          .map((session) => Date.parse(session.lastActiveAt)),
        working: manager.workingSessions().length > 0,
        draft: unsentDraft,
        now: Date.now()
      }),
    install: () => void quit.request('restart')
  })
  const dropAdoptRun = (): void => {
    skills.api.endAdoptRun().catch((error: unknown) => {
      console.error(t('skills.adoptRunDropFailed'), error)
    })
  }
  window.webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) dropAdoptRun()
  })
  window.webContents.once('render-process-gone', dropAdoptRun)
  // "Show in folder" reveals only a zip this run saved, never another path the renderer names.
  const savedDiagnostics = new Set<string>()
  const saveDiagnostics = async (): Promise<string> => {
    const saved = await exportDiagnostics(appDiagnosticsDeps(resolveShellEnv))
    savedDiagnostics.add(saved)
    return saved
  }
  const saveDiagnosticsFromMenu = async (): Promise<void> => {
    try {
      showFileLogged('diagnostics', await saveDiagnostics())
    } catch (error) {
      await dialog.showMessageBox(window, {
        type: 'error',
        title: t('app.name'),
        message: messageOf(error)
      })
    }
  }
  // Only an update from source keeps the version it replaced.
  const goBack = updates === 'source' ? goBackToPrevious : null
  registerIpc({
    orchestrators,
    orchestratorWork,
    workPanel,
    commandStats,
    skillStats,
    higgsfield,
    media,
    softRestart: () => quit.request('restart'),
    quitApp: () => app.quit(),
    goBack,
    release: updates === 'release',
    putLidBack: () => lidHold.putBack(),
    sleepSwitch,
    installedVersion: () => installedBuild.version,
    readyUpdate,
    releaseUpdates,
    retryMolyUpdate: () =>
      releaseUpdates?.retry() ?? failedInstall.retry(() => quit.request('restart')),
    setUnsentDraft: (present) => {
      unsentDraft = present
    },
    skillAgents,
    skills,
    linearAccounts,
    projectSecrets,
    secretRequests,
    jiraAccounts,
    previews,
    colorScheme,
    pins,
    agentTurns,
    batches,
    edits,
    consoleErrors,
    switchController,
    limitPause,
    limits,
    limitHistory,
    storage,
    cleaner,
    store,
    manager,
    scheduler,
    accounts,
    githubStar: new GithubStar({
      store,
      gh: findGh,
      shellEnv: resolveShellEnv,
      random: Math.random
    }),
    cliCheck,
    cliInstall,
    cliUpdater,
    mcp,
    shellEnv: resolveShellEnv,
    gitEnv,
    localMerge,
    compare,
    theme,
    trashPackItem: held?.hold ?? trash,
    diagnostics: {
      save: saveDiagnostics,
      show: (path) => {
        if (savedDiagnostics.has(path)) showFileLogged('diagnostics', path)
        else
          recordOpen({ feature: 'diagnostics', kind: 'file', app: UNKNOWN_APP, outcome: 'failed' })
      }
    },
    window,
    nodeRunner: NODE_RUNNER
  })
  let shuttingDown = false
  let stopped = false
  const stopShutdownWatch = onSystemShutdown(
    platform,
    { powerMonitor, window, workRunning: () => manager.workingSessions().length > 0 },
    () => void quit.request('shutdown')
  )
  function reportRelease(error: unknown): void {
    recordExit(t('settings.releaseUpdate.log', { detail: messageOf(error) }), error)
  }
  async function followReleases(): Promise<ReleaseUpdates> {
    limitUpdaterSilence()
    store.update((state) => {
      state.ranRelease = ranRelease(state.ranRelease, app.getVersion())
    })
    await failedRelease
      .load()
      .then(() => forgetInstalled(failedRelease, app.getVersion()))
      .catch((error: unknown) => reportOnce(messageOf(error)))
    const quitApp = (): void => app.quit()
    return new ReleaseUpdates({
      feed: releaseFeed(autoUpdater, {
        config: join(app.getAppPath(), 'resources/app-update.yml'),
        address: process.env['MOLY_UPDATE_FEED']
      }),
      installer:
        platform === 'mac'
          ? macInstaller({
              system: systemUpdater,
              quit: quitApp,
              outliveWindows: () => app.on('window-all-closed', () => {}),
              reopenFailed: (version, error) =>
                failedRelease.record(version, messageOf(error)).catch(reportRelease)
            })
          : windowsInstaller({ running: process.execPath, quit: quitApp }),
      failed: failedRelease,
      changed: (update) => emit({ type: 'release-update', update })
    })
  }
  async function stop(): Promise<StopProblem[]> {
    const problems: StopProblem[] = []
    shuttingDown = true
    quitting = true
    stopInstalledBuild()
    stopQuietWatch()
    updatePreparer?.dispose()
    storage.dispose()
    cleaner.dispose()
    stopInstallHint()
    devServers.dispose()
    stopConsoleDigest()
    consoleDigest.dispose()
    agentNotes.dispose()
    stopAuthorTurns()
    skillChecks.stop()
    releaseChecks?.stop()
    skillAgents.dispose()
    secretRequests.dispose()
    skillUpdatesAbort.abort()
    powerMonitor.removeListener('resume', skillChecks.wake)
    if (releaseChecks) powerMonitor.removeListener('resume', releaseChecks.wake)
    picker.disposeAll()
    previews.disposeAll()
    stopSessionExpiry()
    clearInterval(pauseTimer)
    scheduler.dispose()
    clearInterval(tickets)
    clearInterval(recoveryTimer)
    powerMonitor.removeListener('suspend', suspendRecovery)
    powerMonitor.removeListener('resume', wakeRecovery)
    powerMonitor.removeListener('resume', checkPaused)
    powerMonitor.removeListener('resume', wakeWindows)
    stopShutdownWatch()
    appTray?.dispose()
    stopPreviewRelease()
    stopLimitPause()
    stopLimitRecheck()
    freezeExpiry.stop()
    stopSwitchController()
    stopSignInRecovery()
    stopTaskRemoval()
    consoleErrors.dispose()
    agentTurns.dispose()
    edits.dispose()
    messenger.dispose()
    stopSpawnedNotifications()
    stopOrchestratorTurns()
    stopFastStarts()
    stopLocalMergeStarts()
    stopLocalMergeTurns()
    stopComparedTurns()
    stopIdlePull()
    stopOrchestratorStarts()
    stopOrchestratorQuestions()
    stopWorkTurns()
    stopCheckTurns()
    stopCheckRemoval()
    stopWorkStarts()
    stopWorkCalls()
    stopWorkRemoval()
    stopMediaRemoval()
    media.dispose()
    stopPullTurns()
    stopPullCalls()
    pullRequests.dispose()
    if (!window.isDestroyed()) {
      window.removeListener('focus', pullFocus)
      window.removeListener('blur', pullFocus)
    }
    const log = (line: string): void => recordExit(`Shutdown: ${line}`)
    const step = <T>(name: string, work: () => Promise<T>): Promise<T | undefined> =>
      bounded(name, STEP_LIMIT_MS, work, log)
    clearInterval(healthTimer)
    const results = await Promise.allSettled([
      step('higgsfield', () => higgsfield.dispose()),
      step('skill-agents', () => skillAgents.drain()),
      step('secret-requests', () => secretRequests.drain()),
      step('skills', () => skills.drain()),
      step('limits', () => limits.stop()),
      step('orchestrator-work', () => orchestratorWork.dispose()),
      step('local-merge', () => localMerge.queue.drain()),
      step('compare', async () => {
        await compareTests.dispose()
        await compare.queue.drain()
      }),
      step('sessions', () => manager.shutdown()),
      step('sign-in', () => accounts.cancelActiveLogin()),
      step('account-checks', () => accounts.stopHealthChecks()),
      step('self-check', () => cliCheck.cancel()),
      step('cli-install', () => cliInstall.dispose()),
      step('cli-update', async () => cliUpdater?.dispose()),
      step('outside-apps', () => outsideApps.stop()),
      step('loopback', () => loopback.stop())
    ])
    conversations?.close()
    const unsaved = (error: unknown): StopProblem => ({
      message: t('errors.quitStateNotSaved'),
      detail: messageOf(error)
    })
    let stateShown = false
    for (const result of results) {
      if (result.status === 'rejected') {
        problems.push({ message: messageOf(result.reason) })
      } else if (result.value) {
        const { stateError, stopError } = result.value
        if (stateError !== undefined) {
          stateShown = true
          problems.push(unsaved(stateError))
        }
        if (stopError !== undefined) {
          problems.push({ message: messageOf(stopError) })
        }
      }
    }
    // After the sessions, so no agent sees a held pack back in its place before it is recycled.
    if (held) await step('held-deletes', () => held.recycleAll())
    // Services stopping beside the sessions can still change the state.
    try {
      await step('state', () => store.flush())
    } catch (error) {
      if (!stateShown) problems.push(unsaved(error))
    }
    try {
      await step('orchestrators', () => orchestrators.flush())
    } catch (error) {
      problems.push({ message: messageOf(error) })
    }
    await step('command-stats', () => commandStats.flush())
    await step('limit-history', () => limitHistory.flush())
    try {
      await step('window', () => windowMemory.flush())
    } catch (error) {
      problems.push({ message: t('errors.windowPlaceNotSaved', { detail: messageOf(error) }) })
    }
    return problems
  }
  async function exit(kind: ExitKind, problems: StopProblem[]): Promise<void> {
    leaving = kind !== 'quit'
    for (const problem of problems) {
      if (leaving) {
        recordExit(problem.message, problem.detail)
        if (!keepRestartProblem(problem.message) && kind === 'relaunch') {
          await showBoxOrLog(
            { type: 'error', message: `${t('restart.problemsSaveFailed')}\n\n${problem.message}` },
            hidden
          )
        }
      } else await showBoxOrLog({ type: 'error', ...problem }, hidden)
    }
    stopped = true
    // Moly's own quit is never held, even when it comes while the app is still starting.
    startupQuit.release()
    if (
      releaseUpdates &&
      (await leaveIntoRelease({
        kind,
        ready: releaseUpdates.ready,
        failed: failedRelease,
        report: reportRelease
      }))
    )
      return
    // The helper opens the previous version or the update itself once this app is gone. Going back
    // takes the place of installing; a shutdown that took over the restart leaves the version in place.
    const handedOver = goingBack
      ? kind === 'relaunch' && (await handOverGoingBack(goingBack))
      : await installReadyUpdate(kind, problems)
    if (kind === 'relaunch' && !handedOver) app.relaunch()
    app.quit()
  }
  async function handOverGoingBack(journal: Journal): Promise<boolean> {
    try {
      await startGoingBack({ journal, ...INSTALL_HELPER })
      return true
    } catch (error) {
      const message = messageOf(error)
      recordExit(message, error)
      if (!keepRestartProblem(message)) await showBoxOrLog({ type: 'error', message }, hidden)
      return false
    }
  }
  // Going back restores the state copied before the update, so the author confirms first.
  async function goBackToPrevious(): Promise<void> {
    let kept: Journal | null
    try {
      kept = await keptInstall(paths.installDir())
    } catch (error) {
      reportOnce(messageOf(error))
      return
    }
    showWindow()
    if (!kept) {
      await dialog.showMessageBox(window, {
        type: 'info',
        title: t('app.name'),
        message: t('orchestrator.update.install.goBack.nothingKept')
      })
      return
    }
    const { response } = await dialog.showMessageBox(window, {
      type: 'warning',
      title: t('app.name'),
      message: t('orchestrator.update.install.goBack.title', { commit: shortCommit(kept.commit) }),
      detail: t('orchestrator.update.install.goBack.detail'),
      buttons: [
        t('orchestrator.update.install.goBack.confirm'),
        t('orchestrator.update.install.goBack.cancel')
      ],
      defaultId: 1,
      cancelId: 1,
      noLink: true
    })
    if (response !== 0) return
    // A quit or restart already under way cannot take the go-back on; the author asks again after it.
    if (quit.running) {
      void quit.request('restart')
      await dialog.showMessageBox(window, {
        type: 'info',
        title: t('app.name'),
        message: t('orchestrator.update.install.goBack.busy')
      })
      return
    }
    goingBack = kept
    try {
      await quit.request('restart')
    } finally {
      goingBack = null
    }
  }
  // The helper starts the new app itself, even after a quit, as its start check needs it, so a
  // relaunch is not asked of the system as well. A helper that cannot start leaves the app to leave
  // the way it would have, and that commit is not tried again in this run.
  async function installReadyUpdate(kind: ExitKind, problems: StopProblem[]): Promise<boolean> {
    const commit = installOnExit({
      kind,
      ready: updatePreparer?.ready?.commit ?? null,
      failed: failedInstall.held,
      problems
    })
    if (!commit) return false
    const replaced = installedApp(process.execPath)
    try {
      // A build under another name goes beside the running app under that name.
      const update = await updateApp(join(paths.updatesDir(), commit))
      const app = join(dirname(replaced), basename(update))
      // Checked before the app quits, as the helper would only find out after it copied everything.
      if (renamedInstall({ app, replaced }) && (await exists(app)))
        throw new Error(t('orchestrator.update.install.nameTaken', { path: app }))
      // Checked here rather than when the update is prepared, so an update prepared by an older
      // version or copied in by hand is refused too.
      await checkUpdateSignature({ app: replaced, update, commit })
      await beginInstall({
        commit,
        ...INSTALL_HELPER,
        paths: { app, replaced, update, state: paths.userData(), work: paths.installDir() }
      })
      // The helper is at work: a record that cannot be removed must not count as a failed install.
      await failedInstall.clear().catch((error: unknown) => reportOnce(messageOf(error)))
      return true
    } catch (error) {
      await failedInstall
        .record(commit, messageOf(error))
        .catch((writeError: unknown) => reportOnce(messageOf(writeError)))
      reportOnce(messageOf(error))
      return false
    }
  }

  images.sweep(store.get(), (names) => deletable(store, 'images', names))
  store.onSaved((state) => void images.collect(state))
  const reconcile = stateReconciler(store.get(), {
    limits,
    shuttingDown: () => shuttingDown
  })
  store.onChange((state) => {
    void outsideApps.reconcile(state.outsideApps.enabled)
    const projectIds = state.projects.map(({ id }) => id)
    orchestrators.reconcile(projectIds)
    updatePreparer?.projectsAre(projectIds)
    images.track(state)
    reconcile(state)
    freezeExpiry.reconcile()
    const movedPreviews: PreviewState[] = []
    for (const session of state.sessions) {
      if (!session.supersededBy) continue
      const successor = session.supersededBy
      picker.moveSession(session.id, successor)
      pins.moveSession(session.id, successor)
      edits.moveSession(session.id, successor)
      colorScheme.moveSession(session.id, successor)
      const preview = previews.moveSession(session.id, successor)
      if (preview) movedPreviews.push(preview)
    }
    const sessionIds = previewSessionIds(state)
    previewTokens.reconcile(sessionIds)
    previewLeases.reconcile(sessionIds)
    consoleErrors.reconcile(sessionIds)
    consoleDigest.reconcile()
    agentNotes.reconcile(sessionIds)
    devServers.reconcile(state)
    edits.reconcile(sessionIds)
    agentTurns.reconcile(sessionIds)
    previews.reconcile(sessionIds)
    previews.select(
      state.settings.boardSelected || !state.settings.spaceId
        ? null
        : lastOpenedSession(state, state.settings.openedSessions, {
            spaceId: state.settings.spaceId
          })
    )
    pins.reconcile(sessionIds)
    sources.reconcile(sessionIds)
    emit({ type: 'state', state: store.get() })
    for (const preview of movedPreviews) emit({ type: 'preview', preview })
  })
  const initial = store.get()
  previews.select(
    initial.settings.boardSelected || !initial.settings.spaceId
      ? null
      : lastOpenedSession(initial, initial.settings.openedSessions, {
          spaceId: initial.settings.spaceId
        })
  )
  previews.restore()
  const showView = (view: SettingsView) => (): void => {
    showWindow()
    emit({ type: 'open-settings', view })
  }
  const safeReload = async (): Promise<void> => {
    store.selectBoard()
    previews.select(null)
    // A failed write is reported by onWriteFailed; the renderer reads the in-memory state.
    await store.flush().catch(() => undefined)
    window.webContents.reload()
  }
  const showAppMenu = (): void => {
    // Otherwise the About panel shows productName, kept because it names the data folder.
    if (platform === 'mac') app.setAboutPanelOptions({ applicationName: t('app.name') })
    Menu.setApplicationMenu(
      Menu.buildFromTemplate(
        appMenuTemplate(
          {
            softRestart: () => {
              void quit.request('restart')
            },
            goBack: goBack && (() => void goBack()),
            safeReload: () => void safeReload(),
            resetChatTextSize: () => emit({ type: 'reset-chat-text-size' }),
            close: () => emit({ type: 'close' }),
            openSettings: showView('general'),
            openChangelog: showView('changelog'),
            exportDiagnostics: () =>
              void saveDiagnosticsFromMenu().catch((error: unknown) =>
                recordExit(messageOf(error), error)
              )
          },
          platform
        )
      )
    )
  }
  showAppMenu()
  if (platform === 'windows' && !hidden) {
    try {
      appTray = startTray({
        create: () => new Tray(windowsIcon('tray.ico')),
        buildMenu: (template) => Menu.buildFromTemplate(template),
        actions: {
          open: showWindow,
          openSettings: showView('general'),
          safeReload: () => {
            showWindow()
            void safeReload()
          },
          quit: () => app.quit()
        }
      })
    } catch (error) {
      recordExit(messageOf(error), error)
      reportOnce(t('errors.trayFailed'))
    }
  }
  const followLanguage = languageFollower(startLanguage, systemLocale(), (language) => {
    setLanguage(language)
    showAppMenu()
    appTray?.relabel()
    // Called while a state event is still on its way to observers and the window; renaming now
    // would send the window the new state before that older one.
    queueMicrotask(() => {
      try {
        nameBuiltInSpace(language)
      } catch (error) {
        reportOnce(messageOf(error))
      }
    })
  })
  lateObservers.push((event) => {
    if (event.type === 'state') followLanguage(event.state.settings.language)
  })
  app.on('activate', showWindow)
  app.on('second-instance', showWindow)
  await loadRenderer(window)
  // Only once the state is loaded and the page is up: a build that fails on the author's state must
  // not tell the install helper it opened, or the helper would keep it.
  if (install.started) {
    const { marker, commit } = install.started
    const confirmed = await writeFile(marker, '').then(
      () => true,
      (error: unknown) => {
        recordExit(messageOf(error), error)
        return false
      }
    )
    if (confirmed) logUpdate({ type: 'update-installed', commit, at: new Date().toISOString() })
  }
  let restartProblems: string[] = []
  try {
    restartProblems = readRestartProblems()
  } catch (error) {
    reportOnce(messageOf(error))
    try {
      clearRestartProblems()
    } catch (error) {
      recordExit(messageOf(error), error)
    }
  }
  if (restartProblems.length) {
    await showBoxOrLog(
      { type: 'warning', message: t('restart.problems'), detail: restartProblems.join('\n\n') },
      hidden
    )
    clearRestartProblems()
  }
  limits.start()
  freezeExpiry.reconcile()
  const recovered = recoveryNotice(store)
  if (recovered) await showBoxOrLog({ type: 'warning', ...recovered }, hidden)
  // Read before resumeAfterLaunch clears it.
  const closedByQuit = store.get().closedByQuit === true
  // After the resume, failed or not: a fix no turn will end must still show its bar. Saved only
  // when there is a fix to decide on.
  const endStaleClashFixes = (): void => {
    if (anyClashFixing(store.get()))
      store.update((draft) => endClashFixesAtLaunch(draft, closedByQuit))
  }
  // Resumed sessions report to the renderer, so they start once it has loaded.
  manager
    .resumeAfterLaunch()
    .then(
      async () => {
        endStaleClashFixes()
        void recoverComparisons(compare)
        await checkSessions.sweep()
        if (quitting) return
        await checkSessions.recover()
        await orchestratorWork.reconcileAll(projectIds())
        // A task saved while waiting sees no change of connection after a restart.
        if (net.isOnline()) await orchestratorWork.connectionBack(projectIds())
      },
      (error: unknown) => {
        endStaleClashFixes()
        void recoverComparisons(compare)
        throw error
      }
    )
    .then(() => limitPause.tick())
    .catch((error: unknown) => {
      reportOnce(messageOf(error))
    })
  accounts.logUnownedFolders().catch((error: unknown) => {
    console.error('Listing unowned account folders failed', error)
  })
  accounts.checkHealth().catch((error: unknown) => {
    console.error('Checking accounts after launch failed', error)
  })
  app.on('before-quit', (event) => {
    if (stopped) return
    event.preventDefault()
    quitting = shuttingDown
    void quit.request()
  })
  if (startupQuit.release()) void quit.request()
}

// Before anything can write into a folder under the app's name and tip the choice.
const appName = app.getName()
const userData = userDataFolder({
  env: process.env,
  appData: app.getPath('appData'),
  appName,
  packaged: app.isPackaged,
  exists: existsSync
})
app.setPath('userData', userData.folder)
// Chromium names the macOS Keychain item holding the safeStorage key after the app, once the main
// script has run; start() gives the real name back first thing once ready. On Windows the key sits in
// the folder's Local State.
if (platform === 'mac' && userData.keychainName) app.setName(userData.keychainName)
installExitLog(process)
if (hidden) exitTestCopyOnUncaughtException(process)
const modelId = appUserModelId(platform, app.isPackaged, process.execPath)
if (modelId) app.setAppUserModelId(modelId)
protocol.registerSchemesAsPrivileged([
  { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, stream: true } }
])

app.on('before-quit', (event) => {
  if (!startupQuit.hold(event)) quitting = true
})

if (app.requestSingleInstanceLock()) {
  startupQuit.begin()
  void runStartup(start, hidden)
} else app.quit()
