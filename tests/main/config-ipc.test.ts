import { placementService } from '../../src/main/skills/placement-service'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { dialog } from 'electron'
import { registerIpc, type IpcDeps } from '../../src/main/ipc'
import { StateStore } from '../../src/main/store'
import { withGitSkills } from '../../src/main/skills/sources/git'
import { gitIdentityEnv } from '../../src/main/git-env'
import { EMPTY_IDENTITY } from '../../src/shared/types'
import type { ConfigItem } from '../../src/shared/types'
import { t } from '../../src/renderer/src/strings/t'
import { makeClaudeBase } from '../fixtures/config-fixtures'
import { skillMarkdown, tempRoot } from '../fixtures/skills'

const handlers = vi.hoisted(
  () => new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
)
vi.mock('electron', () => ({
  app: {},
  BrowserWindow: {},
  dialog: { showOpenDialog: vi.fn() },
  ipcMain: {
    handle: (name: string, handler: (event: unknown, ...args: unknown[]) => unknown) =>
      handlers.set(name, handler)
  }
}))
vi.mock('../../src/main/skills/sources/git', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/main/skills/sources/git')>()),
  withGitSkills: vi.fn()
}))
const stores: StateStore[] = []
const skillAgents = {
  pending: vi.fn(() => []),
  resolve: vi.fn<(id: string, allow: boolean) => Promise<void>>(async () => {})
}
afterEach(async () => {
  for (const store of stores.splice(0)) await store.flush().catch(() => undefined)
  vi.unstubAllEnvs()
})
function setup(): {
  dir: string
  own: string
  call: (method: string, ...args: unknown[]) => Promise<unknown>
} {
  const dir = tempRoot('config-ipc')
  vi.stubEnv('MOLY_HOME', join(dir, 'moly'))
  vi.stubEnv('MOLY_CODEX_BASE', join(dir, 'codex'))
  vi.stubEnv(
    'MOLY_CLAUDE_BASE',
    makeClaudeBase(dir, {
      skills: { alpha: 'alpha body' },
      settings: { env: { TOKEN: 'fixture-secret' } }
    })
  )
  const home = join(dir, 'home')
  mkdirSync(home)
  writeFileSync(
    join(home, '.claude.json'),
    JSON.stringify({
      mcpServers: {
        fixture: {
          type: 'http',
          url: 'https://example.test/mcp',
          headers: { Authorization: 'Bearer fixture-secret' }
        }
      }
    })
  )
  vi.stubEnv('MOLY_REAL_HOME', home)
  vi.stubEnv('MOLY_USER_DATA', dir)
  const store = new StateStore(join(dir, 'state.json'))
  stores.push(store)
  const own = join(dir, 'own')
  store.update((state) => {
    state.spaces.push({
      ...state.spaces[0],
      id: 'pet',
      name: 'Pet',
      configMode: 'own',
      ownConfigDir: own
    })
  })
  const frame = {}
  registerIpc({
    skillAgents,
    skills: placementService(
      () => store.get(),
      async () => gitIdentityEnv({ PATH: '/fake' }, EMPTY_IDENTITY, { github: null }),
      () => {}
    ),
    store,
    shellEnv: async () => ({ PATH: '/fake' }),
    window: { isDestroyed: () => false, webContents: { id: 1, mainFrame: frame } }
  } as unknown as IpcDeps)
  const call = async (method: string, ...args: unknown[]): Promise<unknown> => {
    const handler = handlers.get(`moly:${method}`)
    if (!handler) throw new Error(`Missing handler: ${method}`)
    return handler({ sender: { id: 1, mainFrame: frame }, senderFrame: frame }, ...args)
  }
  return { dir, own, call }
}
it('lists masked config and exposes the read-only Skills snapshot without the retired copy IPC', async () => {
  const { call } = setup()
  expect(await call('listConfigScopes')).toContainEqual({
    scope: { kind: 'space', spaceId: 'pet' },
    label: 'Pet'
  })
  const items = (await call('readConfig', { kind: 'base' }, 'claude')) as ConfigItem[]
  expect(JSON.stringify(items)).not.toContain('fixture-secret')
  expect(items.find((item) => item.kind === 'mcp')?.detail).toContain('***')
  expect(await call('readSkills')).toMatchObject({
    skills: [],
    scopes: expect.arrayContaining([
      expect.objectContaining({ label: 'All spaces' }),
      expect.objectContaining({ label: 'Pet' })
    ])
  })
  expect(handlers.has('moly:copySkill')).toBe(false)
  expect(handlers.has('moly:skillCopyTargets')).toBe(false)
})
it('rejects invalid config scopes and vendors before reaching a reader', async () => {
  const { call } = setup()
  await expect(call('readConfig', { kind: 'base', path: '/private' }, 'claude')).rejects.toThrow(
    t('errors.ipc.invalid', { method: 'readConfig', name: 'scope.path' })
  )
  for (const vendor of ['other', 'grok']) {
    await expect(call('readConfig', { kind: 'base' }, vendor)).rejects.toThrow(
      t('errors.ipc.invalid', { method: 'readConfig', name: 'vendor' })
    )
  }
  await expect(call('readConfig', { kind: 'space' }, 'claude')).rejects.toThrow(
    t('errors.ipc.invalid', { method: 'readConfig', name: 'scope.spaceId' })
  )
})

it('picks folder/archive sources and imports selected skills through IPC into a known target', async () => {
  const { dir, call } = setup()
  const folder = join(dir, 'source')
  mkdirSync(folder)
  writeFileSync(join(folder, 'SKILL.md'), skillMarkdown('imported', 'Test import'))
  vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({ canceled: false, filePaths: [folder] })
  expect(await call('pickSkillSource', 'any')).toBe(folder)
  expect(dialog.showOpenDialog).toHaveBeenLastCalledWith(
    expect.objectContaining({
      properties: ['openFile', 'openDirectory'],
      filters: [{ name: 'Archive', extensions: ['zip', 'skill'] }]
    })
  )
  vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({ canceled: true, filePaths: [] })
  expect(await call('pickSkillSource', 'folder')).toBeNull()
  expect(dialog.showOpenDialog).toHaveBeenLastCalledWith(
    expect.objectContaining({ properties: ['openDirectory'] })
  )
  vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({ canceled: true, filePaths: [] })
  expect(await call('pickSkillSource', 'zip')).toBeNull()
  expect(dialog.showOpenDialog).toHaveBeenLastCalledWith(
    expect.objectContaining({ properties: ['openFile'] })
  )
  const input = { kind: 'folder', location: folder }
  expect(await call('inspectSkillSource', input)).toMatchObject([
    { name: 'imported', exists: false }
  ])
  await expect(call('addSkills', input, ['imported'], ['/untrusted/path'])).rejects.toThrow(folder)
  expect(await call('addSkills', input, ['imported'], ['base:codex'])).toEqual({ skipped: [] })
  expect(await call('readSkills')).toMatchObject({
    skills: [{ name: 'imported' }],
    scopes: expect.arrayContaining([
      expect.objectContaining({
        targets: expect.arrayContaining([
          expect.objectContaining({ id: 'base:codex', states: { imported: 'current' } })
        ])
      })
    ])
  })
})

it('passes the shell environment and empty git identity to git imports over IPC', async () => {
  const { call } = setup()
  vi.mocked(withGitSkills).mockResolvedValueOnce([])
  const input = { kind: 'git', location: 'https://host/org/repo' }
  expect(await call('inspectSkillSource', input)).toEqual([])
  expect(withGitSkills).toHaveBeenCalledWith(
    input.location,
    gitIdentityEnv({ PATH: '/fake' }, EMPTY_IDENTITY, { github: null }),
    expect.any(Function),
    undefined,
    undefined
  )
  expect(vi.mocked(withGitSkills).mock.lastCall?.[1]).toMatchObject({
    PATH: '/fake',
    GIT_CONFIG_KEY_0: 'credential.https://github.com.helper',
    GIT_CONFIG_VALUE_0: ''
  })
})

it('routes skill request cards and user decisions through the authenticated app IPC', async () => {
  const { call } = setup()
  expect(await call('readSkillRequests')).toEqual([])
  expect(skillAgents.pending).toHaveBeenCalled()
  await call('resolveSkillRequest', 'request', true)
  expect(skillAgents.resolve).toHaveBeenLastCalledWith('request', true)
  await expect(call('resolveSkillRequest', 'request', 'yes')).rejects.toThrow()
})
