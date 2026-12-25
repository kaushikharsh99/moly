import { realpathSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { close, launch, openSpace } from './launch'

async function seedProjects(dir: string): Promise<void> {
  const state = defaultState()
  const space = state.spaces[0]
  await mkdir(join(dir, 'other-app'))
  for (const [id, folder] of [
    ['project', 'notes-app'],
    ['other', 'other-app']
  ]) {
    state.projects.push({
      id,
      spaceId: space.id,
      name: folder,
      slug: folder,
      repoPath: realpathSync(join(dir, folder)),
      secrets: [],
      overrides: {}
    })
  }
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
}

const sidebarOf = (page: Page): ReturnType<Page['getByRole']> =>
  page.getByRole('navigation', { name: t('sidebar.label') })

async function showSidebar(page: Page): Promise<void> {
  const orchestrator = sidebarOf(page).getByRole('button', {
    name: t('orchestrator.title'),
    exact: true
  })
  await orchestrator
    .first()
    .or(page.getByRole('group', { name: t('sidebar.boardAndSpaces') }))
    .first()
    .waitFor()
  if (!(await orchestrator.first().isVisible())) await openSpace(page, 'Default')
}

test('every project has an Orchestrator row, and a worktree handed over moves under it', async () => {
  const launched = await launch(seedProjects)
  const { page, dir } = launched
  try {
    await showSidebar(page)
    const sidebar = sidebarOf(page)
    await expect(
      sidebar.getByRole('button', { name: t('orchestrator.title'), exact: true })
    ).toHaveCount(2)

    const [handed, built] = await page.evaluate(async () => {
      const make = async (title: string): Promise<string> =>
        (await window.moly.createTask({ projectId: 'project', title, agent: 'claude' })).task.id
      return [await make('Dashboard'), await make('Report')]
    })
    const worktrees = (): Promise<string[][]> =>
      page.evaluate(async () =>
        (await window.moly.getState()).tasks.map(({ id, branch, worktreePath }) => [
          id,
          branch,
          worktreePath
        ])
      )
    // A worktree with no commits counts as finished, so each carries one.
    const env = fixtureGitEnv(dir)
    for (const [, , path] of await worktrees()) {
      await writeFile(join(path, 'work.txt'), 'work')
      await runGit(env, path, 'add', 'work.txt')
      await runGit(env, path, 'commit', '-m', 'Work')
    }
    const before = await worktrees()
    // A branch with no new commits is finished at once as needing no change; these must stay Ready.
    for (const [, , worktreePath] of before)
      await runGit(
        fixtureGitEnv(launched.dir),
        worktreePath,
        'commit',
        '-q',
        '--allow-empty',
        '-m',
        'Work'
      )
    const handOver = async (title: string, name: string): Promise<void> => {
      await sidebar
        .getByRole('button', { name: t('sidebar.addSession', { task: title }), exact: true })
        .click()
      await page.getByRole('menuitem', { name, exact: true }).click()
      const dialog = page.getByRole('dialog', { name: t('orchestrator.handOver.action') })
      await dialog.getByRole('radio', { name: t('orchestrator.handOver.dialog.branch') }).click()
      await dialog
        .getByRole('button', { name: t('orchestrator.handOver.dialog.confirmBranch') })
        .click()
      await expect(dialog).toHaveCount(0)
    }

    await handOver('Dashboard', t('orchestrator.handOver.action'))
    await expect
      .poll(async () =>
        page.evaluate(async () => (await window.moly.getOrchestrator('project')).tasks.length)
      )
      .toBe(1)
    const { tasks } = await page.evaluate(() => window.moly.getOrchestrator('project'))
    expect(tasks[0]).toMatchObject({ title: 'Dashboard', molyTaskId: handed })
    expect(await worktrees()).toEqual(before)
    await expect(sidebar.getByText('Dashboard', { exact: true })).toHaveCount(1)

    await handOver('Report', t('orchestrator.handOver.built'))
    await expect(
      sidebar.locator('.side-row', {
        has: page.locator('span', { hasText: new RegExp(`^${t('orchestrator.word.ready')}$`) })
      })
    ).toHaveCount(2)
    await expect(
      sidebar.getByRole('img', { name: t('orchestrator.row.needsYou.many', { count: 2 }) })
    ).toBeVisible()
    expect(
      (await page.evaluate(() => window.moly.getOrchestrator('project'))).tasks.map(
        ({ molyTaskId }) => molyTaskId
      )
    ).toEqual([handed, built])

    await sidebar
      .getByRole('button', { name: t('sidebar.addSession', { task: 'Dashboard' }), exact: true })
      .click()
    await expect(
      page.getByRole('menuitem', { name: t('orchestrator.handOver.action'), exact: true })
    ).toHaveCount(0)
  } finally {
    await close(launched)
  }
})
