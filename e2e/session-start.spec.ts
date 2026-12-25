import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { SessionUpdate } from '@agentclientprotocol/sdk'
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import type { AppState } from '../src/shared/types'
import { t } from '../src/renderer/src/strings/t'
import {
  close,
  launch,
  launchApp,
  quitCopy,
  seedStartAccount,
  TURN,
  waitForAgentStart,
  type Launched
} from './launch'

function history(): SessionUpdate[] {
  return Array.from({ length: 100 }, (_, turn): SessionUpdate[] => [
    {
      sessionUpdate: 'user_message_chunk',
      messageId: `message-${turn}`,
      content: { type: 'text', text: `Saved prompt ${turn} `.repeat(20) }
    },
    ...Array.from({ length: 20 }, (): SessionUpdate => ({
      sessionUpdate: 'agent_thought_chunk',
      content: { type: 'text', text: 'thinking '.repeat(5) }
    })),
    ...Array.from({ length: 10 }, (_, tool): SessionUpdate[] => [
      {
        sessionUpdate: 'tool_call',
        toolCallId: `${turn}-${tool}`,
        title: 'Bash',
        status: 'pending'
      },
      {
        sessionUpdate: 'tool_call_update',
        toolCallId: `${turn}-${tool}`,
        status: 'completed',
        rawOutput: 'output '.repeat(60)
      }
    ]).flat(),
    ...Array.from({ length: 50 }, (): SessionUpdate => ({
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: `Saved answer ${turn} `.repeat(6) }
    }))
  ]).flat()
}

// A closed app with one session whose agent holds the long history and that no launch reopens.
async function seedLongHistory(launched: Launched): Promise<string> {
  const { app, page, dir } = launched
  const sessionId = await page.evaluate(async () => {
    const picked = await window.moly.pickRepo()
    if (!picked) throw new Error('Missing fixture repository')
    const state = await window.moly.getState()
    const project = await window.moly.addProject({
      repoPath: picked.repoPath,
      spaceId: state.spaces[0].id
    })
    const { session } = await window.moly.createTask({
      projectId: project.id,
      title: 'Long history',
      agent: 'claude'
    })
    return session.id
  })
  await waitForAgentStart(page, sessionId, TURN)
  await quitCopy(app, dir)
  const state = await readState(dir)
  const session = state.sessions.find(({ id }) => id === sessionId)
  if (!session?.acpSessionId) throw new Error('Missing saved agent session')
  const account = state.aiAccounts.find(({ id }) => id === session.accountId)
  if (!account) throw new Error('Missing fixture account')
  session.promptOrigins = Array.from({ length: 1000 }, (_, i) => ({
    hash: String(i).padStart(64, '0'),
    origin: 'user',
    display: { texts: [[0, 40]], context: [[40, 400]] }
  }))
  const updates = history()
  expect(updates).toHaveLength(9100)
  await writeFile(
    join(account.configDir, 'projects', 'fake', `${session.acpSessionId}.json`),
    JSON.stringify(updates)
  )
  showBoard(state)
  await writeState(dir, state)
  return sessionId
}

const statePath = (dir: string): string => join(dir, 'user-data', 'state.json')

async function savedChats(dir: string): Promise<string> {
  const folder = join(dir, 'user-data', 'transcripts')
  const files = await readdir(folder).catch(() => [])
  const texts = await Promise.all(files.map((file) => readFile(join(folder, file), 'utf8')))
  return texts.join('\n')
}

async function readState(dir: string): Promise<AppState> {
  return JSON.parse(await readFile(statePath(dir), 'utf8'))
}

async function writeState(dir: string, state: AppState): Promise<void> {
  await writeFile(statePath(dir), JSON.stringify(state))
}

// No session is reopened on launch; the board is shown, so the test opens the session itself.
function showBoard(state: AppState): void {
  state.settings.boardSelected = true
  state.settings.openedSessions = []
}

function relaunch(dir: string, env: NodeJS.ProcessEnv = {}): Promise<ElectronApplication> {
  return launchApp({
    MOLY_USER_DATA: join(dir, 'user-data'),
    MOLY_WORKTREE_ROOT: join(dir, 'worktrees'),
    ...env
  })
}

async function openButtonInIdleList(page: Page): Promise<Locator> {
  await page
    .getByRole('navigation', { name: t('sidebar.label') })
    .getByRole('button', { name: new RegExp(`^${t('boardMenu.idle')}`) })
    .click()
  const open = page.getByRole('main').getByRole('button', { name: t('idle.open') })
  await expect(open).toBeVisible()
  return open
}

function sessionIsLive(page: Page, sessionId: string): Promise<boolean> {
  return page.evaluate(async (id) => {
    const state = await window.moly.getState()
    const options = await window.moly.getOptions(id)
    const attention = await window.moly.getPendingAttention()
    return (
      state.sessions.find((session) => session.id === id)?.status === 'idle' &&
      options.length > 0 &&
      attention.steering?.[id] === true
    )
  }, sessionId)
}

const lastAnswer = (page: Page): Locator =>
  page.getByRole('region', { name: t('chat.transcript') }).getByText(/Saved answer 99/)

test('an existing session replays a long history and is alive within five seconds', async () => {
  const launched = await launch(seedStartAccount)
  let restarted: ElectronApplication | undefined
  try {
    const sessionId = await seedLongHistory(launched)
    await rm(join(launched.dir, 'user-data', 'transcripts'), { recursive: true, force: true })
    restarted = await relaunch(launched.dir)
    const reopened = await restarted.firstWindow()
    const open = await openButtonInIdleList(reopened)
    const began = performance.now()
    await open.click({ timeout: 5000 })
    await expect
      .poll(
        async () =>
          (await sessionIsLive(reopened, sessionId)) && (await lastAnswer(reopened).isVisible()),
        { timeout: Math.max(1, 5000 - (performance.now() - began)) }
      )
      .toBe(true)
    expect(performance.now() - began).toBeLessThan(5000)
  } finally {
    if (restarted) await quitCopy(restarted, launched.dir)
    await close(launched)
  }
})

test('a session with a long saved chat shows it at once while its agent is slow to load', async () => {
  const launched = await launch(seedStartAccount)
  const { dir } = launched
  const holdLoad = join(dir, 'hold-load')
  let restarted: ElectronApplication | undefined
  try {
    const sessionId = await seedLongHistory(launched)
    restarted = await relaunch(dir)
    const loaded = await restarted.firstWindow()
    await (await openButtonInIdleList(loaded)).click()
    await expect.poll(() => sessionIsLive(loaded, sessionId), TURN).toBe(true)
    await expect(lastAnswer(loaded)).toBeVisible(TURN)
    // The chat is saved once the history load ends, not only on quit, so the held launch shows it.
    await expect.poll(() => savedChats(dir), TURN).toContain('Saved answer 99')
    await quitCopy(restarted, dir)
    restarted = undefined
    const state = await readState(dir)
    showBoard(state)
    await writeState(dir, state)

    await writeFile(holdLoad, '')
    restarted = await relaunch(dir, { FAKE_AGENT_HOLD_LOAD: holdLoad })
    const reopened = await restarted.firstWindow()
    const open = await openButtonInIdleList(reopened)
    const began = performance.now()
    const budget = (): number => Math.max(1, 5000 - (performance.now() - began))
    await open.click({ timeout: budget() })
    const reconnecting = reopened.getByRole('status').filter({ hasText: t('chat.reconnecting') })
    await expect(lastAnswer(reopened)).toBeVisible({ timeout: budget() })
    await expect(reconnecting).toBeVisible({ timeout: budget() })
    await expect(reopened.getByRole('textbox', { name: t('chat.composerLabel') })).toBeEnabled({
      timeout: budget()
    })
    expect(performance.now() - began).toBeLessThan(5000)

    await rm(holdLoad)
    await expect.poll(() => sessionIsLive(reopened, sessionId), TURN).toBe(true)
    await expect(reconnecting).toBeHidden()
    await expect(lastAnswer(reopened)).toBeVisible()
  } finally {
    if (restarted) await quitCopy(restarted, dir)
    await close(launched)
  }
})
