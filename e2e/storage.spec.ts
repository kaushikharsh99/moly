import { existsSync } from 'node:fs'
import { mkdir, readFile, symlink, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Locator } from '@playwright/test'
import { t } from '../src/renderer/src/strings/t'
import type { AppState } from '../src/shared/types'
import {
  close,
  launch,
  launchApp,
  openSpace,
  quitCopy,
  seedStartAccount,
  TURN,
  waitForAgentStart
} from './launch'
import { trashFolder } from './host'
import { hostPlatform } from '../tests/test-home'

const MB = 1_000_000

async function keep(dir: string, name: string, megabytes: number): Promise<void> {
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, name), Buffer.alloc(megabytes * MB, 1))
}

async function seedFolders(dir: string): Promise<NodeJS.ProcessEnv> {
  const home = join(dir, 'home')
  await keep(join(dir, 'worktrees', 'task', 'node_modules'), 'pkg.bin', 5)
  await keep(join(home, 'molylab', 'accounts', 'claude', 'projects'), 'chat.jsonl', 3)
  await keep(join(dir, 'user-data', 'checkpoints'), 'point.bin', 0.5)
  await keep(join(dir, 'user-data', 'prompt-images'), 'pasted.png', 0.5)
  await keep(join(home, '.claude', 'projects', 'p'), 'terminal.jsonl', 7)
  await keep(join(home, '.codex', 'sessions'), 'run.jsonl', 2)
  return {
    MOLY_ACCOUNTS_ROOT: join(home, 'molylab', 'accounts'),
    MOLY_CLAUDE_BASE: join(home, '.claude'),
    MOLY_CODEX_BASE: join(home, '.codex')
  }
}

test('Storage lists what Moly keeps and the other agent folders, with Show and nothing to delete', async () => {
  const launched = await launch(seedFolders)
  const { page } = launched
  try {
    await page
      .getByRole('navigation', { name: t('sidebar.label') })
      .getByRole('button', { name: t('boardMenu.storage') })
      .click()

    const moly = page.getByRole('list').first()
    const size = /\d+(\.\d)? MB/
    await expect(page.getByText(t('storage.keptByMoly'))).toBeVisible()
    await expect(page.getByText(t('storage.measuring'))).toHaveCount(0)
    for (const kind of ['worktrees', 'chats', 'checkpoints'] as const) {
      await expect(
        moly.getByRole('listitem').filter({ hasText: t(`storage.kind.${kind}`) })
      ).toHaveText(size)
    }
    await expect(
      moly.getByRole('listitem').filter({ hasText: t('storage.kind.worktrees') })
    ).toContainText('5.0 MB')
    await expect(
      moly.getByRole('listitem').filter({ hasText: t('storage.kind.chats') })
    ).toContainText('3.0 MB')
    await expect(
      moly.getByRole('listitem').filter({ hasText: t('storage.kind.checkpoints') })
    ).toContainText('1.0 MB')

    const other = page.getByRole('region', { name: t('storage.otherTitle') })
    await expect(other).toContainText(t('storage.otherNote'))
    await expect(other.getByRole('listitem').filter({ hasText: '.claude/projects' })).toContainText(
      '7.0 MB'
    )
    await expect(other.getByRole('listitem').filter({ hasText: '.codex/sessions' })).toContainText(
      '2.0 MB'
    )
    const controls = await other.getByRole('button').allInnerTexts()
    expect(controls.map((text) => text.trim())).toEqual([t('storage.show'), t('storage.show')])
    await expect(page.getByRole('button', { name: /delete|remove|free|trash/i })).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

const DAY_MS = 86_400_000
const OLD_CHAT = 'aaaaaaaa-0000-4000-8000-000000000001'
const NEW_CHAT = 'aaaaaaaa-0000-4000-8000-000000000002'
const TERMINAL_CHAT = 'aaaaaaaa-0000-4000-8000-000000000003'

async function aged(path: string, days: number): Promise<void> {
  const at = new Date(Date.now() - days * DAY_MS)
  await utimes(path, at, at)
}

test('Free up moves old chats and rewind points to the Trash, deletes only the listed packages, and the next prompt there asks for an install', async () => {
  test.setTimeout(120_000)
  const launched = await launch(async (dir) => {
    await seedStartAccount(dir)
    return { MOLY_HOME: join(dir, 'moly') }
  })
  const { app, page, dir } = launched
  const home = join(dir, 'home')
  const trash = trashFolder(hostPlatform, home)
  const env = {
    MOLY_USER_DATA: join(dir, 'user-data'),
    MOLY_WORKTREE_ROOT: join(dir, 'worktrees'),
    MOLY_REAL_HOME: home,
    MOLY_HOME: join(dir, 'moly'),
    MOLY_ACCOUNTS_ROOT: join(home, 'molylab', 'accounts'),
    MOLY_CLAUDE_BASE: join(home, '.claude'),
    MOLY_CODEX_BASE: join(home, '.codex')
  }
  let restarted: ElectronApplication | undefined
  try {
    const { taskId, sessionId } = await page.evaluate(async () => {
      const picked = await window.moly.pickRepo()
      if (!picked) throw new Error('Missing fixture repository')
      const state = await window.moly.getState()
      const project = await window.moly.addProject({
        repoPath: picked.repoPath,
        spaceId: state.spaces[0].id
      })
      const { task, session } = await window.moly.createTask({
        projectId: project.id,
        title: 'Idle packages',
        agent: 'claude'
      })
      return { taskId: task.id, sessionId: session.id }
    })
    await waitForAgentStart(page, sessionId, TURN)
    await quitCopy(app, dir)

    const statePath = join(dir, 'user-data', 'state.json')
    const state: AppState = JSON.parse(await readFile(statePath, 'utf8'))
    const longAgo = new Date(Date.now() - 20 * DAY_MS).toISOString()
    const task = state.tasks.find(({ id }) => id === taskId)
    const session = state.sessions.find(({ id }) => id === sessionId)
    if (!task || !session?.acpSessionId) throw new Error('Missing fixture task')
    task.createdAt = longAgo
    session.createdAt = longAgo
    session.lastActiveAt = longAgo
    state.settings.boardSelected = true
    state.settings.openedSessions = []
    await writeFile(statePath, JSON.stringify(state))

    await keep(join(task.worktreePath, 'node_modules', 'pkg'), 'index.js', 2)
    const history = join(dir, 'moly', 'spaces', state.spaces[0].id, 'history')
    const chats = join(history, 'projects', 'notes-app')
    const oldChat = join(chats, `${OLD_CHAT}.jsonl`)
    const shownChat = join(chats, `${session.acpSessionId}.jsonl`)
    const newChat = join(chats, `${NEW_CHAT}.jsonl`)
    const notMoly = join(chats, 'notes.jsonl')
    for (const file of [oldChat, shownChat, newChat, notMoly]) {
      await keep(chats, file.slice(chats.length + 1), 1)
      if (file !== newChat) await aged(file, 40)
    }
    const deadPoints = join(env.MOLY_USER_DATA, 'checkpoints', 'deleted-task')
    const livePoints = join(env.MOLY_USER_DATA, 'checkpoints', taskId)
    await keep(deadPoints, 'point.bin', 1)
    await keep(livePoints, 'point.bin', 1)
    if (trash) await mkdir(trash, { recursive: true })
    const terminalChat = join(home, '.claude', 'projects', 'p', `${TERMINAL_CHAT}.jsonl`)
    await keep(join(home, '.claude', 'projects', 'p'), `${TERMINAL_CHAT}.jsonl`, 1)
    await aged(terminalChat, 40)
    await mkdir(join(env.MOLY_ACCOUNTS_ROOT, 'claude', 'work'), { recursive: true })
    await symlink(
      join(home, '.claude', 'projects'),
      join(env.MOLY_ACCOUNTS_ROOT, 'claude', 'work', 'projects'),
      // A junction needs no Developer Mode on Windows; other systems ignore the type.
      'junction'
    )

    restarted = await launchApp(env)
    const reopened = await restarted.firstWindow()
    await reopened
      .getByRole('navigation', { name: t('sidebar.label') })
      .getByRole('button', { name: new RegExp(`^${t('boardMenu.storage')}`) })
      .click()

    const auto = reopened.getByRole('region', { name: t('storage.auto.title') })
    await expect(auto.getByRole('switch')).toHaveAttribute('aria-checked', 'false')
    await expect(auto).toContainText(t('storage.auto.off'))

    const free = reopened.getByRole('region', { name: t('storage.freeTitle') })
    const row = (title: string): Locator => free.getByRole('listitem').filter({ hasText: title })
    const chatRow = row(t('storage.advice.chats', { days: 30 }))
    const pointsRow = row(t('storage.advice.checkpoints'))
    const packagesRow = row(t('storage.advice.packages.one'))
    await expect(chatRow).toContainText('1.0 MB', TURN)
    await expect(pointsRow).toContainText('1.0 MB', TURN)
    await expect(packagesRow).toContainText('2.0 MB', TURN)
    await expect(row(t('storage.advice.worktrees.one'))).toHaveCount(0)

    await chatRow.getByRole('button', { name: t('storage.freeUp') }).click()
    await expect(chatRow).toContainText(t('storage.confirm.chats', { size: '1.0 MB' }))
    await chatRow.getByRole('button', { name: t('storage.move') }).click()
    await expect(free).toContainText(t('storage.trashNote'))
    expect(existsSync(oldChat)).toBe(false)
    if (trash) expect(existsSync(join(trash, `${OLD_CHAT}.jsonl`))).toBe(true)
    for (const kept of [shownChat, newChat, notMoly, terminalChat])
      expect(existsSync(kept)).toBe(true)

    await pointsRow.getByRole('button', { name: t('storage.freeUp') }).click()
    await pointsRow.getByRole('button', { name: t('storage.move') }).click()
    await expect.poll(() => existsSync(deadPoints), TURN).toBe(false)
    if (trash) expect(existsSync(join(trash, 'deleted-task', 'point.bin'))).toBe(true)
    expect(existsSync(livePoints)).toBe(true)

    await packagesRow.getByRole('button', { name: t('storage.freeUp') }).click()
    await expect(packagesRow).toContainText(t('storage.confirm.packages', { size: '2.0 MB' }))
    await packagesRow.getByRole('button', { name: t('storage.delete') }).click()
    await expect.poll(() => existsSync(join(task.worktreePath, 'node_modules')), TURN).toBe(false)
    expect(existsSync(join(task.worktreePath, 'README.md'))).toBe(true)
    if (trash) expect(existsSync(join(trash, 'node_modules'))).toBe(false)
    await expect(free.getByRole('button', { name: t('storage.freeUp') })).toHaveCount(0)

    const next = await reopened.evaluate(
      async (id) => (await window.moly.createSession({ taskId: id, agent: 'claude' })).session.id,
      taskId
    )
    await waitForAgentStart(reopened, next, TURN)
    await reopened.evaluate(async (id) => {
      await window.moly.openSession(id)
      await window.moly.sendPrompt(id, 'hello')
    }, next)
    await openSpace(reopened, 'Default')
    await expect(reopened.getByRole('region', { name: t('chat.transcript') })).toContainText(
      t('prompts.installPackages'),
      TURN
    )
  } finally {
    if (restarted) await quitCopy(restarted, dir)
    await close(launched)
  }
})
