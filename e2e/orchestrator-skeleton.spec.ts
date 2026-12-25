import { existsSync, realpathSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import {
  TURN,
  close,
  exitCopy,
  launch,
  launchApp,
  openOrchestrator,
  openRecentlyDone,
  quitCopy,
  watchReplies
} from './launch'

// The fake planner makes the goal one task; the fake builder runs what follows SH in its worktree,
// here committing one file.
const GOAL = "SH printf 'hello\\n' > hello.txt && git add hello.txt && git commit -qm 'Add hello'"

async function seedProject(dir: string, folder: string): Promise<void> {
  const state = defaultState()
  const space = state.spaces[0]
  space.identity.commitName = 'Fixture'
  space.identity.commitEmail = 'fixture@users.noreply.github.com'
  state.projects.push({
    id: 'project',
    spaceId: space.id,
    name: 'notes-app',
    slug: 'notes-app',
    repoPath: realpathSync(folder),
    secrets: [],
    overrides: {}
  })
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
}

// The fake orchestrator agent calls its add_goal tool when told to.
async function giveGoal(page: Page, goal = GOAL): Promise<void> {
  await openOrchestrator(page)
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal })}`)
  await composer.press('Enter')
}

const taskRow = (page: Page, title = GOAL): Locator =>
  page
    .getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    .getByRole('listitem', { name: title, exact: true })
    .and(page.locator('[data-orchestrator-task]'))

// The worktrees the builders work in, without the orchestrator's home.
const builtTasks = (page: Page): Promise<{ worktreePath: string; builderSessionId?: string }[]> =>
  page.evaluate(async () =>
    (await window.moly.getState()).tasks.filter(({ orchestratorHome }) => !orchestratorHome)
  )

const worktreeOf = async (page: Page): Promise<string> => (await builtTasks(page))[0].worktreePath

test('a goal in words reaches ready, and Accept puts a commit in main and removes the worktree', async () => {
  test.setTimeout(90_000)
  const launched = await launch((dir) => seedProject(dir, join(dir, 'notes-app')))
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  try {
    await giveGoal(page)
    const row = taskRow(page)
    const accept = row.getByRole('button', { name: t('orchestrator.accept') })
    await expect(accept).toBeVisible(TURN)
    const worktree = await worktreeOf(page)
    const before = await runGit(env, repo, 'rev-parse', 'HEAD')

    await accept.click()
    await openRecentlyDone(page)
    await expect(row.getByText(t('orchestrator.mergedBy.author'), { exact: true })).toBeVisible(
      TURN
    )
    expect(await runGit(env, repo, 'rev-parse', 'HEAD~1')).toBe(before)
    expect(await runGit(env, repo, 'log', '-1', '--format=%s', 'HEAD^2')).toBe('Add hello')
    expect(existsSync(join(repo, 'hello.txt'))).toBe(true)
    await expect.poll(() => existsSync(worktree), TURN).toBe(false)
    await expect.poll(() => builtTasks(page), TURN).toEqual([])
  } finally {
    await close(launched)
  }
})

test('a folder without git gets git init, and uncommitted changes in main make Accept refuse', async () => {
  test.setTimeout(90_000)
  const launched = await launch(async (dir) => {
    await mkdir(join(dir, 'plain-app'))
    await seedProject(dir, join(dir, 'plain-app'))
  })
  const { page, dir } = launched
  const folder = realpathSync(join(dir, 'plain-app'))
  const env = fixtureGitEnv(dir)
  try {
    expect(existsSync(join(folder, '.git'))).toBe(false)
    await giveGoal(page)
    await expect(page.getByText(t('orchestrator.repoInitialized'))).toBeVisible({ timeout: 30_000 })
    expect(existsSync(join(folder, '.git'))).toBe(true)
    const row = taskRow(page)
    const accept = row.getByRole('button', { name: t('orchestrator.accept') })
    await expect(accept).toBeVisible({ timeout: 30_000 })
    const worktree = await worktreeOf(page)

    await writeFile(join(folder, 'notes.txt'), 'draft\n')
    await runGit(env, folder, 'add', 'notes.txt')
    const head = await runGit(env, folder, 'rev-parse', 'HEAD')
    await accept.click()
    await expect(row.getByRole('alert')).toHaveText(t('orchestrator.acceptRefused.mainDirty'))
    await expect(accept).toBeEnabled()
    expect(await runGit(env, folder, 'rev-parse', 'HEAD')).toBe(head)
    expect(await runGit(env, folder, 'status', '--porcelain')).toBe('A  notes.txt')
    expect(existsSync(worktree)).toBe(true)
  } finally {
    await close(launched)
  }
})

test('quitting Moly while a task builds, then starting it again, carries the task on from the same step', async () => {
  test.setTimeout(120_000)
  const launched = await launch((dir) => seedProject(dir, join(dir, 'notes-app')))
  const { app, page, dir } = launched
  const env = fixtureGitEnv(dir)
  let relaunched: ElectronApplication | undefined
  try {
    const replied = await watchReplies(page)
    await giveGoal(page, 'HOLD')
    await expect(
      taskRow(page, 'HOLD').getByText(t('orchestrator.word.building'), { exact: true })
    ).toBeVisible()
    const [{ builderSessionId, worktreePath }] = await builtTasks(page)
    if (!builderSessionId) throw new Error('The building task has no builder session')
    await replied(builderSessionId)
    await writeFile(join(worktreePath, 'hello.txt'), 'hello\n')
    await runGit(env, worktreePath, 'add', 'hello.txt')
    await runGit(env, worktreePath, 'commit', '-m', 'Add hello')
    await app.evaluate(({ app, dialog }) => {
      const state = { quits: 0 }
      Object.assign(globalThis, { quitTest: state })
      Object.assign(dialog, {
        showMessageBox: async () => ({ response: 1, checkboxChecked: false })
      })
      app.quit = () => {
        state.quits++
      }
      app.emit('before-quit', { preventDefault: () => {} })
    })
    await expect
      .poll(
        () =>
          app.evaluate(
            () => (globalThis as typeof globalThis & { quitTest: { quits: number } }).quitTest.quits
          ),
        { timeout: 30_000 }
      )
      .toBe(1)
    await exitCopy(launched)

    relaunched = await launchApp({
      MOLY_USER_DATA: join(dir, 'user-data'),
      MOLY_WORKTREE_ROOT: join(dir, 'worktrees')
    })
    const reopened = await relaunched.firstWindow()
    await openOrchestrator(reopened)
    await expect(
      taskRow(reopened, 'HOLD').getByRole('button', { name: t('orchestrator.accept') })
    ).toBeVisible({ timeout: 30_000 })
    await expect(
      reopened.getByText(t('orchestrator.restart.builderStopped', { title: 'HOLD' }))
    ).toBeVisible()
  } finally {
    if (relaunched) await quitCopy(relaunched, dir)
    await close(launched)
  }
})
