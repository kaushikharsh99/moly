import { randomBytes, randomUUID } from 'node:crypto'
import { connect, disconnect } from './outside-apps/connections'
import { connectionSnippet } from './outside-apps/snippet'
import type { ReleaseUpdates } from './self-update/release-updates'
import { paths } from './paths'
import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import { openFolderLogged } from './open-log'
import { systemLocale } from './system-locale'
import { realpath, stat } from 'node:fs/promises'
import { statSync, type Stats } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { checkProjectFolder, createProjectFolder } from './project-folder'
import { reorderSidebar } from './sidebar-order'
import { listConfigScopes, readConfig } from './config/readers'
import { readSkillActivity } from './skills/activity'
import { readSkills } from './skills/screen-data'
import { readSkillFlows } from './skills/skill-flows'
import { skillsScanCache } from './skills/scan-cache'
import { forgetPackSizes, type PackRoots } from './skills/pack-scan'
import { freeOldPluginVersions } from './skills/plugin-cache'
import { deleteRootsFor, packDeletion } from './skills/pack-delete'
import { runningClaudeStarts } from './skills/claude-processes'
import { renameSkillCopy, undoSkillRename } from './skills/tidy'
import { claudeHistoryRoots, installedSkillNames, skillUsageReader } from './skills/usage'
import { tidyKeptStore } from './skills/tidy-kept'
import { readSkillDetail, readSkillFiles, openSkillInEditor, openInEditor } from './skills/detail'
import { createProjectSkill, projectSkillFile, readProjectSkills } from './skills/project-skills'
import type { SkillAgentTools } from './skills/agent-tools'
import type { placementService } from './skills/placement-service'
import { readClipboardFile } from './clipboard-file'
import { peekClipboardImage, readClipboardImage } from './clipboard-image'
import { rememberClipboardImage } from '../shared/clipboard-image'
import { cleanupTask } from './finish/cleanup'
import type { HiggsfieldConnections } from './higgsfield/connection'
import type { MediaStore } from './higgsfield/media-store'
import { deleteTarget, deletionPreview } from './deletion'
import { linearSetup } from './linear/setup'
import { jiraSetup, setJiraFilter } from './jira/setup'
import type { LinearAccounts } from './linear/accounts'
import type { ProjectSecrets } from './secrets/project-secrets'
import type { SecretRequests } from './secrets/secret-requests'
import type { JiraAccounts } from './jira/accounts'
import { listTickets, createTaskFromTicket } from './tickets/tickets'
import { setOverrides } from '../shared/overrides'
import type {
  AppState,
  CliUpdateStatus,
  ReadyUpdate,
  InstalledPlugin,
  McpImportSkip,
  MolyApi,
  MolyMethod,
  PluginOverlay
} from '../shared/types'
import { startOptions } from './start-options'
import { t } from '../renderer/src/strings/t'
import { askAccessAgain, openAccessSettings } from './folder-access/access-actions'
import { responsibleBundleId } from './folder-access/refusal-watch'
import type { AccountService } from './accounts/account-service'
import type { GithubStar } from './github-star'
import type { SessionManager } from './agents/session-manager'
import type { Scheduler } from './schedules/scheduler'
import { cleanAmbientEnv } from './env-hygiene'
import {
  addProject,
  createSpace,
  existingProject,
  renameProject,
  renameSpace,
  moveProject
} from './spaces'
import type { SleepSwitch } from './lid/sleep-switch'
import { assignMcpServer, validateIdentity, saveMcpServer, removeMcpServer } from './space-settings'
import { probeSpaceStrictHome, setConfigMode, setStrictMode } from './space-isolation'
import { readSecret } from './secrets/owned'
import type { McpChanges } from './mcp-changes'
import { importMcpServers } from './mcp-import/apply'
import { scanMcpImports } from './mcp-import/scan'
import { ownedMcpSecretRef, HEADER_SECRET_ACCOUNT, envSecretAccount } from './identity'
import { listInstalledPlugins, validateOverlay, withPlugin } from './plugins'
import { pluginsOfSpace } from './space-plugins'
import { byId } from '../shared/by-id'
import { messageOf } from '../shared/errors'
import { checksAfterFlowChange, clearFlowDefault } from '../shared/skill-flows'
import { commitAuthor, createProjectRepo, findRepoRoot, hasRemote } from './git'
import { gitIdentityEnv } from './git-env'
import { assertAppSender } from './ipc-sender'
import { parsePayload } from './ipc-payload'
import type { CliCheckService } from './selfcheck/service'
import type { CliInstallService } from './agents/cli-install'
import type { CliUpdater } from './agents/cli-updater'
import type { LimitHistoryStore } from './limits/limit-history-store'
import type { LimitPause } from './limits/limit-pause'
import type { LimitService } from './limits/limit-service'
import type { StorageMeter } from './storage/storage-meter'
import type { StorageCleaner } from './storage/storage-cleaner'
import type { SwitchController } from './limits/switch-controller'
import { accountLabel } from './limits/switch-policy'
import type { StateStore } from './store'
import type { PreviewManager } from './preview/preview-manager'
import type { ColorSchemeOverride } from './preview/color-scheme'
import type { PinBoard } from './frontend/pins'
import type { FrontendBatches } from './frontend/batch'
import type { AgentTurns } from './checkpoints/agent-turns'
import type { ConsoleErrors } from './frontend/console-errors'
import type { DirectEdits } from './frontend/edit-session'
import type { ThemeService } from './theme'
import { readWorkDestination } from './orchestrator/destination'
import {
  askSessionToFix,
  askToCommit,
  stopLocalMergeFix,
  giveLocalMergeToOrchestrator,
  handToOrchestrator,
  hideLocalMerge,
  mergeIntoLocal,
  notNowLocalMerge,
  openProjectFolder,
  readLocalMerge,
  saveLocalMergePatch,
  undoLocalMerge,
  type LocalMergeDeps
} from './finish/local-merge'
import {
  finishComparison,
  pickComparison,
  rejectComparison,
  removeComparison
} from './compare/decide'
import type { CompareDeps } from './compare/deps'
import { refreshComparison } from './compare/results'
import { startComparison } from './compare/start'
import { readFullRunSteps } from './orchestrator/full-run'
import { readSetupCommand } from './orchestrator/project-setup'
import { readIsMolyLabSource } from './orchestrator/molylab-source'
import { readTaskTestCommands } from './orchestrator/project-tests'
import type { Orchestrators } from './orchestrator/orchestrators'
import type { OrchestratorWork } from './orchestrator/work'
import { openBrowserLink } from './open-browser-link'
import { replyGoal } from '../shared/orchestrator/goal-text'
import type { CommandStats } from './comms/command-stats'
import type { SkillStats } from './work/skill-stats'
import type { WorkPanel } from './work/work-panel'
import { platform } from './platform'

declare const __BUILT_AT__: string
declare const __CHANGELOG__: string

const SKILL_SOURCE_DIALOGS = {
  any: ['skills.chooseSource', 'openFile', 'openDirectory'],
  folder: ['skills.sourceFolder', 'openDirectory'],
  zip: ['skills.sourceZip', 'openFile']
} as const

const statKey = (path: string): Stats | undefined => statSync(path, { throwIfNoEntry: false })

type Handlers = {
  [M in MolyMethod]: (
    ...args: Parameters<MolyApi[M]>
  ) => ReturnType<MolyApi[M]> | Awaited<ReturnType<MolyApi[M]>>
}

export interface IpcDeps {
  orchestrators: Pick<Orchestrators, 'get' | 'all' | 'archivedDay'>
  orchestratorWork: Pick<
    OrchestratorWork,
    | 'addGoal'
    | 'accept'
    | 'closeUnchanged'
    | 'sendBackUnchanged'
    | 'undoMerge'
    | 'retry'
    | 'putAside'
    | 'resume'
    | 'deleteTask'
    | 'cancelGoal'
    | 'holdGoal'
    | 'moveGoal'
    | 'resumeGoal'
    | 'resumeAllGoals'
    | 'clearPutAside'
    | 'deleteForgottenAside'
    | 'keepAside'
    | 'handOverGoal'
    | 'openSession'
    | 'reconcile'
    | 'approvePlan'
    | 'editPlan'
    | 'planAgain'
    | 'holdPlan'
    | 'resolveStop'
    | 'answerQuestion'
    | 'changeSettings'
    | 'setTakesWorkFrom'
    | 'setLinearLabel'
    | 'setLimits'
    | 'setFastMode'
    | 'checkSources'
    | 'decideLesson'
    | 'restoreSetAside'
    | 'runAllTests'
    | 'stopFullRun'
    | 'startOver'
    | 'testProgress'
  >
  workPanel: WorkPanel
  commandStats: Pick<CommandStats, 'today'>
  skillStats: Pick<SkillStats, 'totals'>
  higgsfield: HiggsfieldConnections
  media: Pick<MediaStore, 'load'>
  softRestart: () => Promise<void>
  quitApp: () => void
  goBack: (() => Promise<void>) | null
  release: boolean
  // Puts Windows' lid action or Mac sleep back now; a no-op while Moly holds neither.
  putLidBack: () => void
  sleepSwitch: SleepSwitch
  installedVersion: () => string | null
  readyUpdate: () => ReadyUpdate | null
  releaseUpdates: ReleaseUpdates | null
  retryMolyUpdate: () => Promise<void>
  setUnsentDraft: (present: boolean) => void
  skillAgents: Pick<SkillAgentTools, 'pending' | 'resolve'>
  skills: ReturnType<typeof placementService>
  linearAccounts: LinearAccounts
  projectSecrets: ProjectSecrets
  secretRequests: Pick<SecretRequests, 'pending' | 'resolve'>
  jiraAccounts: JiraAccounts
  previews: PreviewManager
  colorScheme: ColorSchemeOverride
  pins: PinBoard
  batches: FrontendBatches
  agentTurns: AgentTurns
  consoleErrors: ConsoleErrors
  edits: DirectEdits
  switchController: SwitchController
  limitPause: LimitPause
  limits: LimitService
  limitHistory: Pick<LimitHistoryStore, 'read'>
  storage: Pick<StorageMeter, 'open' | 'show'>
  cleaner: Pick<StorageCleaner, 'refresh' | 'free'>
  store: StateStore
  mcp: McpChanges
  theme: ThemeService
  manager: SessionManager
  scheduler: Pick<Scheduler, 'save' | 'remove' | 'resume' | 'runNow'>
  accounts: AccountService
  githubStar: GithubStar
  cliCheck: CliCheckService
  cliInstall: CliInstallService
  cliUpdater: CliUpdater | null
  // Git outside any project, such as finding the repo of a folder being added.
  shellEnv: () => Promise<NodeJS.ProcessEnv>
  gitEnv: (projectId: string) => Promise<NodeJS.ProcessEnv>
  localMerge: LocalMergeDeps
  compare: CompareDeps
  // Moves a deleted pack's item where Put back finds it; returns where it went.
  trashPackItem: (path: string) => Promise<string>
  diagnostics: { save: () => Promise<string>; show: (path: string) => void }
  window: BrowserWindow
  nodeRunner: string
}

export function registerIpc(deps: IpcDeps): void {
  const handlers = molyHandlers(deps)
  for (const method of Object.keys(handlers) as MolyMethod[]) {
    const handler = handlers[method] as (...args: unknown[]) => unknown
    ipcMain.handle(`moly:${method}`, (event, ...args: unknown[]) => {
      assertAppSender(event, deps.window.isDestroyed() ? null : deps.window.webContents.id)
      return handler(...parsePayload(method, args))
    })
  }
}

function molyHandlers({
  orchestrators,
  orchestratorWork,
  workPanel,
  commandStats,
  skillStats,
  higgsfield,
  media,
  softRestart,
  quitApp,
  goBack,
  release,
  putLidBack,
  sleepSwitch,
  diagnostics,
  installedVersion,
  readyUpdate,
  releaseUpdates,
  retryMolyUpdate,
  setUnsentDraft,
  skillAgents,
  skills,
  linearAccounts,
  projectSecrets,
  secretRequests,
  jiraAccounts,
  previews,
  colorScheme,
  pins,
  batches,
  agentTurns,
  consoleErrors,
  edits,
  switchController,
  limitPause,
  limits,
  limitHistory,
  storage,
  cleaner,
  store,
  mcp,
  manager,
  scheduler,
  accounts,
  githubStar,
  cliCheck,
  cliInstall,
  cliUpdater,
  shellEnv,
  gitEnv,
  localMerge,
  compare,
  theme,
  trashPackItem,
  window,
  nodeRunner
}: IpcDeps): Handlers {
  let outsideAppsWork: Promise<unknown> = Promise.resolve()
  function changeOutsideApps<T>(change: () => Promise<T>): Promise<T> {
    const next = outsideAppsWork.then(change, change)
    outsideAppsWork = next
    return next
  }
  const updateIdentity = (recipe: (draft: AppState) => void): AppState => {
    const state = store.update(recipe)
    manager.refreshIdentities()
    return state
  }
  const isolation = {
    store,
    shellEnv,
    refreshIdentities: () => manager.refreshIdentities(),
    platform
  }
  const spacePlugins = (spaceId: string): Promise<InstalledPlugin[]> =>
    pluginsOfSpace(byId(store.get().spaces, spaceId, 'space'))
  const setSpacePlugins = async (spaceId: string, overlay: PluginOverlay): Promise<AppState> => {
    const installed = await spacePlugins(spaceId)
    validateOverlay(
      overlay,
      installed.map(({ id }) => id)
    )
    return updateIdentity((draft) => {
      byId(draft.spaces, spaceId, 'space').plugins = overlay
    })
  }
  const registerProject = (repoPath: string, spaceId: string): ReturnType<typeof addProject> => {
    let id = ''
    const updated = store.update((draft) => {
      id = addProject(draft, repoPath, spaceId).id
    })
    return byId(updated.projects, id, 'project')
  }
  const packRoots = (): PackRoots => ({
    claude: paths.claudeBase(),
    agents: paths.agentsBase(),
    library: paths.skillsLibrary()
  })
  const packs = packDeletion(() => deleteRootsFor(store.get()), trashPackItem)
  const skillsScan = skillsScanCache({
    file: paths.skillsScanFile,
    scan: () => readSkills(store.get()),
    onOpen: forgetPackSizes
  })
  const skillUsage = skillUsageReader({
    file: paths.skillUsageFile,
    sources: () => claudeHistoryRoots(store.get()),
    installed: async () => installedSkillNames(await skillsScan.refresh())
  })
  const storedFlowName = async (id: string): Promise<string | undefined> =>
    (await readSkillFlows(paths.skillsLibrary())).find((flow) => flow.id === id)?.name
  const repointChecks = async (name: string, to: string | null): Promise<void> => {
    if (name === to) return
    const failures: string[] = []
    for (const { projectId, settings, readOnly } of orchestrators.all()) {
      const change = readOnly ? null : checksAfterFlowChange(settings, name, to)
      if (change)
        await orchestratorWork.changeSettings(projectId, change).catch((error: unknown) => {
          failures.push(messageOf(error))
        })
    }
    if (failures.length > 0) throw new Error(failures.join('\n'))
  }
  // No updater runs under a test's fake agent: what is saved is all there is.
  const savedUpdates = (): CliUpdateStatus => ({
    updates: store.get().cliUpdates,
    running: [],
    updating: []
  })
  const tidyKept = tidyKeptStore({ file: paths.tidyKeptFile, now: Date.now })
  return {
    ...skills.api,
    saveSkillFlow: async (flow) => {
      const before = await storedFlowName(flow.id)
      await skills.api.saveSkillFlow(flow)
      if (before !== undefined) await repointChecks(before, flow.name.trim())
    },
    deleteSkillFlow: async (id) => {
      // A check that refuses None keeps the preset; read-only boards are never changed.
      const before = await storedFlowName(id)
      if (before !== undefined) await repointChecks(before, null)
      await skills.api.deleteSkillFlow(id)
      store.update((draft) => clearFlowDefault(draft, id))
    },
    readSkillRequests: () => skillAgents.pending(),
    resolveSkillRequest: (id, allow) => skillAgents.resolve(id, allow),
    pickSkillSource: async (pick) => {
      const [title, ...properties] = SKILL_SOURCE_DIALOGS[pick]
      const picked = await dialog.showOpenDialog({
        title: t(title),
        properties,
        filters: [{ name: t('skills.sourceZip'), extensions: ['zip', 'skill'] }]
      })
      return picked.canceled ? null : (picked.filePaths[0] ?? null)
    },
    listConfigScopes: () => listConfigScopes(store.get()),
    readConfig: (scope, vendor) => readConfig(store.get(), scope, vendor),
    readSkills: () => skillsScan.read(),
    readSkillsCache: () => skillsScan.cached(),
    peekSkillsCache: () => skillsScan.peek(),
    refreshSkills: () => skillsScan.refresh(),
    readSkillUsageCache: () => skillUsage.cached(),
    refreshSkillUsage: () => skillUsage.refresh(),
    readTidyKept: () => tidyKept.read(),
    keepTidyPack: (placeKey, packId, skills) => tidyKept.keep(placeKey, packId, skills),
    forgetTidyPack: (placeKey, packId) => tidyKept.forget(placeKey, packId),
    readSkillActivity: (name) => readSkillActivity(paths.skillsLibrary(), name),
    renameSkillCopy: (path, name) => renameSkillCopy(packRoots(), path, name),
    undoSkillRename: (path, previous) => undoSkillRename(packRoots(), path, previous),
    freeOldPluginVersions: (id) =>
      freeOldPluginVersions(
        paths.claudeBase(),
        id,
        (path) => shell.trashItem(path),
        () => runningClaudeStarts(platform)
      ),
    planPackDeletion: (pack) => packs.plan(pack),
    deletePack: (pack) => packs.remove(pack),
    putBackPack: (id) => packs.putBack(id),
    readSkillDetail,
    readSkillFiles,
    openSkillInEditor,
    readProjectSkills: async (projectId) => {
      const { projects, tasks, sessions } = store.get()
      const { repoPath } = byId(projects, projectId, 'project')
      return readProjectSkills(
        repoPath,
        tasks.filter((task) => task.projectId === projectId),
        sessions,
        await gitEnv(projectId)
      )
    },
    createProjectSkill: (projectId, name, description) =>
      createProjectSkill(
        byId(store.get().projects, projectId, 'project').repoPath,
        name,
        description
      ),
    openProjectSkill: async (projectId, name, taskId) => {
      const { projects, tasks } = store.get()
      const root =
        taskId === null
          ? byId(projects, projectId, 'project').repoPath
          : byId(
              tasks.filter((task) => task.projectId === projectId),
              taskId,
              'task'
            ).worktreePath
      await openInEditor(await projectSkillFile(root, name), 'file')
    },
    setPreviewDevice: (sessionId, device) => previews.setDevice(sessionId, device),
    setPreviewColorScheme: (sessionId, scheme) => colorScheme.set(sessionId, scheme),
    openPreviewInBrowser: (sessionId) => previews.openInBrowser(sessionId),
    getPreviews: () => previews.list(),
    openPreview: (sessionId) => previews.open(sessionId),
    closePreview: (sessionId) => previews.close(sessionId),
    readWorkChecks: (sessionId) => workPanel.read(sessionId),
    searchConversations: (spaceId, query) => manager.searchConversations(spaceId, query),
    readCommandCounts: () => commandStats.today(),
    readSkillFlowTotals: () => skillStats.totals(),
    fixRemarkAnyway: (sessionId, itemId, findingId) =>
      workPanel.fixAnyway(sessionId, itemId, findingId),
    dismissWorkLook: (sessionId, itemId) => workPanel.dismiss(sessionId, itemId),
    runWorkStepAgain: (sessionId, itemId, step) => workPanel.runStepAgain(sessionId, itemId, step),
    skipWorkStep: (sessionId, itemId, step) => workPanel.skipStep(sessionId, itemId, step),
    unskipWorkStep: (sessionId, itemId, step) => workPanel.unskipStep(sessionId, itemId, step),
    closeWorkItem: (sessionId, itemId) => workPanel.closeItem(sessionId, itemId),
    reopenWorkItem: (sessionId, itemId) => workPanel.reopenItem(sessionId, itemId),
    editSkillFlow: (sessionId, skills) => workPanel.editFlow(sessionId, skills),
    turnOffSkillFlow: (sessionId) => workPanel.turnOff(sessionId),
    restoreWorkTools: (sessionId) => workPanel.restore(sessionId),
    checkUncheckedChanges: (sessionId) => workPanel.checkUnchecked(sessionId),
    navigatePreview: (sessionId, input) => previews.navigate(sessionId, input),
    previewHistory: (sessionId, action) => previews.history(sessionId, action),
    capturePreview: (sessionId) => previews.captureOverlay(sessionId),
    setPreviewBounds: (sessionId, rect) => previews.setBounds(sessionId, rect),
    detachPreview: (sessionId) => previews.detach(sessionId),
    dockPreview: (sessionId) => previews.dock(sessionId),
    updateSpaceIdentity: (spaceId, identity) =>
      updateIdentity((draft) => {
        byId(draft.spaces, spaceId, 'space').identity = validateIdentity(
          draft,
          identity,
          homedir(),
          statKey
        )
      }),
    saveProjectSecret: (projectId, name, value) => projectSecrets.save(projectId, name, value),
    removeProjectSecret: (projectId, name) => projectSecrets.remove(projectId, name),
    projectSecretStatus: (projectId) => projectSecrets.status(projectId),
    readSecretRequests: () => secretRequests.pending(),
    resolveSecretRequest: (id, values) => secretRequests.resolve(id, values),
    updateProjectOverrides: (projectId, overrides) =>
      updateIdentity((draft) => {
        const project = byId(draft.projects, projectId, 'project')
        const mcpOverlay = project.overrides.mcpOverlay
        const {
          mergePolicy = project.overrides.mergePolicy,
          localMerge = project.overrides.localMerge,
          ...identity
        } = overrides
        const onlyMergeChoices =
          Object.keys(identity).length === 0 &&
          ('mergePolicy' in overrides || 'localMerge' in overrides)
        if (!onlyMergeChoices)
          project.overrides = setOverrides(validateIdentity(draft, identity, homedir(), statKey))
        if (mergePolicy) project.overrides.mergePolicy = mergePolicy
        else delete project.overrides.mergePolicy
        if (localMerge) project.overrides.localMerge = localMerge
        else delete project.overrides.localMerge
        if (mcpOverlay !== undefined) project.overrides.mcpOverlay = mcpOverlay
      }),
    linearSetup: async (spaceId) => {
      await linearAccounts.refreshMetadata(spaceId)
      return linearSetup({ store }, spaceId)
    },
    addLinearAccount: (key) => linearAccounts.add(key),
    removeLinearAccount: (id) => linearAccounts.remove(id),
    addJiraAccount: (site, email, token) => jiraAccounts.add(site, email, token),
    removeJiraAccount: (id) => jiraAccounts.remove(id),
    jiraSetup: (spaceId) => jiraSetup({ store }, spaceId),
    setJiraFilter: (spaceId, filter) =>
      store.update((draft) => setJiraFilter(draft, spaceId, filter)),
    saveMcpServer: ({ server, secrets }) =>
      mcp.change((draft, write) => saveMcpServer(draft, server, secrets ?? {}, write)),
    removeMcpServer: (serverId) => mcp.change((draft) => removeMcpServer(draft, serverId)),
    assignMcpServer: (scope, serverId, on) =>
      mcp.change((draft) => assignMcpServer(draft, scope, serverId, on)),
    scanMcpImports: () => scanMcpImports(store.get()),
    importMcpServers: async (spaceId, keys) => {
      let skipped: McpImportSkip[] = []
      const state = await mcp.change(async (draft, write) => {
        skipped = await importMcpServers(draft, keys, spaceId, write)
      })
      return { state, skipped }
    },
    mcpSecretStatus: async (serverId) => {
      const server = store.get().mcpServers.find(({ id }) => id === serverId)
      if (!server) throw new Error(t('errors.mcp.serverUnknown', { id: serverId }))
      const service = (ref: string): string => ownedMcpSecretRef(serverId, ref)
      const header =
        server.transport === 'http' && server.headerSecretRef
          ? (await readSecret(service(server.headerSecretRef), HEADER_SECRET_ACCOUNT)) !== null
          : null
      const env = Object.fromEntries(
        await Promise.all(
          Object.entries(server.transport === 'stdio' ? (server.envSecretRefs ?? {}) : {}).map(
            async ([name, ref]) => [
              name,
              (await readSecret(service(ref), envSecretAccount(name))) !== null
            ]
          )
        )
      )
      return { header, env }
    },
    listPlugins: (spaceId) =>
      spaceId === undefined ? listInstalledPlugins() : spacePlugins(spaceId),
    setSpacePlugins,
    // A space following All spaces gets its own set before anything in it changes.
    setPlaceSkills: async (scope, names, plugin, on) => {
      let notes: string[] = []
      if (scope.kind === 'space') {
        const following = byId(store.get().spaces, scope.spaceId, 'space').configMode !== 'own'
        if (following) {
          notes = (await setConfigMode(isolation, scope.spaceId, { mode: 'own', from: 'base' }))
            .notes
        }
        const { plugins } = byId(store.get().spaces, scope.spaceId, 'space')
        if (plugin !== null) await setSpacePlugins(scope.spaceId, withPlugin(plugins, plugin, on))
      } else if (plugin !== null) throw new Error(t('skills.pluginPerSpace'))
      return { ...(await skills.setScopeSkills(scope, names, on)), notes }
    },
    pickSshKey: async () => {
      const picked = await dialog.showOpenDialog({
        title: t('identity.sshKeyPath'),
        defaultPath: join(homedir(), '.ssh'),
        properties: ['openFile', 'showHiddenFiles']
      })
      return picked.canceled ? null : (picked.filePaths[0] ?? null)
    },
    softRestart,
    quitApp: async () => quitApp(),
    exportDiagnostics: () => diagnostics.save(),
    showDiagnostics: async (path) => diagnostics.show(path),
    goBackToPrevious: async () => {
      if (!goBack) throw new Error(t('orchestrator.update.install.goBack.nothingKept'))
      await goBack()
    },
    installedVersion,
    readyUpdate,
    releaseUpdate: async () => releaseUpdates?.current ?? null,
    checkReleaseUpdate: async () => releaseUpdates?.check('author'),
    retryMolyUpdate,
    postponeMolyUpdate: async (offer) => {
      store.update((state) => {
        state.molyUpdateLater = offer
      })
    },
    closeMolyUpdatedCard: async () => {
      store.update((state) => {
        if (state.ranRelease) state.ranRelease.updatedFrom = null
      })
    },
    setUnsentDraft: async (present) => setUnsentDraft(present),
    setOutsideAppsEnabled: (enabled) =>
      changeOutsideApps(async () => {
        const previous = store.get().outsideApps.enabled
        try {
          store.update((state) => {
            state.outsideApps.enabled = enabled
          })
          await store.flush()
        } catch {
          store.update((state) => {
            state.outsideApps.enabled = previous
          })
          throw new Error(t('apps.saveFailed'))
        }
      }),
    connectOutsideApp: (kind, spaceId) =>
      changeOutsideApps(async () => {
        const state = store.get()
        if (!state.outsideApps.enabled) throw new Error(t('apps.disabledError'))
        if (!state.spaces.some((space) => space.id === spaceId))
          throw new Error(t('apps.spaceMissing'))
        const id = randomUUID()
        const result = connect(
          state.outsideApps.connections,
          {
            id,
            label: t(kind === 'claude' ? 'apps.claude' : 'apps.chatgpt'),
            spaceId
          },
          randomBytes(32),
          new Date()
        )
        try {
          const snippet = connectionSnippet(
            kind,
            nodeRunner,
            join(__dirname, 'outside-apps-bridge.js'),
            paths.userData(),
            result.token
          )
          store.update((draft) => {
            draft.outsideApps.connections = result.connections
          })
          await store.flush()
          return { id, snippet }
        } catch {
          store.update((draft) => {
            draft.outsideApps.connections = disconnect(draft.outsideApps.connections, id)
          })
          throw new Error(t('apps.connectFailed'))
        }
      }),
    disconnectOutsideApp: (id) =>
      changeOutsideApps(async () => {
        const connection = store.get().outsideApps.connections.find((entry) => entry.id === id)
        try {
          store.update((state) => {
            state.outsideApps.connections = disconnect(state.outsideApps.connections, id)
          })
          await store.flush()
        } catch {
          store.update((state) => {
            if (
              connection &&
              state.spaces.some((space) => space.id === connection.spaceId) &&
              !state.outsideApps.connections.some((entry) => entry.id === id)
            )
              state.outsideApps.connections.push(connection)
          })
          throw new Error(t('apps.disconnectFailed'))
        }
      }),
    higgsfieldStatus: async (id) => higgsfield.status(id),
    addHiggsfieldAccount: () => higgsfield.add(),
    signInHiggsfieldAgain: (id) => higgsfield.signInAgain(id),
    cancelHiggsfieldSignIn: async () => higgsfield.cancel(),
    removeHiggsfieldAccount: (id) => higgsfield.remove(id),
    loadMedia: (sessionId, item) => media.load(sessionId, item),
    getState: () => store.get(),
    getLimits: () => limits.all(),
    getTestProgress: () => orchestratorWork.testProgress(),
    refreshLimits: async (id) => {
      await limits.refresh(id, { manual: true })
      return limits.failure(id)
    },
    readLimitHistory: async (id) => limitHistory.read(id),
    hideWindow: () => {
      for (const window of BrowserWindow.getAllWindows()) window.hide()
    },
    putLidBack,
    sleepSwitchAllowed: () => sleepSwitch.allowed(),
    allowSleepSwitch: () => sleepSwitch.allow(),
    removeSleepSwitch: () => sleepSwitch.remove(),
    getPendingAttention: () => ({
      ...manager.getPendingAttention(),
      switchOffers: switchController.pendingOffers()
    }),
    getTheme: () => theme.resolved(),
    getAbout: () => ({
      version: app.getVersion(),
      canGoBack: goBack !== null,
      release,
      builtAt: __BUILT_AT__,
      changelog: __CHANGELOG__
    }),
    getSystemLocale: () => systemLocale(),
    createSpace: (name, look) => {
      const state = store.update((draft) => {
        createSpace(draft, name, look)
      })
      return state.spaces[state.spaces.length - 1]
    },
    renameSession: (sessionId, name) => manager.renameSession(sessionId, name),
    reorderSidebar: (kind, id, targetId, position) =>
      store.update((draft) => reorderSidebar(draft, kind, id, targetId, position)),
    renameProject: (projectId, name) =>
      store.update((draft) => renameProject(draft, projectId, name)),
    moveProject: (projectId, spaceId) =>
      store.update((draft) => moveProject(draft, projectId, spaceId)),
    projectLocation: async () => {
      const projects = store.get().projects
      const latest = projects[projects.length - 1]
      const homePath = homedir()
      const parentPath = latest ? dirname(latest.repoPath) : homePath
      const info = await stat(parentPath).catch(() => null)
      return { parentPath: info?.isDirectory() ? parentPath : homePath, homePath }
    },
    pickProjectParent: async (parentPath) => {
      const picked = await dialog.showOpenDialog({
        title: t('project.location'),
        defaultPath: parentPath,
        properties: ['openDirectory']
      })
      return picked.canceled ? null : (picked.filePaths[0] ?? null)
    },
    checkProjectFolder: async (parentPath, name) =>
      (await checkProjectFolder(parentPath, name)).error,
    gitCommitAuthor: async () => commitAuthor(homedir(), cleanAmbientEnv(await shellEnv())),
    createProject: async ({ parentPath, name, spaceId, ...typed }) => {
      const state = store.get()
      const commit = validateIdentity(state, typed, homedir(), statKey)
      const identity = { ...byId(state.spaces, spaceId, 'space').identity, ...commit }
      const env = gitIdentityEnv(await shellEnv(), identity, { github: null })
      const repoPath = await createProjectFolder(parentPath, name, env)
      if (Object.keys(commit).length > 0)
        updateIdentity((draft) => {
          Object.assign(byId(draft.spaces, spaceId, 'space').identity, commit)
        })
      return registerProject(repoPath, spaceId)
    },
    pickRepo: async () => {
      const picked = await dialog.showOpenDialog({
        title: t('sidebar.pickProject'),
        properties: ['openDirectory', 'createDirectory']
      })
      const folder = picked.filePaths[0]
      if (picked.canceled || !folder) return null
      const root = await findRepoRoot(folder, cleanAmbientEnv(await shellEnv()))
      return { repoPath: root ?? (await realpath(folder)), isRepository: root !== null }
    },
    addProject: async (input) => {
      const baseEnv = await shellEnv()
      const root = await findRepoRoot(input.repoPath, cleanAmbientEnv(baseEnv))
      const repoPath = root ?? (await realpath(input.repoPath))
      const state = store.get()
      const existing = existingProject(state, repoPath, input.spaceId)
      if (existing) return existing
      if (root === null) {
        const { identity } = byId(state.spaces, input.spaceId, 'space')
        await createProjectRepo(repoPath, gitIdentityEnv(baseEnv, identity, { github: null }))
      }
      return registerProject(repoPath, input.spaceId)
    },
    listTickets: (projectId, options) =>
      listTickets({ store, sessions: manager, gitEnv }, projectId, options),
    createTaskFromTicket: (input) =>
      createTaskFromTicket(
        { store, sessions: manager, gitEnv },
        input,
        startOptions(store.get(), limits, input)
      ),
    openExternal: (url) =>
      openBrowserLink(
        url,
        'chat-link',
        store.get().projects.map((project) => project.repoPath)
      ),
    openStorage: async () => {
      storage.open()
      void cleaner.refresh()
    },
    showStorageFolder: (key) => storage.show(key),
    freeStorage: (requests) => cleaner.free(requests),
    createTask: (input) => manager.createTask(input, startOptions(store.get(), limits, input)),
    startComparison: (input) => startComparison(compare, input),
    pickComparison: (comparisonId, agent) => pickComparison(compare, comparisonId, agent),
    rejectComparison: (comparisonId) => rejectComparison(compare, comparisonId),
    finishComparison: (comparisonId) => finishComparison(compare, comparisonId),
    refreshComparison: (comparisonId) => refreshComparison(compare, comparisonId),
    removeComparison: (comparisonId) => removeComparison(compare, comparisonId),
    adoptTask: (input) => manager.adoptTask(input, startOptions(store.get(), limits, input)),
    getTaskBase: (projectId) => manager.getTaskBase(projectId),
    listTaskSources: (projectId) => manager.listTaskSources(projectId),
    cleanupTask: (taskId) => cleanupTask({ store, sessions: manager, gitEnv }, taskId),
    removeTask: (taskId) => manager.removeTask(taskId),
    getOrchestrator: (projectId) => {
      void orchestratorWork.reconcile(projectId)
      return orchestrators.get(projectId)
    },
    listOrchestrators: () => orchestrators.all(),
    getOrchestratorArchivedDay: (projectId, day) => orchestrators.archivedDay(projectId, day),
    addOrchestratorGoal: async (projectId, text) => {
      await orchestratorWork.addGoal(projectId, { text })
    },
    acceptOrchestratorTask: (projectId, taskId, setAsideFor) =>
      orchestratorWork.accept(projectId, taskId, setAsideFor),
    closeUnchangedOrchestratorTask: (projectId, taskId) =>
      orchestratorWork.closeUnchanged(projectId, taskId),
    sendBackUnchangedOrchestratorTask: (projectId, taskId) =>
      orchestratorWork.sendBackUnchanged(projectId, taskId),
    undoOrchestratorMerge: (projectId, taskId, revert) =>
      orchestratorWork.undoMerge(projectId, taskId, revert),
    retryOrchestratorTask: (projectId, taskId) => orchestratorWork.retry(projectId, taskId, true),
    orchestratorTaskPutAside: (projectId, taskId) => orchestratorWork.putAside(projectId, taskId),
    cancelOrchestratorGoal: (projectId, goalId) => orchestratorWork.cancelGoal(projectId, goalId),
    holdOrchestratorGoal: (projectId, goalId) => orchestratorWork.holdGoal(projectId, goalId),
    moveOrchestratorGoal: (projectId, goalId, move) =>
      orchestratorWork.moveGoal(projectId, goalId, move),
    resumeOrchestratorGoal: (projectId, goalId) => orchestratorWork.resumeGoal(projectId, goalId),
    resumeAllOrchestratorGoals: (projectId) => orchestratorWork.resumeAllGoals(projectId),
    resumeOrchestratorTask: (projectId, taskId) => orchestratorWork.resume(projectId, taskId),
    deleteOrchestratorTask: (projectId, taskId) => orchestratorWork.deleteTask(projectId, taskId),
    clearOrchestratorPutAside: (projectId) => orchestratorWork.clearPutAside(projectId),
    deleteOrchestratorForgottenAside: (projectId, taskIds) =>
      orchestratorWork.deleteForgottenAside(projectId, taskIds),
    keepOrchestratorAside: async (projectId) => orchestratorWork.keepAside(projectId),
    decideOrchestratorLesson: async (projectId, lessonId, kept) =>
      orchestratorWork.decideLesson(projectId, lessonId, kept),
    restoreOrchestrator: (projectId) => orchestratorWork.restoreSetAside(projectId),
    runAllTestsAgain: (projectId) => orchestratorWork.runAllTests(projectId),
    stopAllTests: (projectId) => orchestratorWork.stopFullRun(projectId),
    startOrchestratorOver: (projectId) => orchestratorWork.startOver(projectId),
    handToOrchestrator: (sessionId, way, built) =>
      handToOrchestrator(localMerge, sessionId, way, built),
    giveReplyToOrchestrator: async (sessionId, reply) => {
      const { title, details } = replyGoal(reply)
      await orchestratorWork.handOverGoal(sessionId, title, details)
    },
    openFolderAccessSettings: async (sessionId, noticeId) =>
      openAccessSettings(manager.folderAccessOf(sessionId, noticeId).service),
    askFolderAccessAgain: (sessionId, noticeId) =>
      manager.askFolderAccessAgain(sessionId, noticeId, (service) =>
        askAccessAgain(service, responsibleBundleId(app.isPackaged))
      ),
    openOrchestrator: (projectId) => orchestratorWork.openSession(projectId),
    approveOrchestratorPlan: (projectId, goalId) => orchestratorWork.approvePlan(projectId, goalId),
    editOrchestratorPlan: async (projectId, edit) => orchestratorWork.editPlan(projectId, edit),
    planOrchestratorGoalAgain: (projectId, goalId) => orchestratorWork.planAgain(projectId, goalId),
    holdOrchestratorPlan: (projectId, goalId) => orchestratorWork.holdPlan(projectId, goalId),
    resolveOrchestratorStop: (projectId, stopId, approved) =>
      orchestratorWork.resolveStop(projectId, stopId, approved),
    answerOrchestratorQuestion: (projectId, questionId, answer) =>
      orchestratorWork.answerQuestion(projectId, questionId, answer),
    changeOrchestratorSettings: async (projectId, settings) =>
      orchestratorWork.changeSettings(projectId, settings),
    setOrchestratorTakesWorkFrom: (projectId, source) =>
      orchestratorWork.setTakesWorkFrom(projectId, source),
    setOrchestratorLinearLabel: (projectId, label) =>
      orchestratorWork.setLinearLabel(projectId, label),
    setOrchestratorLimits: (projectId, limits) => orchestratorWork.setLimits(projectId, limits),
    setOrchestratorFastMode: async (projectId, choice) =>
      orchestratorWork.setFastMode(projectId, choice),
    readWorkDestination: async (projectId) =>
      readWorkDestination(store.get(), projectId, await shellEnv()),
    readTaskTestCommands: (projectId) =>
      readTaskTestCommands(byId(store.get().projects, projectId, 'project').repoPath),
    readFullRunSteps: (projectId) =>
      readFullRunSteps(byId(store.get().projects, projectId, 'project').repoPath),
    readSetupCommand: (projectId) =>
      readSetupCommand(byId(store.get().projects, projectId, 'project').repoPath),
    readIsMolyLabSource: (projectId) =>
      readIsMolyLabSource(byId(store.get().projects, projectId, 'project').repoPath),
    projectHasRemote: async (projectId) =>
      hasRemote(byId(store.get().projects, projectId, 'project').repoPath, await gitEnv(projectId)),
    readLocalMerge: (sessionId) => readLocalMerge(localMerge, sessionId),
    mergeIntoLocal: (sessionId, always) => mergeIntoLocal(localMerge, sessionId, always),
    hideLocalMerge: (taskId) => hideLocalMerge(localMerge, taskId),
    undoLocalMerge: (taskId) => undoLocalMerge(localMerge, taskId),
    notNowLocalMerge: (taskId) => notNowLocalMerge(localMerge, taskId),
    giveLocalMergeToOrchestrator: (sessionId, way) =>
      giveLocalMergeToOrchestrator(localMerge, sessionId, way),
    askSessionToFix: (sessionId) => askSessionToFix(localMerge, sessionId),
    askToCommit: (sessionId) => askToCommit(localMerge, sessionId),
    stopLocalMergeFix: (taskId) => stopLocalMergeFix(localMerge, taskId),
    saveLocalMergePatch: (taskId) =>
      saveLocalMergePatch(localMerge, taskId, async (name) => {
        const picked = await dialog.showSaveDialog(window, {
          title: t('localMerge.patch.title'),
          defaultPath: join(paths.downloads(), name),
          filters: [{ name: t('localMerge.patch.filter'), extensions: ['patch'] }]
        })
        return picked.canceled || !picked.filePath ? null : picked.filePath
      }),
    openProjectFolder: (projectId) =>
      openProjectFolder(
        { store, openPath: (path) => openFolderLogged('project-folder', path) },
        projectId
      ),
    deletionPreview: (target) =>
      deletionPreview({ store, sessions: manager, gitEnv, platform }, target),
    deleteTarget: (target, seenFingerprint) =>
      deleteTarget(
        {
          store,
          sessions: manager,
          gitEnv,
          platform,
          secrets: projectSecrets,
          tests: compare.tests
        },
        target,
        seenFingerprint
      ),
    createSession: ({ taskId, agent, accountId }) => {
      const task = byId(store.get().tasks, taskId, 'task')
      return manager.createSession(
        taskId,
        agent,
        startOptions(store.get(), limits, { projectId: task.projectId, agent, accountId })
      )
    },
    archiveSession: (sessionId) => manager.archiveSession(sessionId),
    restoreSession: (sessionId) => manager.restoreSession(sessionId),
    forkSession: (sessionId, turnId) => manager.forkSession(sessionId, turnId),
    clearPreviousSessions: (taskId) => manager.clearPreviousSessions(taskId),
    saveSchedule: (input) => scheduler.save(input),
    removeSchedule: (taskId) => scheduler.remove(taskId),
    resumeSchedule: (taskId) => scheduler.resume(taskId),
    runScheduleNow: (taskId) => scheduler.runNow(taskId),
    removeSession: (sessionId) => manager.removeSession(sessionId),
    openSession: async (sessionId) => {
      await manager.openSession(sessionId)
    },
    dismissSwitchOffer: (sessionId) => switchController.dismissOffer(sessionId),
    resumeNow: (sessionId) => limitPause.resumeNow(sessionId),
    resumeQuitWork: (sessionId) => manager.resumeQuitWork(sessionId),
    answerSpaceSwitchOffer: (sessionId, offerId, move) =>
      manager.answerSpaceSwitchOffer(sessionId, offerId, move),
    switchAccount: async (sessionId, toAccountId, stopWork) => {
      if (accounts.needsSignIn(toAccountId))
        throw new Error(t('limitPause.signIn', { label: accountLabel(store.get(), toAccountId) }))
      return manager.switchAccount(sessionId, toAccountId, { stopWork })
    },
    transferToVendor: async (sessionId, vendor) => ({
      session: await manager.transferToVendor(sessionId, vendor)
    }),
    restartSession: (sessionId) => manager.restartSession(sessionId),
    getSessionIdentity: (sessionId) => manager.identity(sessionId),
    readClipboardFile: () => readClipboardFile(clipboard),
    rememberClipboardImage: (key) => {
      store.update((state) => {
        state.offeredClipboardImages = rememberClipboardImage(state.offeredClipboardImages, key)
      })
    },
    peekClipboardImage: () => peekClipboardImage(clipboard),
    readClipboardImage: (key) => readClipboardImage(clipboard, key),
    dismissQuickReplies: (sessionId, id) => manager.dismissQuickReplies(sessionId, id),
    sendQuickReply: (sessionId, id, choice) => manager.sendQuickReply(sessionId, id, choice),
    sendPrompt: (sessionId, text, images) => manager.sendPrompt(sessionId, text, images),
    retryFailedTurn: (sessionId, failedTurnId) => manager.retryFailedTurn(sessionId, failedTurnId),
    controlGoal: (sessionId, action) => manager.controlGoal(sessionId, action),
    cancel: (sessionId) => manager.cancel(sessionId),
    setPromptEditing: (sessionId, id, editing) => manager.setPromptEditing(sessionId, id, editing),
    editPrompt: (sessionId, id, text) => manager.editPrompt(sessionId, id, text),
    sendQueuedMessage: (sessionId, id) => manager.sendQueuedMessage(sessionId, id),
    deletePrompt: (sessionId, id) => manager.deletePrompt(sessionId, id),
    movePrompt: (sessionId, id, beforeId) => manager.movePrompt(sessionId, id, beforeId),
    steerPrompt: (sessionId, id) => manager.steerPrompt(sessionId, id),
    stopBackground: (sessionId, sessionIds, taskIds) =>
      manager.stopBackground(sessionId, sessionIds, taskIds),
    askTask: (sessionId, taskId) => manager.askTask(sessionId, taskId),
    taskOutput: (sessionId, taskId) => manager.taskOutput(sessionId, taskId),
    respondPermission: (requestId, optionId) => manager.respondPermission(requestId, optionId),
    denyWithReason: (sessionId, requestId, text, images) =>
      manager.denyWithReason(sessionId, requestId, text, images),
    compact: (sessionId, options) => manager.compact(sessionId, options),
    readHandover: (file) => manager.readHandover(file),
    writeHandover: (file, text) => manager.writeHandover(file, text),
    markSeen: (sessionId) => manager.markSeen(sessionId),
    setOption: (sessionId, configId, value) => manager.setOption(sessionId, configId, value),
    getOptions: (sessionId) => manager.getOptions(sessionId),
    getCliCheck: () => cliCheck.get(),
    runSelfCheck: () => cliCheck.run(),
    getCliUpdates: async () => cliUpdater?.status() ?? savedUpdates(),
    checkCliUpdates: async () => cliUpdater?.checkNow() ?? savedUpdates(),
    updateCli: async (agent) => cliUpdater?.updateNow(agent) ?? savedUpdates(),
    postponeCliUpdate: async (agent) => cliUpdater?.postpone(agent),
    installCli: (agent) => cliInstall.install(agent),
    rememberSelection: (selection) => store.rememberSelection(selection),
    forgetOpenedChat: (sessionId) => store.forgetOpenedChat(sessionId),
    setShortcutRecording: (recording) => window.webContents.setIgnoreMenuShortcuts(recording),
    updateSettings: (patch) => {
      const state = theme.updateSettings(patch)
      // Room under a higher ceiling may be what queued tasks of any project wait for.
      if (patch.tasksOnThisMac !== undefined)
        void orchestratorWork.checkSources(state.projects.map(({ id }) => id))
      // A compared agent may wait for a higher account limit.
      if (patch.compare?.maxAccounts !== undefined) limitPause.recheck()
      return state
    },
    updateSpace: async (spaceId, { permissionPolicy, ...patch }) => {
      store.update((draft) => {
        const space = byId(draft.spaces, spaceId, 'space')
        const { name, ...settings } = patch
        if (name !== undefined) renameSpace(draft, spaceId, name)
        Object.assign(space, settings)
      })
      if (permissionPolicy) await manager.setSpacePolicy(spaceId, permissionPolicy)
      manager.refreshIdentities()
      return store.get()
    },
    setStrictMode: (spaceId, on) => setStrictMode(isolation, spaceId, on),
    probeStrictHome: (spaceId) => probeSpaceStrictHome(isolation, spaceId),
    setConfigMode: (spaceId, input) => setConfigMode(isolation, spaceId, input),
    availableGhLogins: () => accounts.availableGhLogins(),
    startAccountLogin: (kind, opts) => accounts.startLogin(kind, opts),
    cancelAccountLogin: (loginId) => accounts.cancelLogin(loginId),
    openAccountLoginPage: (loginId) => accounts.openPage(loginId),
    submitAccountLoginCode: (loginId, code) => accounts.submitCode(loginId, code),
    setAccountWindowStart: (id, enabled) => accounts.setWindowStart(id, enabled),
    freezeAccount: (id, freeze) => accounts.freeze(id, freeze),
    unfreezeAccount: (id) => accounts.unfreeze(id),
    renameAccount: (vendor, id, name) => accounts.rename(vendor, id, name),
    removeAccount: async (kind, id) => {
      try {
        return await accounts.remove(kind, id)
      } finally {
        manager.refreshIdentities()
      }
    },
    checkAccounts: () => accounts.checkHealth(),
    offerStar: () => githubStar.offer(),
    starShown: async (scene) => githubStar.shown(scene),
    giveStar: (accountId) => githubStar.give(accountId),
    getPins: (sessionId) => pins.state(sessionId),
    setFrontendOpen: (sessionId, open) => pins.setOpen(sessionId, open),
    setPickerMode: (sessionId, mode) => pins.setMode(sessionId, mode),
    pinPage: (sessionId) => pins.pinPage(sessionId),
    setFrozen: (sessionId, frozen) => pins.setFrozen(sessionId, frozen),
    setActivePin: (sessionId, pinId) => pins.setActivePin(sessionId, pinId),
    removePin: (sessionId, pinId) => {
      pins.forgetPins(sessionId, [pinId])
      return edits.onPinsChanged(sessionId)
    },
    clearPins: (sessionId) => {
      pins.clear(sessionId)
      return edits.onPinsChanged(sessionId)
    },
    sendFrontendBatch: async (sessionId, input) => {
      try {
        return await batches.send(sessionId, input)
      } finally {
        await edits.onPinsChanged(sessionId)
      }
    },
    revertAgentTurn: (taskId, turnId) => agentTurns.revert(taskId, turnId),
    previewRestore: (taskId, turnId, point) => agentTurns.previewRestore(taskId, turnId, point),
    restoreFiles: (taskId, turnId, point) => agentTurns.restoreFiles(taskId, turnId, point),
    undoRestore: (taskId, restoreId) => agentTurns.undoRestore(taskId, restoreId),
    inspectPin: (sessionId, pinId) => edits.inspect(sessionId, pinId),
    previewEdit: (sessionId, pinId, edit) => edits.preview(sessionId, pinId, edit),
    cancelEdit: (sessionId) => edits.cancel(sessionId),
    applyEdit: (sessionId) => edits.apply(sessionId),
    undoEdit: (sessionId) => edits.undo(sessionId),
    sendEditToAgent: (sessionId) => edits.sendToAgent(sessionId),
    sendConsoleErrors: (sessionId) => consoleErrors.send(sessionId),
    dismissConsoleErrors: (sessionId) => consoleErrors.dismiss(sessionId)
  }
}
