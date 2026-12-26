import { writeFile, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises'
import { RequestError } from '@agentclientprotocol/sdk'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SessionManager } from '../../src/main/agents/session-manager'
import { PromptImageStash } from '../../src/main/agents/prompt-images'
import { LimitPause } from '../../src/main/limits/limit-pause'
import { LimitService } from '../../src/main/limits/limit-service'
import { SwitchController } from '../../src/main/limits/switch-controller'
import { HANDOFF_PROMPT } from '../../src/main/accounts/switch-account'
import { Notifier } from '../../src/main/notifier'
import { StateStore } from '../../src/main/store'
import { ControlledAgent } from '../fixtures/controlled-agent'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf, taskOf } from '../fixtures/session'
import type { UpdateEnvelope } from '../../src/main/agents/air'
import type { ChatItem, MolyEvent, TurnEnd } from '../../src/shared/types'
vi.mock('electron', () => ({ app: { getPath: () => '/unused' } }))
vi.mock('../../src/main/agents/acp-session', async () => ({
  AcpSession: (await import('../fixtures/controlled-agent')).ControlledAgent
}))
vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  execFile: vi.fn(() => {
    throw new Error('Unexpected host command')
  })
}))
let root: string
let store: StateStore
let manager: SessionManager
let events: MolyEvent[]
let pauseService: LimitPause
let limits: LimitService
let now: number
let controller: SwitchController
let needsSignIn: Set<string>
const show = vi.fn()
const read = vi.fn()
const managers: SessionManager[] = []
function makeManager(): SessionManager {
  const notifier = new Notifier({ store, show, setBadge: () => {}, isFocused: () => false })
  const result = new SessionManager({
    nodeRunner: process.execPath,
    agentLogs: { target: async () => null, remove: async () => {} },
    images: new PromptImageStash(join(root, 'prompt-images')),
    isOnline: () => true,
    memoryUsedPct: async () => 0,
    limits,
    store,
    worktreeRoot: root,
    notifier,
    handoffsDir: join(root, 'handoffs'),
    pathValue: async () => '',
    emit: (event) => {
      events.push(event)
      notifier.observe(event)
    },
    gitEnv: async () => ({}),
    launchDeps: {
      baseEnv: {},
      provision: async () => {},
      hasRemote: async () => true,
      worktreeGitDirs: async () => null,
      repoBaseRef: async () => 'refs/heads/main'
    }
  })
  controller = new SwitchController({
    store,
    sessions: result,
    limits,
    needsSignIn: (id) => needsSignIn.has(id),
    emit: (e) => events.push(e),
    now: () => now
  })
  pauseService = new LimitPause({
    store,
    sessions: result,
    limits,
    notifier,
    now: () => now,
    resumeElsewhere: (id) => controller.resumeElsewhere(id)
  })
  limits.onUpdate(() => pauseService.recheck())
  result.onTurnEnd((event) => pauseService.onTurnEnd(event))
  result.onTurnEnd((event) => controller.onTurnEnd(event))
  managers.push(result)
  return result
}
function texts(items: ChatItem[]): string[] {
  return items.flatMap((item) =>
    item.kind === 'user' || item.kind === 'agent'
      ? item.content.flatMap((block) => (block.type === 'text' ? [block.text] : []))
      : []
  )
}
function ended(
  id: string | null = 's',
  predicate: (e: TurnEnd) => boolean = () => true
): Promise<void> {
  return new Promise((resolve) => {
    const off = manager.onTurnEnd((e) => {
      if ((id === null || e.sessionId === id) && predicate(e)) {
        off()
        resolve()
      }
    })
  })
}
async function reply(text: string, id = 's'): Promise<void> {
  const done = ended(id)
  await manager.sendPrompt(id, text)
  await done
  await manager.transition(id, async () => {})
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'limit-pause-'))
  vi.stubEnv('MOLY_CLAUDE_BASE', join(root, 'base'))
  vi.stubEnv('MOLY_CODEX_BASE', join(root, 'codex-base'))
  events = []
  needsSignIn = new Set()
  ControlledAgent.reset()
  store = new StateStore(join(root, 'state.json'))
  for (const id of ['A', 'B', 'X']) await mkdir(join(root, id))
  store.update((d) => {
    d.projects.push({
      id: 'project',
      spaceId: d.spaces[0].id,
      name: 'Repo',
      slug: 'repo',
      repoPath: root,
      secrets: [],
      overrides: {}
    })
    d.tasks.push(taskOf('task', { title: 'Fix bug', worktreePath: root }))
    d.sessions.push(sessionOf('s', { taskId: 'task', accountId: 'A' }))
    d.spaces[0].identity.claudeAccountIds = ['A', 'B']
    d.spaces[0].identity.codexAccountIds = ['X']
    for (const id of ['A', 'B', 'X'])
      d.aiAccounts.push({
        id,
        label: id,
        vendor: id === 'X' ? 'codex' : 'claude',
        configDir: join(root, id),
        email: null,
        createdAt: ''
      })
  })
  now = Date.parse('2030-01-01T00:00:00Z')
  show.mockClear()
  read
    .mockReset()
    .mockResolvedValue({ ok: true, fiveHour: { usedPct: 0, resetsAt: null }, weekly: null })
  limits = new LimitService({
    store,
    emit: () => {},
    readClaude: read,
    readCodex: read,
    now: () => now
  })
  manager = makeManager()
})
afterEach(async () => {
  for (const item of managers.splice(0)) await item.shutdown()
  await limits.stop()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

async function threshold(
  auto = true,
  agent: 'claude' | 'codex' = 'claude',
  alone = false
): Promise<void> {
  store.update((d) => {
    d.settings.switching.autoSwitchSameVendor = auto
    d.sessions[0].agent = agent
    d.sessions[0].accountId = agent === 'claude' ? 'A' : 'X'
    if (alone) d.spaces[0].identity.claudeAccountIds = ['A']
  })
  read.mockImplementation(async ({ id }: { id: string }) => ({
    ok: true,
    fiveHour: {
      usedPct: id === 'A' || id === 'X' ? 99 : 0,
      resetsAt: new Date(now + 7200000).toISOString()
    },
    weekly: null
  }))
  for (const id of ['A', 'B', 'X']) await limits.refresh(id, { manual: true })
}
function notices(): string[] {
  return events.flatMap((e) => (e.type === 'chat' && e.item.kind === 'notice' ? [e.item.text] : []))
}
function offers(): MolyEvent[] {
  return events.filter((e) => e.type === 'switch-offer')
}
function handoffs(): number {
  return ControlledAgent.sent.filter(
    (p) =>
      p.text.replace(/^<moly-task-rules>[\s\S]*?<\/moly-task-rules>\n\n/, '') === HANDOFF_PROMPT
  ).length
}
it('threshold + auto sends the queued ENV to B without deadlocking', async () => {
  await threshold()
  await manager.sendPrompt('s', 'HOLD')
  await manager.sendPrompt('s', 'ENV CLAUDE_CONFIG_DIR')
  const done = ended('s', (e) => e.finalMessage.startsWith('env:'))
  ControlledAgent.instances[0].release()
  await done
  expect(texts(await manager.openSession('s'))).toContain(
    `env:CLAUDE_CONFIG_DIR=${join(root, 'B')}`
  )
  expect(notices().filter((s) => s.startsWith('Switched'))).toEqual([
    'Switched to B (A at 99% used).'
  ])
})
it('a turn-end handler registered after the controller sees the switch it starts as continuing', async () => {
  await threshold()
  const seen: boolean[] = []
  manager.onTurnEnd((e) => {
    if (e.sessionId === 's') seen.push(manager.isContinuing('s') || controller.isSwitching('s'))
  })
  await manager.sendPrompt('s', 'HOLD')
  await manager.sendPrompt('s', 'ENV CLAUDE_CONFIG_DIR')
  const done = ended('s', (e) => e.finalMessage.startsWith('env:'))
  ControlledAgent.instances[0].release()
  await done
  expect(seen[0]).toBe(true)
  expect(seen.at(-1)).toBe(false)
})
it('automatic switches move only their session and never offer or reorder accounts', async () => {
  store.update((d) => d.sessions.push(sessionOf('peer', { taskId: 'task', accountId: 'A' })))
  await threshold()
  await manager.sendPrompt('s', 'HOLD')
  await manager.sendPrompt('s', 'ENV CLAUDE_CONFIG_DIR')
  const done = ended('s', (e) => e.finalMessage.startsWith('env:'))
  ControlledAgent.instances[0].release()
  await done
  await manager.transition('s', async () => {})
  expect(store.get().sessions.find((s) => s.id === 's')?.accountId).toBe('B')
  expect(store.get().sessions.find((s) => s.id === 'peer')?.accountId).toBe('A')
  expect(store.get().spaces[0].identity.claudeAccountIds).toEqual(['A', 'B'])
  expect(events.some((e) => e.type === 'space-switch-offer' && e.offer)).toBe(false)
})
it('manual offers once, dismissal suppresses repeats, and manual switching works', async () => {
  await threshold(false)
  await reply('one')
  await reply('two')
  expect(offers()).toEqual([
    { type: 'switch-offer', sessionId: 's', toAccountId: 'B', fromAccountId: 'A', usedPct: 99 }
  ])
  controller.dismissOffer('s')
  store.update((d) => {
    d.aiAccounts.push({ ...d.aiAccounts[1], id: 'C', label: 'C', configDir: join(root, 'C') })
    d.spaces[0].identity.claudeAccountIds.push('C')
  })
  read.mockImplementation(async ({ id }: { id: string }) => ({
    ok: true,
    fiveHour: { usedPct: id === 'C' ? 0 : 99, resetsAt: null },
    weekly: null
  }))
  await limits.refresh('B', { manual: true })
  await limits.refresh('C', { manual: true })
  await reply('three')
  expect(offers()).toHaveLength(1)
  await manager.switchAccount('s', 'B')
  expect(store.get().sessions[0].accountId).toBe('B')
})
it.each([false, true])(
  'Stop at threshold never switches or asks for a summary (alone=%s)',
  async (alone) => {
    await threshold(true, 'claude', alone)
    await manager.sendPrompt('s', 'HOLD')
    const done = ended()
    await manager.cancel('s')
    await done
    expect(store.get().sessions[0].accountId).toBe('A')
    expect(handoffs()).toBe(0)
    expect(offers()).toEqual([])
  }
)
it('quit during restart produces no success or cancellation notice', async () => {
  await threshold()
  const gate = ControlledAgent.hold('session/load')
  await manager.sendPrompt('s', 'go')
  await gate.reached.promise
  manager.prepareQuit()
  gate.release.resolve()
  await manager.transition('s', async () => {})
  expect(
    notices().filter((s) => s.startsWith('Switched') || s.startsWith('Switch cancelled'))
  ).toEqual([])
})
it('a manual switch makes the automatic decision stale', async () => {
  await threshold()
  store.update((d) => {
    d.aiAccounts.push({ ...d.aiAccounts[1], id: 'C', label: 'C', configDir: join(root, 'C') })
    d.spaces[0].identity.claudeAccountIds.push('C')
  })
  await mkdir(join(root, 'C'))
  await manager.sendPrompt('s', 'HOLD')
  const manual = manager.switchAccount('s', 'C')
  ControlledAgent.instances[0].release()
  await manual
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0].accountId).toBe('C')
  expect(notices().some((s) => s.includes('Switched to B') || s.includes('Switch cancelled'))).toBe(
    false
  )
  read.mockImplementation(async ({ id }: { id: string }) => ({
    ok: true,
    fiveHour: { usedPct: id === 'B' ? 0 : 99, resetsAt: null },
    weekly: null
  }))
  await limits.refresh('C', { manual: true })
  await reply('go again')
  expect(store.get().sessions[0].accountId).toBe('B')
  expect(notices()).toContain('Switched to B (C at 99% used).')
})
it('a Grok limit hit offers no account switch', async () => {
  await mkdir(join(root, 'G'))
  store.update((d) => {
    d.settings.switching.autoSwitchSameVendor = true
    d.aiAccounts.push({
      id: 'G',
      label: 'G',
      vendor: 'grok',
      configDir: join(root, 'G'),
      email: null,
      createdAt: ''
    })
    d.spaces[0].identity.grokAccountId = 'G'
    Object.assign(d.sessions[0], { agent: 'grok', accountId: 'G' })
  })
  await writeFile(join(root, 'G', 'fake-limit'), '')
  await reply('go')
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'G', limitHit: { limitId: 'G' } })
  expect(events.some((e) => e.type === 'switch-offer')).toBe(false)
  expect(ControlledAgent.instances).toHaveLength(1)
})
it('a limit switches to B and continues once', async () => {
  await threshold()
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  const done = ended('s', (e) => e.origins.includes('continue'))
  await manager.sendPrompt('s', 'go')
  await done
  expect(store.get().sessions[0]).toMatchObject({
    accountId: 'B',
    pausedUntil: null,
    limitHit: null
  })
  expect(texts(await manager.openSession('s'))).toContain('echo: Continue where you left off.')
})
it('an Opus weekly hit with the account at 40% moves the Opus session to B and leaves a Sonnet session on A', async () => {
  await manager.openSession('s')
  store.update((d) => {
    d.settings.switching.autoSwitchSameVendor = true
    d.sessions[0].modelName = 'opus'
    d.sessions.push(
      sessionOf('sonnet', { taskId: 'task', accountId: 'A', options: { model: 'sonnet' } })
    )
  })
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await writeFile(join(root, 'A', 'fake-limit-type'), 'seven_day_overage_included')
  const done = ended('s', (e) => e.origins.includes('continue'))
  await manager.sendPrompt('s', 'go')
  await done
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'B', limitHit: null })
  expect(limits.snapshot('A')?.weekly?.usedPct).toBe(40)
  expect(store.get().sessions[1]).toMatchObject({
    accountId: 'A',
    pausedUntil: null,
    limitHit: null
  })
  expect(limits.exhaustedUntil('A', 'sonnet')).toBeNull()
})
it('both exhausted switch once, pause until the earliest reset, and continue on B', async () => {
  await threshold()
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await writeFile(join(root, 'B', 'fake-limit'), String((now + 3600000) / 1000))
  const exhausted = ended('s', (e) => e.origins.includes('continue'))
  await manager.sendPrompt('s', 'go')
  await exhausted
  expect(store.get().sessions[0]).toMatchObject({
    accountId: 'B',
    pausedUntil: new Date(now + 3600000).toISOString()
  })
  expect(ControlledAgent.instances).toHaveLength(2)
  await rm(join(root, 'B', 'fake-limit'))
  now += 3600000
  const done = ended('s', (e) => e.origins.includes('continue'))
  await pauseService.tick()
  await done
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'B', pausedUntil: null })
  expect(notices().filter((s) => s.startsWith('Switched'))).toEqual(['Switched to B (A ran out).'])
})
it('a pause on A wakes at B’s earlier reset without deadlocking the reset step', async () => {
  await threshold()
  limits.markExhausted('B', new Date(now + 3600000).toISOString())
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  expect(store.get().sessions[0].pausedUntil).toBe(new Date(now + 3600000).toISOString())
  now += 3600000
  const done = ended('s', (e) => e.origins.includes('continue'))
  await pauseService.tick()
  await done
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'B', pausedUntil: null })
  expect(notices().filter((s) => s === 'Switched to B (A ran out).')).toHaveLength(1)
})

async function waitOnA(): Promise<void> {
  await threshold()
  read.mockImplementation(async ({ id }: { id: string }) => ({
    ok: true,
    fiveHour: {
      usedPct: id === 'A' ? 100 : 99,
      resetsAt: new Date(now + (id === 'A' ? 7200000 : 3600000)).toISOString()
    },
    weekly: null
  }))
  for (const id of ['A', 'B']) await limits.refresh(id, { manual: true })
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'A' })
  expect(store.get().sessions[0].pausedUntil).not.toBeNull()
}

it('an account freed by its scheduled reset takes over a waiting session before its own reset', async () => {
  await waitOnA()
  now += 3600000
  const done = ended('s', (e) => e.origins.includes('continue'))
  await pauseService.tick()
  await done
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'B', pausedUntil: null })
  expect(notices().filter((s) => s.startsWith('Switched'))).toEqual(['Switched to B (A ran out).'])
})
it('a limit refresh showing a free account takes over a waiting session', async () => {
  await waitOnA()
  read.mockImplementation(async ({ id }: { id: string }) => ({
    ok: true,
    fiveHour: { usedPct: id === 'A' ? 100 : 0, resetsAt: new Date(now + 7200000).toISOString() },
    weekly: null
  }))
  const done = ended('s', (e) => e.origins.includes('continue'))
  await limits.refresh('B', { manual: true })
  await done
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'B', pausedUntil: null })
})
it('with automatic switching off a waiting session keeps waiting for its own account', async () => {
  await waitOnA()
  store.update((d) => {
    d.settings.switching.autoSwitchSameVendor = false
  })
  now += 3600000
  await pauseService.tick()
  await limits.refresh('B', { manual: true })
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'A' })
  expect(store.get().sessions[0].pausedUntil).not.toBeNull()
})
it.each(['claude', 'codex'] as const)(
  '%s with no alternate keeps working at a turn end: no request, no offer',
  async (agent) => {
    await threshold(true, agent, true)
    for (const text of ['one', 'two', 'three']) await reply(text)
    expect(handoffs()).toBe(0)
    expect(offers()).toEqual([])
    expect(store.get().sessions[0]).toMatchObject({ pausedUntil: null })
  }
)
it('a session that hit its limit with no account to switch to continues by itself after the reset', async () => {
  await threshold(true, 'claude', true)
  await reply('one')
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('two')
  expect(store.get().sessions[0]).toMatchObject({
    accountId: 'A',
    pausedUntil: new Date(now + 7200000).toISOString()
  })
  await rm(join(root, 'A', 'fake-limit'))
  now += 7200000
  const done = ended('s', (e) => e.origins.includes('continue'))
  await pauseService.tick()
  await done
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'A', pausedUntil: null })
  expect(texts(await manager.openSession('s'))).toContain('echo: Continue where you left off.')
  expect(handoffs()).toBe(0)
})
it('unshared history fails once then offers the target', async () => {
  await threshold()
  await symlink(join(root, 'elsewhere'), join(root, 'B', 'projects'))
  await reply('first')
  await reply('second')
  expect(store.get().sessions[0].accountId).toBe('A')
  expect(notices().filter((s) => s.startsWith('Switch cancelled'))).toHaveLength(1)
  expect(offers()).toContainEqual({
    type: 'switch-offer',
    sessionId: 's',
    toAccountId: 'B',
    fromAccountId: 'A',
    usedPct: 99
  })
})

it('retries a failed target after a minute and stops after three failures', async () => {
  await threshold()
  await symlink(join(root, 'elsewhere'), join(root, 'B', 'projects'))
  const failures = (): number => notices().filter((s) => s.startsWith('Switch cancelled')).length
  await reply('first')
  expect(failures()).toBe(1)
  await reply('too soon')
  expect(failures()).toBe(1)
  expect(store.get().sessions[0].accountId).toBe('A')
  expect(offers()).toContainEqual(expect.objectContaining({ sessionId: 's', toAccountId: 'B' }))
  now += 60_000
  await reply('second try')
  expect(failures()).toBe(2)
  now += 60_000
  await reply('third try')
  expect(failures()).toBe(3)
  now += 60_000
  await reply('capped')
  expect(failures()).toBe(3)
  expect(store.get().sessions[0].accountId).toBe('A')
  await rm(join(root, 'B', 'projects'))
  now += 60_000
  await reply('still capped')
  expect(store.get().sessions[0].accountId).toBe('A')
  expect(offers()).toContainEqual(expect.objectContaining({ sessionId: 's', toAccountId: 'B' }))
})

it('Codex with two accounts resumes automatically at the threshold', async () => {
  await mkdir(join(root, 'Y'))
  await threshold(true, 'codex')
  store.update((d) => {
    d.aiAccounts.push({ ...d.aiAccounts[2], id: 'Y', label: 'Y', configDir: join(root, 'Y') })
    d.spaces[0].identity.codexAccountIds.push('Y')
  })
  await reply('go')
  await vi.waitFor(() => expect(store.get().sessions[0].accountId).toBe('Y'))
  expect(offers()).toEqual([])
  expect(store.get().sessions).toHaveLength(1)
  expect(handoffs()).toBe(0)
})
it('a Claude session moved to Codex gets one handover request', async () => {
  await threshold(true, 'claude', true)
  await reply('go')
  const session = await manager.transferToVendor('s', 'codex')
  expect(session.agent).toBe('codex')
  expect(handoffs()).toBe(1)
})
it.each([false, true])('skips failed B for healthy C (exhausted: %s)', async (exhausted) => {
  await threshold()
  await symlink(join(root, 'elsewhere'), join(root, 'B', 'projects'))
  await reply('first')
  await mkdir(join(root, 'C'))
  store.update((d) => {
    d.aiAccounts.push({ ...d.aiAccounts[1], id: 'C', label: 'C', configDir: join(root, 'C') })
    d.spaces[0].identity.claudeAccountIds.push('C')
  })
  await limits.refresh('C')
  if (exhausted) await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('second')
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'C', pausedUntil: null })
})

it('exposes undismissed offers with their original usage for reloading', async () => {
  await threshold(false)
  await reply('go')
  expect(controller.pendingOffers()).toEqual({
    s: { fromAccountId: 'A', toAccountId: 'B', usedPct: 99 }
  })
  controller.dismissOffer('s')
  expect(controller.pendingOffers()).toEqual({})
})

it.each(['failed', 'offered'] as const)('prunes %s when its session is removed', async (kind) => {
  await threshold(kind !== 'offered', 'claude')
  if (kind === 'failed') await symlink(join(root, 'elsewhere'), join(root, 'B', 'projects'))
  await reply('go')
  if (kind === 'offered') controller.dismissOffer('s')
  await manager.removeSession('s')
  if (kind === 'failed') await rm(join(root, 'B', 'projects'))
  store.update((d) => d.sessions.push(sessionOf('s', { taskId: 'task', accountId: 'A' })))
  events = []
  await reply('again')
  if (kind === 'failed') expect(store.get().sessions[0].accountId).toBe('B')
  else expect(offers()).toHaveLength(1)
})

function background(kind: 'task' | 'helper' = 'task'): void {
  ControlledAgent.instances[0].emit('update', {
    sessionId: store.get().sessions[0].acpSessionId ?? '',
    update:
      kind === 'task'
        ? { sessionUpdate: 'async_task_spawned', asyncTaskId: 'work', name: 'Review changes' }
        : { sessionUpdate: 'subagent_spawned', subagentSessionId: 'work', name: 'Review changes' }
  })
}

it.each(['task', 'helper'] as const)(
  'a background %s limit switches accounts and restarts stopped work once',
  async (kind) => {
    store.update((d) => {
      d.settings.switching.autoSwitchSameVendor = true
    })
    await reply('go')
    background(kind)
    const done = ended('s', (e) => e.origins.includes('continue'))
    const agent = ControlledAgent.instances[0]
    const update: UpdateEnvelope['update'] =
      kind === 'task'
        ? {
            sessionUpdate: 'async_task_state_update',
            asyncTaskId: 'work',
            state: 'failed',
            summary: "You've hit your 5-hour limit · resets 4:30pm"
          }
        : {
            sessionUpdate: 'agent_message_chunk',
            content: { type: 'text', text: "You've hit your 5-hour limit · resets 4:30pm" }
          }
    agent.emit('update', {
      sessionId: kind === 'task' ? (store.get().sessions[0].acpSessionId ?? '') : 'work',
      update
    })
    agent.emit('update', {
      sessionId: kind === 'task' ? (store.get().sessions[0].acpSessionId ?? '') : 'work',
      update
    })
    if (kind === 'helper')
      agent.emit('update', {
        sessionId: store.get().sessions[0].acpSessionId ?? '',
        update: {
          sessionUpdate: 'subagent_state_update',
          subagentSessionId: 'work',
          state: 'failed'
        }
      })
    await manager.transition('s', async () => {})
    await done
    expect(store.get().sessions[0].accountId).toBe('B')
    expect(ControlledAgent.sent.filter(({ text }) => text.includes('Review changes'))).toHaveLength(
      1
    )
  }
)

it.each(['failed', 'completed'])(
  'a helper limit error streamed across chunks switches accounts on %s and restarts stopped work once',
  async (state) => {
    store.update((d) => {
      d.settings.switching.autoSwitchSameVendor = true
    })
    await reply('go')
    background('helper')
    const done = ended('s', (e) => e.origins.includes('continue'))
    const agent = ControlledAgent.instances[0]
    for (const text of ["You've hit your ", '5-hour limit · resets 4:30pm'])
      agent.emit('update', {
        sessionId: 'work',
        update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } }
      })
    expect(store.get().sessions[0].accountId).toBe('A')
    expect(ControlledAgent.sent).toHaveLength(1)
    agent.emit('update', {
      sessionId: store.get().sessions[0].acpSessionId ?? '',
      update: { sessionUpdate: 'subagent_state_update', subagentSessionId: 'work', state }
    })
    read.mockResolvedValue({
      ok: true,
      fiveHour: { usedPct: 100, resetsAt: new Date(now + 3600000).toISOString() },
      weekly: null
    })
    await limits.refresh('A')
    await manager.transition('s', async () => {})
    await done
    expect(store.get().sessions[0].accountId).toBe('B')
    expect(ControlledAgent.sent.filter(({ text }) => text.includes('Review changes'))).toHaveLength(
      1
    )
  }
)

async function failHelperAfter(chunks: { tool: boolean; text: string }[]): Promise<void> {
  store.update((d) => {
    d.settings.switching.autoSwitchSameVendor = false
  })
  await reply('go')
  background('helper')
  const agent = ControlledAgent.instances[0]
  for (const { tool, text } of chunks) {
    if (tool)
      agent.emit('update', {
        sessionId: 'work',
        update: {
          sessionUpdate: 'tool_call',
          toolCallId: 'read',
          title: 'Read files',
          status: 'completed',
          kind: 'read'
        }
      })
    agent.emit('update', {
      sessionId: 'work',
      update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } }
    })
  }
  agent.emit('update', {
    sessionId: store.get().sessions[0].acpSessionId ?? '',
    update: { sessionUpdate: 'subagent_state_update', subagentSessionId: 'work', state: 'failed' }
  })
  await manager.transition('s', async () => {})
}

it('a helper limit notice split across chunks after earlier output and a tool call is detected', async () => {
  await failHelperAfter([
    { tool: false, text: 'I will inspect the files.\n' },
    { tool: true, text: "You've hit your " },
    { tool: false, text: '5-hour limit · resets 4:30pm' }
  ])
  expect(store.get().sessions[0].limitHit).not.toBeNull()
})

it('a helper limit notice on its own line after earlier text is detected', async () => {
  await failHelperAfter([
    { tool: false, text: 'I will inspect the files.\n' },
    { tool: false, text: "You've hit your 5-hour limit · resets 4:30pm" }
  ])
  expect(store.get().sessions[0].limitHit).not.toBeNull()
})

it('a helper quoting the limit phrase mid-output is not a limit hit', async () => {
  await failHelperAfter([
    { tool: false, text: "The log says:\nYou've hit your 5-hour limit · resets 4:30pm\n" },
    { tool: false, text: 'That was an old line; continuing with the review.' }
  ])
  expect(store.get().sessions[0].limitHit).toBeNull()
})

it('an exhausted usage reading pauses background work and continues it at reset without another account', async () => {
  store.update((d) => {
    d.spaces[0].identity.claudeAccountIds = ['A']
    d.settings.switching.autoSwitchSameVendor = true
    d.settings.switching.autoContinueAtReset = true
  })
  await reply('go')
  background()
  const resetsAt = new Date(now + 3600000).toISOString()
  read.mockResolvedValue({ ok: true, fiveHour: { usedPct: 100, resetsAt }, weekly: null })
  await limits.refresh('A')
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0]).toMatchObject({
    accountId: 'A',
    pausedUntil: resetsAt,
    limitHit: { window: 'fiveHour' }
  })
  now += 3600000
  read.mockResolvedValue({ ok: true, fiveHour: { usedPct: 0, resetsAt: null }, weekly: null })
  const done = ended('s', (e) => e.origins.includes('continue'))
  await pauseService.tick()
  await done
  expect(store.get().sessions[0].pausedUntil).toBeNull()
  expect(ControlledAgent.sent.filter(({ text }) => text.includes('Review changes'))).toHaveLength(1)
})

it('an exhausted reading does not interrupt an idle session without background work', async () => {
  await reply('go')
  read.mockResolvedValue({
    ok: true,
    fiveHour: { usedPct: 100, resetsAt: new Date(now + 3600000).toISOString() },
    weekly: null
  })
  await limits.refresh('A')
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0].limitHit).toBeNull()
  expect(ControlledAgent.sent).toHaveLength(1)
})

it('a background limit interrupts an active turn and continues only once', async () => {
  store.update((d) => {
    d.settings.switching.autoSwitchSameVendor = true
  })
  await manager.sendPrompt('s', 'HOLD')
  background()
  const done = ended('s', (e) => e.origins.includes('continue'))
  ControlledAgent.instances[0].emit('update', {
    sessionId: store.get().sessions[0].acpSessionId ?? '',
    update: {
      sessionUpdate: 'async_task_state_update',
      asyncTaskId: 'work',
      state: 'failed',
      summary: "You've hit your 5-hour limit · resets 4:30pm"
    }
  })
  await done
  expect(store.get().sessions[0].accountId).toBe('B')
  expect(ControlledAgent.sent.filter(({ text }) => text.includes('Review changes'))).toHaveLength(1)
})

it('a live exhausted window switches background work to another account of the same agent', async () => {
  store.update((d) => {
    d.settings.switching.autoSwitchSameVendor = true
  })
  await reply('go')
  background('helper')
  const done = ended('s', (e) => e.origins.includes('continue'))
  limits.observeLiveEvent('A', {
    '_claude/rateLimit': {
      status: 'rejected',
      rateLimitType: 'five_hour',
      resetsAt: (now + 3600000) / 1000
    }
  })
  await done
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'B', pausedUntil: null })
  expect(ControlledAgent.sent.filter(({ text }) => text.includes('Review changes'))).toHaveLength(1)
})

it.each([
  ['opus', true],
  ['sonnet', false]
] as const)(
  "a model's weekly limit hit pauses background work of a %s session: %s",
  async (model, pauses) => {
    store.update((d) => {
      d.spaces[0].identity.claudeAccountIds = ['A']
    })
    await reply('go')
    store.update((d) => {
      d.sessions[0].modelName = model
    })
    background()
    limits.observeLiveEvent('A', {
      '_claude/rateLimit': {
        status: 'rejected',
        rateLimitType: 'seven_day_opus',
        resetsAt: (now + 3600000) / 1000
      }
    })
    await manager.transition('s', async () => {})
    expect(store.get().sessions[0].limitHit).toEqual(
      pauses ? expect.objectContaining({ family: 'opus', window: null }) : null
    )
    expect(limits.snapshot('A')?.fiveHour?.usedPct).toBe(0)
  }
)

it("a read showing the session model's weekly limit used up holds only that model", async () => {
  store.update((d) => {
    d.spaces[0].identity.claudeAccountIds = ['A']
  })
  await reply('go')
  store.update((d) => {
    d.sessions[0].modelName = 'opus'
  })
  background()
  const resetsAt = new Date(now + 3600000).toISOString()
  read.mockResolvedValue({
    ok: true,
    fiveHour: { usedPct: 10, resetsAt: null },
    weekly: null,
    weeklyModels: [{ family: 'opus', usedPct: 100, resetsAt }]
  })
  await limits.refresh('A')
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0].limitHit).toMatchObject({ family: 'opus', window: null, resetsAt })
  expect(limits.exhaustedUntil('A')).toBeNull()
  expect(limits.exhaustedUntil('A', 'sonnet')).toBeNull()
})

it('ordinary background failures and expired windows do not pause a session', async () => {
  await reply('go')
  background()
  read.mockResolvedValue({
    ok: true,
    fiveHour: { usedPct: 100, resetsAt: new Date(now - 1).toISOString() },
    weekly: null
  })
  await limits.refresh('A')
  ControlledAgent.instances[0].emit('update', {
    sessionId: store.get().sessions[0].acpSessionId ?? '',
    update: {
      sessionUpdate: 'async_task_state_update',
      asyncTaskId: 'work',
      state: 'failed',
      summary: 'HTTP 429 from MCP server docs'
    }
  })
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0].limitHit).toBeNull()
  expect(ControlledAgent.sent).toHaveLength(1)
})

it('a foreground limit with background work emits exactly one turn end', async () => {
  await reply('go')
  background()
  const turns: TurnEnd[] = []
  manager.onTurnEnd((event) => {
    turns.push(event)
  })
  vi.spyOn(ControlledAgent.prototype, 'prompt').mockRejectedValueOnce(
    new RequestError(-32603, 'Usage limit', { errorKind: 'rate_limit' })
  )
  await reply('next')
  await manager.transition('s', async () => {})
  expect(turns).toHaveLength(1)
})

it('a persisted background limit restores stopped work at reset', async () => {
  store.update((d) => {
    d.spaces[0].identity.claudeAccountIds = ['A']
    d.settings.switching.autoContinueAtReset = true
  })
  await reply('go')
  background()
  const resetsAt = new Date(now + 3600000).toISOString()
  read.mockResolvedValue({ ok: true, fiveHour: { usedPct: 100, resetsAt }, weekly: null })
  await limits.refresh('A')
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0].limitHit).toMatchObject({ stoppedWork: ['- Review changes'] })
  await manager.shutdown()
  await limits.stop()
  await store.flush()
  store = new StateStore(join(root, 'state.json'))
  limits = new LimitService({
    store,
    emit: () => {},
    readClaude: read,
    readCodex: read,
    now: () => now
  })
  manager = makeManager()
  now += 3600000
  read.mockResolvedValue({ ok: true, fiveHour: { usedPct: 0, resetsAt: null }, weekly: null })
  const done = ended('s', (e) => e.origins.includes('continue'))
  await pauseService.tick()
  await done
  expect(ControlledAgent.sent.at(-1)?.text).toContain('Review changes')
})

it('an operator prompt discards stopped work before an unrelated limit reset', async () => {
  store.update((d) => {
    d.spaces[0].identity.claudeAccountIds = ['A']
    d.settings.switching.autoContinueAtReset = true
  })
  await reply('go')
  background()
  const resetsAt = new Date(now + 3600000).toISOString()
  read.mockResolvedValue({ ok: true, fiveHour: { usedPct: 100, resetsAt }, weekly: null })
  await limits.refresh('A')
  await manager.transition('s', async () => {})
  await reply('Do something else')
  expect(store.get().sessions[0].limitHit).toBeNull()
  vi.spyOn(ControlledAgent.prototype, 'prompt').mockRejectedValueOnce(
    new RequestError(-32603, 'Usage limit', { errorKind: 'rate_limit' })
  )
  await reply('next')
  now += 3600000
  read.mockResolvedValue({ ok: true, fiveHour: { usedPct: 0, resetsAt: null }, weekly: null })
  const done = ended('s', (e) => e.origins.includes('continue'))
  await pauseService.tick()
  await done
  expect(ControlledAgent.sent.at(-1)?.text).not.toContain('Review changes')
})

it.each([false, true])(
  'does not offer or auto switch to a login needing sign-in (auto=%s)',
  async (auto) => {
    await threshold(auto)
    needsSignIn.add('B')
    await reply('go')
    expect(store.get().sessions[0].accountId).toBe('A')
    expect(offers()).toEqual([])
  }
)

it('keeps the limit pause when the only alternate needs sign-in', async () => {
  await threshold()
  needsSignIn.add('B')
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  expect(store.get().sessions[0]).toMatchObject({
    accountId: 'A',
    pausedUntil: new Date(now + 7200000).toISOString()
  })
  expect(offers()).toEqual([])
  expect(ControlledAgent.instances).toHaveLength(1)
})

it('does not offer a previously failed switch target once it needs sign-in', async () => {
  await threshold()
  await symlink(join(root, 'elsewhere'), join(root, 'B', 'projects'))
  await reply('first')
  needsSignIn.add('B')
  await reply('second')
  expect(store.get().sessions[0].accountId).toBe('A')
  expect(offers()).toEqual([])
})

it('resume elsewhere rechecks sign-in and allows the account after it signs in', async () => {
  await waitOnA()
  needsSignIn.add('B')
  now += 3600000
  expect(controller.resumeElsewhere('s')).toBe(false)
  expect(store.get().sessions[0].accountId).toBe('A')
  needsSignIn.delete('B')
  const done = ended('s', (e) => e.origins.includes('continue'))
  expect(controller.resumeElsewhere('s')).toBe(true)
  await done
  expect(store.get().sessions[0].accountId).toBe('B')
})

it('Codex skips an alternate that needs sign-in', async () => {
  await threshold(true, 'codex')
  store.update((d) => {
    d.aiAccounts.push({ ...d.aiAccounts[2], id: 'Y', label: 'Y', configDir: join(root, 'Y') })
    d.spaces[0].identity.codexAccountIds.push('Y')
  })
  needsSignIn.add('Y')
  await reply('go')
  expect(store.get().sessions[0].accountId).toBe('X')
  expect(offers()).toEqual([])
})

it('ignores an earlier reset on an alternate needing sign-in', async () => {
  await threshold()
  needsSignIn.add('B')
  limits.markExhausted('B', new Date(now + 3600000).toISOString())
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  expect(store.get().sessions[0]).toMatchObject({
    accountId: 'A',
    pausedUntil: new Date(now + 7200000).toISOString()
  })
})

it('drops an existing offer when its target needs sign-in', async () => {
  await threshold(false)
  await reply('first')
  expect(controller.pendingOffers().s).toMatchObject({ toAccountId: 'B' })
  needsSignIn.add('B')
  expect(controller.pendingOffers()).toEqual({})
  await reply('second')
  needsSignIn.delete('B')
  expect(controller.pendingOffers()).toEqual({})
})

function reasons(): string[] {
  return notices().filter((text) => text.startsWith('Not switched:'))
}

it('says once per limit hit why a session with no other account stays, even as its reset moves', async () => {
  await threshold(true, 'claude', true)
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('one')
  expect(reasons()).toEqual(['Not switched: no other Claude account in this space.'])
  store.update((d) => {
    const hit = d.sessions[0].limitHit
    if (hit) hit.resetsAt = new Date(now + 9000000).toISOString()
  })
  await reply('two')
  expect(reasons()).toHaveLength(1)
  pauseService.drop('s')
  now += 60_000
  await reply('three')
  expect(reasons()).toHaveLength(2)
})

it('says automatic switching is off when it keeps a session on its exhausted account', async () => {
  await threshold(false)
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  expect(reasons()).toEqual(['Not switched: automatic switching is off (Settings).'])
})

it('says the other accounts need signing in', async () => {
  await threshold()
  needsSignIn.add('B')
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  expect(reasons()).toEqual([
    'Not switched: a Claude account with room left needs signing in (Accounts).'
  ])
})

it('says the switch failed once when a switch started on a limit fails', async () => {
  await threshold()
  await symlink(join(root, 'elsewhere'), join(root, 'B', 'projects'))
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0].accountId).toBe('A')
  expect(reasons()).toEqual(['Not switched: switching to another Claude account failed.'])
  await reply('again')
  expect(reasons()).toHaveLength(1)
})

function compareWith(maxAccounts: 2 | 3): void {
  store.update((d) => {
    d.settings.compare.maxAccounts = maxAccounts
    d.comparisons = [
      comparisonFor([
        memberFor('claude', { accountId: 'A', taskId: 'task', sessionId: 's' }),
        memberFor('codex', { accountId: 'X', taskId: null, sessionId: null })
      ])
    ]
  })
}

it('keeps a compared agent waiting rather than take its comparison over the account limit', async () => {
  await threshold()
  compareWith(2)
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  const until = new Date(now + 7200000).toISOString()
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'A', pausedUntil: until })
  expect(reasons()).toEqual([
    'Not switched: the comparison already uses as many accounts as you allow (Settings › Compare agents).'
  ])
  expect(offers()).toEqual([])
  pauseService.recheck()
  await manager.transition('s', async () => {})
  expect(store.get().sessions[0].accountId).toBe('A')
})

it('goes on once the author raises the limit, and remembers the account it left', async () => {
  await threshold()
  compareWith(2)
  await writeFile(join(root, 'A', 'fake-limit'), String((now + 7200000) / 1000))
  await reply('go')
  store.update((d) => {
    d.settings.compare.maxAccounts = 3
  })
  const done = ended('s', (e) => e.origins.includes('continue'))
  pauseService.recheck()
  await done
  expect(store.get().sessions[0]).toMatchObject({ accountId: 'B', pausedUntil: null })
  expect(store.get().comparisons[0].leftAccounts).toEqual(['A'])
})

it('refuses an automatic switch another agent of the comparison was faster than, never the author', async () => {
  await threshold()
  compareWith(2)
  await expect(manager.switchAccount('s', 'B', { from: 'A' })).rejects.toThrow('Not switched')
  expect(store.get().sessions[0].accountId).toBe('A')
  await manager.switchAccount('s', 'B')
  expect(store.get().sessions[0].accountId).toBe('B')
})
