import { expect, test } from '@playwright/test'
import { plural, t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { AGENT_KINDS } from '../src/shared/types'
import {
  addAccounts,
  bannerOf,
  branchOf,
  columnOf,
  compare,
  comparisonOn,
  gitView,
  inFolder,
  launchWithAgents,
  openResults,
  stateOf,
  pickResult
} from './comparison'
import { addProjectOnFirstRun, close, TURN } from './launch'
import { launchWithSkillFlow } from './skill-flow-fixture'

const BRANCHES = AGENT_KINDS.map(branchOf)

test.setTimeout(90_000)

test('three agents get one text from one commit, none merges on its own, and the picked one alone is kept and can be undone', async () => {
  const launched = await launchWithAgents()
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  try {
    const before = await gitView(launched)
    await addProjectOnFirstRun(page)
    await page.getByRole('button', { name: t('project.openFolder'), exact: true }).click()
    await page
      .getByRole('main')
      .getByRole('button', { name: t('board.newTask'), exact: true })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await dialog.getByLabel(t('newTask.titleLabel')).fill('Add tags')
    await dialog.getByRole('switch', { name: t('compare.start.agents') }).click()
    const start = dialog.getByRole('button', { name: plural('compare.start.submit', 3) })
    await expect(start).toBeDisabled()
    await dialog.getByLabel(t('compare.start.text')).fill('COMMIT tags.txt')
    await start.click()

    await expect(page.getByRole('main').getByRole('heading', { name: 'Add tags' })).toBeVisible(
      TURN
    )
    for (const agent of AGENT_KINDS)
      await expect(columnOf(page, agent)).toContainText('committed: tags.txt', TURN)

    const state = await stateOf(page)
    expect(state.projects[0].overrides.localMerge).toBeUndefined()
    expect(state.tasks.map(({ baseCommit }) => baseCommit)).toEqual(Array(3).fill(before.main))
    const compared = await comparisonOn(page)
    expect(compared.baseCommit).toBe(before.main)
    expect(await gitView(launched)).toEqual({
      ...before,
      branches: ['main', ...BRANCHES],
      worktrees: 3
    })

    await pickResult(page, 'codex')
    await expect(
      bannerOf(page, t('compare.banner.merged', { agent: t('vendor.codex') }))
    ).toBeVisible(TURN)
    const merged = await gitView(launched)
    expect(merged).toMatchObject({
      branches: ['main', branchOf('codex')],
      worktrees: 1,
      status: ''
    })
    expect(await runGit(env, repo, 'rev-parse', 'main^1')).toBe(before.main)
    expect(await runGit(env, repo, 'rev-parse', 'main^2')).toBe(
      await runGit(env, repo, 'rev-parse', branchOf('codex'))
    )
    expect(inFolder(launched, 'tags.txt')).toBe(true)
    expect((await stateOf(page)).sessions).toHaveLength(1)

    await columnOf(page, 'codex')
      .getByRole('button', { name: t('compare.page.undo') })
      .click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: t('compare.undo.confirm') })
      .click()
    await expect(
      bannerOf(page, t('compare.banner.undone', { agent: t('vendor.codex') }))
    ).toBeVisible(TURN)
    expect(await gitView(launched)).toEqual({
      ...before,
      branches: ['main', branchOf('codex')],
      worktrees: 1
    })
  } finally {
    await close(launched)
  }
})

test('rejecting every result merges nothing and deletes every worktree, branch and chat', async () => {
  const launched = await launchWithAgents()
  const { page } = launched
  try {
    const before = await gitView(launched)
    await compare(page, 'COMMIT tags.txt')
    await openResults(page)
    await page.getByRole('button', { name: t('compare.page.rejectAll') }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: t('compare.reject.confirm') })
      .click()
    await expect(bannerOf(page, t('compare.banner.rejected'))).toBeVisible(TURN)
    expect(await gitView(launched)).toEqual(before)
    const { tasks, sessions } = await stateOf(page)
    expect([tasks, sessions]).toEqual([[], []])
    await expect(columnOf(page, 'claude')).toContainText('committed: tags.txt')
  } finally {
    await close(launched)
  }
})

test('a review preset picked in the dialog checks the work of every agent', async () => {
  const launched = await launchWithSkillFlow((dir, state) => {
    state.settings.compare.skillFlowId = 'flow'
    return addAccounts(dir, state, ['codex'])
  })
  const { page } = launched
  try {
    await addProjectOnFirstRun(page)
    await page.getByRole('button', { name: t('project.openFolder'), exact: true }).click()
    await page
      .getByRole('main')
      .getByRole('button', { name: t('board.newTask'), exact: true })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await dialog.getByRole('switch', { name: t('compare.start.agents') }).click()
    await expect(
      dialog.getByRole('checkbox', { name: t('vendor.grok') })
    ).toHaveAccessibleDescription(t('newTask.noAccount', { agent: t('vendor.grok') }))
    await expect(dialog.getByText('Build flow')).toBeVisible()
    await dialog.getByLabel(t('compare.start.text')).fill('COMMIT tags.txt')
    await dialog.getByRole('button', { name: plural('compare.start.submit', 2) }).click()
    for (const agent of ['claude', 'codex'] as const)
      await expect(columnOf(page, agent)).toContainText('committed: tags.txt', TURN)
    const { sessions } = await stateOf(page)
    expect(sessions.map(({ skillFlow }) => skillFlow?.name)).toEqual(['Build flow', 'Build flow'])
  } finally {
    await close(launched)
  }
})
