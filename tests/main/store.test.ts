import { appendCleanupRun } from '../../src/shared/storage'
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  defaultState,
  NewerDataError,
  normalizeState,
  parseState,
  StateStore
} from '../../src/main/store'
import { rememberClipboardImage } from '../../src/shared/clipboard-image'
import { parsePayload } from '../../src/main/ipc-payload'
import { addProject, renameProject } from '../../src/main/spaces'
import { stamped } from '../../src/main/written-by'
import { DEFAULT_STRICT_LINKS } from '../../src/main/strict/strict-lists'
import { EMPTY_IDENTITY } from '../../src/shared/types'
import { t } from '../../src/renderer/src/strings/t'
import { connect } from '../../src/main/outside-apps/connections'
import type { AppState, Schedule, SessionGoal, SessionWork, Settings } from '../../src/shared/types'
import { DEFAULT_COMPARE_SETTINGS } from '../../src/shared/comparison-limit'
import { sessionOf, taskOf } from '../fixtures/session'

describe('defaultState', () => {
  it('has exactly one hidden space with policy full and the default settings', () => {
    const state = defaultState()
    expect(state.spaces).toHaveLength(1)
    expect(state.spaces[0].hidden).toBe(true)
    expect(state.spaces[0].permissionPolicy).toBe('full')
    expect(state.settings.notifications).toEqual({
      waiting: true,
      finished: true,
      limits: true,
      spawned: true,
      scheduled: true
    })
    expect(state.settings.appearance).toBe('system')
    expect(state.settings.sidebarCollapsed).toBe(false)
    expect(state.pendingPrompts).toEqual([])
    expect(state.cliVerified).toEqual({ claude: null, codex: null })
  })
})

describe('StateStore', () => {
  let directory: string
  let filePath: string
  const stores: StateStore[] = []
  function createStore(path: string): StateStore {
    const store = new StateStore(path)
    stores.push(store)
    return store
  }
  function expectRefused(path: string): void {
    const contents = readFileSync(path, 'utf8')
    expect(() => createStore(path)).toThrow(NewerDataError)
    expect(readFileSync(path, 'utf8')).toBe(contents)
    expect(readdirSync(dirname(path))).toEqual([basename(path)])
  }

  it.each([{ enabled: true, size: 'large', onlyInBackground: false }, null])(
    'loads retired preferences and removes them on save: %j',
    async (preferences) => {
      mkdirSync(join(directory, 'data'), { recursive: true })
      const state = defaultState()
      state.sessions = [sessionOf('saved')]
      writeFileSync(
        filePath,
        JSON.stringify({
          ...state,
          settings: { ...state.settings, desktopMoly: preferences },
          desktopMolyPlaces: { home: 'B', spots: { B: { x: 320, y: -20 } } }
        })
      )
      const store = createStore(filePath)
      expect(store.recoveredFrom).toBeNull()
      expect(store.get()).toEqual(state)
      await store.flush()
      expect(JSON.parse(readFileSync(filePath, 'utf8'))).toEqual(stamped(state))
      expect(createStore(filePath).get()).toEqual(state)
    }
  )

  it('loads a file stamped by another build and stamps it with this one on save', async () => {
    mkdirSync(join(directory, 'data'), { recursive: true })
    const state = defaultState()
    writeFileSync(
      filePath,
      JSON.stringify({ ...state, writtenBy: { builtAt: '2025-11-14T08:00:00.000Z' } }, null, 2)
    )
    const store = createStore(filePath)
    expect(store.recoveredFrom).toBeNull()
    expect(store.get()).toEqual(state)
    await store.flush()
    expect(JSON.parse(readFileSync(filePath, 'utf8'))).toEqual(stamped(state))
  })

  it('defaults old clipboard history and rejects malformed keys', () => {
    expect(
      parseState(JSON.stringify({ ...defaultState(), offeredClipboardImages: undefined }))
        ?.offeredClipboardImages
    ).toEqual([])
    for (const offeredClipboardImages of [null, 'key', [12]]) {
      expect(parseState(JSON.stringify({ ...defaultState(), offeredClipboardImages }))).toBeNull()
    }
  })

  it('keeps the last 50 distinct offered image identities across restarts', async () => {
    const store = createStore(filePath)
    for (let i = 0; i < 55; i++) {
      store.update((state) => {
        state.offeredClipboardImages = rememberClipboardImage(
          state.offeredClipboardImages,
          `key-${i}`
        )
      })
    }
    store.update((state) => {
      state.offeredClipboardImages = rememberClipboardImage(state.offeredClipboardImages, 'key-10')
    })
    const keys = store.get().offeredClipboardImages
    expect(keys).toHaveLength(50)
    expect(new Set(keys).size).toBe(50)
    expect(keys).not.toContain('key-4')
    expect(keys.at(-1)).toBe('key-10')
    await store.flush()
    expect(createStore(filePath).get().offeredClipboardImages).toEqual(keys)
  })

  it('defaults older state to outside access off without a migration', () => {
    const older = { ...defaultState(), outsideApps: undefined }
    expect(parseState(JSON.stringify(older))?.outsideApps).toEqual({
      enabled: false,
      connections: []
    })
  })

  it('persists connected apps across restarts without their plaintext token', async () => {
    const store = createStore(filePath)
    const { connections, token } = connect(
      [],
      { id: 'app', label: 'Claude', spaceId: store.get().spaces[0].id },
      new Uint8Array(32).fill(7),
      new Date('2026-12-10T09:00:00Z')
    )
    store.update((state) => {
      state.outsideApps = { enabled: true, connections }
    })
    await store.flush()
    expect(readFileSync(filePath, 'utf8')).not.toContain(token)
    expect(createStore(filePath).get().outsideApps).toEqual({ enabled: true, connections })
  })

  it.each([
    { enabled: 'yes', connections: [] },
    { enabled: true, connections: [{}] },
    {
      enabled: true,
      connections: [
        {
          id: 'app',
          label: 'Claude',
          spaceId: 'space',
          tokenHash: 'plain',
          createdAt: '2026-12-10T09:00:00Z',
          lastCalledAt: null
        }
      ]
    }
  ])('refuses malformed outside-app state: %j', (outsideApps) => {
    expect(parseState(JSON.stringify({ ...defaultState(), outsideApps }))).toBeNull()
  })

  it('reads older state with no schedules and scheduled run notifications on', () => {
    const older = defaultState() as Partial<AppState>
    delete older.schedules
    const notifications: Partial<Settings['notifications']> = { ...older.settings?.notifications }
    delete notifications.scheduled
    const state = parseState(
      JSON.stringify({ ...older, settings: { ...older.settings, notifications } })
    )
    expect(state?.schedules).toEqual([])
    expect(state?.settings.notifications.scheduled).toBe(true)
  })

  it('reads older state with nothing learned about CLI updates and keeping them up to date on', () => {
    const older = defaultState() as Partial<AppState>
    delete older.cliUpdates
    const settings: Partial<Settings> = { ...older.settings }
    delete settings.keepAgentsUpdated
    const state = parseState(JSON.stringify({ ...older, settings }))
    expect(state?.cliUpdates).toEqual(defaultState().cliUpdates)
    expect(state?.settings.keepAgentsUpdated).toBe(true)
    expect(parseState(JSON.stringify({ ...older, cliUpdates: { claude: {} } }))).toBeNull()
  })

  it('loads a star offer without shown scenes, and drops only the scenes it does not know', () => {
    const load = (shown?: unknown): unknown =>
      parseState(
        JSON.stringify({
          ...defaultState(),
          githubStar: { starred: false, nextOfferAt: null, shown }
        })
      )?.githubStar.shown
    expect(load()).toEqual([])
    expect(load(['peek', 'from-a-newer-build', 'medal'])).toEqual(['peek', 'medal'])
    expect(load([1])).toBeUndefined()
  })

  it('saves Later for a Moly update until Moly starts again', async () => {
    const store = createStore(filePath)
    store.update((state) => {
      state.molyUpdateLater = 'bbbbbbb'
    })
    await store.flush()
    expect(JSON.parse(readFileSync(filePath, 'utf8'))).toMatchObject({
      molyUpdateLater: 'bbbbbbb'
    })
    const next = createStore(filePath)
    expect(next.get().molyUpdateLater).toBeNull()
    await next.flush()
    expect(JSON.parse(readFileSync(filePath, 'utf8'))).toMatchObject({ molyUpdateLater: null })
  })

  it('reads a state saved before Later for Moly was kept', () => {
    const older: Partial<AppState> = defaultState()
    delete older.molyUpdateLater
    expect(parseState(JSON.stringify(older))?.molyUpdateLater).toBeNull()
  })

  it('keeps the release that ran, and reads a state saved before it was kept', () => {
    const load = (ranRelease?: unknown): AppState | null =>
      parseState(JSON.stringify({ ...defaultState(), ranRelease }))
    expect(load()?.ranRelease).toBeNull()
    const saved = { version: '0.1.4', updatedFrom: '0.1.3' }
    expect(load(saved)?.ranRelease).toEqual(saved)
    expect(load({ version: '0.1.4' })).toBeNull()
  })

  it('reads CLI updates saved before the installed version, Later and untried were kept', () => {
    const saved = {
      checkedAt: '2026-12-23T07:37:00.000Z',
      latest: '2.1.357',
      updatedAt: null,
      failure: null
    }
    const older = { ...defaultState(), cliUpdates: { claude: saved, codex: saved } }
    const read = { ...saved, installed: null, later: null, untried: false }
    expect(parseState(JSON.stringify(older))?.cliUpdates).toEqual({ claude: read, codex: read })
    const broken = { claude: { ...saved, later: 1 }, codex: saved }
    expect(parseState(JSON.stringify({ ...older, cliUpdates: broken }))).toBeNull()
  })

  it('reads a CLI failure saved before it told an update from a check as one of a check', () => {
    const state = defaultState()
    const failure = { at: '2026-12-23T07:37:00.000Z', reason: 'offline' }
    const older = {
      ...state,
      cliUpdates: { ...state.cliUpdates, claude: { ...state.cliUpdates.claude, failure } }
    }
    expect(parseState(JSON.stringify(older))?.cliUpdates.claude.failure).toEqual({
      ...failure,
      duringUpdate: false
    })
  })

  it('persists a schedule and its runs across restarts', async () => {
    const store = createStore(filePath)
    const schedule: Schedule = {
      taskId: 'task',
      agent: 'codex',
      prompt: 'Check the open pull requests',
      days: [1, 5],
      time: '09:00',
      pausedAt: '2026-12-15T08:00:00.000Z',
      resumedAt: null,
      runs: [{ at: '2026-12-14T08:00:00.000Z', outcome: 'started', sessionId: 'run' }]
    }
    store.update((state) => {
      state.schedules = [schedule]
    })
    await store.flush()
    expect(createStore(filePath).get().schedules).toEqual([schedule])
  })

  it.each([
    { time: '9:00' },
    { days: [7] },
    { pausedAt: 'no' },
    { runs: [{ at: 'later', outcome: 'started', sessionId: null }] },
    { runs: [{ at: '2026-12-14T08:00:00.000Z', outcome: 'skipped', sessionId: null }] }
  ])('refuses a malformed schedule: %j', (patch) => {
    const schedule = {
      taskId: 'task',
      agent: 'claude',
      prompt: 'p',
      days: [1],
      time: '09:00',
      pausedAt: null,
      resumedAt: null,
      runs: [],
      ...patch
    }
    expect(parseState(JSON.stringify({ ...defaultState(), schedules: [schedule] }))).toBeNull()
  })

  it('persists Higgsfield connections with their signed-out flag across restarts', async () => {
    const store = createStore(filePath)
    const connection = { id: 'h1', label: 'Higgsfield', signedOut: true, createdAt: 'now' }
    store.update((state) => {
      state.higgsfieldAccounts.push(connection)
      state.spaces[0].identity.higgsfieldAccountId = 'h1'
    })
    await store.flush()
    const restored = createStore(filePath).get()
    expect(restored.higgsfieldAccounts).toEqual([connection])
    expect(restored.spaces[0].identity.higgsfieldAccountId).toBe('h1')
  })

  it('drops the per-space Higgsfield fields on load', async () => {
    mkdirSync(join(directory, 'data'), { recursive: true })
    const state = defaultState()
    writeFileSync(
      filePath,
      JSON.stringify({
        ...state,
        higgsfieldAccounts: undefined,
        spaces: [{ ...state.spaces[0], higgsfieldConnected: true, higgsfieldSignedOut: false }]
      })
    )
    const loaded = createStore(filePath).get()
    expect(loaded.spaces[0]).not.toHaveProperty('higgsfieldConnected')
    expect(loaded.spaces[0]).not.toHaveProperty('higgsfieldSignedOut')
    expect(loaded.spaces[0].identity.higgsfieldAccountId).toBeNull()
    expect(loaded.higgsfieldAccounts).toEqual([])
  })

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'moly-store-'))
    filePath = join(directory, 'data', 'state.json')
  })

  afterEach(async () => {
    await Promise.allSettled(stores.splice(0).map((store) => store.flush()))
    vi.restoreAllMocks()
    rmSync(directory, { recursive: true, force: true })
  })

  it('keeps a renamed project name across a restart, tied to the same folder and slug', async () => {
    const store = createStore(filePath)
    store.update((state) => {
      addProject(state, '/work/repo', state.spaces[0].id).id = 'p'
      renameProject(state, 'p', 'Мой проект')
    })
    await store.flush()
    expect(createStore(filePath).get().projects).toEqual([
      expect.objectContaining({ id: 'p', name: 'Мой проект', slug: 'repo', repoPath: '/work/repo' })
    ])
  })

  it('defaults clipboard screenshot offers on for older files and persists the switch across a restart', async () => {
    const legacy = defaultState()
    Reflect.deleteProperty(legacy.settings, 'offerClipboardScreenshots')
    mkdirSync(dirname(filePath), { recursive: true })
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, JSON.stringify(legacy))
    const store = createStore(filePath)
    expect(store.get().settings.offerClipboardScreenshots).toBe(true)
    const patch = parsePayload('updateSettings', [{ offerClipboardScreenshots: false }])
    store.update((state) => Object.assign(state.settings, patch[0]))
    await store.flush()
    expect(createStore(filePath).get().settings.offerClipboardScreenshots).toBe(false)
    expect(defaultState().settings.offerClipboardScreenshots).toBe(true)
    expect(
      parseState(
        JSON.stringify({
          ...legacy,
          settings: { ...legacy.settings, offerClipboardScreenshots: 'yes' }
        })
      )
    ).toBeNull()
  })

  it('persists chat text size across a restart and migrates older state to 100%', async () => {
    const store = createStore(filePath)
    store.update((state) => {
      state.settings.chatTextSize = 150
    })
    await store.flush()
    expect(createStore(filePath).get().settings.chatTextSize).toBe(150)
    const legacy = defaultState()
    Reflect.deleteProperty(legacy.settings, 'chatTextSize')
    expect(parseState(JSON.stringify(legacy))?.settings.chatTextSize).toBe(100)
  })

  it('persists the closed CLI notice across a restart and reads older files as not closed', async () => {
    const store = createStore(filePath)
    expect(store.get().settings.cliNoticeClosed).toBeNull()
    const closed = { claude: '2.1.231', codex: null }
    const patch = parsePayload('updateSettings', [{ cliNoticeClosed: closed }])
    store.update((state) => Object.assign(state.settings, patch[0]))
    await store.flush()
    expect(createStore(filePath).get().settings.cliNoticeClosed).toEqual(closed)
    expect(() => parsePayload('updateSettings', [{ cliNoticeClosed: { claude: 1 } }])).toThrow(
      'patch.cliNoticeClosed.claude'
    )
    const legacy = defaultState()
    Reflect.deleteProperty(legacy.settings, 'cliNoticeClosed')
    expect(parseState(JSON.stringify(legacy))?.settings.cliNoticeClosed).toBeNull()
  })

  it('follows the system language by default, keeps a chosen one across a restart and reads older files', async () => {
    const store = createStore(filePath)
    expect(store.get().settings.summaryLanguage).toBeNull()
    const patch = parsePayload('updateSettings', [{ summaryLanguage: 'uk' }])
    store.update((state) => Object.assign(state.settings, patch[0]))
    await store.flush()
    expect(createStore(filePath).get().settings.summaryLanguage).toBe('uk')
    expect(() => parsePayload('updateSettings', [{ summaryLanguage: 'zz' }])).toThrow(
      'patch.summaryLanguage'
    )
    const legacy = defaultState()
    Reflect.deleteProperty(legacy.settings, 'summaryLanguage')
    expect(parseState(JSON.stringify(legacy))?.settings.summaryLanguage).toBeNull()
    const broken = {
      ...defaultState(),
      settings: { ...defaultState().settings, summaryLanguage: 'zz' }
    }
    expect(parseState(JSON.stringify(broken))).toBeNull()
  })

  it('keeps automatic cleanup off by default, persists its choices and last run, and reads older files', async () => {
    const store = createStore(filePath)
    expect(store.get().settings.autoCleanup.on).toBe(false)
    expect(store.get().cleanupRuns).toEqual([])
    const [patch] = parsePayload('updateSettings', [
      { autoCleanup: { on: true, ageDays: 30, kinds: ['chats'] } }
    ])
    const run = {
      at: '2026-11-14T09:00:00.000Z',
      bytes: 1_200_000_000,
      items: ['~/x'],
      more: 0,
      ageDays: 30 as const,
      kept: []
    }
    store.update((state) => {
      Object.assign(state.settings, patch)
      state.cleanupRuns = [run]
      state.tasks = [taskOf('t', { packagesFreed: true })]
    })
    await store.flush()
    const reloaded = createStore(filePath).get()
    expect(reloaded.settings.autoCleanup).toEqual({ on: true, ageDays: 30, kinds: ['chats'] })
    expect(reloaded.cleanupRuns).toEqual([run])
    expect(reloaded.tasks[0].packagesFreed).toBe(true)
    const legacy = defaultState()
    Reflect.deleteProperty(legacy.settings, 'autoCleanup')
    Reflect.deleteProperty(legacy, 'cleanupRuns')
    const parsed = parseState(JSON.stringify(legacy))
    expect(parsed?.settings.autoCleanup.on).toBe(false)
    expect(parsed?.cleanupRuns).toEqual([])
  })

  it('moves the last cleanup from an older file into history and saves it without changing the state version', async () => {
    const run = { at: '2026-11-14T09:00:00.000Z', bytes: 123, items: ['~/old'], more: 2 }
    const legacy = { ...defaultState(), lastCleanup: run }
    Reflect.deleteProperty(legacy, 'cleanupRuns')
    legacy.settings.autoCleanup.ageDays = 60
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, JSON.stringify(legacy))
    const store = createStore(filePath)
    expect(store.get().cleanupRuns).toEqual([{ ...run, ageDays: 60, kept: [] }])
    await store.flush()
    const saved = JSON.parse(readFileSync(filePath, 'utf8'))
    expect(saved.version).toBe(legacy.version)
    expect(saved).not.toHaveProperty('lastCleanup')
    expect(createStore(filePath).get().cleanupRuns).toEqual(store.get().cleanupRuns)
  })

  it('bounds saved history and labels without losing the removed item count', async () => {
    const runs = Array.from({ length: 12 }, (_, index) => ({
      at: new Date(Date.UTC(2026, 10, 20 - index)).toISOString(),
      bytes: index,
      ageDays: 14,
      items: Array.from({ length: 55 }, (_, i) => `item-${i}`),
      more: 3,
      kept: [
        { kind: 'chats', reason: 'refused', count: 8, labels: Array(8).fill('Kept: changed.') }
      ]
    }))
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, JSON.stringify({ ...defaultState(), cleanupRuns: runs }))
    const store = createStore(filePath)
    const history = store.get().cleanupRuns
    expect(history).toHaveLength(10)
    expect(history.map(({ at }) => at)).toEqual(runs.slice(0, 10).map(({ at }) => at))
    expect(history[0].items).toHaveLength(50)
    expect(history[0].more).toBe(8)
    expect(history[0].kept[0]).toEqual({
      kind: 'chats',
      reason: 'refused',
      count: 8,
      labels: Array(5).fill('Kept: changed.')
    })
    await store.flush()
    expect(createStore(filePath).get().cleanupRuns).toEqual(history)
  })

  it('prepends each cleanup run and drops only the oldest past ten', () => {
    const run = {
      at: '2026-11-14T09:00:00.000Z',
      bytes: 0,
      items: [],
      more: 0,
      ageDays: 14 as const,
      kept: []
    }
    const previous = Array.from({ length: 10 }, (_, i) => ({ ...run, bytes: i + 1 }))
    expect(appendCleanupRun(previous, run)).toEqual([run, ...previous.slice(0, 9)])
    expect(previous).toHaveLength(10)
    expect(appendCleanupRun([], run)).toEqual([run])
  })

  it('validates every saved cleanup run and kept group', () => {
    const run = {
      at: '2026-11-14T09:00:00.000Z',
      bytes: 123,
      items: [],
      more: 0,
      ageDays: 30,
      kept: []
    }
    for (const patch of [
      { ageDays: 15 },
      { kept: null },
      { kept: [{ kind: 'other', reason: 'recent', count: 1, labels: [] }] },
      { kept: [{ kind: 'chats', reason: 'unknown', count: 1, labels: [] }] },
      { kept: [{ kind: 'chats', reason: 'recent', count: -1, labels: [] }] },
      { kept: [{ kind: 'chats', reason: 'recent', count: 1, labels: [123] }] }
    ]) {
      expect(
        parseState(JSON.stringify({ ...defaultState(), cleanupRuns: [{ ...run, ...patch }] }))
      ).toBeNull()
    }
    expect(parseState(JSON.stringify({ ...defaultState(), cleanupRuns: null }))).toBeNull()
  })

  it('shares tasks across the orchestrators on Auto by default, persists a change and reads older files', async () => {
    const store = createStore(filePath)
    expect(store.get().settings.tasksOnThisMac).toBe('auto')
    const [patch] = parsePayload('updateSettings', [{ tasksOnThisMac: 2 }])
    store.update((state) => Object.assign(state.settings, patch))
    await store.flush()
    expect(createStore(filePath).get().settings.tasksOnThisMac).toBe(2)
    expect(() => parsePayload('updateSettings', [{ tasksOnThisMac: 0 }])).toThrow()
    const [unlimited] = parsePayload('updateSettings', [{ tasksOnThisMac: null }])
    store.update((state) => Object.assign(state.settings, unlimited))
    await store.flush()
    expect(createStore(filePath).get().settings.tasksOnThisMac).toBeNull()
    const legacy = defaultState()
    Reflect.deleteProperty(legacy.settings, 'tasksOnThisMac')
    expect(parseState(JSON.stringify(legacy))?.settings.tasksOnThisMac).toBe('auto')
    const [auto] = parsePayload('updateSettings', [{ tasksOnThisMac: 'auto' }])
    expect(auto).toEqual({ tasksOnThisMac: 'auto' })
    expect(() => parsePayload('updateSettings', [{ tasksOnThisMac: 'fast' }])).toThrow()
  })

  it('moves the old default of six to Auto once and keeps every other choice', () => {
    const read = (tasksOnThisMac: number | null, migrated: boolean): unknown => {
      const old = defaultState()
      Object.assign(old.settings, { tasksOnThisMac, tasksOnThisMacMigrated: migrated })
      const settings = parseState(JSON.stringify(old))?.settings
      return [settings?.tasksOnThisMac, settings?.tasksOnThisMacMigrated]
    }
    expect(read(6, false)).toEqual(['auto', true])
    expect(read(4, false)).toEqual([4, true])
    expect(read(null, false)).toEqual([null, true])
    expect(read(6, true)).toEqual([6, true])
  })

  it('persists the previous sessions folds across a restart', async () => {
    const store = createStore(filePath)
    expect(store.get().settings.expandedPreviousSessions).toEqual([])
    const patch = parsePayload('updateSettings', [{ expandedPreviousSessions: ['task'] }])
    store.update((state) => Object.assign(state.settings, patch[0]))
    await store.flush()
    expect(createStore(filePath).get().settings.expandedPreviousSessions).toEqual(['task'])
  })

  it('saves the selection and loads it on restart', async () => {
    const store = createStore(filePath)
    const selection = { spaceId: store.get().spaces[0].id, sessionId: 'session', taskId: 'task' }
    store.update((state) => {
      state.sessions = [sessionOf('session')]
    })
    const changed = vi.fn()
    store.onChange(changed)
    store.rememberSelection(selection)
    expect(store.get().settings).toMatchObject({
      spaceId: selection.spaceId,
      boardSelected: false,
      openedSessions: ['session']
    })
    await store.flush()
    expect(changed).not.toHaveBeenCalled()
    expect(createStore(filePath).get().settings).toMatchObject({
      spaceId: selection.spaceId,
      boardSelected: false,
      openedSessions: ['session']
    })
  })

  it('leaves navigation history to the caller when updating unrelated state', async () => {
    const store = createStore(filePath)
    store.update((state) => {
      state.sessions = [sessionOf('removed'), sessionOf('kept')]
      state.settings.openedSessions = ['removed', 'kept']
    })
    store.update((state) => {
      state.sessions = state.sessions.filter(({ id }) => id !== 'removed')
    })
    expect(store.get().settings.openedSessions).toEqual(['removed', 'kept'])
    await store.flush()
    expect(createStore(filePath).get().settings.openedSessions).toEqual(['removed', 'kept'])
  })

  it('starts on the board without a chat that failed to show', async () => {
    const store = createStore(filePath)
    store.update((state) => {
      state.sessions = [sessionOf('broken'), sessionOf('fine')]
    })
    const spaceId = store.get().spaces[0].id
    for (const sessionId of ['fine', 'broken'])
      store.rememberSelection({ spaceId, sessionId, taskId: sessionId })
    store.forgetOpenedChat('broken')
    await store.flush()
    expect(createStore(filePath).get().settings).toMatchObject({
      boardSelected: true,
      openedSessions: ['fine']
    })
  })

  it('selects the board for the next start and keeps the opened chats', async () => {
    const store = createStore(filePath)
    store.update((state) => {
      state.sessions = [sessionOf('a')]
    })
    const spaceId = store.get().spaces[0].id
    store.rememberSelection({ spaceId, sessionId: 'a', taskId: 'a' })
    store.selectBoard()
    await store.flush()
    expect(createStore(filePath).get().settings).toMatchObject({
      boardSelected: true,
      openedSessions: ['a']
    })
  })

  it('persists operator open order across Board visits, agent updates and restart', async () => {
    const store = createStore(filePath)
    store.update((state) => {
      state.sessions = [sessionOf('a'), sessionOf('b')]
    })
    const spaceId = store.get().spaces[0].id
    for (const sessionId of ['a', 'b', 'a'])
      store.rememberSelection({ spaceId, sessionId, taskId: sessionId })
    store.rememberSelection({ spaceId, sessionId: null, taskId: null })
    store.update((state) => {
      state.sessions[1].lastActiveAt = '2099-01-01'
    })
    await store.flush()
    expect(createStore(filePath).get().settings.openedSessions).toEqual(['a', 'b'])
  })

  it.each([
    ['full', 'ask'],
    ['accept-edits', 'approve-for-me']
  ] as const)('loads saved policies %s and %s unchanged', (first, second) => {
    const state = defaultState()
    state.spaces[0].permissionPolicy = first
    state.spaces.push({ ...state.spaces[0], id: 'second', permissionPolicy: second })
    state.sessions = [
      sessionOf('first', { policy: first }),
      sessionOf('second', { policy: second })
    ]
    writeFileSync(join(directory, 'saved.json'), JSON.stringify(state))
    const loaded = createStore(join(directory, 'saved.json')).get()
    expect(loaded.spaces.map((space) => space.permissionPolicy)).toEqual([first, second])
    expect(loaded.sessions.map((session) => session.policy)).toEqual([first, second])
  })

  it('refuses an unknown saved space policy', () => {
    const state = defaultState()
    const invalid = { ...state, spaces: [{ ...state.spaces[0], permissionPolicy: 'never' }] }
    expect(parseState(JSON.stringify(invalid))).toBeNull()
  })

  it('a state file from before Grok gains grokAccountId null in every space identity', () => {
    const state = defaultState()
    const legacy = (id: string): unknown => {
      const space = { ...state.spaces[0], id, slug: id }
      const identity: Record<string, unknown> = { ...space.identity }
      Reflect.deleteProperty(identity, 'grokAccountId')
      return { ...space, identity }
    }
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify({ ...state, spaces: [legacy('one'), legacy('two')] }))
    const store = createStore(filePath)
    expect(store.recoveredFrom).toBeNull()
    expect(store.get().spaces.map((space) => space.identity.grokAccountId)).toEqual([null, null])
  })

  it('a Grok account and a session with agent grok load; a file with vendor "gemini" is refused', () => {
    const state = defaultState()
    const account = {
      id: 'g1',
      vendor: 'grok' as const,
      label: 'Work',
      configDir: '/accounts/grok/g1',
      email: null,
      createdAt: '2026-11-11'
    }
    state.aiAccounts = [account]
    state.sessions = [sessionOf('s1', { agent: 'grok' })]
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(state))
    const loaded = createStore(filePath)
    expect(loaded.recoveredFrom).toBeNull()
    expect(loaded.get().aiAccounts.map((item) => item.vendor)).toEqual(['grok'])
    expect(loaded.get().sessions[0].agent).toBe('grok')

    writeFileSync(
      filePath,
      JSON.stringify({ ...state, aiAccounts: [{ ...account, vendor: 'gemini' }] })
    )
    expectRefused(filePath)
  })

  it('loads the quit mark and work waiting since a quit, and state saved without them', () => {
    const state = defaultState()
    state.sessions = [sessionOf('waiting', { quitWork: ['- npm run watch'] })]
    expect(parseState(JSON.stringify({ ...state, closedByQuit: true }))).toMatchObject({
      closedByQuit: true,
      sessions: [{ quitWork: ['- npm run watch'] }]
    })
    const before = defaultState()
    before.sessions = [sessionOf('older')]
    expect(parseState(JSON.stringify(before))?.sessions[0].quitWork).toBeUndefined()
    expect(parseState(JSON.stringify({ ...state, closedByQuit: 'yes' }))).toBeNull()
    const broken = { ...state, sessions: [{ ...state.sessions[0], quitWork: [1] }] }
    expect(parseState(JSON.stringify(broken))).toBeNull()
  })

  it.each([0, -1, 1.5, 1, 15])('validates reaper minutes %s on load and IPC', (minutes) => {
    const state = defaultState()
    state.settings.idleReaperMinutes = minutes
    const valid = Number.isInteger(minutes) && minutes > 0
    expect(parseState(JSON.stringify(state)) !== null).toBe(valid)
    const parse = (): ReturnType<typeof parsePayload> =>
      parsePayload('updateSettings', [{ idleReaperMinutes: minutes }])
    if (valid) expect(parse).not.toThrow()
    else expect(parse).toThrow()
  })

  it.each([null, 'existing-session'])(
    'migrates turn history for legacy session %s',
    (acpSessionId) => {
      const state = defaultState()
      const legacy: Record<string, unknown> = { ...sessionOf('session'), acpSessionId }
      delete legacy['hasRunTurn']
      mkdirSync(join(directory, 'data'), { recursive: true })
      writeFileSync(filePath, JSON.stringify({ ...state, sessions: [legacy] }))
      const loaded = createStore(filePath)
      expect(loaded.recoveredFrom).toBeNull()
      expect(loaded.get().sessions[0]).toMatchObject({ hasRunTurn: acpSessionId !== null })
    }
  )

  it.each([
    { transport: 'other' },
    { url: 42 },
    { url: undefined },
    { url: 'http://example.com' },
    { args: 42 },
    { args: ['ok', 42] },
    { headerName: 42 },
    { headerName: 'Bad Header' },
    { headerSecretRef: 42 },
    { headerSecretRef: 'molylab:mcp-server:other' },
    { headerSecretRef: 'molylab:mcp-server:other:2' },
    { headerSecretRef: 'molylab:mcp:space:m' },
    { transport: 'stdio', command: 'node', envSecretRefs: { TOKEN: 'molylab:mcp-server:other' } },
    { envSecretRefs: [] },
    { envSecretRefs: { TOKEN: 42 } },
    { transport: 'stdio', command: undefined },
    { transport: 'stdio', command: 42 },
    { revision: -1 },
    { revision: 1.5 }
  ])('refuses invalid persisted MCP record %j', (patch) => {
    const state = defaultState()
    const raw = {
      ...state,
      mcpServers: [
        { id: 'm', name: 'one', transport: 'http', url: 'https://example.com', ...patch }
      ]
    }
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(raw))
    expectRefused(filePath)
  })

  it.each([
    { spaces: [{ mcpServerIds: 'm' }] },
    { spaces: [{ mcpServerIds: [42] }] },
    { projects: [{ mcpOverlay: { enabled: ['m'] } }] },
    { projects: [{ mcpOverlay: { enabled: [], disabled: [42] } }] }
  ])('refuses an invalid MCP assignment %j', (patch) => {
    const state = defaultState()
    const raw = {
      ...state,
      spaces: state.spaces.map((space) => ({ ...space, ...patch.spaces?.[0] })),
      projects: [
        {
          id: 'p',
          name: 'P',
          slug: 'p',
          repoPath: '/repo',
          spaceId: state.spaces[0].id,
          secrets: [],
          overrides: { ...patch.projects?.[0] }
        }
      ]
    }
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(raw))
    expectRefused(filePath)
  })

  it('loads server-keyed and revisioned secret refs and the assignments', async () => {
    const store = createStore(filePath)
    store.update((state) => {
      state.mcpServers = [
        {
          id: 'header',
          name: 'one',
          transport: 'http',
          url: 'https://example.test',
          headerSecretRef: 'molylab:mcp-server:header'
        },
        {
          id: 'env',
          name: 'two',
          transport: 'stdio',
          command: 'node',
          envSecretRefs: { TOKEN: 'molylab:mcp-server:env:2' }
        }
      ]
      state.spaces[0].mcpServerIds = ['header']
      state.projects.push({
        id: 'p',
        name: 'P',
        slug: 'p',
        repoPath: '/repo',
        spaceId: state.spaces[0].id,
        secrets: [],
        overrides: { mcpOverlay: { enabled: ['env'], disabled: ['header'] } }
      })
    })
    await store.flush()
    const reloaded = createStore(filePath)
    expect(reloaded.recoveredFrom).toBeNull()
    expect(reloaded.get()).toEqual(store.get())
  })

  it('loads defaults and writes them when the file is missing', () => {
    const store = createStore(filePath)
    const state = store.get()
    expect(state).toEqual({ ...defaultState(), spaces: state.spaces })
    expect(JSON.parse(readFileSync(filePath, 'utf8'))).toEqual(stamped(state))
    expect(store.recoveredFrom).toBeNull()
  })

  it('an early state file gains the later defaults on load', () => {
    const state = defaultState()
    state.projects.push({
      id: 'project',
      spaceId: state.spaces[0].id,
      name: 'Example',
      slug: 'example',
      repoPath: '/repos/example',
      secrets: [],
      overrides: {}
    })
    state.tasks.push(taskOf('task', { projectId: 'project' }))
    state.sessions.push(sessionOf('session', { taskId: 'task' }))
    state.settings.appearance = 'dark'
    const raw = structuredClone(state)
    for (const key of ['color', 'identity', 'mcpServers', 'plugins']) {
      Reflect.deleteProperty(raw.spaces[0], key)
    }
    Reflect.deleteProperty(raw.projects[0], 'overrides')
    Reflect.deleteProperty(raw.sessions[0], 'accountId')
    Reflect.deleteProperty(raw, 'aiAccounts')
    Reflect.deleteProperty(raw, 'githubAccounts')
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(raw))

    const store = createStore(filePath)
    const loaded = store.get()
    expect(store.recoveredFrom).toBeNull()
    expect(loaded).toEqual(state)
  })

  it('loads and drops a legacy memory guard on write', async () => {
    const state = defaultState()
    Reflect.set(state.settings, 'memoryGuardGb', 4)
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(state))
    const store = createStore(filePath)
    expect(store.recoveredFrom).toBeNull()
    expect(store.get().settings).not.toHaveProperty('memoryGuardGb')
    store.update((draft) => {
      draft.settings.appearance = 'dark'
    })
    await store.flush()
    expect(JSON.parse(readFileSync(filePath, 'utf8')).settings).not.toHaveProperty('memoryGuardGb')
  })

  it('automatic switching is on for a new install', () => {
    expect(defaultState().settings.switching.autoSwitchSameVendor).toBe(true)
  })

  it('a state saved with roles loads without them and keeps role sessions on their agent and account', async () => {
    const state = defaultState()
    state.aiAccounts.push({
      id: 'acc',
      vendor: 'codex',
      label: 'Review',
      configDir: '/tmp/codex-review',
      email: null,
      createdAt: ''
    })
    state.spaces[0].identity.codexAccountIds = ['acc']
    state.sessions.push(
      sessionOf('s', {
        agent: 'codex',
        accountId: 'acc',
        status: 'running',
        options: { model: 'small' }
      })
    )
    const saved = JSON.parse(JSON.stringify(state)) as {
      spaces: Record<string, unknown>[]
      sessions: Record<string, unknown>[]
    }
    saved.spaces[0].roles = [
      {
        id: 'review',
        name: 'Reviewer',
        choices: [{ agent: 'codex', accountId: 'acc', model: 'small', effort: 'high' }]
      }
    ]
    saved.sessions[0].roleId = 'review'
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(saved))

    const loaded = createStore(filePath)
    expect(loaded.recoveredFrom).toBeNull()
    expect(loaded.get().spaces[0]).not.toHaveProperty('roles')
    expect(loaded.get().sessions[0]).not.toHaveProperty('roleId')
    expect(loaded.get().sessions[0]).toMatchObject({
      agent: 'codex',
      accountId: 'acc',
      status: 'running',
      options: { model: 'small' }
    })

    loaded.update(() => {})
    await loaded.flush()
    const next = JSON.parse(readFileSync(filePath, 'utf8')) as typeof saved
    expect(next.spaces[0]).not.toHaveProperty('roles')
    expect(next.sessions[0]).not.toHaveProperty('roleId')
    expect(next.sessions[0]).toMatchObject({ agent: 'codex', accountId: 'acc' })
  })

  it('an older file gains the switching defaults and keeps its fields', () => {
    const state = defaultState()
    state.settings.appearance = 'dark'
    state.sessions.push(sessionOf('session'))
    const raw = structuredClone(state)
    Reflect.deleteProperty(raw.settings, 'switching')
    for (const key of ['spawnedBySessionId', 'pausedUntil', 'limitHit', 'failedTurn'])
      Reflect.deleteProperty(raw.sessions[0], key)
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(raw))
    const loaded = createStore(filePath)
    expect(loaded.recoveredFrom).toBeNull()
    expect(loaded.get()).toEqual(state)
  })

  it("old state gets the four new fields' defaults", () => {
    const state = defaultState()
    const raw = structuredClone(state)
    for (const key of ['strictMode', 'configMode', 'ownConfigDir', 'jiraFilter'])
      Reflect.deleteProperty(raw.spaces[0], key)
    Reflect.deleteProperty(raw.settings, 'strictHomeLinks')
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(raw))
    const loaded = createStore(filePath)
    expect(loaded.recoveredFrom).toBeNull()
    expect(loaded.get()).toEqual(state)
    expect(state.spaces[0]).toMatchObject({
      strictMode: false,
      configMode: 'shared',
      ownConfigDir: null,
      jiraFilter: null
    })
    expect(state.settings.strictHomeLinks).toEqual(DEFAULT_STRICT_LINKS)
  })

  it.each([2, null, -1])('a saved space with the old agent cap %s loads without it', (cap) => {
    const state = defaultState()
    const raw = structuredClone(state)
    Reflect.set(raw.spaces[0], 'maxConcurrentAgents', cap)
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(raw))
    const loaded = createStore(filePath)
    expect(loaded.recoveredFrom).toBeNull()
    expect(loaded.get()).toEqual(state)
  })

  it.each([
    ['space', 'mergePolicy', 'unsafe'],
    ['session', 'pausedUntil', 42],
    ['session', 'limitHit', {}],
    [
      'session',
      'limitHit',
      {
        kind: 'other',
        limitId: 'a',
        window: null,
        resetsAt: '2099-01-01',
        estimated: false,
        error: 'limit'
      }
    ],
    [
      'session',
      'limitHit',
      {
        family: 'gemini',
        limitId: 'a',
        window: null,
        resetsAt: '2099-01-01',
        estimated: false,
        error: 'limit'
      }
    ],
    ['session', 'hasRunTurn', 'false'],
    ['settings', 'switching', 'yes'],
    ['settings', 'mergePolicy', 'unsafe'],
    ['settings', 'newSessionSkillFlowId', 7],
    ['settings', 'compare', { ...DEFAULT_COMPARE_SETTINGS, agents: ['claude'] }],
    ['settings', 'compare', { ...DEFAULT_COMPARE_SETTINGS, agents: ['claude', 'gemini'] }],
    ['settings', 'compare', { ...DEFAULT_COMPARE_SETTINGS, needsPreset: 'no' }],
    ['settings', 'compare', { ...DEFAULT_COMPARE_SETTINGS, skillFlowId: 7 }],
    ['settings', 'compare', { ...DEFAULT_COMPARE_SETTINGS, maxAccounts: 9 }]
  ])('refuses malformed M3a %s.%s', (kind, key, value) => {
    const state = defaultState()
    state.sessions.push(sessionOf('session'))
    const target =
      kind === 'space' ? state.spaces[0] : kind === 'session' ? state.sessions[0] : state.settings
    Reflect.set(target, String(key), value)
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(state))
    expectRefused(filePath)
  })

  it('starts comparisons with the preset of new sessions in a file from before their own settings', () => {
    const state = defaultState()
    state.settings.newSessionSkillFlowId = 'review'
    Reflect.deleteProperty(state.settings, 'compare')
    expect(normalizeState(state).settings.compare).toEqual({
      ...DEFAULT_COMPARE_SETTINGS,
      skillFlowId: 'review'
    })
  })

  it('scrubs adapter error text and names the hit of a pause stored by earlier builds', () => {
    const state = defaultState()
    state.sessions.push(
      sessionOf('session', {
        limitHit: {
          limitId: 'a',
          at: '2030-01-01T00:00:00.000Z',
          window: null,
          resetsAt: '2099-01-01',
          estimated: false,
          error: 'secret-like-adapter-marker'
        }
      })
    )
    Reflect.deleteProperty(state.sessions[0].limitHit ?? {}, 'at')
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(state))
    const loaded = createStore(filePath)
    expect(loaded.recoveredFrom).toBeNull()
    expect(loaded.get().sessions[0].limitHit).toMatchObject({
      at: '2099-01-01',
      kind: 'exhausted',
      error: t('limitPause.exhausted')
    })
    expect(JSON.stringify(loaded.get())).not.toContain('secret-like-adapter-marker')
  })

  it('keeps the model family of a saved limit pause across a reload', () => {
    const state = defaultState()
    state.sessions.push(
      sessionOf('session', {
        limitHit: {
          family: 'opus',
          limitId: 'a',
          at: '2030-01-01T00:00:00.000Z',
          window: 'weekly',
          resetsAt: '2099-01-01',
          estimated: false,
          error: 'limit'
        }
      })
    )
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(state))
    const loaded = createStore(filePath)
    expect(loaded.recoveredFrom).toBeNull()
    expect(loaded.get().sessions[0].limitHit?.family).toBe('opus')
  })

  it('preserves pauses, switching and inbox metadata across reload', async () => {
    const store = createStore(filePath)
    const state = store.update((draft) => {
      draft.settings.mergePolicy = 'manual'
      draft.settings.switching.autoContinueAtReset = false
      draft.sessions.push(
        sessionOf('session', {
          status: 'queued',
          pausedUntil: '2099-01-01',
          limitHit: {
            limitId: 'default:claude',
            at: '2030-01-01T00:00:00.000Z',
            window: 'fiveHour',
            resetsAt: '2099-01-01',
            estimated: false,
            kind: 'exhausted',
            error: t('limitPause.exhausted')
          }
        })
      )
      draft.pendingPrompts.push({
        id: 'message',
        sessionId: 'session',
        text: 'note',
        origin: 'message',
        images: [],
        fromSessionId: 'sender',
        startsTurn: false,
        status: 'queued',
        createdAt: '2026-11-09'
      })
    })
    await store.flush()
    const loaded = createStore(filePath)
    expect(loaded.recoveredFrom).toBeNull()
    expect(loaded.get()).toEqual(state)
  })

  it('normalization preserves saved values and copies its input', () => {
    const state = defaultState()
    Object.assign(state.spaces[0], {
      color: 5,
      identity: { ...EMPTY_IDENTITY, claudeAccountIds: ['c1'], commitName: 'Example' },
      mcpServers: [{ id: 'm1', name: 'linear', transport: 'http', url: 'https://example.com' }],
      plugins: { disabled: ['plugin'], enabled: [] }
    })
    state.aiAccounts = [
      {
        id: 'c1',
        vendor: 'claude',
        label: 'Work',
        configDir: '/accounts/c1',
        email: null,
        createdAt: '2026-11-08'
      }
    ]
    state.githubAccounts = [
      { id: 'g1', login: 'example', ghConfigDir: '/accounts/g1', createdAt: '2026-11-08' }
    ]
    state.projects.push({
      id: 'p1',
      spaceId: state.spaces[0].id,
      name: 'Example',
      slug: 'example',
      repoPath: '/repo',
      secrets: [],
      overrides: { commitName: 'Project' }
    })
    state.sessions.push(sessionOf('session', { accountId: 'c1' }))
    state.aiAccounts[0].nameVersion = 1
    const normalized = normalizeState(state)
    expect(normalized).toEqual(state)
    normalized.spaces[0].identity.claudeAccountIds.push('isolated')
    expect(state.spaces[0].identity.claudeAccountIds).toEqual(['c1'])
  })

  it('loads older pending prompts with their user or continuation origin', () => {
    mkdirSync(join(directory, 'data'), { recursive: true })
    const prompt = {
      id: 'old',
      sessionId: 'session',
      status: 'queued',
      createdAt: '2026-11-08T12:00:00Z'
    }
    writeFileSync(
      filePath,
      JSON.stringify({
        ...defaultState(),
        pendingPrompts: [
          { ...prompt, text: 'Queued by the user' },
          { ...prompt, id: 'resume', text: t('prompts.continue') }
        ]
      })
    )
    const store = createStore(filePath)
    expect(store.get().pendingPrompts.map((item) => item.origin)).toEqual(['user', 'continue'])
    expect(store.recoveredFrom).toBeNull()
  })

  it('loads older sessions without model and effort names', () => {
    mkdirSync(join(directory, 'data'), { recursive: true })
    const session = sessionOf('session')
    Reflect.deleteProperty(session, 'modelName')
    Reflect.deleteProperty(session, 'effortName')
    writeFileSync(filePath, JSON.stringify({ ...defaultState(), sessions: [session] }))
    const store = createStore(filePath)
    expect(store.recoveredFrom).toBeNull()
    expect(store.get().sessions).toEqual([{ ...session, modelName: null, effortName: null }])
  })

  it('loads older sessions without a goal and keeps a stored goal unconfirmed', () => {
    mkdirSync(join(directory, 'data'), { recursive: true })
    const older = sessionOf('older')
    Reflect.deleteProperty(older, 'goal')
    const goal: SessionGoal = {
      objective: 'Ship it',
      status: 'active',
      iterations: 2,
      confirmed: true
    }
    writeFileSync(
      filePath,
      JSON.stringify({
        ...defaultState(),
        sessions: [older, sessionOf('with-goal', { goal })]
      })
    )
    const store = createStore(filePath)
    expect(store.recoveredFrom).toBeNull()
    expect(store.get().sessions.map((session) => session.goal)).toEqual([
      null,
      { ...goal, confirmed: false }
    ])
  })

  it.each([
    'Ship it',
    { objective: 3, status: 'active', confirmed: true },
    { objective: 'Ship it', status: 'sleeping', confirmed: true },
    { objective: 'Ship it', status: 'active', tokensUsed: 'many', confirmed: true }
  ])('refuses a state with a malformed goal: %j', (goal) => {
    mkdirSync(join(directory, 'data'), { recursive: true })
    const session: Record<string, unknown> = { ...sessionOf('session'), goal }
    writeFileSync(filePath, JSON.stringify({ ...defaultState(), sessions: [session] }))
    expectRefused(filePath)
  })

  it.each(['notifications', 'null session'])('refuses malformed nested state: %s', (kind) => {
    const state = createStore(filePath).get()
    const invalid: Record<string, unknown> = { ...state }
    if (kind === 'notifications') Reflect.deleteProperty(state.settings, 'notifications')
    else invalid['sessions'] = [null]
    writeFileSync(filePath, JSON.stringify(invalid))
    expectRefused(filePath)
  })

  it('refuses a project with an unknown local merge choice', () => {
    const state = defaultState()
    state.projects.push({
      id: 'project',
      spaceId: state.spaces[0].id,
      name: 'Example',
      slug: 'example',
      repoPath: '/repo',
      secrets: [],
      overrides: {}
    })
    Reflect.set(state.projects[0].overrides, 'localMerge', 'always')
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(state))
    expectRefused(filePath)
  })

  it("reads a task's local merge record and refuses a malformed one", () => {
    const state = defaultState()
    const localMerge = {
      merge: { before: 'a', commit: 'b', tip: 'c' },
      notNowAt: 'c',
      triedAt: 'c',
      refused: { kind: 'clash' as const, files: ['x.txt'], tip: 'c' },
      given: true as const
    }
    state.tasks = [taskOf('t', { localMerge })]
    expect(parseState(JSON.stringify(state))?.tasks[0].localMerge).toEqual(localMerge)
    Reflect.set(localMerge.refused, 'kind', 'other')
    expect(parseState(JSON.stringify(state))).toBeNull()
  })

  it.each([{ sessionId: 42 }, { hidden: 'yes' }])(
    'refuses malformed merge visibility: %j',
    (patch) => {
      const state = defaultState()
      state.tasks = [taskOf('t', { localMerge: { merge: { before: 'a', commit: 'b', tip: 'c' } } })]
      Object.assign(state.tasks[0].localMerge?.merge ?? {}, patch)
      expect(parseState(JSON.stringify(state))).toBeNull()
    }
  )

  it.each(['project override', 'space identity', 'aiAccounts'])(
    'refuses malformed M2 state: %s',
    (kind) => {
      const state = defaultState()
      if (kind === 'project override') {
        state.projects.push({
          id: 'project',
          spaceId: state.spaces[0].id,
          name: 'Example',
          slug: 'example',
          repoPath: '/repo',
          secrets: [],
          overrides: {}
        })
        Reflect.set(state.projects[0].overrides, 'claudeAccountIds', 'c1')
      } else if (kind === 'space identity') {
        Reflect.set(state.spaces[0].identity, 'claudeAccountIds', null)
      } else if (kind === 'aiAccounts') {
        Reflect.set(state, 'aiAccounts', {})
      }
      mkdirSync(join(directory, 'data'), { recursive: true })
      writeFileSync(filePath, JSON.stringify(state))
      expectRefused(filePath)
    }
  )

  it('fills partial space identity and plugins on load', () => {
    const state = defaultState()
    Reflect.set(state.spaces[0], 'identity', { commitName: 'Example' })
    Reflect.set(state.spaces[0], 'plugins', {})
    mkdirSync(join(directory, 'data'), { recursive: true })
    writeFileSync(filePath, JSON.stringify(state))
    const store = createStore(filePath)
    expect(store.recoveredFrom).toBeNull()
    expect(store.get().spaces[0].identity).toEqual({ ...EMPTY_IDENTITY, commitName: 'Example' })
    expect(store.get().spaces[0].plugins).toEqual({ disabled: [], enabled: [] })
  })

  it('persists updates across instances', async () => {
    const store = createStore(filePath)
    const space = store.get().spaces[0]
    if (!space) throw new Error('Default space is missing')
    const project = {
      id: 'project-1',
      spaceId: space.id,
      name: 'Example',
      slug: 'example',
      repoPath: '/repos/example',
      secrets: [],
      overrides: {}
    }
    const updated = store.update((draft) => {
      draft.projects.push(project)
    })
    expect(updated.projects).toEqual([project])
    expect(store.get()).toEqual(updated)
    await store.flush()
    expect(createStore(filePath).get()).toEqual(updated)
    expect(readdirSync(join(directory, 'data'))).toEqual(['state.json', 'state.json.backup-1'])
    expect(statSync(filePath).mode & 0o777).toBe(0o600)
  })

  it('loads an older state without cliVerified', () => {
    const state = createStore(filePath).get()
    Reflect.deleteProperty(state, 'cliVerified')
    writeFileSync(filePath, JSON.stringify(state))
    const store = createStore(filePath)
    expect(store.get().cliVerified).toEqual({ claude: null, codex: null })
    expect(store.recoveredFrom).toBeNull()
  })

  it('loads a state without agentTurns with none', () => {
    const state = createStore(filePath).get()
    Reflect.deleteProperty(state, 'agentTurns')
    writeFileSync(filePath, JSON.stringify(state))
    const store = createStore(filePath)
    expect(store.get().agentTurns).toEqual([])
    expect(store.recoveredFrom).toBeNull()
  })

  it('moves frontend turns, open ones included, to agentTurns marked as frontend work', () => {
    const state = createStore(filePath).get()
    Reflect.deleteProperty(state, 'agentTurns')
    const open = { id: 'open', taskId: 'task', sessionId: 'front', before: 'b', endedAt: null }
    const sealed = { ...open, id: 'sealed', endedAt: '2026-12-01T00:00:00.000Z' }
    Reflect.set(state, 'frontendTurns', [sealed, open])
    writeFileSync(filePath, JSON.stringify(state))
    const store = createStore(filePath)
    expect(store.get().agentTurns).toEqual([
      { ...sealed, frontend: true, alongside: [], revertedTo: null, restore: null },
      { ...open, frontend: true, alongside: [], revertedTo: null, restore: null }
    ])
    expect(store.get()).not.toHaveProperty('frontendTurns')
    expect(store.recoveredFrom).toBeNull()
  })

  it('does not load an agent turn without its frontend mark', () => {
    const state = createStore(filePath).get()
    Reflect.set(state, 'agentTurns', [
      { id: 'turn', taskId: 'task', sessionId: 'chat', before: null, alongside: [] }
    ])
    expect(parseState(JSON.stringify(state))).toBeNull()
  })

  it('loads legacy tabs and drops them on the next save', async () => {
    const state = createStore(filePath).get()
    state.sessions.push(sessionOf('known'))
    Object.assign(state.settings, { openTabs: ['known'] })
    writeFileSync(filePath, JSON.stringify(state))
    const store = createStore(filePath)
    expect(store.recoveredFrom).toBeNull()
    expect(store.get().sessions).toHaveLength(1)
    expect(store.get().settings).not.toHaveProperty('openTabs')
    store.update((draft) => {
      draft.settings.sidebarCollapsed = true
    })
    await store.flush()
    expect(JSON.parse(readFileSync(filePath, 'utf8')).settings).not.toHaveProperty('openTabs')
  })

  it.each([null, {}, { kept: { media: [1] } }])('rejects a malformed recovery %j', (recovery) => {
    expect(parseState(JSON.stringify({ ...defaultState(), recovery }))).toBeNull()
  })

  it('keeps a copy of a corrupt file and loads and writes defaults', () => {
    createStore(filePath)
    writeFileSync(filePath, '{oops')
    vi.spyOn(Date, 'now').mockReturnValue(1794096000000)
    const store = createStore(filePath)
    const state = store.get()
    expect(state).toEqual({ ...defaultState(), spaces: state.spaces, recovery: { kept: {} } })
    expect(readFileSync(`${filePath}.corrupt-1794096000000`, 'utf8')).toBe('{oops')
    expect(JSON.parse(readFileSync(filePath, 'utf8'))).toEqual(stamped(state))
    expect(store.recoveredFrom).toBe(`${filePath}.corrupt-1794096000000`)
    expect(createStore(filePath).recoveredFrom).toBeNull()
  })

  it.each([
    ['a newer version', '{"version":3,"spaces":[]}'],
    ['an unknown shape', '{"version":2,"settings":{}}'],
    ['an older version it cannot read', '{"version":1}'],
    [
      'a newer writer stamp',
      JSON.stringify({ ...defaultState(), writtenBy: { builtAt: '2099-01-01T00:00:00.000Z' } })
    ],
    ['JSON that is not an object', '42'],
    ['null', 'null'],
    ['an array', '[]']
  ])('refuses %s and leaves the file byte for byte unchanged', async (_name, contents) => {
    createStore(filePath)
    writeFileSync(filePath, contents)
    expect(() => createStore(filePath)).toThrow(NewerDataError)
    expect(readFileSync(filePath, 'utf8')).toBe(contents)
    expect(readdirSync(join(directory, 'data'))).toEqual(['state.json'])
  })

  it('reads a copy of only the selected part', () => {
    const store = createStore(filePath)
    store.read((state) => state.settings).appearance = 'dark'
    expect(store.read((state) => state.settings.appearance)).toBe('system')
  })

  it('isolates stored state from snapshots and retained drafts', async () => {
    const store = createStore(filePath)
    store.get().settings.appearance = 'dark'
    let updatedDraft = defaultState()
    const updated = store.update((draft) => {
      draft.settings.appearance = 'light'
      updatedDraft = draft
    })
    updated.settings.appearance = 'dark'
    updatedDraft.settings.appearance = 'dark'
    expect(store.get().settings.appearance).toBe('light')
    await store.flush()
    expect(createStore(filePath).get().settings.appearance).toBe('light')
  })

  it('preserves the last state when the update callback throws', () => {
    const store = createStore(filePath)
    const previous = store.get()
    expect(() =>
      store.update((draft) => {
        draft.settings.appearance = 'dark'
        throw new Error('Update failed')
      })
    ).toThrow('Update failed')
    expect(store.get()).toEqual(previous)
    expect(createStore(filePath).get()).toEqual(previous)
  })

  it('writes updates in order after update returns, and flush waits for the latest', async () => {
    const store = createStore(filePath)
    store.update((draft) => {
      draft.settings.appearance = 'dark'
    })
    store.update((draft) => {
      draft.settings.appearance = 'light'
    })
    expect(createStore(filePath).get().settings.appearance).toBe('system')
    await store.flush()
    expect(createStore(filePath).get().settings.appearance).toBe('light')
  })

  it('reports a migration save failure asynchronously without aborting load', async () => {
    const original = createStore(filePath).get()
    writeFileSync(filePath, JSON.stringify(original))
    mkdirSync(`${filePath}.tmp`)
    const loaded = createStore(filePath)
    const failed = vi.fn()
    loaded.onWriteFailed(failed)
    expect(loaded.get()).toEqual(original)
    const message = t('errors.stateSaveFailed', { path: filePath, code: 'EISDIR' })
    await expect(loaded.flush()).rejects.toThrow(message)
    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message }))
  })

  it('a failed write keeps the update in memory, reports the file and code, and the next write retries', async () => {
    const store = createStore(filePath)
    const failed = vi.fn()
    store.onWriteFailed(failed)
    mkdirSync(`${filePath}.tmp`)
    store.update((draft) => {
      draft.settings.appearance = 'dark'
    })
    const message = t('errors.stateSaveFailed', { path: filePath, code: 'EISDIR' })
    await expect(store.flush()).rejects.toThrow(message)
    expect(failed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message }))
    expect(store.get().settings.appearance).toBe('dark')
    expect(createStore(filePath).get().settings.appearance).toBe('system')
    rmSync(`${filePath}.tmp`, { recursive: true })
    store.update((draft) => {
      draft.settings.sidebarCollapsed = true
    })
    await store.flush()
    expect(createStore(filePath).get().settings.appearance).toBe('dark')
  })

  it('a session patch changes memory only and reaches the file with the next update', async () => {
    const store = createStore(filePath)
    const listener = vi.fn()
    store.update((draft) => {
      draft.sessions.push(sessionOf('s'))
    })
    await store.flush()
    store.onChange(listener)
    store.patchSession('s', { context: { used: 1, size: 2 } })
    expect(listener).not.toHaveBeenCalled()
    expect(store.get().sessions[0].context).toEqual({ used: 1, size: 2 })
    expect(createStore(filePath).get().sessions[0].context).toBeNull()
    store.update((draft) => {
      draft.settings.sidebarCollapsed = true
    })
    await store.flush()
    expect(createStore(filePath).get().sessions[0].context).toEqual({ used: 1, size: 2 })
  })

  it('propagates read errors without treating the file as corrupt', () => {
    mkdirSync(filePath, { recursive: true })
    expect(() => createStore(filePath)).toThrow()
    expect(readdirSync(join(directory, 'data'))).toEqual(['state.json'])
  })
})

it('defaults old tasks to not adopted and preserves adoption across normalization', () => {
  const state = defaultState()
  state.tasks.push(taskOf('old'), taskOf('adopted', { adopted: true }))
  Reflect.deleteProperty(state.tasks[0], 'adopted')
  expect(normalizeState(state).tasks.map((task) => task.adopted)).toEqual([false, true])
})

it('normalizes old sessions with compact defaults and keeps saved handover metadata', () => {
  const state = defaultState()
  state.sessions.push(
    sessionOf('old'),
    sessionOf('saved', {
      supersededBy: 'next',
      handoverFile: '/handoffs/s-1.md'
    })
  )
  for (const key of ['supersededBy', 'handoverFile']) Reflect.deleteProperty(state.sessions[0], key)
  const normalized = normalizeState(state)
  expect(normalized.sessions[0]).toMatchObject({
    removing: false,
    supersededBy: null,
    handoverFile: null
  })
  expect(normalized.sessions[1]).toMatchObject({
    supersededBy: 'next',
    handoverFile: '/handoffs/s-1.md'
  })
})

it.each([42, {}, []])('rejects invalid persisted effort names: %j', (effortName) => {
  expect(
    parseState(JSON.stringify({ ...defaultState(), sessions: [{ ...sessionOf('s'), effortName }] }))
  ).toBeNull()
})

it('rejects invalid persisted prompt origin metadata', () => {
  const state = defaultState()
  for (const promptOrigins of [
    null,
    {},
    [{ hash: 1, origin: 'compact' }],
    [{ hash: 'a'.repeat(64), origin: 'bogus' }],
    [{ hash: 'a', origin: 'continue', reason: 'bogus' }],
    [{ hash: 'a', origin: 'user', display: { texts: 'wrong', context: [] } }],
    [{ hash: 'a', origin: 'user', display: { texts: [[0, 2]], context: [['a', 1]] } }]
  ]) {
    expect(
      parseState(JSON.stringify({ ...state, sessions: [{ ...sessionOf('s'), promptOrigins }] }))
    ).toBeNull()
  }
})

it('defaults legacy task tickets to null and rejects malformed ticket references', () => {
  const state = defaultState()
  const legacy: Record<string, unknown> = { ...taskOf('legacy') }
  delete legacy.ticket
  expect(parseState(JSON.stringify({ ...state, tasks: [legacy] }))?.tasks[0].ticket).toBeNull()
  expect(
    parseState(JSON.stringify({ ...state, tasks: [{ ...legacy, ticket: { provider: 'other' } }] }))
  ).toBeNull()
  const jira = {
    provider: 'jira',
    id: 'OPS-7',
    title: 'Logs',
    url: 'https://team.atlassian.net/browse/OPS-7'
  }
  expect(
    parseState(JSON.stringify({ ...state, tasks: [{ ...legacy, ticket: jira }] }))?.tasks[0].ticket
  ).toEqual(jira)
})

it('older prompts gain empty images and malformed stored image lists are refused', () => {
  const prompt = { id: 'p', sessionId: 's', text: '', createdAt: '', status: 'queued' }
  const raw = { ...defaultState(), pendingPrompts: [prompt] }
  expect(parseState(JSON.stringify(raw))?.pendingPrompts[0].images).toEqual([])
  const image = { file: '00000000-0000-0000-0000-000000000000.png', mimeType: 'image/png' }
  expect(
    parseState(JSON.stringify({ ...raw, pendingPrompts: [{ ...prompt, images: [image] }] }))
      ?.pendingPrompts[0].images
  ).toEqual([image])
  for (const images of [
    null,
    {},
    [null],
    [{ ...image, data: 'base64' }],
    [{ ...image, mimeType: 'image/svg+xml' }],
    [{ ...image, file: 42 }]
  ]) {
    expect(
      parseState(JSON.stringify({ ...raw, pendingPrompts: [{ ...prompt, images }] }))
    ).toBeNull()
  }
})

it('loads tasks and settings saved before previews and sidebar resizing with their defaults', () => {
  const state = defaultState()
  state.tasks = [taskOf('old')]
  Reflect.deleteProperty(state.tasks[0], 'previewUrl')
  Reflect.deleteProperty(state.settings, 'previewWidth')
  Reflect.deleteProperty(state.settings, 'sidebarWidth')
  const loaded = parseState(JSON.stringify(state))
  expect(loaded?.tasks[0]).not.toHaveProperty('previewUrl')
  expect(loaded?.settings.previewWidth).toBeNull()
  expect(loaded?.settings.sidebarWidth).toBe(248)
})

it('loads settings saved before the lid choice as Sleep and refuses an unknown choice', () => {
  const legacy = defaultState()
  Reflect.deleteProperty(legacy.settings, 'lidClosed')
  expect(parseState(JSON.stringify(legacy))?.settings.lidClosed).toBe('sleep')
  const unknown = defaultState()
  Reflect.set(unknown.settings, 'lidClosed', 'always')
  expect(parseState(JSON.stringify(unknown))).toBeNull()
})

it('agentOffers defaults to none and rejects an unknown agent or a malformed choice', () => {
  const legacy = defaultState()
  Reflect.deleteProperty(legacy, 'agentOffers')
  expect(parseState(JSON.stringify(legacy))?.agentOffers).toEqual({})
  const offer = { models: [{ value: 'big', name: 'Big' }], efforts: [] }
  const withOffers = (agentOffers: unknown): string =>
    JSON.stringify({ ...defaultState(), agentOffers })
  expect(parseState(withOffers({ codex: offer }))?.agentOffers).toEqual({ codex: offer })
  expect(parseState(withOffers({ other: offer }))).toBeNull()
  expect(parseState(withOffers({ codex: { models: [{ value: 'big' }], efforts: [] } }))).toBeNull()
})

it('reads a session cost with or without its dollars, tokens, model and time, and rejects a malformed one', () => {
  const state = defaultState()
  const base = { reported: 0, day: '2026-11-19', todayUsd: 0 }
  const load = (cost: unknown): unknown =>
    parseState(JSON.stringify({ ...state, sessions: [{ ...sessionOf('s'), cost }] }))
  const tokens = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 }
  expect(load({ ...base, usd: 1 })).not.toBeNull()
  expect(load({ ...base, tokens, model: 'Opus', workMs: 10 })).not.toBeNull()
  expect(load({ ...base, tokens: { ...tokens, input: -1 } })).toBeNull()
  expect(load({ ...base, tokens: { input: 1 } })).toBeNull()
  expect(load({ ...base, workMs: -5 })).toBeNull()
})

it('removing defaults to false and must be a boolean', () => {
  const state = defaultState()
  const session = sessionOf('s')
  Reflect.deleteProperty(session, 'removing')
  state.sessions = [session]
  expect(normalizeState(state).sessions[0].removing).toBe(false)
  expect(
    parseState(JSON.stringify({ ...state, sessions: [{ ...session, removing: 'yes' }] }))
  ).toBeNull()
  expect(
    parseState(JSON.stringify({ ...state, sessions: [{ ...session, removing: true }] }))
      ?.sessions[0].removing
  ).toBe(true)
})

it('loads old sessions unarchived and preserves an archive timestamp', () => {
  const state = defaultState()
  state.sessions = [sessionOf('old'), sessionOf('archived', { archivedAt: '2026-11-10T12:00:00Z' })]
  Reflect.deleteProperty(state.sessions[0], 'archivedAt')
  const loaded = normalizeState(state)
  expect(loaded.sessions.map((session) => session.archivedAt)).toEqual([
    null,
    '2026-11-10T12:00:00Z'
  ])
  expect(parseState(JSON.stringify(loaded))?.sessions[1].archivedAt).toBe('2026-11-10T12:00:00Z')
})

it('a session saved without frontend loads with frontend false', () => {
  const state = defaultState()
  const session = sessionOf('s')
  Reflect.deleteProperty(session, 'frontend')
  state.sessions = [session, sessionOf('front', { frontend: true })]
  const loaded = parseState(JSON.stringify(state))
  expect(loaded?.sessions.map(({ frontend }) => frontend)).toEqual([false, true])
  expect(
    parseState(JSON.stringify({ ...state, sessions: [{ ...session, frontend: 'yes' }] }))
  ).toBeNull()
})

it.each([
  undefined,
  null,
  false,
  {},
  { spaceId: 3 },
  { spaceId: 'space', sessionId: 's', taskId: null }
])(
  'defaults an invalid or missing remembered selection without discarding state: %j',
  (selection) => {
    const state = defaultState()
    const raw = { ...state, settings: { ...state.settings, selection } }
    const loaded = parseState(JSON.stringify(raw))
    expect(loaded?.spaces).toEqual(state.spaces)
    expect(loaded?.settings).not.toHaveProperty('selection')
  }
)

it('migrates legacy selection and strips duplicate ids', () => {
  const state = defaultState()
  const loaded = parseState(
    JSON.stringify({
      ...state,
      settings: {
        ...state.settings,
        spaceId: undefined,
        boardSelected: undefined,
        openedSessions: undefined,
        selection: { spaceId: state.spaces[0].id, taskId: 'task', sessionId: 'saved' }
      }
    })
  )
  expect(loaded?.settings).toMatchObject({
    spaceId: state.spaces[0].id,
    boardSelected: false,
    openedSessions: ['saved']
  })
  expect(loaded?.settings).not.toHaveProperty('selection')
})

describe('session preview persistence', () => {
  it('migrates the old task address only to its most recently active eligible session', () => {
    const state = defaultState()
    state.tasks = [
      Object.assign(taskOf('task'), {
        previewUrl: 'https://example.com/settings?token=private#secret'
      }),
      Object.assign(taskOf('empty'), { previewUrl: 'https://example.com' })
    ]
    state.sessions = [
      sessionOf('old', { taskId: 'task', lastActiveAt: '2026-01-01' }),
      sessionOf('recent', { taskId: 'task', lastActiveAt: '2026-02-01' }),
      sessionOf('archived', { taskId: 'task', lastActiveAt: '2026-03-01', archivedAt: 'today' })
    ]
    for (const session of state.sessions) Reflect.deleteProperty(session, 'preview')
    const loaded = parseState(JSON.stringify(state))
    expect(loaded?.sessions.map(({ preview }) => preview)).toEqual([
      null,
      { url: 'https://example.com/settings', device: null, open: false, placement: 'panel' },
      null
    ])
    expect(loaded?.tasks.every((task) => !('previewUrl' in task))).toBe(true)
  })
  it('round trips independent session settings without overwriting them with legacy state', () => {
    const state = defaultState()
    state.tasks = [Object.assign(taskOf('task'), { previewUrl: 'https://old.example.com' })]
    state.sessions = [
      sessionOf('one', {
        taskId: 'task',
        preview: { url: 'https://example.com/a', device: 'phone', placement: 'window', open: true }
      }),
      sessionOf('two', {
        taskId: 'task',
        preview: { url: 'https://example.com/b', device: 'tablet', placement: 'panel', open: false }
      })
    ]
    expect(parseState(JSON.stringify(state))?.sessions).toEqual(state.sessions)
  })
  it.each([
    { url: 'file:///private/file' },
    { url: 'https://user:secret@example.com' },
    { url: 'https://example.com?token=private' },
    { device: 'invalid' },
    { open: 'yes' },
    { placement: 'invalid' }
  ])('rejects invalid stored preview fields: %o', (patch) => {
    const state = defaultState()
    state.sessions = [sessionOf('one')]
    const raw = {
      ...state,
      sessions: [
        {
          ...state.sessions[0],
          preview: { url: null, device: null, open: true, placement: 'panel', ...patch }
        }
      ]
    }
    expect(parseState(JSON.stringify(raw))).toBeNull()
  })
})

it('validates optional queued compact kinds while loading older queues', () => {
  const prompt = {
    id: 'p',
    sessionId: 's',
    text: 'handover',
    createdAt: '',
    status: 'queued',
    origin: 'compact'
  }
  for (const kind of [undefined, 'smart', 'fresh', 'native']) {
    const raw = { ...defaultState(), pendingPrompts: [{ ...prompt, kind }] }
    expect(parseState(JSON.stringify(raw))?.pendingPrompts[0].kind).toBe(kind)
  }
  const raw = { ...defaultState(), pendingPrompts: [{ ...prompt, kind: 'unknown' }] }
  expect(parseState(JSON.stringify(raw))).toBeNull()
})

it('keeps a failed turn with its failed prompt and refuses a malformed one', () => {
  const failedTurn = { id: 'f', action: 'resend' }
  const prompt = { id: 'p', sessionId: 's', text: 'hi', createdAt: '', status: 'failed' }
  const raw = { ...defaultState(), sessions: [sessionOf('s', {})], pendingPrompts: [prompt] }
  Reflect.set(raw.sessions[0], 'failedTurn', failedTurn)
  const parsed = parseState(JSON.stringify(raw))
  expect(parsed?.sessions[0].failedTurn).toEqual(failedTurn)
  expect(parsed?.pendingPrompts[0].status).toBe('failed')
  Reflect.set(raw.sessions[0], 'failedTurn', { id: 'f', action: 'retry' })
  expect(parseState(JSON.stringify(raw))).toBeNull()
})

it('round-trips retry exhaustion independently of operator waiting and accepts older sessions', () => {
  for (const recoveryExhausted of [undefined, false, true]) {
    const raw = {
      ...defaultState(),
      sessions: [sessionOf('s', { recoveryExhausted, continuationBlocked: false })]
    }
    const session = parseState(JSON.stringify(raw))?.sessions[0]
    expect(session).toBeDefined()
    expect(session?.recoveryExhausted).toBe(recoveryExhausted)
    expect(session?.continuationBlocked).toBe(false)
  }
  const raw = { ...defaultState(), sessions: [{ ...sessionOf('s'), recoveryExhausted: 'yes' }] }
  expect(parseState(JSON.stringify(raw))).toBeNull()
})

it('round-trips connection waiting independently of operator waiting and accepts older sessions', () => {
  for (const waitingForConnection of [undefined, false, true]) {
    const raw = {
      ...defaultState(),
      sessions: [sessionOf('s', { waitingForConnection, continuationBlocked: false })]
    }
    const session = parseState(JSON.stringify(raw))?.sessions[0]
    expect(session).toBeDefined()
    expect(session?.waitingForConnection).toBe(waitingForConnection)
    expect(session?.continuationBlocked).toBe(false)
  }
  const raw = { ...defaultState(), sessions: [{ ...sessionOf('s'), waitingForConnection: 'yes' }] }
  expect(parseState(JSON.stringify(raw))).toBeNull()
})

it('gives legacy previous sessions thirty days from first upgrade and persists that deadline', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'retention-'))
  const file = join(dir, 'state.json')
  const now = Date.parse('2026-11-14T12:00:00.000Z')
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
  try {
    const state = defaultState()
    state.sessions = [
      sessionOf('live'),
      sessionOf('archived', { archivedAt: '2020-01-01' }),
      sessionOf('replaced', { supersededBy: 'live' })
    ]
    for (const session of state.sessions) Reflect.deleteProperty(session, 'deleteAfter')
    writeFileSync(file, JSON.stringify(state))
    const first = new StateStore(file)
    const deadlines = [null, '2026-12-14T12:00:00.000Z', '2026-12-14T12:00:00.000Z']
    expect(first.get().sessions.map((session) => session.deleteAfter)).toEqual(deadlines)
    await first.flush()
    clock.mockReturnValue(now + 86400000)
    const reopened = new StateStore(file)
    expect(reopened.get().sessions.map((session) => session.deleteAfter)).toEqual(deadlines)
    await reopened.flush()
  } finally {
    clock.mockRestore()
    rmSync(dir, { recursive: true, force: true })
  }
})

it('loads legacy state without agent processes and defaults to an empty list', () => {
  const legacy = defaultState()
  Reflect.deleteProperty(legacy, 'agentProcesses')
  expect(parseState(JSON.stringify(legacy))?.agentProcesses).toEqual([])
})

it('accepts recorded outside processes and rejects a malformed or system one', () => {
  const withOutside = (outside: unknown): string => {
    const state = defaultState()
    state.agentProcesses = [{ pid: 10, token: 'abc', outside: outside as never }]
    return JSON.stringify(state)
  }
  const valid = [{ pid: 20, startedAt: 1_700_000_000_000 }]
  expect(parseState(withOutside(valid))?.agentProcesses[0].outside).toEqual(valid)
  for (const bad of [[{ pid: 1, startedAt: 5 }], [{ pid: 20 }], [{ pid: 20, startedAt: 0 }], 'x']) {
    expect(parseState(withOutside(bad))).toBeNull()
  }
})

it('keeps an account freeze across restart and rejects a malformed one', () => {
  const state = defaultState()
  state.aiAccounts.push({
    id: 'a',
    vendor: 'claude',
    label: 'A',
    configDir: '/a',
    email: null,
    createdAt: '',
    freeze: { spaceId: null, until: '2026-11-17T14:00:00.000Z' }
  })
  const restored = parseState(JSON.stringify(state))
  expect(restored?.aiAccounts[0].freeze).toEqual(state.aiAccounts[0].freeze)
  state.aiAccounts[0].freeze = { spaceId: null, until: 'soon' }
  expect(parseState(JSON.stringify(state))).toBeNull()
})

it('switches older Claude accounts on once and keeps a later off across restarts', async () => {
  const root = mkdtempSync(join(tmpdir(), 'window-settings-'))
  try {
    const file = join(root, 'state.json')
    const old = defaultState()
    for (const vendor of ['claude', 'codex', 'grok'] as const) {
      old.aiAccounts.push({
        id: vendor,
        vendor,
        label: vendor,
        configDir: `/${vendor}`,
        email: null,
        createdAt: '',
        ...(vendor === 'claude' ? { startWindow: false } : {})
      })
    }
    Reflect.deleteProperty(old.settings, 'windowStartMigrated')
    old.settings.startWindowForNewAccounts = false
    writeFileSync(file, JSON.stringify(old))

    const store = new StateStore(file)
    const loaded = store.get()
    expect(loaded.aiAccounts.map((a) => a.startWindow)).toEqual([true, undefined, undefined])
    expect(loaded.settings.startWindowForNewAccounts).toBe(true)
    expect(loaded.settings.windowStartMigrated).toBe(true)

    store.update((draft) => {
      draft.aiAccounts[0].startWindow = false
    })
    await store.flush()
    const second = new StateStore(file)
    await second.flush()
    const third = new StateStore(file).get()
    expect(third.aiAccounts.map((a) => a.startWindow)).toEqual([false, undefined, undefined])
    expect(third.settings.windowStartMigrated).toBe(true)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

it('loads sessions saved without work items, keeps saved work items and refuses malformed ones', () => {
  const state = defaultState()
  const work: SessionWork = {
    chain: 'root',
    unchecked: ['src/a.ts'],
    items: [
      {
        id: 'W1',
        title: 'Add a dark theme',
        ticket: 'ENG-20',
        state: 'checking',
        steps: [{ skill: 'review', status: 'self-check', findings: 2 }],
        fixes: 'waiting',
        counts: { found: 2, outside: 1, applied: 0, rejected: 0 },
        nudges: 1
      }
    ]
  }
  const parse = (session: object): ReturnType<typeof parseState> =>
    parseState(JSON.stringify({ ...state, sessions: [session] }))
  expect(parse(sessionOf('old'))?.sessions[0].work).toBeUndefined()
  expect(parse(sessionOf('s', { work }))?.sessions[0].work).toEqual(work)
  const flagged: SessionWork = {
    ...work,
    landed: true,
    flow: { name: 'Build flow', skills: ['review'], fresh: {} },
    items: [{ ...work.items[0], importantDeclined: 1, dismissed: true, forTicket: true }]
  }
  expect(parse(sessionOf('s', { work: flagged }))?.sessions[0].work).toEqual(flagged)
  for (const broken of [
    { ...work, landed: false },
    { ...work, flow: { name: 'Build flow' } },
    { ...work, items: [{ ...work.items[0], importantDeclined: -1 }] },
    { ...work, items: [{ ...work.items[0], dismissed: false }] },
    { ...work, items: [{ ...work.items[0], forTicket: false }] },
    { ...work, chain: 1 },
    { ...work, items: [{ ...work.items[0], state: 'lost' }] },
    { ...work, items: [{ ...work.items[0], nudges: -1 }] },
    { ...work, items: [{ ...work.items[0], steps: [{ skill: 'review', status: 'odd' }] }] },
    { ...work, items: [{ ...work.items[0], counts: { found: 1 } }] }
  ])
    expect(parse({ ...sessionOf('s'), work: broken })).toBeNull()
})

it('keeps a flow whose checks run fresh and a checker role, and refuses malformed ones', () => {
  const state = defaultState()
  const parse = (session: object): ReturnType<typeof parseState> =>
    parseState(JSON.stringify({ ...state, sessions: [session] }))
  const skillFlow = { name: 'Build flow', skills: ['review'], fresh: { document: 'plan.md' } }
  const checker = {
    chain: 'root',
    item: 'W1',
    step: 'review',
    reported: true as const,
    reminders: 1
  }
  expect(parse(sessionOf('s', { skillFlow, checker }))?.sessions[0]).toMatchObject({
    skillFlow,
    checker
  })
  for (const broken of [
    { skillFlow: { ...skillFlow, fresh: { document: 1 } } },
    { checker: { ...checker, step: 2 } },
    { checker: { ...checker, reported: false } },
    { checker: { ...checker, reminders: -1 } }
  ])
    expect(parse({ ...sessionOf('s'), ...broken })).toBeNull()
})

describe('project secrets', () => {
  const withSecrets = (secrets?: unknown): string => {
    const state = defaultState()
    const project = {
      id: 'p',
      spaceId: state.spaces[0].id,
      name: 'P',
      slug: 'p',
      repoPath: '/p',
      overrides: {},
      ...(secrets === undefined ? {} : { secrets })
    }
    return JSON.stringify({ ...state, projects: [project] })
  }

  it('gives a project saved before secrets an empty list and keeps saved names', () => {
    expect(parseState(withSecrets())?.projects[0].secrets).toEqual([])
    const secrets = [{ name: 'STRIPE_KEY', revision: 3 }]
    expect(parseState(withSecrets(secrets))?.projects[0].secrets).toEqual(secrets)
  })

  it.each([
    [[{ name: 'PATH', revision: 1 }]],
    [[{ name: 'moly_token', revision: 1 }]],
    [[{ name: 'BAD-NAME', revision: 1 }]],
    [[{ name: 'KEY', revision: 0 }]],
    [[{ name: 'KEY' }]],
    [
      [
        { name: 'Key', revision: 1 },
        { name: 'KEY', revision: 1 }
      ]
    ],
    [{}]
  ])('refuses a hand-edited state with secrets %j', (secrets) => {
    expect(parseState(withSecrets(secrets))).toBeNull()
  })
})
