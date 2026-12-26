import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { AGENT_KINDS } from '../src/shared/types'
import { plural, t } from '../src/renderer/src/strings/t'
import {
  accountOf,
  addAccounts,
  addProject,
  bannerOf,
  columnOf,
  compare,
  comparisonOn,
  expectReady,
  gitView,
  launchWithAgents,
  openResults,
  pickResult,
  reopen,
  seedAgents,
  sessionFor,
  stateOf
} from './comparison'
import { fixtureBin, fixturePath } from './host'
import { close, launch, openSpace, sidebarOf, TURN, type Launched } from './launch'
import { launchWithSkillFlow } from './skill-flow-fixture'

async function openCompareSettings(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: t('settings.title'), exact: true }).click()
  await page
    .getByRole('navigation', { name: t('settings.sidebar') })
    .getByRole('button', { name: t('compare.settings.title'), exact: true })
    .click()
  return page.getByRole('region', { name: t('compare.settings.title'), exact: true })
}

async function openCompareDialog(page: Page): Promise<Locator> {
  await openSpace(page, 'Default')
  await sidebarOf(page)
    .getByRole('button', { name: t('sidebar.addTask', { project: 'notes-app' }) })
    .click()
  const dialog = page.getByRole('dialog', { name: t('newTask.title') })
  await dialog.getByRole('switch', { name: t('compare.start.agents') }).click()
  await dialog.getByLabel(t('compare.start.text')).fill('COMMIT tags.txt')
  return dialog
}

const agentBox = (within: Locator, agent: 'claude' | 'codex' | 'grok'): Locator =>
  within.getByRole('checkbox', { name: t(`vendor.${agent}`), exact: true })

const startButton = (dialog: Locator, count: number): Locator =>
  dialog.getByRole('button', { name: plural('compare.start.submit', count) })

const maxAccounts = (settings: Locator, limit: string): Locator =>
  settings
    .getByRole('group', { name: t('compare.settings.maxAccounts') })
    .getByRole('button', { name: limit })

test('the settings are kept, a comparison starts from them, and the account limit blocks one agent too many', async () => {
  let launched = await launchWithAgents()
  try {
    const projectId = await addProject(launched.page)
    const settings = await openCompareSettings(launched.page)
    for (const agent of ['claude', 'codex', 'grok'] as const)
      await expect(
        settings.getByRole('region', { name: t('compare.settings.accounts') })
      ).toContainText(`${agent} work`)
    await agentBox(settings, 'codex').click()
    await expect(agentBox(settings, 'codex')).not.toBeChecked()
    await expect(agentBox(settings, 'codex').locator('.lucide-check')).toHaveCount(0)
    await expect(agentBox(settings, 'claude')).toBeDisabled()
    await expect(agentBox(settings, 'claude').locator('.lucide-check')).toBeVisible()
    await maxAccounts(settings, '2').click()
    await expect(maxAccounts(settings, '2')).toHaveAttribute('aria-pressed', 'true')

    launched = await reopen(launched)
    const { page } = launched
    const dialog = await openCompareDialog(page)
    await expect(agentBox(dialog, 'claude')).toBeChecked()
    await expect(agentBox(dialog, 'codex')).not.toBeChecked()
    await expect(agentBox(dialog, 'grok')).toBeChecked()
    await expect(dialog.getByRole('status')).toHaveText(
      plural('compare.start.uses', 2, { limit: 2 })
    )
    await agentBox(dialog, 'codex').click()
    await expect(dialog.getByRole('status')).toHaveText(t('compare.overLimit', { limit: 2 }))
    await expect(startButton(dialog, 3)).toBeDisabled()
    const started = page.evaluate((input) => window.moly.startComparison(input), {
      projectId,
      title: '',
      text: 'COMMIT tags.txt',
      skillFlowId: null,
      agents: AGENT_KINDS.map((agent) => ({ agent, accountId: accountOf(agent) }))
    })
    await expect(started).rejects.toThrow(t('compare.overLimit', { limit: 2 }))
    expect((await gitView(launched)).worktrees).toBe(0)
    await agentBox(dialog, 'codex').click()
    await startButton(dialog, 2).click()
    await expect(columnOf(page, 'claude')).toBeVisible(TURN)
    await expect(columnOf(page, 'grok')).toBeVisible()
    await expect(columnOf(page, 'codex')).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('a required review preset blocks a start without one, and the default preset is chosen', async () => {
  const launched = await launchWithSkillFlow((dir, state) => addAccounts(dir, state, ['codex']))
  const { page } = launched
  try {
    await addProject(page)
    const settings = await openCompareSettings(page)
    await settings.getByRole('switch', { name: t('compare.settings.needsPreset') }).click()
    await page.getByRole('button', { name: t('settings.close') }).click()
    let dialog = await openCompareDialog(page)
    await expect(dialog.getByRole('status')).toHaveText(t('compare.needsPreset'))
    await expect(startButton(dialog, 2)).toBeDisabled()
    await dialog.getByRole('button', { name: t('common.cancel') }).click()

    await openCompareSettings(page)
    await settings.getByRole('button', { name: t('compare.settings.preset') }).click()
    await page.getByRole('menuitemradio', { name: 'Build flow' }).click()
    await page.getByRole('button', { name: t('settings.close') }).click()
    dialog = await openCompareDialog(page)
    await expect(dialog.getByText('Build flow')).toBeVisible()
    await startButton(dialog, 2).click()
    await expect(columnOf(page, 'claude')).toBeVisible(TURN)
    expect((await comparisonOn(page)).skillFlowId).toBe('flow')
  } finally {
    await close(launched)
  }
})

test('the buttons of the dialog stay in view in a low window, and only the fields scroll', async () => {
  const launched = await launchWithSkillFlow((dir, state) => addAccounts(dir, state, ['codex']))
  const { app, page } = launched
  try {
    await addProject(page)
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].setSize(1100, 600)
    })
    const dialog = await openCompareDialog(page)
    await expect(startButton(dialog, 2)).toBeInViewport({ ratio: 1 })
    const preset = dialog.getByRole('button', { name: t('skillFlows.forSession') })
    await expect(preset).not.toBeInViewport()
    await preset.scrollIntoViewIfNeeded()
    await expect(preset).toBeInViewport({ ratio: 1 })
    await expect(startButton(dialog, 2)).toBeInViewport({ ratio: 1 })
  } finally {
    await close(launched)
  }
})

test('a preset can be required only once there is one, and a requirement left without any can be turned off', async () => {
  let launched = await launchWithAgents(['claude', 'codex'])
  try {
    await addProject(launched.page)
    let settings = await openCompareSettings(launched.page)
    const required = (): Locator =>
      settings.getByRole('switch', { name: t('compare.settings.needsPreset') })
    await expect(settings).toContainText(t('compare.settings.noPresets'))
    await expect(required()).toBeDisabled()

    await launched.page.evaluate(() =>
      window.moly.updateSettings({ compare: { needsPreset: true } })
    )
    launched = await reopen(launched)
    const { page } = launched
    let dialog = await openCompareDialog(page)
    await expect(dialog.getByRole('status')).toHaveText(t('compare.noPresets'))
    await expect(startButton(dialog, 2)).toBeDisabled()
    await dialog.getByRole('button', { name: t('common.cancel') }).click()

    settings = await openCompareSettings(page)
    await required().click()
    await expect(required()).not.toBeChecked()
    await page.getByRole('button', { name: t('settings.close') }).click()
    dialog = await openCompareDialog(page)
    await expect(startButton(dialog, 2)).toBeEnabled()
  } finally {
    await close(launched)
  }
})

test('default agents and a preset removed since are said, and the rest still starts', async () => {
  const launched = await launchWithAgents(['claude', 'codex'], (state) => {
    state.settings.compare.skillFlowId = 'removed'
  })
  const { page } = launched
  try {
    await addProject(page)
    const settings = await openCompareSettings(page)
    await expect(settings).toContainText(
      t('compare.settings.noAccount', { agent: t('vendor.grok') })
    )
    await expect(settings).toContainText(t('compare.settings.presetGone'))
    await page.getByRole('button', { name: t('settings.close') }).click()
    const dialog = await openCompareDialog(page)
    await expect(agentBox(dialog, 'grok')).toBeDisabled()
    await startButton(dialog, 2).click()
    await expect(columnOf(page, 'claude')).toBeVisible(TURN)
    expect((await comparisonOn(page)).skillFlowId).toBeNull()
  } finally {
    await close(launched)
  }
})

// Claude's account is at its limit until 2099, and the space has a spare one that is signed in.
const launchAtLimit = (): Promise<Launched> =>
  launch(async (dir) => {
    const configDir = join(dir, 'spare')
    await seedAgents(dir, ['claude', 'grok'], (state) => {
      state.aiAccounts.push({ ...state.aiAccounts[0], id: 'spare', label: 'spare work', configDir })
      state.spaces[0].identity.claudeAccountIds.push('spare')
      state.settings.compare.maxAccounts = 2
    })
    await mkdir(configDir)
    await writeFile(join(configDir, '.stub-status.json'), JSON.stringify({ loggedIn: true }))
    await writeFile(join(dir, accountOf('claude'), 'fake-limit'), '4070908800')
    return { MOLY_RESOLVING_SHELL_ENV: '1', PATH: fixturePath([fixtureBin()]) }
  })

test('an agent at its limit waits rather than take a third account, until the limit is raised', async () => {
  const launched = await launchAtLimit()
  const { page } = launched
  try {
    await compare(page, 'COMMIT tags.txt', ['claude', 'grok'])
    await expect
      .poll(async () => (await sessionFor(page, 'claude')).pausedUntil, TURN)
      .not.toBeNull()
    expect((await sessionFor(page, 'claude')).accountId).toBe(accountOf('claude'))
    const settings = await openCompareSettings(page)
    await maxAccounts(settings, '3').click()
    await page.getByRole('button', { name: t('settings.close') }).click()
    await expect.poll(async () => (await sessionFor(page, 'claude')).accountId, TURN).toBe('spare')
    expect((await comparisonOn(page)).leftAccounts).toEqual([accountOf('claude')])
    await expect.poll(async () => (await sessionFor(page, 'claude')).status, TURN).toBe('idle')
  } finally {
    await close(launched)
  }
})

test('a comparison and settings saved before this page existed open, and the result can be picked', async () => {
  let launched = await launchWithAgents(['claude', 'codex'])
  try {
    await compare(launched.page, 'COMMIT tags.txt', ['claude', 'codex'])
    await expectReady(launched.page)
    launched = await reopen(launched, (state) => {
      Reflect.deleteProperty(state.settings, 'compare')
      for (const member of state.comparisons[0].members) {
        delete member.changes
        delete member.tests
      }
    })
    const { page } = launched
    expect((await stateOf(page)).settings.compare).toEqual({
      agents: ['claude', 'codex', 'grok'],
      needsPreset: false,
      skillFlowId: null,
      maxAccounts: 3
    })
    await openResults(page)
    await pickResult(page, 'codex')
    await expect(
      bannerOf(page, t('compare.banner.merged', { agent: t('vendor.codex') }))
    ).toBeVisible(TURN)
    expect((await gitView(launched)).worktrees).toBe(1)
  } finally {
    await close(launched)
  }
})
