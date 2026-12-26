import { solidPng } from '../fixtures/png'
import { expect, it } from 'vitest'
import { parsePayload } from '../../src/main/ipc-payload'
import { t } from '../../src/renderer/src/strings/t'
import { EMPTY_IDENTITY, type MolyMethod } from '../../src/shared/types'

const refused = (method: MolyMethod, name: string): string =>
  t('errors.ipc.invalid', { method, name })

it('passes well-formed payloads through as they came', () => {
  const settings = {
    idleReaperMinutes: 30,
    notifications: { waiting: true, finished: false, limits: true, spawned: false },
    appearance: 'dark',
    sidebarCollapsed: true,
    keepAwake: 'off',
    lidClosed: 'battery',
    mergePolicy: 'direct',
    newSessionSkillFlowId: null,
    compare: { agents: ['grok', 'claude'], needsPreset: true, skillFlowId: null, maxAccounts: 2 }
  }
  expect(parsePayload('updateSettings', [settings])).toEqual([settings])
  expect(parsePayload('updateSettings', [{ keepAwake: 'agent' }])).toEqual([{ keepAwake: 'agent' }])
  expect(parsePayload('sendPrompt', ['s1', ''])).toEqual(['s1', '', undefined])
  expect(parsePayload('retryFailedTurn', ['s1', 't1'])).toEqual(['s1', 't1'])
  expect(parsePayload('movePrompt', ['s1', 'p1', null])).toEqual(['s1', 'p1', null])
  expect(parsePayload('controlGoal', ['s1', { type: 'set', objective: 'Ship' }])).toEqual([
    's1',
    { type: 'set', objective: 'Ship' }
  ])
  expect(parsePayload('createTask', [{ projectId: 'p', title: 'Notes', agent: 'codex' }])).toEqual([
    { projectId: 'p', title: 'Notes', agent: 'codex' }
  ])
  expect(parsePayload('getState', [])).toEqual([])
  expect(parsePayload('createSpace', ['Pet'])).toEqual(['Pet', undefined])
  expect(parsePayload('renameSession', ['s', ''])).toEqual(['s', ''])
  expect(parsePayload('reorderSidebar', ['tasks', 'a', 'b', 'after'])).toEqual([
    'tasks',
    'a',
    'b',
    'after'
  ])
  expect(parsePayload('moveProject', ['p', 's'])).toEqual(['p', 's'])
  expect(parsePayload('addProject', [{ repoPath: '/repo', spaceId: 's' }])).toEqual([
    { repoPath: '/repo', spaceId: 's' }
  ])
})

it.each([
  [{ offerClipboardScreenshots: 'yes' }, 'patch.offerClipboardScreenshots'],
  [{ keepAwake: 'always' }, 'patch.keepAwake'],
  [{ lidClosed: 'always' }, 'patch.lidClosed'],
  [{ appearance: 'blue' }, 'patch.appearance'],
  [{ sidebarCollapsed: 'yes' }, 'patch.sidebarCollapsed'],
  [
    { notifications: { waiting: true, finished: true, limits: true, spawned: true, sound: true } },
    'patch.notifications.sound'
  ],
  [{ idleReaperMinutes: 0 }, 'patch.idleReaperMinutes'],
  [{ mergePolicy: 'anything' }, 'patch.mergePolicy'],
  [{ newSessionSkillFlowId: '' }, 'patch.newSessionSkillFlowId'],
  [{ compare: { agents: ['claude'] } }, 'patch.compare.agents'],
  [{ compare: { agents: ['claude', 'claude'] } }, 'patch.compare.agents'],
  [{ compare: { agents: ['claude', 'gemini'] } }, 'patch.compare.agents.1'],
  [{ compare: { needsPreset: 'yes' } }, 'patch.compare.needsPreset'],
  [{ compare: { skillFlowId: '' } }, 'patch.compare.skillFlowId'],
  [{ compare: { maxAccounts: 4 } }, 'patch.compare.maxAccounts'],
  [{ compare: { limit: 2 } }, 'patch.compare.limit'],
  [{ autoCleanup: { on: true, ageDays: 7, kinds: [] } }, 'patch.autoCleanup.ageDays'],
  [
    { autoCleanup: { on: true, ageDays: 14, kinds: ['claudeProjects'] } },
    'patch.autoCleanup.kinds.0'
  ],
  [{ autoCleanup: { on: true, ageDays: 14 } }, 'patch.autoCleanup.kinds'],
  [{ openTabs: ['s1'] }, 'patch.openTabs'],
  [{ version: 2 }, 'patch.version'],
  ['dark', 'patch']
])('refuses the settings patch %j', (patch, name) => {
  expect(() => parsePayload('updateSettings', [patch])).toThrow(refused('updateSettings', name))
})

it.each<[MolyMethod, unknown[], string]>([
  ['createSpace', [4], 'name'],
  ['moveProject', ['p', ''], 'spaceId'],
  ['reorderSidebar', ['settings', 'a', 'b', 'before'], 'kind'],
  ['reorderSidebar', ['tasks', '', 'b', 'before'], 'id'],
  ['reorderSidebar', ['tasks', 'a', 'b', 'inside'], 'position'],
  ['pickRepo', ['/repo'], 'arguments'],
  ['projectLocation', ['extra'], 'arguments'],
  ['pickProjectParent', ['relative'], 'parentPath'],
  ['checkProjectFolder', ['/code', 42], 'name'],
  ['createProject', [{ parentPath: 'relative', name: 'app', spaceId: 's' }], 'input.parentPath'],
  ['createProject', [{ parentPath: '/code', name: 'app', spaceId: '' }], 'input.spaceId'],
  [
    'createProject',
    [{ parentPath: '/code', name: 'app', spaceId: 's', commitName: '' }],
    'input.commitName'
  ],
  ['addProject', [{ repoPath: 'repo', spaceId: 's' }], 'input.repoPath'],
  ['addProject', [{ repoPath: '/repo\0hidden', spaceId: 's' }], 'input.repoPath'],
  ['addProject', [{ repoPath: '/repo' }], 'input.spaceId'],
  ['sendPrompt', ['', 'hi'], 'sessionId'],
  ['sendPrompt', ['s1', { text: 'hi' }], 'text'],
  ['sendPrompt', ['s1', 'hi', 'extra'], 'images'],
  ['retryFailedTurn', ['s1', ''], 'failedTurnId'],
  ['respondPermission', [42, 'allow'], 'requestId'],
  ['restartSession', [''], 'sessionId'],
  ['resumeNow', [''], 'sessionId'],
  ['getSessionIdentity', [{ sessionId: 's1' }], 'sessionId'],
  ['movePrompt', ['s1', 'p1', 7], 'beforeId'],
  ['createTask', [{ projectId: 'p', title: 'Notes', agent: 'gpt' }], 'input.agent'],
  ['createSession', [{ taskId: 'task' }], 'input.agent'],
  ['controlGoal', ['s1', { type: 'set' }], 'action.objective'],
  ['controlGoal', ['s1', { type: 'stop' }], 'action.type'],
  ['updateSpace', ['space', { permissionPolicy: 'never' }], 'patch.permissionPolicy'],
  ['updateSpace', ['space', { mergePolicy: 'pr' }], 'patch.mergePolicy'],
  ['updateSpace', ['space', { skillFlowId: 'flow' }], 'patch.skillFlowId'],
  ['startAccountLogin', ['gitlab', {}], 'kind'],
  ['startAccountLogin', ['claude', { label: 7 }], 'opts.label'],
  ['updateSpaceIdentity', ['s', { sshKey: '/k' }], 'identity.sshKey'],
  ['updateProjectOverrides', ['p', { claudeAccountIds: [''] }], 'overrides.claudeAccountIds'],
  ['saveMcpServer', [{ server: { name: 'a', transport: 'ws' } }], 'input.server.transport'],
  ['removeMcpServer', [''], 'serverId'],
  ['mcpSecretStatus', [''], 'serverId'],
  ['assignMcpServer', [{}, 'm', true], 'scope'],
  ['assignMcpServer', [{ spaceId: 's' }, '', true], 'serverId'],
  ['assignMcpServer', [{ spaceId: 's' }, 'm', 'yes'], 'on'],
  ['listPlugins', ['s', 'extra'], 'arguments'],
  ['setSpacePlugins', ['s', { enabled: ['a@m'] }], 'overlay.disabled'],
  ['renameSkillCopy', ['skills/review', 'review-two'], 'path'],
  ['undoSkillRename', ['/skills/review-two', { name: 'review', folder: '' }], 'previous.folder'],
  [
    'undoSkillRename',
    ['/skills/review-two', { name: 'review', folder: 'review', path: '/x' }],
    'previous.path'
  ],
  ['freeOldPluginVersions', [''], 'pluginId'],
  ['keepTidyPack', ['{"kind":"all"}', 'pack', [1]], 'skills.0'],
  ['forgetTidyPack', ['', 'pack'], 'placeKey'],
  ['planPackDeletion', [{ kind: 'loose', source: 's', skills: [] }], 'pack.kind'],
  [
    'deletePack',
    [{ kind: 'single', source: '', skills: [{ name: 'a', path: 'skills/a' }] }],
    'pack.skills.0.path'
  ],
  ['deletePack', [{ kind: 'plugin', source: 'a@m', skills: [], id: 'x' }], 'pack.id'],
  ['putBackPack', [''], 'id'],
  ['pickSshKey', ['/k'], 'arguments'],
  ['getTheme', [true], 'arguments'],
  ['getAbout', [{}], 'arguments'],
  ['getState', ['s'], 'arguments'],
  ['hideWindow', [1], 'arguments'],
  ['getPendingAttention', ['s'], 'arguments'],
  [
    'adoptTask',
    [
      {
        projectId: 'p',
        title: 'X',
        agent: 'claude',
        source: { kind: 'worktree', branch: 'x', worktreePath: 'trees/x' }
      }
    ],
    'input.source.worktreePath'
  ],
  ['getTaskBase', [''], 'projectId'],
  ['listTaskSources', [''], 'projectId'],
  ['cleanupTask', [7], 'taskId'],
  ['removeTask', [7], 'taskId'],
  ['deletionPreview', [{ kind: 'session', id: 's' }], 'target.kind'],
  ['deleteTarget', [{ kind: 'task', id: '' }, 'seen'], 'target.id'],
  ['deleteTarget', [{ kind: 'space', id: 's', extra: 1 }, 'seen'], 'target.extra'],
  ['deleteTarget', [{ kind: 'task', id: 't' }, ''], 'seenFingerprint'],
  ['openSession', [null], 'sessionId'],
  ['cancel', [''], 'sessionId'],
  ['editPrompt', ['s1', 'p1', 4], 'text'],
  ['setPromptEditing', ['s1', 'p1', 'yes'], 'editing'],
  ['deletePrompt', ['s1', ''], 'id'],
  ['steerPrompt', ['s1'], 'id'],
  ['sendQueuedMessage', ['s1'], 'id'],
  ['sendQueuedMessage', ['', 'p1'], 'sessionId'],
  ['stopBackground', ['s1', [''], []], 'sessionIds'],
  ['compact', [{}], 'sessionId'],
  ['markSeen', [''], 'sessionId'],
  ['setOption', ['s1', 'model', ''], 'value'],
  ['getOptions', [1], 'sessionId'],
  ['getCliCheck', ['claude'], 'arguments'],
  ['runSelfCheck', [true], 'arguments'],
  ['getCliUpdates', [true], 'arguments'],
  ['checkCliUpdates', [true], 'arguments'],
  ['updateCli', ['grok'], 'agent'],
  ['postponeCliUpdate', [], 'agent'],
  ['updateSettings', [], 'patch'],
  ['cancelAccountLogin', [''], 'loginId'],
  ['removeAccount', ['gitlab', 'a'], 'kind'],
  ['checkAccounts', ['claude'], 'arguments']
])('refuses %s with %j', (method, args, name) => {
  expect(() => parsePayload(method, args)).toThrow(refused(method, name))
})

it('validates settings inputs without echoing secret values', () => {
  expect(
    parsePayload('updateProjectOverrides', ['p', { commitEmail: null, claudeAccountIds: [] }])
  ).toEqual(['p', { commitEmail: null, claudeAccountIds: [] }])
  expect(() => parsePayload('saveMcpServer', [{ scope: { spaceId: 's' }, server: {} }])).toThrow(
    'Invalid input.scope for saveMcpServer'
  )
  expect(() =>
    parsePayload('saveMcpServer', [
      {
        server: { name: 'a', transport: 'http', headerSecretRef: 'tok-1' }
      }
    ])
  ).toThrow('input.server.headerSecretRef')
  expect(() =>
    parsePayload('saveMcpServer', [
      {
        server: { name: 'a', transport: 'http', url: 'https://example.com' },
        secrets: { header: 42 }
      }
    ])
  ).toThrow('input.secrets.header')
})

it('accepts adoption sources and rejects malformed or extra source fields', () => {
  for (const source of [
    { kind: 'branch', branch: 'feature' },
    { kind: 'worktree', branch: 'feature', worktreePath: '/trees/feature' }
  ]) {
    const input = { projectId: 'p', title: 'Feature', agent: 'claude', source }
    expect(parsePayload('adoptTask', [input])).toEqual([input])
  }
  expect(parsePayload('getTaskBase', ['p'])).toEqual(['p'])
  expect(parsePayload('listTaskSources', ['p'])).toEqual(['p'])
  expect(parsePayload('cleanupTask', ['t'])).toEqual(['t'])
  expect(parsePayload('removeTask', ['t'])).toEqual(['t'])
  for (const kind of ['task', 'project', 'space'] as const) {
    expect(parsePayload('deletionPreview', [{ kind, id: 'x' }])).toEqual([{ kind, id: 'x' }])
    expect(parsePayload('deleteTarget', [{ kind, id: 'x' }, 'seen'])).toEqual([
      { kind, id: 'x' },
      'seen'
    ])
  }
  for (const source of [
    { kind: 'unknown', branch: 'x' },
    { kind: 'branch', branch: '' },
    { kind: 'branch', branch: 'x', worktreePath: '/x' },
    { kind: 'worktree', branch: 'x', worktreePath: 'relative' }
  ]) {
    expect(() =>
      parsePayload('adoptTask', [{ projectId: 'p', title: 'X', agent: 'claude', source }])
    ).toThrow()
  }
})

it('accepts switching settings and rejects malformed values', () => {
  const patch = {
    switching: { thresholdPct: 2, autoSwitchSameVendor: false, autoContinueAtReset: true }
  }
  expect(parsePayload('updateSettings', [patch])).toEqual([patch])
  expect(() =>
    parsePayload('updateSettings', [
      { switching: { ...patch.switching, autoContinueAtReset: 'yes' } }
    ])
  ).toThrow()
})

it('rejects HTTP fields on a stdio server', () => {
  expect(() =>
    parsePayload('saveMcpServer', [
      {
        server: { name: 'a', transport: 'stdio', command: 'node', url: 'https://example.com' }
      }
    ])
  ).toThrow('input.server.url')
})

it('validates account-switch and vendor-transfer arguments', () => {
  expect(parsePayload('resumeNow', ['s'])).toEqual(['s'])
  expect(parsePayload('switchAccount', ['s', 'B', true])).toEqual(['s', 'B', true])
  expect(parsePayload('answerSpaceSwitchOffer', ['s', 'offer', true])).toEqual(['s', 'offer', true])
  expect(() => parsePayload('answerSpaceSwitchOffer', ['s', '', true])).toThrow()
  expect(() => parsePayload('answerSpaceSwitchOffer', ['s', 'offer', 'yes'])).toThrow()
  expect(parsePayload('transferToVendor', ['s', 'codex'])).toEqual(['s', 'codex'])
  expect(() => parsePayload('transferToVendor', ['s', 'other'])).toThrow()
  expect(() => parsePayload('switchAccount', ['s', '', true])).toThrow()
  expect(() => parsePayload('switchAccount', ['s', 'B', 'yes'])).toThrow()
})

it('validates smart compact options and handover file requests', () => {
  expect(parsePayload('compact', ['s'])).toEqual(['s', undefined])
  expect(parsePayload('compact', ['s', { mode: 'native' }])).toEqual(['s', { mode: 'native' }])
  expect(parsePayload('compact', ['s', { mode: 'fresh' }])).toEqual(['s', { mode: 'fresh' }])
  expect(() => parsePayload('compact', ['s', { fresh: 'yes' }])).toThrow()
  expect(() => parsePayload('compact', ['s', { native: 'yes' }])).toThrow()
  expect(() => parsePayload('compact', ['s', { other: true }])).toThrow()
  expect(parsePayload('readHandover', ['/handoffs/s-1.md'])).toEqual(['/handoffs/s-1.md'])
  expect(parsePayload('writeHandover', ['/handoffs/s-1.md', 'updated'])).toEqual([
    '/handoffs/s-1.md',
    'updated'
  ])
  expect(() => parsePayload('readHandover', ['relative.md'])).toThrow()
  expect(() => parsePayload('writeHandover', ['/handoffs/s-1.md', null])).toThrow()
})

it('validates limit API payloads', () => {
  expect(parsePayload('getLimits', [])).toEqual([])
  expect(parsePayload('refreshLimits', ['default:claude'])).toEqual(['default:claude'])
  expect(() => parsePayload('refreshLimits', [''])).toThrow()
  expect(() => parsePayload('refreshLimits', [null])).toThrow()
  expect(parsePayload('readLimitHistory', ['a1'])).toEqual(['a1'])
  expect(() => parsePayload('readLimitHistory', [''])).toThrow()
})

it('accepts task and session creation, but not a role id or launch settings from the renderer', () => {
  for (const [method, input] of [
    ['createTask', { projectId: 'p', title: 'Task', agent: 'claude' }],
    ['createSession', { taskId: 't', agent: 'claude' }]
  ] as const) {
    expect(parsePayload(method, [input])).toEqual([input])
    expect(() => parsePayload(method, [{ ...input, configDir: '/secret' }])).toThrow()
    expect(() => parsePayload(method, [{ ...input, roleId: 'coder' }])).toThrow()
  }
  expect(() => parsePayload('updateSpace', ['s', { roles: [] }])).toThrow()
})

it('accepts a project merge policy override and an explicit inherit reset', () => {
  expect(parsePayload('updateProjectOverrides', ['p', { mergePolicy: 'manual' }])).toEqual([
    'p',
    { mergePolicy: 'manual' }
  ])
  expect(parsePayload('updateProjectOverrides', ['p', { mergePolicy: null }])).toEqual([
    'p',
    { mergePolicy: null }
  ])
  expect(() => parsePayload('updateProjectOverrides', ['p', { mergePolicy: 'anything' }])).toThrow()
  expect(parsePayload('updateProjectOverrides', ['p', { localMerge: 'orchestrator' }])).toEqual([
    'p',
    { localMerge: 'orchestrator' }
  ])
  expect(parsePayload('updateProjectOverrides', ['p', { localMerge: null }])).toEqual([
    'p',
    { localMerge: null }
  ])
  expect(() => parsePayload('updateProjectOverrides', ['p', { localMerge: 'pr' }])).toThrow()
})

it('sendPrompt takes up to 20 valid images and refuses malformed or oversized payloads', () => {
  const png = { mimeType: 'image/png', data: solidPng(10, 10).toString('base64') }
  expect(parsePayload('sendPrompt', ['s', 'hi'])).toEqual(['s', 'hi', undefined])
  expect(parsePayload('sendPrompt', ['s', '', Array(20).fill(png)])).toEqual([
    's',
    '',
    Array(20).fill(png)
  ])
  const large = Buffer.alloc(3_932_160)
  solidPng(10, 10).copy(large)
  for (const [images, name] of [
    [Array(21).fill(png), 'images'],
    [[{ ...png, mimeType: 'image/svg+xml' }], 'images.0.mimeType'],
    [[{ ...png, data: 'data:image/png;base64,' + png.data }], 'images.0.data'],
    [[{ ...png, data: '!!!!' }], 'images.0.data'],
    [[{ ...png, extra: true }], 'images.0.extra'],
    [Array(6).fill({ ...png, data: large.toString('base64') }), 'images']
  ] as const)
    expect(() => parsePayload('sendPrompt', ['s', 'hi', images])).toThrow(
      refused('sendPrompt', name)
    )
})

it('sendFrontendBatch checks each pin: an exact note of up to 2,000 chars and valid images', () => {
  const png = { mimeType: 'image/png', data: solidPng(10, 10).toString('base64') }
  const pin = { pinId: 'p1', note: 'x'.repeat(2000), images: [png] }
  expect(parsePayload('sendFrontendBatch', ['task', { pins: [pin] }])).toEqual([
    'task',
    { pins: [pin] }
  ])
  for (const [pins, name] of [
    [[{ ...pin, note: 'x'.repeat(2001) }], 'input.pins.0.note'],
    [[{ ...pin, images: [{ ...png, data: '!!!!' }] }], 'input.pins.0.images.0.data'],
    [[pin, pin], 'input.pins']
  ] as const)
    expect(() => parsePayload('sendFrontendBatch', ['task', { pins }])).toThrow(
      refused('sendFrontendBatch', name)
    )
})

it('validates preview controls, CSS bounds and persisted width', () => {
  expect(parsePayload('navigatePreview', ['task', 'localhost:3000'])).toEqual([
    'task',
    'localhost:3000'
  ])
  expect(parsePayload('setPreviewBounds', ['task', null])).toEqual(['task', null])
  expect(
    parsePayload('setPreviewBounds', ['task', { x: -1, y: 0, width: 400, height: 300 }])
  ).toEqual(['task', { x: -1, y: 0, width: 400, height: 300 }])
  expect(() =>
    parsePayload('setPreviewBounds', ['task', { x: 0, y: 0, width: -1, height: 300 }])
  ).toThrow()
  expect(() => parsePayload('previewHistory', ['task', 'delete'])).toThrow()
  for (const previewWidth of [null, 420, 600.5]) {
    expect(parsePayload('updateSettings', [{ previewWidth }])).toEqual([{ previewWidth }])
  }
  for (const previewWidth of [0, 419, Infinity, '600']) {
    expect(() => parsePayload('updateSettings', [{ previewWidth }])).toThrow()
  }
  for (const sidebarWidth of [220, 420]) {
    expect(parsePayload('updateSettings', [{ sidebarWidth }])).toEqual([{ sidebarWidth }])
  }
  for (const sidebarWidth of [219, 421, NaN, null, '300']) {
    expect(() => parsePayload('updateSettings', [{ sidebarWidth }])).toThrow()
  }
})

it.each(['ask', 'accept-edits', 'approve-for-me', 'full'])(
  'accepts space permission policy %s',
  (permissionPolicy) => {
    expect(parsePayload('updateSpace', ['space', { permissionPolicy }])).toEqual([
      'space',
      { permissionPolicy }
    ])
  }
)

it('updateSpace accepts grokAccountId as an id or null and refuses a list', () => {
  for (const grokAccountId of ['g1', null]) {
    expect(
      parsePayload('updateSpaceIdentity', ['s', { ...EMPTY_IDENTITY, grokAccountId }])
    ).toEqual(['s', { ...EMPTY_IDENTITY, grokAccountId }])
  }
  expect(parsePayload('updateProjectOverrides', ['p', { grokAccountId: 'g1' }])).toEqual([
    'p',
    { grokAccountId: 'g1' }
  ])
  expect(parsePayload('updateProjectOverrides', ['p', {}])).toEqual(['p', {}])
  expect(() => parsePayload('updateProjectOverrides', ['p', { grokAccountId: ['g1'] }])).toThrow()
  expect(parsePayload('startAccountLogin', ['grok', {}])).toEqual(['grok', {}])
})

it('accepts sign-in page requests and bounds the fallback code without echoing it', () => {
  expect(parsePayload('openAccountLoginPage', ['l1'])).toEqual(['l1'])
  expect(parsePayload('submitAccountLoginCode', ['l1', 'ok#state'])).toEqual(['l1', 'ok#state'])
  expect(() => parsePayload('submitAccountLoginCode', ['l1', 'x'.repeat(4097)])).toThrow(
    refused('submitAccountLoginCode', 'code')
  )
  expect(() => parsePayload('submitAccountLoginCode', ['l1', 7])).toThrow(
    refused('submitAccountLoginCode', 'code')
  )
  expect(() => parsePayload('openAccountLoginPage', [''])).toThrow(
    refused('openAccountLoginPage', 'loginId')
  )
})

it('removeSession takes one session id', () => {
  expect(parsePayload('removeSession', ['session'])).toEqual(['session'])
  expect(() => parsePayload('removeSession', [])).toThrow()
  expect(() => parsePayload('removeSession', ['session', 'extra'])).toThrow()
})

it.each(['archiveSession', 'restoreSession'] as const)(
  '%s takes exactly one session id',
  (method) => {
    expect(parsePayload(method, ['session'])).toEqual(['session'])
    expect(() => parsePayload(method, [])).toThrow()
    expect(() => parsePayload(method, ['session', 'extra'])).toThrow()
  }
)

it.each(['http://127.0.0.1:8931/', 'https://example.com/a?q=1', 'file:///tmp/a'])(
  'accepts browser URL %s',
  (url) => {
    expect(parsePayload('openExternal', [url])).toEqual([url])
  }
)

it.each([
  'file://remote/tmp/a',
  'file:relative',
  'javascript:alert(1)',
  'custom:foo',
  'mailto:a@b.com',
  '/relative',
  '',
  null,
  {},
  42
])('refuses browser URL %j', (url) => {
  expect(() => parsePayload('openExternal', [url])).toThrow(refused('openExternal', 'url'))
})

it('Linear channels accept space ids and bounded non-empty keys', () => {
  expect(parsePayload('linearSetup', ['space'])).toEqual(['space'])
  expect(parsePayload('addLinearAccount', ['key-1'])).toEqual(['key-1'])
  expect(parsePayload('addLinearAccount', ['x'.repeat(1024)])).toHaveLength(1)
  for (const spaceId of [null, 42, '', {}]) {
    expect(() => parsePayload('linearSetup', [spaceId])).toThrow(refused('linearSetup', 'spaceId'))
  }
  for (const key of [null, 42, '', 'x'.repeat(1025)]) {
    expect(() => parsePayload('addLinearAccount', [key])).toThrow(
      refused('addLinearAccount', 'key')
    )
  }
})

it.each([
  {},
  { spaceId: 3, sessionId: null, taskId: null },
  { spaceId: '', sessionId: null, taskId: null },
  { spaceId: 'space', sessionId: 'session', taskId: null },
  { spaceId: 'space', sessionId: null, taskId: 'task' }
])('refuses malformed remembered selections: %j', (selection) => {
  expect(() => parsePayload('rememberSelection', [selection])).toThrow(
    refused('rememberSelection', 'selection')
  )
})

it('accepts remembered Board and session selections only through the dedicated IPC', () => {
  for (const selection of [
    { spaceId: null, sessionId: null, taskId: null },
    { spaceId: 'space', sessionId: 'session', taskId: 'task' }
  ]) {
    expect(parsePayload('rememberSelection', [selection])).toEqual([selection])
    expect(() => parsePayload('updateSettings', [{ selection }])).toThrow()
  }
  expect(() => parsePayload('rememberSelection', [null])).toThrow()
})

it('removed browser Linear channels are not exposed', () => {
  for (const method of ['signInLinear', 'cancelLinearSignIn', 'connectLinear'])
    expect(() => parsePayload(method as Parameters<typeof parsePayload>[0], ['space'])).toThrow()
})

it('validates account rename payloads before reaching the service', () => {
  expect(parsePayload('renameAccount', ['claude', 'c1', 'Work'])).toEqual(['claude', 'c1', 'Work'])
  for (const payload of [
    ['other', 'c1', 'Work'],
    ['claude', '', 'Work'],
    ['claude', 'c1', 42]
  ]) {
    expect(() => parsePayload('renameAccount', payload)).toThrow()
  }
})

it('validates the task id for clearing previous sessions', () => {
  expect(() => parsePayload('clearPreviousSessions', [null])).toThrow()
})

it.each(['createTask', 'adoptTask', 'createTaskFromTicket', 'createSession'] as const)(
  'preserves the selected account in %s and rejects malformed accounts',
  (method) => {
    const input =
      method === 'createSession'
        ? { taskId: 't', agent: 'claude', accountId: 'a' }
        : method === 'createTaskFromTicket'
          ? {
              projectId: 'p',
              agent: 'claude',
              accountId: 'a',
              ticket: {
                provider: 'github',
                id: '#1',
                title: 'Title',
                url: 'https://github.com/a/b/issues/1',
                body: '',
                state: 'open'
              }
            }
          : {
              projectId: 'p',
              title: '',
              agent: 'claude',
              accountId: 'a',
              ...(method === 'adoptTask' ? { source: { kind: 'branch', branch: 'main' } } : {})
            }
    expect(parsePayload(method, [input])).toEqual([input])
    expect(() => parsePayload(method, [{ ...input, accountId: 42 }])).toThrow()
  }
)

it('validates a freeze as a space or all spaces with a period or none', () => {
  const freeze = { spaceId: null, until: '2026-11-17T14:00:00.000Z' }
  expect(parsePayload('freezeAccount', ['a', freeze])).toEqual(['a', freeze])
  expect(parsePayload('freezeAccount', ['a', { spaceId: 's', until: null }])).toEqual([
    'a',
    { spaceId: 's', until: null }
  ])
  expect(() => parsePayload('freezeAccount', ['a', { spaceId: 's', until: 'soon' }])).toThrow()
  expect(() => parsePayload('freezeAccount', ['a', { spaceId: 's' }])).toThrow()
  expect(() => parsePayload('freezeAccount', ['a', { ...freeze, extra: 1 }])).toThrow()
  expect(parsePayload('unfreezeAccount', ['a'])).toEqual(['a'])
})

it('validates account window switches and the new-account default as booleans', () => {
  expect(parsePayload('setAccountWindowStart', ['a', true])).toEqual(['a', true])
  expect(() => parsePayload('setAccountWindowStart', ['a', 'yes'])).toThrow()
  expect(parsePayload('updateSettings', [{ startWindowForNewAccounts: true }])).toEqual([
    { startWindowForNewAccounts: true }
  ])
  expect(() => parsePayload('updateSettings', [{ startWindowForNewAccounts: 1 }])).toThrow()
})

it('skill placement IPC accepts names and target ids, rejecting renderer paths', () => {
  expect(parsePayload('placeSkill', ['s', 'base:claude', false])).toEqual([
    's',
    'base:claude',
    false
  ])
  expect(parsePayload('removeSkill', ['s', 'base:claude'])).toEqual(['s', 'base:claude', undefined])
  expect(parsePayload('removeSkill', ['s', 'base:claude', true])).toEqual([
    's',
    'base:claude',
    true
  ])
  expect(() => parsePayload('removeSkill', ['s', 'base:claude', 'true'])).toThrow()
  expect(parsePayload('refreshSkill', ['s'])).toEqual(['s'])
  expect(() => parsePayload('placeSkill', [{ name: 's', path: '/tmp/elsewhere' }])).toThrow()
  expect(() => parsePayload('placeSkill', ['s', 'base:claude', false, '/tmp/elsewhere'])).toThrow()
})

it('skill detail and editor IPC accept a name and reject renderer paths or extra arguments', () => {
  for (const method of ['readSkillDetail', 'readSkillFiles', 'openSkillInEditor'] as const) {
    expect(parsePayload(method, ['alpha'])).toEqual(['alpha'])
    expect(() => parsePayload(method, [{ path: '/outside' }])).toThrow()
    expect(() => parsePayload(method, ['alpha', '/outside'])).toThrow()
    expect(() => parsePayload(method, [])).toThrow()
  }
})

it('validates skill import sources, selections and target ids at IPC', () => {
  const input = { kind: 'folder', location: '/source' }
  expect(parsePayload('inspectSkillSource', [input])).toEqual([input])
  expect(parsePayload('addSkills', [input, ['alpha'], ['base:claude']])).toEqual([
    input,
    ['alpha'],
    ['base:claude']
  ])
  expect(parsePayload('pickSkillSource', ['zip'])).toEqual(['zip'])
  expect(() => parsePayload('pickSkillSource', ['git'])).toThrow()
  expect(() => parsePayload('inspectSkillSource', [{ ...input, kind: 'http' }])).toThrow()
  expect(() => parsePayload('inspectSkillSource', [{ ...input, extra: true }])).toThrow()
  expect(() => parsePayload('addSkills', [input, ['alpha'], [42]])).toThrow()
})

it('takes only a known hand-over choice', () => {
  expect(parsePayload('handToOrchestrator', ['s', 'session', true])).toEqual(['s', 'session', true])
  expect(parsePayload('giveLocalMergeToOrchestrator', ['s', 'branch'])).toEqual(['s', 'branch'])
  expect(() => parsePayload('handToOrchestrator', ['s', 'task', true])).toThrow(
    refused('handToOrchestrator', 'way')
  )
  expect(() => parsePayload('giveLocalMergeToOrchestrator', ['s', 'all'])).toThrow(
    refused('giveLocalMergeToOrchestrator', 'way')
  )
})

it('validates edited-copy IPC names and target ids', () => {
  for (const method of ['readSkillEdits', 'saveSkillEdits'] as const) {
    expect(parsePayload(method, ['s', 'base:claude'])).toEqual(['s', 'base:claude'])
    expect(() => parsePayload(method, ['s', { path: '/outside' }])).toThrow()
    expect(() => parsePayload(method, ['s'])).toThrow()
    expect(() => parsePayload(method, ['s', 'base:claude', true])).toThrow()
  }
})
it('validates skill update methods and rejects unrecognized automatic modes', () => {
  expect(parsePayload('readSkillUpdates', [])).toEqual([])
  expect(parsePayload('checkSkillUpdates', [])).toEqual([])
  expect(parsePayload('updateSkill', ['alpha'])).toEqual(['alpha'])
  for (const mode of ['off', 'notify', 'auto'])
    expect(parsePayload('setSkillUpdateMode', [mode])).toEqual([mode])
  expect(() => parsePayload('setSkillUpdateMode', ['always'])).toThrow()
  expect(() => parsePayload('checkSkillUpdates', ['/renderer/source'])).toThrow()
})

it.each(['adoptSkill', 'replaceForeignSkill'] as const)(
  'validates %s target and discovery key payloads',
  (method) => {
    expect(parsePayload(method, ['base:claude', 'group/alpha'])).toEqual([
      'base:claude',
      'group/alpha'
    ])
    expect(() => parsePayload(method, ['base:claude', { path: '/tmp/skill' }])).toThrow()
    expect(() => parsePayload(method, [null, 'alpha'])).toThrow()
    expect(() => parsePayload(method, ['base:claude', 'alpha', true])).toThrow()
  }
)

it('validates preset selections and batch targets at the IPC boundary', () => {
  const preset = { id: 'review', name: 'Review', skills: ['alpha'] }
  expect(parsePayload('saveSkillPreset', [preset])).toEqual([preset])
  expect(parsePayload('applySkillPreset', ['review', ['base:claude'], true])).toEqual([
    'review',
    ['base:claude'],
    true
  ])
  expect(() => parsePayload('saveSkillPreset', [{ ...preset, skills: [3] }])).toThrow()
  expect(() => parsePayload('applySkillPreset', ['review', 'base:claude', true])).toThrow()
  expect(() => parsePayload('applySkillPreset', ['review', ['base:claude'], 'yes'])).toThrow()
  expect(parsePayload('placeSkills', [['alpha'], ['base:claude']])).toEqual([
    ['alpha'],
    ['base:claude']
  ])
  expect(() => parsePayload('placeSkills', [['alpha'], 'base:claude'])).toThrow()
  const place = [{ kind: 'space', spaceId: 's' }, ['alpha'], 'one@market', true]
  expect(parsePayload('setPlaceSkills', place)).toEqual(place)
  expect(parsePayload('setPlaceSkills', [{ kind: 'base' }, [], null, false])).toEqual([
    { kind: 'base' },
    [],
    null,
    false
  ])
  expect(() =>
    parsePayload('setPlaceSkills', [{ kind: 'account', accountId: 'a' }, [], null, true])
  ).toThrow('scope.kind')
  expect(() =>
    parsePayload('setPlaceSkills', [{ kind: 'base', path: '/tmp' }, [], null, true])
  ).toThrow()
  expect(() => parsePayload('reorderSkillPresets', [[1]])).toThrow()
})

it('validates tag management and library selection methods without accepting renderer paths', () => {
  expect(parsePayload('tagSkills', [['alpha'], 'quality'])).toEqual([['alpha'], 'quality'])
  expect(parsePayload('renameSkillTag', ['quality', null])).toEqual(['quality', null])
  expect(parsePayload('renameSkillTag', ['quality', 'testing'])).toEqual(['quality', 'testing'])
  expect(parsePayload('exportSkillZip', [['alpha']])).toEqual([['alpha']])
  expect(parsePayload('removeLibrarySkills', [['alpha']])).toEqual([['alpha']])
  expect(() => parsePayload('tagSkills', [['alpha', 1], 'tag'])).toThrow()
  expect(() => parsePayload('renameSkillTag', ['tag', {}])).toThrow()
  expect(() => parsePayload('exportSkillZip', [['alpha'], '/tmp/export.zip'])).toThrow()
  expect(() => parsePayload('removeLibrarySkills', ['/tmp/alpha'])).toThrow()
})

it('allows reading all activity or one skill and refuses actor or path objects', () => {
  expect(parsePayload('readSkillActivity', [])).toEqual([undefined])
  expect(parsePayload('readSkillActivity', ['alpha'])).toEqual(['alpha'])
  expect(() => parsePayload('readSkillActivity', [{ path: '/outside' }])).toThrow()
  expect(() => parsePayload('readSkillActivity', ['alpha', 'auto-update'])).toThrow()
})

it('validates the preview capture session', () => {
  expect(parsePayload('capturePreview', ['session'])).toEqual(['session'])
  expect(() => parsePayload('capturePreview', [''])).toThrow()
})

it('takes only known kinds and named targets to free', () => {
  const requests = [{ kind: 'chats', ids: ['/a/one.jsonl'] }]
  expect(parsePayload('freeStorage', [requests])).toEqual([requests])
  expect(() => parsePayload('freeStorage', [[{ kind: 'claudeProjects', ids: ['/x'] }]])).toThrow(
    refused('freeStorage', 'requests.0.kind')
  )
  expect(() => parsePayload('freeStorage', [[{ kind: 'chats', ids: [''] }]])).toThrow(
    refused('freeStorage', 'requests.0.ids')
  )
})

it("changeOrchestratorSettings takes the gear's settings and refuses anything else", () => {
  const change = {
    autopilot: 'ask-me',
    mergeOnItsOwn: true,
    tasksAtOnce: 4,
    decideQuestionsAfterMinutes: null,
    quietHours: { from: '23:00', to: '07:30' },
    alwaysAskBefore: ['payments', 'secrets'],
    planChecks: 'Plan review',
    taskChecks: null,
    recheckAfterFixes: 'full',
    runAllTests: 'stops',
    testsPerTask: 'all',
    taskTestCommand: 'pytest {files}',
    fullRunCommand: 'go test ./...',
    setupCommand: 'pnpm install',
    showCost: true,
    watchStalls: false,
    selfUpdate: true
  }
  expect(parsePayload('changeOrchestratorSettings', ['p', change])).toEqual(['p', change])
  expect(parsePayload('changeOrchestratorSettings', ['p', { tasksAtOnce: null }])).toEqual([
    'p',
    { tasksAtOnce: null }
  ])
  expect(parsePayload('changeOrchestratorSettings', ['p', { tasksAtOnce: 2 }])).toEqual([
    'p',
    { tasksAtOnce: 2 }
  ])
  expect(parsePayload('changeOrchestratorSettings', ['p', { quietHours: null }])).toEqual([
    'p',
    { quietHours: null }
  ])
  for (const [settings, name] of [
    [{ mergeOnItsOwn: 'on' }, 'settings.mergeOnItsOwn'],
    [{ tasksAtOnce: 0 }, 'settings.tasksAtOnce'],
    [{ decideQuestionsAfterMinutes: 1.5 }, 'settings.decideQuestionsAfterMinutes'],
    [{ quietHours: { from: '24:00', to: '08:00' } }, 'settings.quietHours.from'],
    [{ quietHours: { from: '22:00' } }, 'settings.quietHours.to'],
    [{ alwaysAskBefore: ['payments', 'payments'] }, 'settings.alwaysAskBefore'],
    [{ alwaysAskBefore: ['laundry'] }, 'settings.alwaysAskBefore.0'],
    [{ taskChecks: '' }, 'settings.taskChecks'],
    [{ recheckAfterFixes: 'some' }, 'settings.recheckAfterFixes'],
    [{ runAllTests: 'sometimes' }, 'settings.runAllTests'],
    [{ testsPerTask: 'some' }, 'settings.testsPerTask'],
    [{ taskTestCommand: '  ' }, 'settings.taskTestCommand'],
    [{ fullRunCommand: '  ' }, 'settings.fullRunCommand'],
    [{ setupCommand: '  ' }, 'settings.setupCommand'],
    [{ showCost: 'on' }, 'settings.showCost'],
    [{ watchStalls: 'off' }, 'settings.watchStalls'],
    [{ selfUpdate: 'on' }, 'settings.selfUpdate'],
    [{ linearLabel: 'Ready' }, 'settings.linearLabel']
  ] as const)
    expect(() => parsePayload('changeOrchestratorSettings', ['p', settings])).toThrow(
      refused('changeOrchestratorSettings', name)
    )
})

it('takes who builds what as levels that cover 1 to 10 and a planner, each a run', () => {
  const codex = { agent: 'codex', model: null, effort: null }
  const whoBuilds = {
    levels: [
      { ...codex, upTo: 4 },
      { agent: 'claude', model: 'opus', effort: 'high', upTo: 10 }
    ],
    planner: codex
  }
  expect(parsePayload('changeOrchestratorSettings', ['p', { whoBuilds }])).toEqual([
    'p',
    { whoBuilds }
  ])
  const edit = { goalId: 'g', taskId: 't', builder: codex }
  expect(parsePayload('editOrchestratorPlan', ['p', edit])).toEqual(['p', edit])
})

it.each([
  [
    { levels: [{ agent: 'codex', model: null, effort: null, upTo: 9 }] },
    'settings.whoBuilds.levels'
  ],
  [
    { levels: [{ agent: 'codex', model: null, effort: null, upTo: 4.5 }], planner: {} },
    'settings.whoBuilds.levels'
  ],
  [
    {
      levels: [{ agent: 'codex', model: '', effort: null, upTo: 10 }],
      planner: { agent: 'codex', model: null, effort: null }
    },
    'settings.whoBuilds.levels.0.model'
  ],
  [
    {
      levels: [{ agent: 'codex', model: null, effort: null, upTo: 10 }],
      planner: { agent: 'codex', model: null, effort: '', extra: 1 }
    },
    'settings.whoBuilds.planner.extra'
  ]
])('refuses who builds what %j at %s', (whoBuilds, name) => {
  expect(() => parsePayload('changeOrchestratorSettings', ['p', { whoBuilds }])).toThrow(
    refused('changeOrchestratorSettings', name)
  )
})

it('deleteOrchestratorForgottenAside takes a project id and task ids, keepOrchestratorAside a project id', () => {
  expect(parsePayload('deleteOrchestratorForgottenAside', ['p', ['a', 'b']])).toEqual([
    'p',
    ['a', 'b']
  ])
  expect(() => parsePayload('deleteOrchestratorForgottenAside', ['p', 'a'])).toThrow()
  expect(() => parsePayload('deleteOrchestratorForgottenAside', ['p', ['']])).toThrow()
  expect(parsePayload('keepOrchestratorAside', ['p'])).toEqual(['p'])
  expect(() => parsePayload('keepOrchestratorAside', [])).toThrow()
})

it('accepts Auto for the project task limit', () => {
  expect(parsePayload('changeOrchestratorSettings', ['p', { tasksAtOnce: 'auto' }])).toEqual([
    'p',
    { tasksAtOnce: 'auto' }
  ])
})

it('acceptOrchestratorTask takes the task to set files aside for as an optional id', () => {
  expect(parsePayload('acceptOrchestratorTask', ['p', 't'])).toEqual(['p', 't', undefined])
  expect(parsePayload('acceptOrchestratorTask', ['p', 't', 'dep'])).toEqual(['p', 't', 'dep'])
  expect(() => parsePayload('acceptOrchestratorTask', ['p', 't', ''])).toThrow(
    refused('acceptOrchestratorTask', 'setAsideFor')
  )
})

it('accepts a reviewer run independently of the builder settings', () => {
  const whoReviews = { agent: 'claude', model: 'opus', effort: 'high' }
  expect(parsePayload('changeOrchestratorSettings', ['p', { whoReviews }])).toEqual([
    'p',
    { whoReviews }
  ])
})

it.each([
  { agent: 'unknown', model: null, effort: null },
  { agent: 'claude', model: '', effort: null },
  { agent: 'claude', model: null, effort: 3 },
  { agent: 'claude', model: null },
  { agent: 'claude', model: null, effort: null, extra: true },
  null
])('refuses a malformed reviewer run %j', (whoReviews) => {
  expect(() => parsePayload('changeOrchestratorSettings', ['p', { whoReviews }])).toThrow()
})

it('validates the clipboard image identity before remembering it', () => {
  expect(parsePayload('rememberClipboardImage', ['image-key'])).toEqual(['image-key'])
  for (const key of ['', null, 42]) {
    expect(() => parsePayload('rememberClipboardImage', [key])).toThrow(
      refused('rememberClipboardImage', 'key')
    )
  }
})

it('validates conversation search space and query at the IPC boundary', () => {
  expect(parsePayload('searchConversations', ['space', 'words'])).toEqual(['space', 'words'])
  expect(() => parsePayload('searchConversations', ['', 'words'])).toThrow()
  expect(() => parsePayload('searchConversations', ['space', 'a'.repeat(2001)])).toThrow()
  expect(() => parsePayload('searchConversations', ['space', { html: 'words' }])).toThrow()
})

it('passes a well-formed schedule and refuses a malformed one by field', () => {
  const input = { taskId: 't', agent: 'codex', prompt: 'Check PRs', days: [1, 5], time: '09:00' }
  expect(parsePayload('saveSchedule', [input])).toEqual([input])
  for (const [patch, name] of [
    [{ prompt: '  ' }, 'input.prompt'],
    [{ agent: 'gpt' }, 'input.agent'],
    [{ days: [] }, 'input.days'],
    [{ days: [1, 1] }, 'input.days'],
    [{ days: [7] }, 'input.days'],
    [{ days: [1.5] }, 'input.days'],
    [{ time: '9:00' }, 'input.time'],
    [{ time: '24:00' }, 'input.time'],
    [{ paused: true }, 'input.paused']
  ] as const) {
    expect(() => parsePayload('saveSchedule', [{ ...input, ...patch }])).toThrow(
      refused('saveSchedule', name)
    )
  }
  for (const method of ['removeSchedule', 'resumeSchedule', 'runScheduleNow'] as const)
    expect(() => parsePayload(method, [''])).toThrow(refused(method, 'taskId'))
})

const COMPARED = {
  projectId: 'p',
  title: '',
  text: 'Add tags',
  skillFlowId: null,
  agents: [
    { agent: 'claude', accountId: 'a' },
    { agent: 'codex', accountId: 'b' }
  ]
}

it('passes a comparison of two or three agents through', () => {
  const three = {
    ...COMPARED,
    skillFlowId: 'review',
    agents: [...COMPARED.agents, { agent: 'grok', accountId: 'c' }]
  }
  expect(parsePayload('startComparison', [COMPARED])).toEqual([COMPARED])
  expect(parsePayload('startComparison', [three])).toEqual([three])
  expect(parsePayload('pickComparison', ['c', 'codex'])).toEqual(['c', 'codex'])
})

it.each([
  [{ ...COMPARED, agents: COMPARED.agents.slice(1) }, 'input.agents'],
  [{ ...COMPARED, agents: [...COMPARED.agents, ...COMPARED.agents] }, 'input.agents'],
  [{ ...COMPARED, agents: [COMPARED.agents[0], COMPARED.agents[0]] }, 'input.agents'],
  [
    { ...COMPARED, agents: [COMPARED.agents[0], { agent: 'gpt', accountId: 'b' }] },
    'input.agents.1.agent'
  ],
  [
    { ...COMPARED, agents: [COMPARED.agents[0], { agent: 'codex', accountId: '' }] },
    'input.agents.1.accountId'
  ],
  [{ ...COMPARED, text: ' ' }, 'input.text'],
  [{ ...COMPARED, startAt: 'main' }, 'input.startAt']
])('refuses a malformed comparison %#', (input, name) => {
  expect(() => parsePayload('startComparison', [input])).toThrow(refused('startComparison', name))
})

it('refuses a decision on no comparison or an unknown agent', () => {
  expect(() => parsePayload('pickComparison', ['c', 'gpt'])).toThrow(
    refused('pickComparison', 'agent')
  )
  for (const method of ['rejectComparison', 'finishComparison', 'removeComparison'] as const)
    expect(() => parsePayload(method, [''])).toThrow(refused(method, 'comparisonId'))
})
