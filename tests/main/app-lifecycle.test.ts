import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AppNotification } from '../../src/main/notifier'
import type { IpcDeps } from '../../src/main/ipc'
import type { MolyEvent, SettingsPatch, AppState } from '../../src/shared/types'
import { defaultState } from '../../src/main/store'
import { t } from '../../src/renderer/src/strings/t'
import { STEP_LIMIT_MS } from '../../src/main/soft-restart'

const h = vi.hoisted(() => ({
  showNotification: (() => {}) as (notification: AppNotification) => void,
  notificationClick: (): void => {},
  showWindow: vi.fn(),
  send: vi.fn(),
  otherSend: vi.fn(),
  box: vi.fn(),
  exitLog: vi.fn<(line: string) => void>(),
  quit: vi.fn(),
  relaunch: vi.fn(),
  exit: vi.fn(),
  softRestart: async (): Promise<void> => {},
  prepareRestart: vi.fn<(mode: string, hooks: unknown) => Promise<void>>(async () => {}),
  update: vi.fn(),
  flush: vi.fn(async () => {}),
  writeFailed: vi.fn<(listener: (error: Error) => void) => void>(),
  shutdown: vi.fn(async (): Promise<{ stateError?: unknown; stopError?: unknown }> => ({})),
  cancel: vi.fn(async () => {}),
  tick: vi.fn(async () => {}),
  order: [] as string[],
  migrate: vi.fn(async () => true),
  resume: vi.fn(async () => {}),
  sweep: vi.fn(async () => {}),
  checkHealth: vi.fn(async () => {}),
  cleanRetiredSecret: vi.fn(async () => {}),
  managerBuilt: vi.fn(),
  updateSettings: (() => defaultState()) as (patch: SettingsPatch) => AppState,
  setBadge: (() => {}) as (count: number) => void,
  hideWindow: vi.fn(),
  closeWindow: (() => {}) as (event: { preventDefault: () => void }) => void,
  emit: vi.fn<(event: MolyEvent) => void>() as (event: MolyEvent) => void,
  releaseSession: vi.fn<(sessionId: string) => void>(),
  turnEnd: [] as {
    handler: (event: { sessionId: string; started: boolean }) => void
    stop: () => void
  }[],
  started: Promise.withResolvers<void>()
}))
vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events')
  const app = Object.assign(new EventEmitter(), {
    whenReady: async () => {},
    setPath: vi.fn(),
    getPath: () => '/tmp/moly-test',
    getName: () => 'Moly',
    setName: vi.fn(),
    getVersion: () => '0.0.0',
    getAppPath: () => '.',
    getLocale: () => 'en-US',
    getPreferredSystemLanguages: () => ['en-US'],
    requestSingleInstanceLock: () => true,
    setAboutPanelOptions: vi.fn(),
    quit: h.quit,
    relaunch: h.relaunch,
    exit: h.exit,
    dock: { hide: vi.fn(), setBadge: vi.fn() }
  })
  const display = { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1080 } }
  class Window extends EventEmitter {
    constructor() {
      super()
      h.closeWindow = (event) => {
        this.emit('close', event)
      }
    }
    hide = h.hideWindow
    static getAllWindows = (): { webContents: { send: typeof h.send } }[] => [
      { webContents: { send: h.send } },
      { webContents: { send: h.otherSend } }
    ]
    webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler: vi.fn(), send: h.send })
    setOpacity = vi.fn()
    setIgnoreMouseEvents = vi.fn()
    setBackgroundColor = vi.fn()
    isFocused = (): boolean => false
    isDestroyed = (): boolean => false
    loadFile = async (): Promise<void> => {}
    showInactive = h.showWindow
  }
  return {
    app,
    net: { isOnline: vi.fn(() => true) },
    powerMonitor: new EventEmitter(),
    protocol: { registerSchemesAsPrivileged: vi.fn(), handle: vi.fn() },
    screen: {
      getAllDisplays: () => [display],
      getPrimaryDisplay: () => display,
      getDisplayMatching: () => display
    },
    BrowserWindow: Window,
    dialog: { showMessageBox: h.box, showErrorBox: h.box },
    Menu: { buildFromTemplate: (value: unknown) => value, setApplicationMenu: vi.fn() },
    nativeTheme: new EventEmitter(),
    session: {
      defaultSession: { setPermissionRequestHandler: vi.fn(), setPermissionCheckHandler: vi.fn() }
    },
    Notification: class extends EventEmitter {
      constructor() {
        super()
        h.notificationClick = () => {
          this.emit('click')
        }
      }
      show = vi.fn()
    }
  }
})
// The suite exercises the macOS start path; Linux would refuse to start before it.
vi.mock('../../src/main/platform', async () => ({
  platform: 'mac',
  systemSupported: true
}))
vi.mock('../../src/main/window-memory', () => ({
  readSavedWindow: () => null,
  rememberWindow: () => ({ flush: async () => {} })
}))
vi.mock('../../src/main/restart-window', () => ({
  openRestartWindow: () => ({ update: vi.fn(), close: vi.fn(), focus: vi.fn() })
}))
vi.mock('../../src/main/store', async (original) => ({
  ...(await original<typeof import('../../src/main/store')>()),
  StateStore: class {
    constructor() {
      h.order.push('store')
    }
    recoveredFrom = null
    restoredAt = null
    get = defaultState
    read = <T>(select: (state: AppState) => T): T => select(defaultState())
    update = h.update
    flush = h.flush
    onChange = vi.fn()
    onSaved = vi.fn()
    onWriteFailed = h.writeFailed
  }
}))
vi.mock('../../src/main/retired-integration', async (original) => ({
  ...(await original<typeof import('../../src/main/retired-integration')>()),
  cleanRetiredSecret: h.cleanRetiredSecret
}))
vi.mock('../../src/main/agents/agent-processes', () => ({ sweepAgentProcesses: h.sweep }))
vi.mock('../../src/main/mcp-migration', () => ({ migrateMcpState: h.migrate }))
vi.mock('../../src/main/agents/session-manager', () => ({
  SessionManager: class {
    constructor(deps: { emit: (event: MolyEvent) => void }) {
      h.managerBuilt()
      h.emit = deps.emit
    }
    onTurnEnd = vi.fn((handler: (event: { sessionId: string; started: boolean }) => void) => {
      const stop = vi.fn()
      h.turnEnd.push({ handler, stop })
      return stop
    })
    checks = { sweep: vi.fn(async () => {}) }
    indexConversations = vi.fn(async () => {})
    onRemoved = vi.fn(() => vi.fn())
    onToolCall = vi.fn(() => vi.fn())
    beforeTurn = vi.fn(() => vi.fn())
    beforeDispatch = vi.fn(() => vi.fn())
    beforeStart = vi.fn(() => vi.fn())
    onOverlap = vi.fn(() => vi.fn())
    onTaskRemoved = vi.fn(() => vi.fn())
    onQuestionChange = vi.fn(() => vi.fn())
    shutdown = h.shutdown
    workingSessions = vi.fn(() => [])
    prepareRestart = h.prepareRestart
    recordQuit = vi.fn()
    resumeAfterLaunch = h.resume
    setRecoveryAvailability = vi.fn()
    publishTranscripts = vi.fn()
    expirePreviousSessions = vi.fn(async () => undefined)
  }
}))
vi.mock('../../src/main/preview/cdp/preview-leases', () => ({
  PreviewLeases: class {
    releaseSession = h.releaseSession
  }
}))
vi.mock('../../src/main/selfcheck/service', () => ({
  CliCheckService: class {
    cancel = h.cancel
  }
}))
// The real updater would look up and run the machine's own Claude Code and Codex.
vi.mock('../../src/main/agents/cli-updater', () => ({
  pausedAgent: () => null,
  CliUpdater: class {
    start = vi.fn(async () => {})
    sessionsChanged = vi.fn()
    lookAtInstalled = vi.fn(async () => {})
    dispose = vi.fn(async () => {})
  }
}))
vi.mock('../../src/main/comms/loopback-server', () => ({
  LoopbackServer: class {
    start = vi.fn(async () => ({ port: 12345 }))
    stop = vi.fn(async () => {})
    route = vi.fn()
    upgrade = vi.fn()
  }
}))
vi.mock('../../src/main/accounts/account-service', () => ({
  AccountService: class {
    cancelActiveLogin = async (): Promise<void> => {}
    stopHealthChecks = async (): Promise<void> => {}
    recoverSignIn = async (): Promise<void> => {
      h.order.push('recover')
    }
    checkHealth = h.checkHealth
    logUnownedFolders = async (): Promise<void> => {}
  }
}))
vi.mock('../../src/main/keep-awake', async (original) => ({
  ...(await original<typeof import('../../src/main/keep-awake')>()),
  KeepAwake: class {
    setMode = vi.fn()
    onSessionsChanged = vi.fn()
  }
}))
vi.mock('../../src/main/notifier', () => ({
  Notifier: class {
    constructor(deps: {
      show: (notification: AppNotification) => void
      setBadge: (count: number) => void
    }) {
      h.setBadge = deps.setBadge
      h.showNotification = deps.show
    }
    observe = vi.fn()
  }
}))
vi.mock('../../src/main/limits/limit-pause', () => ({
  PAUSE_TICK_MS: 60_000,
  LimitPause: class {
    tick = h.tick
  }
}))
vi.mock('../../src/main/ipc', () => ({
  registerIpc: vi.fn((deps: IpcDeps) => {
    h.softRestart = deps.softRestart
    h.updateSettings = (patch) => deps.theme.updateSettings(patch)
    h.order.push('ipc')
  })
}))
vi.mock('../../src/main/finish/git-hooks', () => ({ installGuards: vi.fn(async () => {}) }))
vi.mock('../../src/main/report-box', () => ({ showBoxOrLog: h.box }))
vi.mock('../../src/main/startup', () => ({
  runStartup: async (start: () => Promise<void>) => {
    await start().then(h.started.resolve, h.started.reject)
  }
}))

const BUILD_ID = { builtAt: '2026-01-01T00:00:00.000Z' }

let sandbox: string

async function resetApp(): Promise<void> {
  const { app, powerMonitor, nativeTheme } = await import('electron')
  app.removeAllListeners()
  powerMonitor.removeAllListeners()
  nativeTheme.removeAllListeners()
  vi.resetModules()
  vi.doMock('../../src/main/exit-log', async (original) => ({
    ...(await original<typeof import('../../src/main/exit-log')>()),
    installExitLog: vi.fn(),
    recordExit: h.exitLog
  }))
  h.started = Promise.withResolvers<void>()
}

beforeEach(async () => {
  sandbox = await mkdtemp(join(tmpdir(), 'moly-restart-'))
  vi.stubEnv('MOLY_USER_DATA', sandbox)
  await resetApp()
  vi.clearAllMocks()
  h.order.length = 0
  h.turnEnd.length = 0
  vi.stubEnv('MOLY_TEST_HIDDEN', '1')
  vi.stubGlobal('__BUILD_ID__', BUILD_ID)
})
afterEach(async () => {
  const { app } = await import('electron')
  app.emit('before-quit', { preventDefault: vi.fn() })
  await rm(sandbox, { recursive: true, force: true })
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
async function start(): Promise<void> {
  await import('../../src/main/index')
  await h.started.promise
}

it('runs retired secret cleanup at startup and reports a failure', async () => {
  h.cleanRetiredSecret.mockRejectedValueOnce(new Error(t('errors.retiredSecretCleanupFailed')))
  await start()
  expect(h.cleanRetiredSecret).toHaveBeenCalledTimes(1)
  expect(h.box).toHaveBeenCalledWith(
    expect.objectContaining({ message: t('errors.retiredSecretCleanupFailed') }),
    true,
    expect.any(Function)
  )
})

it('publishes private session data only to the app window', async () => {
  await start()
  h.emit({ type: 'state', state: defaultState() })
  expect(h.send).toHaveBeenCalled()
  expect(h.otherSend).not.toHaveBeenCalled()
})
it('recovers a sign-in a crash left before a window can start one', async () => {
  await start()
  expect(h.order).toEqual(['store', 'recover', 'ipc'])
})
it('Settings save failures and resume failures reach the error box', async () => {
  h.resume.mockRejectedValueOnce(new Error('resume failed'))
  await start()
  for (const patch of [{ appearance: 'dark' }, { keepAwake: 'off' }] as const) {
    h.update.mockImplementationOnce((change: (state: AppState) => void) => {
      const state = defaultState()
      change(state)
      expect(state.settings).toMatchObject(patch)
      h.writeFailed.mock.calls[0][0](new Error(`settings save failed: ${Object.keys(patch)[0]}`))
      return state
    })
    expect(() => h.updateSettings(patch)).not.toThrow()
  }
  for (const message of [
    'resume failed',
    'settings save failed: appearance',
    'settings save failed: keepAwake'
  ]) {
    expect(h.box).toHaveBeenCalledWith(
      expect.objectContaining({ message }),
      true,
      expect.any(Function)
    )
  }
})
it('closing hides the window without stopping sessions and activate shows it again', async () => {
  await start()
  const { app } = await import('electron')
  const event = { preventDefault: vi.fn() }
  h.closeWindow(event)
  expect(event.preventDefault).toHaveBeenCalledOnce()
  expect(h.hideWindow).toHaveBeenCalledOnce()
  expect(h.shutdown).not.toHaveBeenCalled()
  expect(h.quit).not.toHaveBeenCalled()
  h.send.mockClear()
  h.emit({ type: 'session-status', sessionId: 'running-session', status: 'idle' })
  expect(h.send).toHaveBeenCalledWith('moly:event', {
    type: 'session-status',
    sessionId: 'running-session',
    status: 'idle'
  })
  h.showWindow.mockClear()
  app.emit('activate')
  expect(h.showWindow).toHaveBeenCalledOnce()
  expect(h.shutdown).not.toHaveBeenCalled()
})
it('sets and clears the waiting count on the Dock badge', async () => {
  await start()
  const { app } = await import('electron')
  h.setBadge(2)
  h.setBadge(0)
  expect(app.dock?.setBadge).toHaveBeenNthCalledWith(1, '2')
  expect(app.dock?.setBadge).toHaveBeenNthCalledWith(2, '')
})
it('Quit prevents exit until sessions and self-check have stopped', async () => {
  const sessions = Promise.withResolvers<{ stateError?: unknown }>()
  const check = Promise.withResolvers<void>()
  h.shutdown.mockReturnValueOnce(sessions.promise)
  h.cancel.mockReturnValueOnce(check.promise)
  await start()
  const { app } = await import('electron')
  const event = { preventDefault: vi.fn() }
  app.emit('before-quit', event)
  expect(event.preventDefault).toHaveBeenCalled()
  sessions.resolve({})
  await Promise.resolve()
  expect(h.quit).not.toHaveBeenCalled()
  check.resolve()
  await vi.waitFor(() => expect(h.quit).toHaveBeenCalledOnce())
})
it('a system shutdown quits softly without asking or relaunching and stops listening', async () => {
  await start()
  const { powerMonitor } = await import('electron')
  powerMonitor.emit('shutdown')
  await vi.waitFor(() => expect(h.quit).toHaveBeenCalledOnce())
  expect(h.prepareRestart).toHaveBeenCalledWith('soft-quit', expect.anything())
  expect(h.box).not.toHaveBeenCalled()
  expect(h.relaunch).not.toHaveBeenCalled()
  expect(powerMonitor.listenerCount('shutdown')).toBe(0)
})
it('a system shutdown keeps its stop problems for the next launch instead of waiting on a box', async () => {
  h.shutdown.mockResolvedValueOnce({ stateError: new Error('disk full') })
  await start()
  const { powerMonitor } = await import('electron')
  powerMonitor.emit('shutdown')
  await vi.waitFor(() => expect(h.quit).toHaveBeenCalledOnce())
  expect(h.box).not.toHaveBeenCalled()
  expect(h.relaunch).not.toHaveBeenCalled()
  await resetApp()
  h.box.mockClear()
  await start()
  expect(h.box).toHaveBeenCalledWith(
    { type: 'warning', message: t('restart.problems'), detail: t('errors.quitStateNotSaved') },
    true
  )
})
it('a shutdown step that hangs is skipped at its limit, logged, and the app still quits', async () => {
  vi.useFakeTimers()
  try {
    h.cancel.mockReturnValueOnce(new Promise(() => {}))
    await start()
    const { app } = await import('electron')
    app.emit('before-quit', { preventDefault: vi.fn() })
    await vi.advanceTimersByTimeAsync(STEP_LIMIT_MS - 1)
    expect(h.quit).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(h.quit).toHaveBeenCalledOnce()
    expect(h.exitLog).toHaveBeenCalledWith(`Shutdown: self-check skipped after ${STEP_LIMIT_MS} ms`)
  } finally {
    vi.useRealTimers()
  }
})
it('a failed quit save goes through the box helper', async () => {
  h.shutdown.mockResolvedValueOnce({ stateError: new Error('disk full') })
  await start()
  const { app } = await import('electron')
  app.emit('before-quit', { preventDefault: vi.fn() })
  await vi.waitFor(() =>
    expect(h.box).toHaveBeenCalledWith(expect.objectContaining({ detail: 'disk full' }), true)
  )
})

it('a state write that fails after the sessions stopped is shown once before quitting', async () => {
  h.flush.mockRejectedValueOnce(new Error('disk full'))
  await start()
  const { app } = await import('electron')
  app.emit('before-quit', { preventDefault: vi.fn() })
  await vi.waitFor(() => expect(h.quit).toHaveBeenCalledOnce())
  expect(h.box.mock.calls).toEqual([
    [{ type: 'error', message: t('errors.quitStateNotSaved'), detail: 'disk full' }, true]
  ])
})

it('a state write failing in the background reaches an error sheet on the window', async () => {
  await start()
  h.writeFailed.mock.calls[0][0](new Error('Moly Lab could not save its state'))
  const options = {
    type: 'error',
    title: t('app.name'),
    message: 'Moly Lab could not save its state'
  }
  expect(h.box).toHaveBeenCalledWith(options, true, expect.any(Function))
  const open = h.box.mock.calls[0][2] as (box: typeof options) => unknown
  h.box.mockClear()
  open(options)
  const { BrowserWindow } = await import('electron')
  expect(h.box).toHaveBeenCalledWith(expect.any(BrowserWindow), options)
})

it('shows every shutdown failure and then quits', async () => {
  h.shutdown.mockResolvedValueOnce({
    stateError: new Error('disk full'),
    stopError: new Error('group still alive')
  })
  h.cancel.mockRejectedValueOnce(new Error('cancel failed'))
  await start()
  const { app } = await import('electron')
  app.emit('before-quit', { preventDefault: vi.fn() })
  app.emit('before-quit', { preventDefault: vi.fn() })
  await vi.waitFor(() => expect(h.quit).toHaveBeenCalledOnce())
  expect(h.shutdown).toHaveBeenCalledOnce()
  expect(h.box.mock.calls).toEqual([
    [{ type: 'error', message: t('errors.quitStateNotSaved'), detail: 'disk full' }, true],
    [{ type: 'error', message: 'group still alive' }, true],
    [{ type: 'error', message: 'cancel failed' }, true]
  ])
})

it('checks pauses after relaunch, every minute and on wake, then removes the wake listener at quit', async () => {
  vi.useFakeTimers()
  try {
    await start()
    const { app, powerMonitor } = await import('electron')
    expect(h.tick).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(h.tick).toHaveBeenCalledTimes(2)
    powerMonitor.emit('resume')
    expect(h.tick).toHaveBeenCalledTimes(3)
    app.emit('before-quit', { preventDefault: vi.fn() })
    await vi.advanceTimersByTimeAsync(120_000)
    powerMonitor.emit('resume')
    expect(h.tick).toHaveBeenCalledTimes(3)
    expect(powerMonitor.listenerCount('resume')).toBe(0)
  } finally {
    vi.useRealTimers()
  }
})

it('checks account sign-in every 15 minutes and stops at quit', async () => {
  vi.useFakeTimers()
  try {
    await start()
    h.checkHealth.mockClear()
    await vi.advanceTimersByTimeAsync(900_000)
    expect(h.checkHealth).toHaveBeenCalledOnce()
    const { app } = await import('electron')
    app.emit('before-quit', { preventDefault: vi.fn() })
    await vi.advanceTimersByTimeAsync(1_800_000)
    expect(h.checkHealth).toHaveBeenCalledOnce()
  } finally {
    vi.useRealTimers()
  }
})

it('releases the preview lease when a turn that started ends, and stops listening at quit', async () => {
  await start()
  const release = h.turnEnd.find(({ handler }) => {
    h.releaseSession.mockClear()
    try {
      handler({ sessionId: 's1', started: true })
    } catch {
      return false
    }
    return h.releaseSession.mock.calls.length > 0
  })
  expect(release).toBeDefined()
  expect(h.releaseSession).toHaveBeenCalledWith('s1')
  h.releaseSession.mockClear()
  release?.handler({ sessionId: 's2', started: false })
  expect(h.releaseSession).not.toHaveBeenCalled()
  const { app } = await import('electron')
  app.emit('before-quit', { preventDefault: vi.fn() })
  await vi.waitFor(() => expect(release?.stop).toHaveBeenCalledOnce())
})

it('clicking a native notification opens its session', async () => {
  await start()
  h.showNotification({
    type: 'finished',
    sessionId: 'review-session',
    title: 'Review finished',
    body: 'Updated notes.'
  })
  h.showWindow.mockClear()
  h.send.mockClear()
  h.notificationClick()
  expect(h.showWindow).toHaveBeenCalledOnce()
  expect(h.send).toHaveBeenCalledWith('moly:event', {
    type: 'focus-session',
    sessionId: 'review-session'
  })
})

it('awaits the leftover sweep before building SessionManager or resuming sessions', async () => {
  const reached = Promise.withResolvers<void>()
  const swept = Promise.withResolvers<void>()
  h.sweep.mockImplementationOnce(() => {
    reached.resolve()
    return swept.promise
  })
  const starting = start()
  await import('../../src/main/index')
  expect(h.sweep).toHaveBeenCalledOnce()
  await reached.promise
  expect(h.managerBuilt).not.toHaveBeenCalled()
  expect(h.resume).not.toHaveBeenCalled()
  swept.resolve()
  await starting
  expect(h.managerBuilt).toHaveBeenCalledOnce()
  expect(h.resume).toHaveBeenCalledOnce()
})

it('reports pending MCP secret cleanup at startup', async () => {
  h.migrate.mockResolvedValueOnce(false)
  await start()
  expect(h.box).toHaveBeenCalledWith(
    expect.objectContaining({ message: t('errors.mcp.migrationCleanupFailed') }),
    true,
    expect.any(Function)
  )
})

it('does not open the state store when MCP migration fails', async () => {
  h.migrate.mockRejectedValueOnce(new Error(t('errors.mcp.migrationFailed')))
  await expect(start()).rejects.toThrow(t('errors.mcp.migrationFailed'))
  expect(h.order).not.toContain('store')
})

it('logs every reportOnce dialog and still deduplicates repeated errors', async () => {
  await start()
  const report = h.writeFailed.mock.calls[0][0]
  report(new Error('write failed'))
  report(new Error('write failed'))
  expect(h.box).toHaveBeenCalledTimes(1)
  expect(h.exitLog).toHaveBeenCalledWith('write failed')
})

it('logs errors during and after the last restart step without showing a dialog', async () => {
  await start()
  h.shutdown.mockResolvedValueOnce({ stateError: new Error('disk full') })
  h.relaunch.mockImplementationOnce(() => {
    h.writeFailed.mock.calls[0][0](new Error('late write failed'))
  })
  await h.softRestart()
  h.writeFailed.mock.calls[0][0](new Error('after close failed'))
  expect(h.relaunch).toHaveBeenCalledOnce()
  expect(h.box).not.toHaveBeenCalled()
  expect(h.exitLog).toHaveBeenCalledWith(t('errors.quitStateNotSaved'), 'disk full')
  expect(h.exitLog).toHaveBeenCalledWith('late write failed')
  expect(h.exitLog).toHaveBeenCalledWith('after close failed')
})

async function relaunch(): Promise<void> {
  await resetApp()
  h.box.mockClear()
  await start()
}

it('shows a failed restart save and shutdown problems in one notice after relaunch, only once', async () => {
  await start()
  h.shutdown.mockResolvedValueOnce({ stateError: new Error('disk full') })
  h.cancel.mockRejectedValueOnce(new Error(t('errors.notificationFailed')))
  await h.softRestart()
  expect(h.box).not.toHaveBeenCalled()
  await relaunch()
  expect(h.box).toHaveBeenCalledOnce()
  expect(h.box.mock.calls).toEqual([
    [
      {
        type: 'warning',
        message: t('restart.problems'),
        detail: [t('errors.quitStateNotSaved'), t('errors.notificationFailed')].join('\n\n')
      },
      true
    ]
  ])
  await h.softRestart()
  await relaunch()
  expect(h.box).not.toHaveBeenCalled()
})

it('creates no pending file on a clean restart and shows no notice after relaunch', async () => {
  await start()
  await h.softRestart()
  await expect(access(join(sandbox, 'restart-problems.jsonl'))).rejects.toMatchObject({
    code: 'ENOENT'
  })
  await relaunch()
  expect(h.box).not.toHaveBeenCalled()
})

it('keeps late restart errors for the next launch and deduplicates repeated messages', async () => {
  await start()
  h.relaunch.mockImplementationOnce(() => {
    h.writeFailed.mock.calls[0][0](new Error(t('errors.notificationFailed')))
  })
  await h.softRestart()
  h.writeFailed.mock.calls[0][0](new Error(t('errors.notificationFailed')))
  expect(h.box).not.toHaveBeenCalled()
  await relaunch()
  expect(h.box).toHaveBeenCalledOnce()
  expect(h.box).toHaveBeenCalledWith(
    { type: 'warning', message: t('restart.problems'), detail: t('errors.notificationFailed') },
    true
  )
})

it('shows the problem before exit if keeping it for relaunch fails', async () => {
  await start()
  await mkdir(join(sandbox, 'restart-problems.jsonl'))
  h.flush.mockRejectedValueOnce(new Error('disk full'))
  const shown = Promise.withResolvers<void>()
  const dismissed = Promise.withResolvers<void>()
  h.box.mockImplementationOnce(() => {
    shown.resolve()
    return dismissed.promise
  })
  const restarting = h.softRestart()
  await shown.promise
  expect(h.box).toHaveBeenCalledWith(
    {
      type: 'error',
      message: `${t('restart.problemsSaveFailed')}\n\n${t('errors.quitStateNotSaved')}`
    },
    true
  )
  expect(h.relaunch).not.toHaveBeenCalled()
  expect(h.quit).not.toHaveBeenCalled()
  dismissed.resolve()
  await restarting
  expect(h.relaunch).toHaveBeenCalledOnce()
  expect(h.quit).toHaveBeenCalledOnce()
})

it('keeps pending problems when the startup notice fails', async () => {
  await start()
  h.flush.mockRejectedValueOnce(new Error('disk full'))
  await h.softRestart()
  h.box.mockRejectedValueOnce(new Error('notice failed'))
  await expect(relaunch()).rejects.toThrow('notice failed')
  const { readRestartProblems } = await import('../../src/main/exit-log')
  expect(readRestartProblems()).toEqual([t('errors.quitStateNotSaved')])
})

it('reports and removes invalid pending problems without stopping startup', async () => {
  const file = join(sandbox, 'restart-problems.jsonl')
  await writeFile(file, '{')
  await expect(start()).resolves.toBeUndefined()
  expect(h.box).toHaveBeenCalledWith(
    expect.objectContaining({ message: t('restart.problemsReadFailed') }),
    true,
    expect.any(Function)
  )
  await expect(access(file)).rejects.toMatchObject({ code: 'ENOENT' })
})

it('clears pending problems only after the startup notice is dismissed', async () => {
  const file = join(sandbox, 'restart-problems.jsonl')
  const message = t('errors.quitStateNotSaved')
  await writeFile(file, `${JSON.stringify(message)}\n`)
  const shown = Promise.withResolvers<void>()
  const dismissed = Promise.withResolvers<void>()
  h.box.mockImplementationOnce(() => {
    shown.resolve()
    return dismissed.promise
  })
  const starting = start()
  await shown.promise
  const { readRestartProblems } = await import('../../src/main/exit-log')
  expect(readRestartProblems()).toEqual([message])
  dismissed.resolve()
  await starting
  await expect(access(file)).rejects.toMatchObject({ code: 'ENOENT' })
})

it('logs a failure to clear unreadable pending problems without stopping startup', async () => {
  await mkdir(join(sandbox, 'restart-problems.jsonl'))
  await expect(start()).resolves.toBeUndefined()
  expect(h.exitLog).toHaveBeenCalledWith(t('restart.problemsReadFailed'), expect.any(Error))
})
