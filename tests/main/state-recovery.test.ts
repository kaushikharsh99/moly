import { randomUUID } from 'node:crypto'
import { existsSync, fsyncSync, readFileSync } from 'node:fs'
import type * as fs from 'node:fs'
import type * as fsPromises from 'node:fs/promises'
import {
  chmod,
  open,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  truncate,
  utimes,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PromptImageStash } from '../../src/main/agents/prompt-images'
import { MediaStore } from '../../src/main/higgsfield/media-store'
import { renameHeld, renameHeldSync } from '../../src/main/busy-file'
import { fileFailed } from '../../src/main/errno'
import { sweepSpacePartitions } from '../../src/main/space-partitions'
import { backupFiles } from '../../src/main/state-files'
import { deletable, recoveryNotice } from '../../src/main/state-recovery'
import { defaultState, NewerDataError, StateStore } from '../../src/main/store'
import { ChecksFiles } from '../../src/main/work/checks-files'
import { t } from '../../src/renderer/src/strings/t'
import type { SweptArea } from '../../src/shared/types'
import { expectMode } from '../fixtures/fs'
import { sessionOf } from '../fixtures/session'

// Passed through, so tests can watch the flushes and renames and fail one read.
vi.mock('node:fs', async (importActual) => {
  const actual = await importActual<typeof fs>()
  return {
    ...actual,
    fsyncSync: vi.fn(actual.fsyncSync),
    readFileSync: vi.fn(actual.readFileSync)
  }
})
vi.mock('node:fs/promises', async (importActual) => {
  const actual = await importActual<typeof fsPromises>()
  return { ...actual, open: vi.fn(actual.open) }
})
vi.mock('../../src/main/busy-file', async (importActual) => {
  const actual = await importActual<typeof import('../../src/main/busy-file')>()
  return {
    ...actual,
    renameHeld: vi.fn(actual.renameHeld),
    renameHeldSync: vi.fn(actual.renameHeldSync)
  }
})

let userData: string
const stateFile = (): string => join(userData, 'state.json')

beforeEach(async () => {
  userData = await mkdtemp(join(tmpdir(), 'moly-recovery-'))
  vi.stubEnv('MOLY_USER_DATA', userData)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  await rm(userData, { recursive: true, force: true })
})

async function put(...parts: string[]): Promise<string> {
  const path = join(userData, ...parts)
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, 'kept')
  return path
}

async function start(): Promise<StateStore> {
  const store = new StateStore(stateFile())
  const { sessions } = store.get()
  const only = (area: SweptArea) => (names: string[]) => deletable(store, area, names)
  await sweepSpacePartitions(store, 'mac')
  await new ChecksFiles(join(userData, 'checks')).sweep(sessions, only('checks'))
  await new MediaStore({
    root: join(userData, 'media'),
    fetchImpl: fetch,
    sessionExists: () => true
  }).sweep(new Set(sessions.map(({ id }) => id)), only('media'))
  new PromptImageStash(join(userData, 'prompt-images')).sweep(store.get(), only('images'))
  await store.flush()
  return store
}

const backup = (n: number): string => `${stateFile()}.backup-${n}`

// A store that has saved once, so state.json and one backup both list the session.
async function saved(): Promise<StateStore> {
  const store = new StateStore(stateFile())
  store.update((draft) => {
    draft.sessions = [sessionOf('saved')]
    draft.settings.autoCleanup.on = true
  })
  await store.flush()
  return store
}

function unlisted(name = 'later'): Promise<string[]> {
  return Promise.all([
    put('Partitions', `space-${randomUUID()}`, 'Cookies'),
    put('checks', `${name}.json`),
    put('media', name, 'clip.mp4'),
    put('prompt-images', `${randomUUID()}.png`)
  ])
}

const present = (paths: string[]): boolean[] => paths.map((path) => existsSync(path))
const ids = (store: StateStore): string[] => store.get().sessions.map(({ id }) => id)

it('restores a cut-short state file and keeps unlisted files through two starts', async () => {
  await saved()
  const files = await unlisted()
  await truncate(stateFile(), 20)
  await age(backup(1), 60)
  const { mtime } = await stat(backup(1))
  const first = await start()
  expect(ids(first)).toEqual(['saved'])
  expect(first.restoredAt).toEqual(mtime)
  expect(first.recoveredFrom).toContain(`${stateFile()}.corrupt-`)
  expect(first.get().settings.autoCleanup.on).toBe(false)
  expect(ids(await start())).toEqual(['saved'])
  expect(present(files)).toEqual([true, true, true, true])
})

it('starts fresh without a backup and keeps unlisted files through two starts', async () => {
  const files = await unlisted()
  await writeFile(stateFile(), '{ not json')
  const first = await start()
  expect(ids(first)).toEqual([])
  expect(first.restoredAt).toBeNull()
  await start()
  expect(present(files)).toEqual([true, true, true, true])
})

it('deletes what became unlisted after the recovery and keeps what was recorded', async () => {
  const recorded = await put('media', 'recorded', 'clip.mp4')
  await writeFile(stateFile(), '{ not json')
  await start()
  const later = await put('media', 'later', 'clip.mp4')
  await start()
  expect(present([recorded, later])).toEqual([true, false])
})

async function age(path: string, minutes: number): Promise<void> {
  const at = new Date(Date.now() - minutes * 60_000)
  await utimes(path, at, at)
}

function toggle(store: StateStore): Promise<void> {
  store.update((draft) => {
    draft.settings.sidebarCollapsed = !draft.settings.sidebarCollapsed
  })
  return store.flush()
}

it('records afresh after a second recovery from a backup that holds a record', async () => {
  await saved()
  const earlier = await unlisted()
  await writeFile(stateFile(), '{ not json')
  await age(backup(1), 60)
  const store = await start()
  const [newest] = backupFiles(stateFile())
  await age(newest, 60)
  await toggle(new StateStore(stateFile()))
  const [holding] = backupFiles(stateFile())
  expect(holding).not.toBe(newest)
  expect(JSON.parse(await readFile(holding, 'utf8')).recovery).toEqual(
    store.read((state) => state.recovery)
  )
  const later = await unlisted('afterwards')
  await writeFile(stateFile(), '{ not json')
  await start()
  await start()
  expect(present([...earlier, ...later])).toEqual(Array(8).fill(true))
})

it('restores the next backup when the newest is damaged', async () => {
  await saved()
  await writeFile(backup(2), '{ not json')
  await writeFile(stateFile(), '{ not json')
  expect(ids(new StateStore(stateFile()))).toEqual(['saved'])
})

it('starts fresh when every backup is damaged', async () => {
  await saved()
  await writeFile(backup(1), '{ not json')
  await writeFile(stateFile(), '{ not json')
  const store = new StateStore(stateFile())
  expect(ids(store)).toEqual([])
  expect(store.restoredAt).toBeNull()
})

it('keeps the damaged bytes as they were', async () => {
  const damaged = Buffer.from([0x7b, 0x22, 0xd0])
  await writeFile(stateFile(), damaged)
  const { recoveredFrom } = new StateStore(stateFile())
  expect(await readFile(recoveredFrom ?? '')).toEqual(damaged)
})

it('names the unreadable backup when the state file is missing', async () => {
  await saved()
  await rm(stateFile())
  await writeFile(backup(1), '{ not json')
  const store = new StateStore(stateFile())
  expect(store.recoveredFrom).toBe(backup(1))
  expect(store.restoredAt).toBeNull()
})

it('deletes media left after a recovery that found no media folder', async () => {
  await writeFile(stateFile(), '{ not json')
  await start()
  const later = await put('media', 'later', 'clip.mp4')
  await start()
  expect(existsSync(later)).toBe(false)
})

it('restores a missing state file from a backup', async () => {
  await saved()
  await rm(stateFile())
  const store = new StateStore(stateFile())
  expect(ids(store)).toEqual(['saved'])
  expect(store.restoredAt).toBeInstanceOf(Date)
  expect(existsSync(stateFile())).toBe(true)
})

it('changes nothing when the newest backup is from a newer build', async () => {
  await saved()
  await writeFile(
    backup(2),
    JSON.stringify({ ...defaultState(), writtenBy: { builtAt: '2099-01-01T00:00:00.000Z' } })
  )
  await writeFile(stateFile(), '{ not json')
  const listing = await readdir(userData)
  expect(() => new StateStore(stateFile())).toThrow(NewerDataError)
  expect(await readdir(userData)).toEqual(listing)
})

it('backs up at most every 10 minutes and keeps the newest 5', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(0)
  const store = await saved()
  const save = async (minutes: number): Promise<string[]> => {
    clock.mockReturnValue(minutes * 60_000)
    store.update((draft) => {
      draft.settings.sidebarCollapsed = !draft.settings.sidebarCollapsed
    })
    await store.flush()
    return backupFiles(stateFile())
  }
  expect(await save(9)).toEqual([backup(1)])
  expect(await save(10)).toEqual([backup(2), backup(1)])
  for (const minutes of [20, 30, 40]) await save(minutes)
  expect(await save(50)).toEqual([6, 5, 4, 3, 2].map(backup))
})

it('counts the gap from the newest backup on disk across starts', async () => {
  await saved()
  await toggle(new StateStore(stateFile()))
  expect(backupFiles(stateFile())).toEqual([backup(1)])
  await age(backup(1), 11)
  await toggle(new StateStore(stateFile()))
  expect(backupFiles(stateFile())).toEqual([backup(2), backup(1)])
})

it('adds one backup in 10 minutes when an old one cannot be deleted', async () => {
  await writeFile(stateFile(), JSON.stringify(defaultState()))
  await put('state.json.backup-1', 'inside')
  for (const number of [2, 3, 4, 5]) {
    await writeFile(backup(number), JSON.stringify(defaultState()))
    await age(backup(number), 60)
  }
  await age(backup(1), 60)
  const store = new StateStore(stateFile())
  await toggle(store)
  await toggle(store)
  expect(backupFiles(stateFile())).toEqual([6, 5, 4, 3, 2, 1].map(backup))
})

it('changes nothing when the newest backup cannot be opened', async () => {
  await saved()
  await writeFile(stateFile(), '{ not json')
  const listing = await readdir(userData)
  const actual = await vi.importActual<typeof fs>('node:fs')
  const held = Object.assign(new Error('held'), { code: 'EBUSY' })
  vi.mocked(readFileSync).mockImplementation((path, options) => {
    if (path === backup(1)) throw held
    return actual.readFileSync(path, options)
  })
  expect(() => new StateStore(stateFile())).toThrow(fileFailed(backup(1), held).message)
  vi.mocked(readFileSync).mockReset()
  expect(await readdir(userData)).toEqual(listing)
  expect(await readFile(stateFile(), 'utf8')).toBe('{ not json')
})

it('does not back up a state that would not load again', async () => {
  const store = new StateStore(stateFile())
  store.update((draft) => {
    Object.assign(draft, { sessions: 'broken' })
  })
  await store.flush()
  expect(backupFiles(stateFile())).toEqual([])
})

it('saves even when the backup fails', async () => {
  await mkdir(`${backup(1)}.tmp`)
  const store = await saved()
  await expect(store.flush()).resolves.toBeUndefined()
  expect(backupFiles(stateFile())).toEqual([])
  expect(ids(new StateStore(stateFile()))).toEqual(['saved'])
})

it('writes the state file and backup private and flushes before the rename', async () => {
  const order: string[] = []
  const actual = await vi.importActual<typeof fs>('node:fs')
  vi.mocked(fsyncSync).mockImplementation((fd) => {
    order.push('flush')
    actual.fsyncSync(fd)
  })
  vi.mocked(renameHeldSync).mockImplementation((from, to) => {
    order.push('rename')
    actual.renameSync(from, to)
  })
  const files = await vi.importActual<typeof fsPromises>('node:fs/promises')
  vi.mocked(open).mockImplementation(async (...args) => {
    const handle = await files.open(...args)
    const sync = handle.sync.bind(handle)
    handle.sync = () => {
      order.push('flush')
      return sync()
    }
    return handle
  })
  vi.mocked(renameHeld).mockImplementation((from, to) => {
    order.push('rename')
    return files.rename(from, to)
  })
  await saved()
  // The first write of a new store, then the save and its backup.
  expect(order).toEqual(['flush', 'rename', 'flush', 'rename', 'flush', 'rename'])
  await expectMode(stateFile(), 0o600)
  await expectMode(backup(1), 0o600)
})

it('flushes the copy of the damaged file before replacing it', async () => {
  await writeFile(stateFile(), '{ not json')
  const order: string[] = []
  const actual = await vi.importActual<typeof fs>('node:fs')
  vi.mocked(fsyncSync).mockImplementation((fd) => {
    order.push('flush')
    actual.fsyncSync(fd)
  })
  vi.mocked(renameHeldSync).mockImplementation((from, to) => {
    order.push('rename')
    actual.renameSync(from, to)
  })
  new StateStore(stateFile())
  // The copy, then the recovered state.
  expect(order).toEqual(['flush', 'rename', 'flush', 'rename'])
})

it('recovers from a damaged file that is read-only', async () => {
  await saved()
  await writeFile(stateFile(), '{ not json')
  await chmod(stateFile(), 0o400)
  const store = new StateStore(stateFile())
  expect(ids(store)).toEqual(['saved'])
  expect(await readFile(store.recoveredFrom ?? '', 'utf8')).toBe('{ not json')
  await expectMode(store.recoveredFrom ?? '', 0o600)
})

it('says nothing without a recovery, and names the backup or the fresh start', () => {
  expect(recoveryNotice({ recoveredFrom: null, restoredAt: null })).toBeNull()
  const at = new Date(2026, 0, 2, 3, 4)
  const time = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(at)
  expect(recoveryNotice({ recoveredFrom: null, restoredAt: at })).toEqual({
    message: t('errors.stateRestored', { time }),
    detail: t('errors.stateFilesKept')
  })
  expect(recoveryNotice({ recoveredFrom: '/x', restoredAt: null })).toEqual({
    message: t('errors.stateRecovered'),
    detail: `${t('errors.stateDamagedFile', { path: '/x' })}\n\n${t('errors.stateFilesKept')}`
  })
})
