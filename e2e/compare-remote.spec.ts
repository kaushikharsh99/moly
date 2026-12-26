import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import {
  addProject,
  bannerOf,
  branchOf,
  columnOf,
  comparisonOn,
  gitView,
  launchWithAgents,
  sessionFor
} from './comparison'
import { close, openSpace, sidebarOf, TURN } from './launch'

test('in a project with a remote the picked branch is kept and its agent is asked to open a pull request', async () => {
  const launched = await launchWithAgents(['claude', 'codex'])
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  const origin = join(dir, 'origin.git')
  try {
    await runGit(env, dir, 'init', '-q', '--bare', '-b', 'main', origin)
    await runGit(env, repo, 'remote', 'add', 'origin', origin)
    await runGit(env, repo, 'push', '-q', '-u', 'origin', 'main')
    const before = await gitView(launched)
    await addProject(page)
    await openSpace(page, 'Default')
    await sidebarOf(page)
      .getByRole('button', { name: t('sidebar.addTask', { project: 'notes-app' }) })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await dialog.getByLabel(t('newTask.titleLabel')).fill('Add tags')
    await dialog.getByRole('switch', { name: t('compare.start.agents') }).click()
    await dialog.getByLabel(t('compare.start.text')).fill('COMMIT tags.txt')
    await dialog.locator('button[type=submit]').click()
    await expect(columnOf(page, 'claude')).toBeVisible(TURN)
    await expect
      .poll(async () => (await comparisonOn(page)).members.every(({ ended }) => ended), TURN)
      .toBe(true)

    const column = columnOf(page, 'codex')
    await column.getByRole('button', { name: t('compare.page.use') }).click(TURN)
    const confirm = page.getByRole('dialog')
    await expect(confirm).toContainText(
      t('compare.keep.pr', { agent: t('vendor.codex'), branch: branchOf('codex') })
    )
    await confirm
      .getByRole('button', { name: t('compare.keep.confirm', { agent: t('vendor.codex') }) })
      .click()
    await expect(
      bannerOf(page, t('compare.banner.kept', { agent: t('vendor.codex') }))
    ).toBeVisible(TURN)
    await expect(column).toContainText(t('compare.page.goesOn'))
    await expect(column.getByRole('button', { name: t('compare.page.undo') })).toHaveCount(0)
    expect(await gitView(launched)).toEqual({
      ...before,
      branches: ['main', branchOf('codex')],
      worktrees: 1
    })
    await column.getByRole('button', { name: t('compare.page.openChat') }).click()
    await expect(page.getByText(/gh pr create/).first()).toBeVisible(TURN)
    expect((await sessionFor(page, 'codex')).hasRunTurn).toBe(true)
  } finally {
    await close(launched)
  }
})
