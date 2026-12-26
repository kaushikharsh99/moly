import type { McpServer } from '@agentclientprotocol/sdk'
import { mkdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { parse as parseToml } from 'smol-toml'
import { spaceHiggsfieldAccount } from '../shared/higgsfield'
import { resolveIdentity } from '../shared/overrides'
import type { IsolationTarget } from '../shared/isolation'
import { DEFAULT_MCP_HEADER_NAME, HAS_DEFAULT_LOGIN } from '../shared/types'
import type {
  AiAccount,
  AppState,
  McpServerConfig,
  PluginOverlay,
  Project,
  Session,
  SessionIdentityView,
  SkippedLink,
  Space,
  SpaceIdentity,
  Task,
  Vendor
} from '../shared/types'
import { t } from '../renderer/src/strings/t'
import {
  shareHistory,
  historyDirsFor,
  repairSharedHistory,
  historyBaseFor,
  historyLinkedElsewhere
} from './accounts/history-share'
import { KeyedQueue } from './keyed-queue'
import { AGENT_GROUP_MARKER } from './agents/process-snapshot'
import { isIsolatedSpace, spaceAccountIds, spacesHoldingAccount } from './accounts/space-accounts'
import { accountFollowsSet, linkAccountToSet, linksIntoSet, setRootsFor } from './config/own-set'
import { cleanAmbientEnv } from './env-hygiene'
import { homeEnv, homeFolders } from './env/home-env'
import { LAUNCH_ENV, SHELL_STARTUP_OVERRIDES, XDG_HOMES } from './env/launch-env-names'
import { platform } from './platform'
import type { Platform } from '../shared/platform'
import { platformSupport } from '../shared/platform-support'
import { ensureStrictHome, sharedToolPath } from './strict/strict-home'
import { strictAmbientEnv, strictDenyRules } from './strict/strict-env'
import { messageOf } from '../shared/errors'
import { isolationDenyRules, isolationTargets, type IsolationPlaces } from './accounts/isolation'
import { windowsCredentialPlaces } from './accounts/windows-credentials'
import { normaliseEnvNames } from './env/env-names'
import { writeSandboxProfile } from './grok/sandbox-file'
import { sandboxDenyPaths } from './grok/sandbox-profile'
import { provisionClaudeDir, provisionCodexDir } from './accounts/folders'
import { paths } from './paths'
import { BROWSER_MCP_NAME, browserMcpServer, type BrowserMcpInput } from './preview/browser-mcp'
import type { PreviewTokens } from './preview/cdp/preview-tokens'
import { previewWsEndpoint } from './preview/cdp/gateway'
import {
  effectiveLocalMerge,
  effectiveMergePolicy,
  defaultBranchOf,
  claudeDenyRules,
  taskPreamble
} from './finish/merge-policy'
import { byId } from '../shared/by-id'
import { held } from '../shared/comparison'
import { unlessCode } from './errno'
import { claudePrecomputeAllowed } from './claude/precompute-compaction'
import {
  asyncCompactionEntry,
  codexCompaction,
  type CodexCompaction
} from './codex/async-compaction'
import { hasRemote, prepareWorktreeGitDirs, repoBaseRef, type WorktreeGitDirs } from './git'
import { realGitConfigGlobal } from './git-global'
import {
  gitDeps,
  gitIdentityEnv,
  projectIdentity,
  resolveGitInputs,
  type GitDeps,
  type GitInputs
} from './git-env'
import { envSecretAccount, HEADER_SECRET_ACCOUNT, pickAccountId } from './identity'
import { givenToAgents, resolveMcpServers } from '../shared/mcp-assignment'
import { readSecret } from './secrets/owned'
import { projectSecretService } from './secrets/project-secrets'
import { secretNameRefusal } from './secrets/project-secret-rules'
import { isRecord } from '../shared/record'
import { MOLYLAB_MCP_NAME } from './space-settings'
import { linearAccountFor } from './tickets/tickets'
import { jiraAccountFor } from './jira/credentials'
import { MAX_TOOL_WAIT_SEC, type MolylabMcp } from './comms/molylab-mcp'
import { checkerBrief, type CheckerBrief } from './work/fresh-checks'
import { workFlow } from '../shared/work-flow'
import { unlinkShared } from './shared-link'
import { shPath } from './shell-quote'
import { OUTSIDE_APPS_TOKEN_ENV } from '../shared/outside-apps'

export type LaunchPhase = 'account' | 'history' | 'home' | 'git' | 'secrets' | 'mcp'

export interface LaunchDeps extends GitDeps {
  preview?: {
    tokens: PreviewTokens
    port: number
    launcherPath: string
    binPath: string
    nodePath: string
  }
  hasRemote: typeof hasRemote
  repoBaseRef: (repoPath: string, env: NodeJS.ProcessEnv) => Promise<string>
  molylabMcp?: Pick<MolylabMcp, 'issueToken' | 'revoke'>
  readSecret: (service: string, account: string) => Promise<string | null>
  readAccountConfig: (vendor: Vendor, configDir: string | null) => Promise<AccountConfig>
  claudePrecomputeAllowed: typeof claudePrecomputeAllowed
  provision: (account: AiAccount) => Promise<void>
  accountInUse: (key: string) => boolean
  // The lessons the author kept for the project.
  lessons: (projectId: string) => string[]
  taskSpec: (molyTaskId: string) => CheckerBrief['spec']
  // The English name of the language the author reads: the chosen one, else the system's.
  language: () => string
  shareHistory: typeof shareHistory
  historyLinked: typeof repairSharedHistory
  worktreeGitDirs: typeof prepareWorktreeGitDirs
  writeSandboxProfile: typeof writeSandboxProfile
  time: <T>(phase: LaunchPhase, work: () => Promise<T>) => Promise<T>
  platform: Platform
  isolation: () => IsolationPlaces
}

interface AccountConfig {
  file: string
  names: string[]
  outsideAppNames?: string[]
  codexCompaction?: CodexCompaction
}

type ConfigDirEnv = 'CLAUDE_CONFIG_DIR' | 'CODEX_HOME' | 'GROK_HOME'

export interface LaunchInputs {
  preview: BrowserMcpInput | null
  hasRemote: boolean
  lessons: string[]
  taskSpec?: CheckerBrief['spec']
  language: string
  defaultBranch: string
  gitHooksDir: string
  shimsDir: string
  molylab: { url: string; token: string } | null
  nestedFolder?: { accountId: string; variable: ConfigDirEnv; path: string; exists: boolean }
  historyShared: boolean | null
  historyNotice?: string
  baseEnv: NodeJS.ProcessEnv
  git: GitInputs
  secrets: Record<string, string | null> // keyed `${service}|${account}`
  // Keyed by name: its value, or why the session starts without it.
  projectSecrets: Record<string, { value: string } | { reason: string }>
  accountConfig: AccountConfig
  claudePrecompute: boolean
  strict: { home: string; realHome: string; linked: string[] } | null
  home?: string // the space home: Grok's in every space, any session's in strict mode
  platform: Platform
  gitConfigGlobal?: string
  codexGitDirs: WorktreeGitDirs | null
  // Its profile's name, and what Moly refuses on its permission requests in every mode. Grok
  // documents its --deny rules for its TUI and headless runs, not for `grok agent`, and its sandbox
  // matches files, so it cannot stop a command from asking the Keychain daemon.
  grokSandbox: { profile: string; refused: IsolationTarget[] } | null
  isolation: IsolationPlaces
}

export interface ClaudeLaunchOptions {
  settings: {
    autoContinueAtUsageLimit: false
    precomputeCompactionEnabled: boolean
    crossSessionInbound: 'refuse'
    permissions: { blockWritesOutsideWorkingDirectories: boolean; deny?: string[] }
    enabledPlugins?: Record<string, boolean>
  }
  disallowedTools: string[]
}

export interface SessionLaunch {
  taskRules: string
  env: NodeJS.ProcessEnv
  claudeOptions: ClaudeLaunchOptions
  mcpServers: McpServer[]
  skippedMcp: { name: string; reason: string }[]
  missingSecrets: { name: string; reason: string }[]
  identity: SessionIdentityView
  refused: IsolationTarget[]
}

interface LaunchTarget {
  session: Session
  task: Task
  project: Project
  space: Space
}

interface SecretRef {
  name: string // the header or environment variable that carries the secret
  service: string
  account: string
}

interface VendorLaunch {
  configDirEnv: ConfigDirEnv
  mcpConfigFile: (configDir: string | null) => string
  mcpServersKey: string
  parseConfig: (text: string) => unknown
  provision: (configDir: string) => Promise<void>
}

export const VENDOR_LAUNCH: Record<Vendor, VendorLaunch> = {
  claude: {
    configDirEnv: 'CLAUDE_CONFIG_DIR',
    mcpConfigFile: (configDir) => join(configDir ?? homedir(), '.claude.json'),
    mcpServersKey: 'mcpServers',
    parseConfig: (text) => JSON.parse(text),
    provision: (configDir) => provisionClaudeDir(configDir)
  },
  codex: {
    configDirEnv: 'CODEX_HOME',
    mcpConfigFile: (configDir) => join(configDir ?? join(homedir(), '.codex'), 'config.toml'),
    mcpServersKey: 'mcp_servers',
    parseConfig: parseToml,
    provision: (configDir) => provisionCodexDir(configDir)
  },
  grok: {
    configDirEnv: 'GROK_HOME',
    mcpConfigFile: (configDir) => {
      if (configDir === null) throw new Error(t('errors.grok.noAccount'))
      return join(configDir, 'config.toml')
    },
    mcpServersKey: 'mcp_servers',
    parseConfig: parseToml,
    provision: async () => {}
  }
}

function launchTarget(state: AppState, sessionId: string): LaunchTarget {
  const session = byId(state.sessions, sessionId, 'session')
  const task = byId(state.tasks, session.taskId, 'task')
  const project = byId(state.projects, task.projectId, 'project')
  return { session, task, project, space: byId(state.spaces, project.spaceId, 'space') }
}

// accountId null is the default login: no account folder at all.
function sessionAccount(state: AppState, session: Session): AiAccount | null {
  if (session.accountId === null) return null
  const account = state.aiAccounts.find(
    ({ id, vendor }) => id === session.accountId && vendor === session.agent
  )
  if (!account) throw new Error(t('errors.accountRemoved'))
  return account
}

export function nestedSessionAccount(state: AppState, sessionId: string): AiAccount | null {
  const { session, project, space } = launchTarget(state, sessionId)
  // Grok could load that account's Claude hooks through the folder.
  if (session.agent === 'grok') return null
  const identity = resolveIdentity(space, project)
  const vendor = session.agent === 'claude' ? 'codex' : 'claude'
  const id = pickAccountId(identity, vendor)
  return state.aiAccounts.find((account) => account.id === id && account.vendor === vendor) ?? null
}

function nestedFolder(
  state: AppState,
  sessionId: string,
  exists: (path: string) => boolean
): LaunchInputs['nestedFolder'] {
  const account = nestedSessionAccount(state, sessionId)
  return account
    ? {
        accountId: account.id,
        variable: VENDOR_LAUNCH[account.vendor].configDirEnv,
        path: account.configDir,
        exists: exists(account.configDir)
      }
    : undefined
}

function secretRefs(server: McpServerConfig): SecretRef[] {
  if (server.transport === 'http') {
    if (!server.headerSecretRef) return []
    const name = server.headerName ?? DEFAULT_MCP_HEADER_NAME
    return [{ name, service: server.headerSecretRef, account: HEADER_SECRET_ACCOUNT }]
  }
  return Object.entries(server.envSecretRefs ?? {}).map(([name, service]) => ({
    name,
    service,
    account: envSecretAccount(name)
  }))
}

function secretKey({ service, account }: SecretRef): string {
  return `${service}|${account}`
}

function agentMcpServers(state: AppState, space: Space, project: Project): McpServerConfig[] {
  return resolveMcpServers(state.mcpServers, space, project).filter(givenToAgents)
}

async function readAccountConfigFile(
  vendor: Vendor,
  configDir: string | null
): Promise<AccountConfig> {
  const file = VENDOR_LAUNCH[vendor].mcpConfigFile(configDir)
  const text = await unlessCode('ENOENT', null, readFile(file, 'utf8')).catch((cause: unknown) => {
    throw new Error(t('errors.mcp.configUnreadable', { path: file }), { cause })
  })
  if (text === null) return { file, names: [] }
  const servers = parseAccountConfig(vendor, text)
  if (servers === null) throw new Error(t('errors.mcp.configUnreadable', { path: file }))
  return { file, ...servers }
}

// Only names and settings leave this parser; the file also holds credentials and is never logged.
function parseAccountConfig(vendor: Vendor, text: string): Omit<AccountConfig, 'file'> | null {
  const { parseConfig, mcpServersKey } = VENDOR_LAUNCH[vendor]
  let document: unknown
  try {
    document = parseConfig(text)
  } catch {
    // The parse error quotes the file, so the caller reports only its path.
    return null
  }
  if (!isRecord(document)) return null
  const servers = document[mcpServersKey] ?? {}
  if (!isRecord(servers)) return null
  if (vendor !== 'codex') return { names: Object.keys(servers) }
  return {
    names: Object.keys(servers),
    outsideAppNames: Object.entries(servers)
      .filter(
        ([, server]) =>
          isRecord(server) &&
          isRecord(server.env) &&
          Object.hasOwn(server.env, OUTSIDE_APPS_TOKEN_ENV)
      )
      .map(([name]) => name),
    codexCompaction: codexCompaction(document)
  }
}

async function provisionAccount({ vendor, configDir }: AiAccount): Promise<void> {
  await VENDOR_LAUNCH[vendor].provision(configDir)
}

export async function dedicatedAccountProblems(
  state: AppState,
  spaceId: string
): Promise<string[]> {
  const space = byId(state.spaces, spaceId, 'space')
  return accountProblems(state, space, spaceAccountIds(state, space))
}

async function accountProblems(
  state: AppState,
  space: Space,
  accountIds: Set<string>
): Promise<string[]> {
  const problems: string[] = []
  for (const account of state.aiAccounts.filter(({ id }) => accountIds.has(id))) {
    for (const other of spacesHoldingAccount(state, account.id)) {
      if (other.id === space.id) continue
      problems.push(t('isolatedSpace.accountShared', { label: account.label, space: other.name }))
    }
    if (
      (account.vendor === 'claude' || account.vendor === 'codex') &&
      (await historyLinkedElsewhere(
        account.configDir,
        paths.spaceHistoryBase(space.id),
        historyDirsFor(account.vendor)
      ))
    ) {
      problems.push(t('isolatedSpace.foreignHistory', { label: account.label }))
    }
  }
  return problems
}

// An isolated space's account would bring its own set and private history into this space.
function assertNotIsolatedElsewhere(
  state: AppState,
  space: Space,
  accounts: (AiAccount | null)[]
): void {
  const problems = accounts.flatMap((account) =>
    account === null
      ? []
      : spacesHoldingAccount(state, account.id)
          .filter((other) => other.id !== space.id && isIsolatedSpace(other))
          .map((other) =>
            t('isolatedSpace.accountShared', { label: account.label, space: other.name })
          )
  )
  if (problems.length > 0) throw new Error(problems.join('\n'))
}

async function assertDedicatedAccount(
  state: AppState,
  space: Space,
  session: Session,
  account: AiAccount | null
): Promise<void> {
  const accountIds = spaceAccountIds(state, space)
  if (account !== null) accountIds.add(account.id)
  const problems = await accountProblems(state, space, accountIds)
  if (problems.length > 0) throw new Error(problems.join('\n'))
  if (account === null) {
    throw new Error(t('isolatedSpace.noAccount', { vendor: t(`vendor.${session.agent}`) }))
  }
}

async function linkToOwnSet(space: Space, account: AiAccount, inUse: boolean): Promise<void> {
  const roots = setRootsFor(space)
  if (roots === null) throw new Error(t('isolatedSpace.noOwnSet'))
  const bases = { claude: paths.claudeBase(), codex: paths.codexBase() }
  if (!inUse) await linkAccountToSet(account, roots, bases)
  else if (!(await accountFollowsSet(account, roots, bases))) {
    throw new Error(t('isolatedSpace.accountBusy', { label: account.label }))
  }
}

// Base provisioning would link the base config back in, so in Own mode an account is only linked
// to the set; Shared mode first drops the links an Own launch left. A running process keeps the
// links it started with.
async function prepareAccountConfig(
  space: Space,
  account: AiAccount,
  inUse: boolean,
  provision: LaunchDeps['provision']
): Promise<void> {
  if (space.configMode === 'own') return linkToOwnSet(space, account, inUse)
  const left = space.ownConfigDir === null ? [] : await linksIntoSet(account, space.ownConfigDir)
  if (left.length > 0 && inUse) {
    throw new Error(t('isolatedSpace.accountBusy', { label: account.label }))
  }
  for (const name of left) await unlinkShared(join(account.configDir, name))
  if (!inUse) await provision(account)
}

// Sessions of one space start under different account guards but share its strict home.
const strictHomeGuard = new KeyedQueue()

export function assertStrictHomeSupported(platform: Platform): void {
  if (!platformSupport(platform).strictHome) throw new Error(t('errors.strict.notOnWindows'))
}

export async function ensureSpaceStrictHome(
  state: AppState,
  space: Space,
  baseEnv: NodeJS.ProcessEnv
): Promise<{ home: string; realHome: string; linked: string[]; skipped: SkippedLink[] }> {
  const home = paths.strictHome(space.id)
  const realHome = paths.realHome()
  const result = await strictHomeGuard.run(home, async () => {
    const made = await ensureStrictHome({
      home,
      realHome,
      links: state.settings.strictHomeLinks,
      forbiddenRoots: [paths.molyHome(), paths.accountsRoot()],
      loginPath: baseEnv.PATH ?? '',
      shimsDir: paths.shimsDir()
    })
    for (const folder of homeFolders(home, platform)) await mkdir(folder, { recursive: true })
    return made
  })
  return { home, realHome, ...result }
}

// Windows has no symlinks or shell startup files for the strict-home builder: Grok gets a plain
// per-space folder, which still keeps it away from the user's own .claude and .grok.
async function windowsGrokHome(spaceId: string): Promise<string> {
  const home = paths.strictHome(spaceId)
  for (const folder of homeFolders(home, 'windows')) await mkdir(folder, { recursive: true })
  return home
}

// The XDG folders and the shell startup follow HOME, so nothing of the user's own agent setup is
// found through them.
function withSpaceHome(
  env: NodeJS.ProcessEnv,
  home: string | undefined,
  gitConfigGlobal: string | undefined,
  on: Platform
): NodeJS.ProcessEnv {
  if (home === undefined) return env
  const moved: NodeJS.ProcessEnv = { ...env, ...homeEnv(home, on) }
  for (const name of [...XDG_HOMES, ...SHELL_STARTUP_OVERRIDES]) delete moved[name]
  if (gitConfigGlobal !== undefined) moved[LAUNCH_ENV.gitConfigGlobal] = gitConfigGlobal
  return moved
}

// Filtered before any launch variable is added, so the filter never drops one. The agent CLI
// is looked up on this PATH before any shell sources tool-init, so it carries the shared tool
// folders too.
export function launchAmbientEnv(
  baseEnv: NodeJS.ProcessEnv,
  strict: LaunchInputs['strict']
): NodeJS.ProcessEnv {
  if (strict === null) return baseEnv
  const { home, realHome, linked } = strict
  const env = strictAmbientEnv(cleanAmbientEnv(baseEnv), home, realHome)
  const tools = sharedToolPath({ realHome, linked, loginPath: baseEnv.PATH ?? '' })
  env.PATH = [...tools.map((rel) => join(home, rel)), ...(env.PATH ? [env.PATH] : [])].join(
    delimiter
  )
  return env
}

function launchDeps(deps: Partial<LaunchDeps>): LaunchDeps {
  const git = gitDeps(deps)
  const on = deps.platform ?? platform
  return {
    ...git,
    repoBaseRef: deps.repoBaseRef ?? repoBaseRef,
    hasRemote: deps.hasRemote ?? hasRemote,
    molylabMcp: deps.molylabMcp,
    preview: deps.preview,
    readSecret: deps.readSecret ?? readSecret,
    readAccountConfig: deps.readAccountConfig ?? readAccountConfigFile,
    claudePrecomputeAllowed: deps.claudePrecomputeAllowed ?? claudePrecomputeAllowed,
    provision: deps.provision ?? provisionAccount,
    accountInUse: deps.accountInUse ?? (() => false),
    lessons: deps.lessons ?? (() => []),
    taskSpec: deps.taskSpec ?? (() => undefined),
    language: deps.language ?? (() => 'English'),
    shareHistory: deps.shareHistory ?? shareHistory,
    historyLinked: deps.historyLinked ?? repairSharedHistory,
    worktreeGitDirs: deps.worktreeGitDirs ?? prepareWorktreeGitDirs,
    writeSandboxProfile: deps.writeSandboxProfile ?? writeSandboxProfile,
    time: deps.time ?? ((_phase, work) => work()),
    platform: on,
    isolation: deps.isolation ?? (() => isolationPlaces(on, git.baseEnv.XDG_CONFIG_HOME))
  }
}

async function readProjectSecret(
  deps: LaunchDeps,
  projectId: string,
  name: string
): Promise<LaunchInputs['projectSecrets'][string]> {
  const refusal = secretNameRefusal(name)
  if (refusal !== null) return { reason: t(refusal, { name }) }
  try {
    const value = await deps.readSecret(projectSecretService(projectId), name)
    return value ? { value } : { reason: t('chat.secretNoValue') }
  } catch (error) {
    // The store's own timeout ends a read stuck on a locked keychain.
    return { reason: messageOf(error) }
  }
}

export async function prepareSessionLaunch(
  state: AppState,
  sessionId: string,
  partialDeps: Partial<LaunchDeps> = {}
): Promise<LaunchInputs> {
  const deps = launchDeps(partialDeps)
  const { time } = deps
  const { session, task, project, space } = launchTarget(state, sessionId)
  // A strict space brought from a Mac never runs unisolated where the strict home cannot be built.
  if (space.strictMode) assertStrictHomeSupported(deps.platform)
  const account = sessionAccount(state, session)
  if (!HAS_DEFAULT_LOGIN[session.agent] && account === null) {
    throw new Error(t('errors.grok.noAccount'))
  }
  const nested = nestedSessionAccount(state, sessionId)
  if (isIsolatedSpace(space)) await assertDedicatedAccount(state, space, session, account)
  else assertNotIsolatedElsewhere(state, space, [account, nested])
  let historyShared: boolean | null = null
  let historyNotice: string | undefined
  let grokSandbox: LaunchInputs['grokSandbox'] = null
  const isolation = deps.isolation()
  if (account !== null) {
    // Never re-created: a fresh folder would be a signed-out account under the old id.
    if (!deps.exists(account.configDir)) {
      throw new Error(t('errors.accountFolderMissing', { path: account.configDir }))
    }
    const inUse = deps.accountInUse(account.id)
    await time('account', () => prepareAccountConfig(space, account, inUse, deps.provision))
    if (account.vendor === 'grok') {
      // One profile per project: an account folder is shared by every space that uses it, and a
      // project can override the space's accounts. The launch fails closed: Moly stops on a
      // sandbox.toml it cannot update, and Grok refuses to start under a profile it cannot apply.
      const profile = `moly-${project.id}`
      const refused = grokTargets(state, session, space, project, isolation)
      const deny = sandboxDenyPaths(refused, isolation.home)
      await time('account', () => deps.writeSandboxProfile(account.configDir, profile, deny))
      grokSandbox = { profile, refused }
    }
    if (account.vendor === 'claude' || account.vendor === 'codex') {
      try {
        const base = historyBaseFor(state, account)
        const dirs = historyDirsFor(account.vendor)
        if (inUse)
          historyShared = await time('history', () =>
            deps.historyLinked(account.configDir, base, dirs)
          )
        else {
          const { conflicts } = await time('history', () =>
            deps.shareHistory(account.configDir, base, dirs)
          )
          if (conflicts.length > 0)
            historyNotice = t('history.mergePending', {
              count: conflicts.length,
              path: account.configDir
            })
          historyShared = true
        }
      } catch (error) {
        historyShared = false
        historyNotice = t('history.failed', { message: messageOf(error) })
      }
    }
  }
  // The nested CLI reads the other vendor's account; outside an own set it keeps its sign-in links.
  if (nested !== null && space.ownConfigDir !== null && deps.exists(nested.configDir)) {
    await time('account', () =>
      prepareAccountConfig(space, nested, deps.accountInUse(nested.id), deps.provision)
    )
  }
  const strict = space.strictMode
    ? await time('home', () => ensureSpaceStrictHome(state, space, deps.baseEnv))
    : null
  // Grok runs the user's Claude hooks and follows the global CLAUDE.md under the real HOME.
  const home =
    strict?.home ??
    (session.agent === 'grok'
      ? await time('home', async () =>
          deps.platform === 'windows'
            ? windowsGrokHome(space.id)
            : (await ensureSpaceStrictHome(state, space, deps.baseEnv)).home
        )
      : undefined)
  // A strict session gets no global git config, Grok's included.
  const gitConfigGlobal =
    session.agent === 'grok' && !space.strictMode
      ? await time('git', () => realGitConfigGlobal(deps.baseEnv, deps.exists))
      : undefined

  const resolved = projectIdentity(state, project.id)
  const git = await time('git', () => resolveGitInputs(resolved, deps))
  const secrets: LaunchInputs['secrets'] = {}
  const projectSecrets: LaunchInputs['projectSecrets'] = {}
  const servers = agentMcpServers(state, space, project)
  await time('secrets', async () => {
    for (const server of servers) {
      for (const ref of secretRefs(server)) {
        secrets[secretKey(ref)] = await deps.readSecret(ref.service, ref.account)
      }
    }
    // In parallel, so a locked store delays the start by one of its timeouts, not one per secret.
    await Promise.all(
      project.secrets.map(async ({ name }) => {
        projectSecrets[name] = await readProjectSecret(deps, project.id, name)
      })
    )
  })
  const accountConfig =
    session.agent === 'codex' || servers.length || deps.molylabMcp || deps.preview
      ? await time('mcp', () => deps.readAccountConfig(session.agent, account?.configDir ?? null))
      : { file: '', names: [] }
  const claudePrecompute =
    session.agent === 'claude' &&
    (await time('account', () =>
      deps.claudePrecomputeAllowed(account?.configDir ?? paths.claudeBase(), task.worktreePath)
    ))

  const gitEnv = gitIdentityEnv(deps.baseEnv, resolved.identity, git, deps.platform)
  const { codexGitDirs, remote, baseRef } = await time('git', async () => ({
    codexGitDirs:
      session.agent === 'codex'
        ? await deps.worktreeGitDirs(project.repoPath, task.worktreePath, task.branch, gitEnv)
        : null,
    remote: await deps.hasRemote(project.repoPath, gitEnv),
    baseRef: await deps.repoBaseRef(project.repoPath, gitEnv)
  }))
  return {
    hasRemote: remote,
    lessons: deps.lessons(project.id),
    taskSpec: session.checker ? deps.taskSpec(task.id) : undefined,
    language: deps.language(),
    defaultBranch: defaultBranchOf(baseRef),
    gitHooksDir: paths.gitHooksDir(),
    shimsDir: paths.shimsDir(),
    molylab:
      deps.molylabMcp?.issueToken(sessionId, {
        linear: linearAccountFor(state, project.id) !== null,
        jira: jiraAccountFor(state, project.id) !== null
      }) ?? null,
    // The frontend session edits what the author shows it; it does not drive the preview.
    preview:
      deps.preview && !session.frontend
        ? {
            endpoint: previewWsEndpoint(deps.preview.port, session.id),
            token: deps.preview.tokens.issue(sessionId),
            nodePath: deps.preview.nodePath,
            launcherPath: deps.preview.launcherPath,
            binPath: deps.preview.binPath
          }
        : null,
    nestedFolder: nestedFolder(state, sessionId, deps.exists),
    historyShared,
    historyNotice,
    baseEnv: deps.baseEnv,
    git,
    secrets,
    projectSecrets,
    accountConfig,
    claudePrecompute,
    strict,
    home,
    platform: deps.platform,
    gitConfigGlobal,
    codexGitDirs,
    grokSandbox,
    isolation
  }
}

// Other Claude sessions on this Mac (other apps, terminals, other spaces) can neither message a
// Moly Lab session nor be listed by it, and file writes stay inside the task's worktree.
export function claudeOptions(
  overlay: PluginOverlay,
  { precompute }: { precompute: boolean }
): ClaudeLaunchOptions {
  const settings: ClaudeLaunchOptions['settings'] = {
    autoContinueAtUsageLimit: false,
    precomputeCompactionEnabled: precompute,
    crossSessionInbound: 'refuse',
    permissions: { blockWritesOutsideWorkingDirectories: true }
  }
  if (overlay.enabled.length > 0 || overlay.disabled.length > 0) {
    settings.enabledPlugins = Object.fromEntries([
      ...overlay.enabled.map((id) => [id, true]),
      ...overlay.disabled.map((id) => [id, false])
    ])
  }
  return { settings, disallowedTools: ['ListAgents'] }
}

function secretFields(
  server: McpServerConfig,
  secrets: LaunchInputs['secrets']
): { name: string; value: string }[] | null {
  const fields: { name: string; value: string }[] = []
  for (const ref of secretRefs(server)) {
    const value = secrets[secretKey(ref)]
    // An empty item counts as missing: it would only send an empty header or variable.
    if (!value) return null
    fields.push({ name: ref.name, value })
  }
  return fields
}

function acpServer(
  server: McpServerConfig,
  secrets: LaunchInputs['secrets'],
  placeSecret: (value: string) => string
): { server: McpServer } | { reason: string } {
  const fields = secretFields(server, secrets)
  if (fields === null) return { reason: t('errors.mcp.secretMissing') }
  const placed = fields.map(({ name, value }) => ({ name, value: placeSecret(value) }))
  return {
    server:
      server.transport === 'http'
        ? { type: 'http', name: server.name, url: server.url, headers: placed }
        : { name: server.name, command: server.command, args: server.args ?? [], env: placed }
  }
}

// codex-acp sends CODEX_CONFIG as the thread config of every session it starts, loads or forks.
// Its mcp_servers table merges over the account's config.toml but replaces an app-server -c table,
// and ACP-sent servers would replace it in turn; so Codex gets every Moly server here and none over
// ACP. Without the approval mode Codex refuses each call under approval_policy never.
// The features table merges over the account's [features] too. Codex starts a stdio server with a
// filtered environment, so env_vars passes the adapter's group marker on, which ends the helper with its session.
function codexSessionConfig(
  servers: McpServer[],
  outsideAppNames: string[],
  compaction: CodexCompaction | undefined
): string {
  const pairs = (list: { name: string; value: string }[]): Record<string, string> =>
    Object.fromEntries(list.map(({ name, value }) => [name, value]))
  const table = servers.map((server) => [
    server.name,
    {
      ...('url' in server
        ? { url: server.url, http_headers: pairs(server.headers) }
        : {
            command: server.command,
            args: server.args,
            env: pairs(server.env),
            env_vars: [AGENT_GROUP_MARKER]
          }),
      default_tools_approval_mode: 'approve'
    }
  ])
  const mcpServers = [...table, ...outsideAppNames.map((name) => [name, { enabled: false }])]
  return JSON.stringify({
    ...(mcpServers.length > 0 ? { mcp_servers: Object.fromEntries(mcpServers) } : {}),
    ...asyncCompactionEntry(compaction)
  })
}

// A linked worktree's index, HEAD and branch live in the main repository's .git, which Codex's
// sandbox keeps read-only. The branch's remote-tracking ref is granted for a push; .git/config
// stays closed, so createTaskWorktree presets the upstream. JSON quoting is valid TOML key quoting.
function codexGitWrites({ common, admin }: WorktreeGitDirs, branch: string): string {
  const paths = [
    admin,
    join(common, 'objects'),
    join(common, 'refs', 'heads', branch),
    join(common, 'refs', 'heads', `${branch}.lock`),
    join(common, 'logs', 'refs', 'heads', branch),
    join(common, 'refs', 'remotes', 'origin', branch),
    join(common, 'refs', 'remotes', 'origin', `${branch}.lock`),
    join(common, 'logs', 'refs', 'remotes', 'origin', branch)
  ]
  return paths.map((path) => `${JSON.stringify(path)}="write"`).join(',')
}

// The real home's paths, not the session's: HOME is moved for Grok sessions. Windows names its
// AppData folders in Moly's own env, the same for every session.
function isolationPlaces(on: Platform, xdgConfigHome: string | undefined): IsolationPlaces {
  const home = homedir()
  return on === 'windows'
    ? {
        platform: on,
        home,
        xdgConfigHome,
        ...windowsCredentialPlaces(normaliseEnvNames(process.env, on), paths.secretsVault())
      }
    : { platform: on, home, xdgConfigHome }
}

// Settings only, like the rest of the key: the login shell's env is not part of it. A launch stops
// on a place it cannot protect; the key holds the reason instead, so a check of live sessions never
// throws and the session's next start shows the error.
function keyIsolation(
  state: AppState,
  session: Session,
  space: Space,
  project: Project,
  identity: SpaceIdentity
): { isolationDenyRules: string[] | string; grokSandbox: string[] | null } {
  try {
    const places = isolationPlaces(platform, undefined)
    return {
      isolationDenyRules: isolationFor(state, session, identity, places),
      grokSandbox:
        session.agent === 'grok'
          ? sandboxDenyPaths(grokTargets(state, session, space, project, places), places.home)
          : null
    }
  } catch (error) {
    return { isolationDenyRules: messageOf(error), grokSandbox: null }
  }
}

function grokTargets(
  state: AppState,
  session: Session,
  space: Space,
  project: Project,
  places: IsolationPlaces
): IsolationTarget[] {
  const identity = resolveIdentity(space, project)
  return isolationTargets(state, identity, session.accountId, places)
}

function isolationFor(
  state: AppState,
  session: Session,
  identity: SpaceIdentity,
  places: IsolationPlaces
): string[] {
  return session.agent === 'claude'
    ? isolationDenyRules(state, identity, session.accountId, places)
    : []
}

export function buildSessionLaunch(
  state: AppState,
  sessionId: string,
  inputs: LaunchInputs
): SessionLaunch {
  const { session, task, project, space } = launchTarget(state, sessionId)
  const account = sessionAccount(state, session)
  const identity = resolveIdentity(space, project)

  const ambient = withSpaceHome(
    launchAmbientEnv(inputs.baseEnv, inputs.strict),
    inputs.home,
    inputs.gitConfigGlobal,
    inputs.platform
  )
  // A reserved name arrives only with a reason; the variables Moly writes below still win.
  const missingSecrets: SessionLaunch['missingSecrets'] = []
  for (const { name } of project.secrets) {
    const read = inputs.projectSecrets[name] ?? { reason: t('chat.secretNoValue') }
    if ('value' in read) ambient[name] = read.value
    else missingSecrets.push({ name, reason: read.reason })
  }
  const env = gitIdentityEnv(ambient, identity, inputs.git, inputs.platform)
  const policy = effectiveMergePolicy(state, task.id)
  const builder = task.builderSessionId !== undefined
  env.MOLY_SESSION_ID = sessionId
  env.MOLY_MERGE_POLICY = policy
  env.MOLY_DEFAULT_BRANCH = inputs.defaultBranch
  env.MOLY_TASK_REPO = project.repoPath
  const configIndex = Number(env.GIT_CONFIG_COUNT ?? 0)
  env[`GIT_CONFIG_KEY_${configIndex}`] = 'core.hooksPath'
  env[`GIT_CONFIG_VALUE_${configIndex}`] = shPath(inputs.gitHooksDir, inputs.platform)
  env.GIT_CONFIG_COUNT = String(configIndex + 1)
  env.PATH = ambient.PATH ? `${inputs.shimsDir}${delimiter}${ambient.PATH}` : inputs.shimsDir
  if (account !== null) env[VENDOR_LAUNCH[session.agent].configDirEnv] = account.configDir
  const nested = inputs.nestedFolder
  if (nested?.exists) env[nested.variable] = nested.path
  for (const variable of [
    ...Object.values(VENDOR_LAUNCH).map((v) => v.configDirEnv),
    'GH_CONFIG_DIR'
  ]) {
    env[`MOLY_${variable}`] = variable === nested?.variable ? nested.path : (env[variable] ?? '')
  }

  // The SDK hands Claude its MCP config as --mcp-config argv, visible in ps, so Claude gets
  // placeholders it expands from env. Codex and Grok get the values over stdio.
  let placeholders = 0
  const placeSecret = (value: string): string => {
    if (session.agent !== 'claude') return value
    placeholders += 1
    env[`MOLY_SECRET_${placeholders}`] = value
    return `\${MOLY_SECRET_${placeholders}}`
  }
  const mcpServers: McpServer[] = []
  const skippedMcp: SessionLaunch['skippedMcp'] = []
  // The account's server of that name could belong to another space.
  const claim = (name: string): void => {
    if (inputs.accountConfig.names.includes(name)) {
      throw new Error(t('errors.mcp.nameCollision', { name, file: inputs.accountConfig.file }))
    }
  }
  for (const server of agentMcpServers(state, space, project)) {
    claim(server.name)
    const built = acpServer(server, inputs.secrets, placeSecret)
    if ('reason' in built) {
      skippedMcp.push({ name: server.name, reason: built.reason })
      continue
    }
    mcpServers.push(built.server)
  }

  if (inputs.molylab) {
    if (session.agent === 'claude') {
      // The adapter rebuilds server entries without per-server timeouts, so use the session env.
      const minimum = (MAX_TOOL_WAIT_SEC.claude + 60) * 1000
      const configured = Number(env[LAUNCH_ENV.mcpToolTimeout])
      env[LAUNCH_ENV.mcpToolTimeout] = String(
        Number.isFinite(configured) && configured > minimum ? configured : minimum
      )
    }
    claim(MOLYLAB_MCP_NAME)
    mcpServers.push({
      type: 'http',
      name: MOLYLAB_MCP_NAME,
      url: inputs.molylab.url,
      headers: [{ name: 'Authorization', value: placeSecret(`Bearer ${inputs.molylab.token}`) }]
    })
  }

  if (inputs.preview) {
    claim(BROWSER_MCP_NAME)
    mcpServers.push(
      browserMcpServer({ ...inputs.preview, token: placeSecret(inputs.preview.token) })
    )
  }
  const codex = session.agent === 'codex'
  if (codex) {
    const { outsideAppNames = [], codexCompaction } = inputs.accountConfig
    env.CODEX_CONFIG = codexSessionConfig(mcpServers, outsideAppNames, codexCompaction)
  }
  if (inputs.grokSandbox) env[LAUNCH_ENV.grokSandbox] = inputs.grokSandbox.profile
  if (inputs.codexGitDirs)
    env.MOLY_CODEX_GIT_WRITES = codexGitWrites(inputs.codexGitDirs, task.branch)

  const options = claudeOptions(space.plugins, { precompute: inputs.claudePrecompute })
  options.settings.permissions.deny = [
    ...claudeDenyRules(policy, inputs.defaultBranch),
    ...isolationFor(state, session, identity, inputs.isolation),
    ...(inputs.strict ? strictDenyRules(inputs.strict.realHome) : [])
  ]
  return {
    env,
    taskRules: taskPreamble({
      policy,
      // Moly Lab merges an orchestrator task on this Mac, so its sessions get the local rule; the
      // orchestrator, not the project's local merge choice, decides when that work lands.
      hasRemote: inputs.hasRemote && !builder,
      bringsIntoLocalFolder: !builder && effectiveLocalMerge(state, task.id) !== 'manual',
      compared: held(state, task.id),
      defaultBranch: inputs.defaultBranch,
      branch: task.branch,
      ticket: task.ticket,
      skillFlow: workFlow(session) ?? undefined,
      checksOnly: !session.skillFlow,
      orchestrator: task.orchestratorHome && !session.planner,
      planner: session.planner,
      language: inputs.language,
      checker: checkerBrief(state, session, inputs.taskSpec),
      lessons: session.planner || session.id === task.builderSessionId ? inputs.lessons : []
    }),
    claudeOptions: options,
    mcpServers: codex ? [] : mcpServers,
    skippedMcp,
    missingSecrets,
    refused: inputs.grokSandbox?.refused ?? [],
    identity: {
      ai: {
        vendor: session.agent,
        accountId: account?.id ?? null,
        label: account?.label ?? t('accounts.defaultLogin'),
        email: account?.email ?? null
      },
      acpSessionId: session.acpSessionId,
      stale: false
    }
  }
}

// Arrays and explicitly built objects, so the key does not depend on how state objects were built.
export function launchKey(
  state: AppState,
  sessionId: string,
  exists: (path: string) => boolean
): string {
  const { session, project, space } = launchTarget(state, sessionId)
  const identity = resolveIdentity(space, project)
  const { githubAccountId, commitName, commitEmail, sshKeyPath } = identity
  return JSON.stringify({
    linear: linearAccountFor(state, project.id) !== null,
    jira: jiraAccountFor(state, project.id) !== null,
    higgsfield: spaceHiggsfieldAccount(state, space.id) !== null,
    accountId: session.accountId,
    frontend: session.frontend,
    nestedAccountId: nestedSessionAccount(state, sessionId)?.id ?? null,
    nestedFolderExists: nestedFolder(state, sessionId, exists)?.exists ?? false,
    mergePolicy: effectiveMergePolicy(state, session.taskId),
    ...keyIsolation(state, session, space, project, identity),
    identity: { githubAccountId, commitName, commitEmail, sshKeyPath },
    mcp: agentMcpServers(state, space, project).map((server) => [
      server.id,
      server.revision ?? 0,
      server.name,
      server.transport,
      ...(server.transport === 'http'
        ? [server.url, server.headerName ?? null, server.headerSecretRef ?? null]
        : [
            server.command,
            server.args ?? [],
            Object.entries(server.envSecretRefs ?? {}).sort(([a], [b]) => a.localeCompare(b))
          ])
    ]),
    projectSecrets: project.secrets.map(({ name, revision }) => [name, revision]),
    plugins: [space.plugins.disabled, space.plugins.enabled],
    isolation: [space.strictMode, space.configMode, space.ownConfigDir]
  })
}
