import { addProjectOnFirstRun, launch, close, TURN } from './launch'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { defaultState } from '../src/main/store'
import type { Project, Space } from '../src/shared/types'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { makeClaudeBase, makeCodexBase } from '../tests/fixtures/config-fixtures'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { t } from '../src/renderer/src/strings/t'
import { fixtureBin, fixturePath } from './host'
import { modBinding } from '../src/shared/shortcuts'
import { hostPlatform } from '../tests/test-home'

test('spaces: second space, project move, identity reaches the session', async () => {
  let configDir = ''
  const launched = await launch(async (dir) => {
    const accountsRoot = join(dir, 'accounts')
    configDir = join(accountsRoot, 'claude', 'pet-account')
    const base = join(dir, 'claude-base')
    await mkdir(configDir, { recursive: true })
    await mkdir(join(base, 'plugins'), { recursive: true })
    await writeFile(
      join(base, 'plugins', 'installed_plugins.json'),
      JSON.stringify({ version: 2, plugins: { 'sample@local': [] } })
    )
    await writeFile(
      join(base, 'settings.json'),
      JSON.stringify({ enabledPlugins: { 'sample@local': true } })
    )
    await writeFile(
      join(configDir, '.stub-status.json'),
      JSON.stringify({ loggedIn: true, email: 'pet@example.com' })
    )
    await mkdir(join(dir, 'user-data'), { recursive: true })
    const state = defaultState()
    state.aiAccounts.push({
      id: 'pet-account',
      vendor: 'claude',
      label: 'Pet',
      email: null,
      configDir,
      createdAt: '2026-01-01T00:00:00.000Z'
    })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
    return {
      MOLY_ACCOUNTS_ROOT: accountsRoot,
      MOLY_CLAUDE_BASE: base,
      MOLY_RESOLVING_SHELL_ENV: '1',
      PATH: fixturePath([fixtureBin()])
    }
  })
  const { page } = launched
  const petSpace = (): Promise<Space | undefined> =>
    page.evaluate(() => window.moly.getState().then((s) => s.spaces.find((x) => x.name === 'Pet')))
  const project = (): Promise<Project | undefined> =>
    page.evaluate(() => window.moly.getState().then((s) => s.projects[0]))
  try {
    await addProjectOnFirstRun(page)
    await page.getByRole('button', { name: t('project.openFolder'), exact: true }).click()
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await expect(sidebar.getByText('notes-app', { exact: true })).toBeVisible()
    const currentProjectId = await sidebar
      .getByRole('button', { name: 'notes-app', exact: true })
      .locator('..')
      .locator('..')
      .getAttribute('data-sidebar-id')
    await expect
      .poll(() =>
        page.evaluate(async (projectId) => {
          const state = await window.moly.getState()
          const project = state.projects.find(({ id }) => id === projectId)
          return state.spaces.find(({ id }) => id === project?.spaceId)?.name
        }, currentProjectId)
      )
      .toBe('Default')

    await sidebar.getByRole('button', { name: t('sidebar.createSpace'), exact: true }).click()
    const spaceDialog = page.getByRole('dialog', { name: t('space.create') })
    await spaceDialog.getByLabel(t('space.name'), { exact: true }).fill('Pet')
    await spaceDialog.getByRole('button', { name: t('space.icons.paw'), exact: true }).click()
    await spaceDialog.getByRole('button', { name: t('space.colors.8'), exact: true }).click()
    await page.getByRole('button', { name: t('space.create'), exact: true }).click()
    await expect(sidebar.getByRole('button', { name: 'Pet', exact: true })).toBeVisible()
    await page.getByRole('button', { name: t('sidebar.collapse') }).click()
    const rail = page.getByRole('navigation', { name: t('sidebar.rail') })
    const defaultMark = rail.getByRole('button', { name: 'Default', exact: true })
    const petMark = rail.getByRole('button', { name: 'Pet', exact: true })
    await expect(petMark.locator('[data-space-icon="paw"]')).toBeVisible()
    await expect(petMark.locator('[data-space-icon="paw"]')).toHaveCSS(
      'background-color',
      'rgba(0, 0, 0, 0)'
    )
    await expect(petMark.locator('[data-space-icon="paw"] svg')).toHaveCSS('stroke-width', '1.8px')
    await expect(petMark.locator('[data-space-icon="paw"] svg')).toHaveCSS('width', '18px')
    expect(await petSpace()).toMatchObject({ icon: 'paw', color: 8 })
    await petMark.dragTo(defaultMark, { targetPosition: { x: 10, y: 2 } })
    await expect
      .poll(() =>
        rail
          .locator('button[data-sidebar-id]')
          .evaluateAll((buttons) =>
            buttons
              .map((button) => button.getAttribute('aria-label'))
              .filter((name) => name === 'Pet' || name === 'Default')
          )
      )
      .toEqual(['Pet', 'Default'])
    await defaultMark.click()
    await page.getByRole('button', { name: t('sidebar.expand') }).click()
    const defaultRow = sidebar.getByRole('button', { name: 'Default', exact: true })
    const petRow = sidebar.getByRole('button', { name: 'Pet', exact: true })
    await sidebar
      .getByRole('button', { name: t('space.menu', { name: 'notes-app' }), exact: true })
      .click()
    await sidebar.getByRole('menuitem', { name: 'Pet', exact: true }).click()
    await sidebar.getByRole('button', { name: 'Pet', exact: true }).click()
    await expect(sidebar.getByText('notes-app', { exact: true })).toBeVisible()
    const state = await page.evaluate(() => window.moly.getState())
    expect(state.projects[0]?.spaceId).toBe(state.spaces.find((space) => space.name === 'Pet')?.id)
    const moved = state.projects[0]
    const destination = state.spaces.find((space) => space.name === 'Default')
    if (!moved || !destination) throw new Error('Missing project or space')
    await sidebar.locator(`[data-sidebar-id="${moved.id}"]`).dragTo(defaultRow)
    await expect.poll(() => project().then((item) => item?.spaceId)).toBe(destination.id)
    await sidebar.getByRole('button', { name: 'Default', exact: true }).click()
    await sidebar.locator(`[data-sidebar-id="${moved.id}"]`).dragTo(petRow)
    await expect.poll(() => project().then((item) => item?.spaceId)).toBe(moved.spaceId)
    await sidebar.getByRole('button', { name: 'Pet', exact: true }).click()
    await sidebar
      .getByRole('button', { name: t('space.menu', { name: 'Pet' }), exact: true })
      .click()
    await sidebar.getByRole('menuitem', { name: t('settings.title'), exact: true }).click()
    const settings = page.getByRole('region', {
      name: t('settings.scopeTitle', { name: 'Pet' }),
      exact: true
    })
    const permissions = settings.getByRole('radiogroup', {
      name: t('settings.permissions'),
      exact: true
    })
    await expect(
      permissions.getByRole('radio', { name: t('permissionModes.full.name'), exact: true })
    ).toBeChecked()
    await settings
      .getByRole('button', { name: t('spaceAccounts.addTo', { agent: 'Claude' }), exact: true })
      .click()
    await settings.getByRole('menuitem').filter({ hasText: 'Pet' }).click()
    await expect
      .poll(async () => (await petSpace())?.identity.claudeAccountIds)
      .toEqual(['pet-account'])
    await settings.getByLabel(t('identity.commitEmail'), { exact: true }).fill('pet@example.com')
    await settings.getByLabel(t('identity.commitEmail'), { exact: true }).press('Enter')
    await expect.poll(async () => (await petSpace())?.identity.commitEmail).toBe('pet@example.com')
    await expect(
      settings.getByText(t('spaceTools.pluginsLine', { on: 1, total: 1 }), { exact: true })
    ).toBeVisible()
    await settings.getByRole('button', { name: t('spaceTools.manage'), exact: true }).click()
    const plugins = page.getByRole('region', { name: t('plugins.title'), exact: true })
    await plugins.getByLabel('sample@local', { exact: true }).selectOption('off')
    await plugins.getByRole('button', { name: t('plugins.save'), exact: true }).click()
    await expect.poll(async () => (await petSpace())?.plugins.disabled).toEqual(['sample@local'])
    await page.getByRole('button', { name: t('settings.back'), exact: true }).click()
    await expect(
      settings.getByText(t('spaceTools.pluginsLine', { on: 0, total: 1 }), { exact: true })
    ).toBeVisible()
    const approveForMe = permissions.getByRole('radio', {
      name: t('permissionModes.approve-for-me.name'),
      exact: true
    })
    await approveForMe.click()
    await expect(approveForMe).toBeChecked()
    await expect.poll(async () => (await petSpace())?.permissionPolicy).toBe('approve-for-me')

    await page
      .getByRole('navigation', { name: t('settings.sidebar') })
      .getByRole('button', { name: 'notes-app', exact: true })
      .click()
    const projectSettings = page.getByRole('region', {
      name: t('settings.scopeTitle', { name: 'notes-app' }),
      exact: true
    })
    const emailSource = projectSettings.getByLabel(
      t('identity.source', { field: t('identity.commitEmail') }),
      { exact: true }
    )
    await expect(emailSource).toHaveValue('inherit')
    await expect(emailSource.locator('option:checked')).toHaveText(
      t('identity.inherit', { value: 'pet@example.com' })
    )
    await emailSource.selectOption('value')
    await projectSettings
      .getByLabel(t('identity.commitEmail'), { exact: true })
      .fill('project@example.com')
    await projectSettings.getByRole('button', { name: t('identity.save'), exact: true }).click()
    await expect
      .poll(async () => (await project())?.overrides.commitEmail)
      .toBe('project@example.com')
    await emailSource.selectOption('inherit')
    await projectSettings.getByRole('button', { name: t('identity.save'), exact: true }).click()
    await expect.poll(async () => (await project())?.overrides.commitEmail ?? null).toBeNull()
    await expect(projectSettings.getByText(t('mcp.noServers'), { exact: true })).toBeVisible()
    await expect(
      projectSettings.getByRole('button', { name: t('mcp.add'), exact: true })
    ).toHaveCount(0)
    await launched.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.setSize(1440, 900)
    )
    await page.getByRole('button', { name: t('settings.close'), exact: true }).click()
    await sidebar.getByRole('button', { name: 'Pet', exact: true }).click()
    await sidebar
      .getByRole('button', { name: t('sidebar.addTask', { project: 'notes-app' }), exact: true })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await dialog.getByLabel(t('newTask.titleLabel')).fill('Pet session')
    await dialog.getByRole('button', { name: t('newTask.create'), exact: true }).click()
    await expect(
      page.getByRole('banner').getByRole('button', { name: 'Pet', exact: true })
    ).toBeVisible()
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await composer.fill('ENV CLAUDE_CONFIG_DIR')
    await composer.press('Enter')
    await expect(
      page
        .getByRole('region', { name: t('chat.transcript') })
        .getByText(`env:CLAUDE_CONFIG_DIR=${configDir}`, { exact: true })
    ).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('strict own space: shared account refused, fresh account accepted', async () => {
  let accountsRoot = ''
  let molyHome = ''
  const launched = await launch(async (dir) => {
    accountsRoot = join(dir, 'accounts')
    molyHome = join(dir, 'molylab')
    await mkdir(join(dir, 'real'), { recursive: true })
    await mkdir(join(dir, 'user-data'), { recursive: true })
    const state = defaultState()
    for (const id of ['a1', 'a2']) {
      const configDir = join(accountsRoot, 'claude', id)
      await mkdir(configDir, { recursive: true })
      await writeFile(
        join(configDir, '.stub-status.json'),
        JSON.stringify({ loggedIn: true, email: `${id}@example.com` })
      )
      state.aiAccounts.push({
        id,
        vendor: 'claude',
        label: `Login ${id}`,
        email: null,
        configDir,
        createdAt: '2026-01-01T00:00:00.000Z'
      })
    }
    const [base] = state.spaces
    base.identity.claudeAccountIds = ['a1']
    state.spaces.push({
      ...structuredClone(base),
      id: 'pet',
      name: 'Pet',
      slug: 'pet',
      identity: { ...structuredClone(base.identity), claudeAccountIds: ['a1'] }
    })
    state.projects.push({
      id: 'pet-project',
      spaceId: 'pet',
      name: 'notes-app',
      slug: 'notes-app',
      repoPath: join(dir, 'notes-app'),
      secrets: [],
      overrides: {}
    })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
    return {
      MOLY_HOME: molyHome,
      MOLY_REAL_HOME: join(dir, 'real'),
      MOLY_CLAUDE_BASE: makeClaudeBase(dir),
      MOLY_CODEX_BASE: makeCodexBase(dir),
      MOLY_ACCOUNTS_ROOT: accountsRoot,
      MOLY_RESOLVING_SHELL_ENV: '1',
      NPM_TOKEN: 'ambient',
      PATH: fixturePath([fixtureBin()])
    }
  })
  const { page } = launched
  try {
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await sidebar.getByRole('button', { name: 'Pet', exact: true }).click()
    await sidebar
      .getByRole('button', { name: t('space.menu', { name: 'Pet' }), exact: true })
      .click()
    await sidebar.getByRole('menuitem', { name: t('settings.title'), exact: true }).click()
    const settings = page.getByRole('region', {
      name: t('settings.scopeTitle', { name: 'Pet' }),
      exact: true
    })
    const strict = settings.getByRole('switch', { name: t('spaceIsolation.strictToggle') })
    await strict.click()
    await expect(settings.getByRole('alert')).toContainText('also used by space Default')
    await expect(strict).toHaveAttribute('aria-checked', 'false')

    await page.evaluate(async () => {
      const pet = (await window.moly.getState()).spaces.find(({ id }) => id === 'pet')
      if (pet) {
        await window.moly.updateSpaceIdentity('pet', { ...pet.identity, claudeAccountIds: ['a2'] })
      }
    })
    await strict.click()
    await expect(strict).toHaveAttribute('aria-checked', 'true')
    await expect(
      settings.getByRole('list', { name: t('spaceIsolation.strictToggle') })
    ).toBeVisible()

    await settings.getByLabel(t('spaceIsolation.startFrom')).selectOption('empty')
    await settings.getByRole('button', { name: t('spaceIsolation.configOwn'), exact: true }).click()
    const skills = join(molyHome, 'spaces', 'pet', 'config', 'claude', 'skills')
    await expect.poll(() => existsSync(skills)).toBe(true)

    await page.getByRole('button', { name: t('settings.close'), exact: true }).click()
    await sidebar.getByRole('button', { name: 'Pet', exact: true }).click()
    await sidebar
      .getByRole('button', { name: t('sidebar.addTask', { project: 'notes-app' }), exact: true })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await dialog.getByLabel(t('newTask.titleLabel')).fill('Strict session')
    await dialog.getByRole('button', { name: t('newTask.create'), exact: true }).click()
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    const transcript = page.getByRole('region', { name: t('chat.transcript') })
    const expected = {
      HOME: join(molyHome, 'homes', 'pet'),
      NPM_TOKEN: 'unset',
      CLAUDE_CONFIG_DIR: join(accountsRoot, 'claude', 'a2')
    }
    for (const [name, value] of Object.entries(expected)) {
      await composer.fill(`ENV ${name}`)
      await composer.press('Enter')
      await expect(transcript.getByText(`env:${name}=${value}`, { exact: true })).toBeVisible()
    }
  } finally {
    await close(launched)
  }
})

test('consolidated board: Allow across spaces', async () => {
  const launched = await launch()
  const { page, dir, repo } = launched
  try {
    const petRepo = join(dir, 'pet-app')
    await runGit(fixtureGitEnv(dir), dir, 'clone', repo, petRepo)
    const ids = await page.evaluate(
      async ({ repo, petRepo }) => {
        const state = await window.moly.getState()
        const defaultSpace = state.spaces[0]
        const pet = await window.moly.createSpace('Pet')
        await window.moly.updateSpace(pet.id, { permissionPolicy: 'ask' })
        const a = await window.moly.addProject({ repoPath: repo, spaceId: defaultSpace.id })
        const b = await window.moly.addProject({ repoPath: petRepo, spaceId: pet.id })
        await window.moly.createTask({ projectId: a.id, title: 'Default task', agent: 'claude' })
        const { session } = await window.moly.createTask({
          projectId: b.id,
          title: 'Pet task',
          agent: 'claude'
        })
        void window.moly.sendPrompt(session.id, 'PERMISSION')
        return { petId: pet.id, sessionId: session.id }
      },
      { repo, petRepo }
    )
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    const boardItem = sidebar.getByRole('button', {
      name: t('sidebar.boardAll'),
      exact: true
    })

    const boardNeedsYou = sidebar.getByRole('button', {
      name: t('sidebar.placeNeedsYou', { name: t('sidebar.boardAll') }),
      exact: true
    })

    await sidebar.getByRole('button', { name: 'Default', exact: true }).click()
    await expect(page.getByRole('region', { name: t('chat.transcript') })).toBeVisible()
    await boardNeedsYou.click()
    const strip = page.getByRole('region', { name: t('board.needsYou'), exact: true })
    await expect(strip.getByText('Pet', { exact: true })).toBeVisible()
    await expect(strip).toContainText('Pet task')
    await strip.getByRole('button', { name: /^Allow/ }).click()
    await expect(strip.getByRole('article')).toHaveCount(0)
    // The e2e window is never active, so only opening the chat after its turn ended marks it seen.
    await expect
      .poll(
        () =>
          page.evaluate(
            async (id) =>
              (await window.moly.getState()).sessions.find((session) => session.id === id)?.unread,
            ids.sessionId
          ),
        TURN
      )
      .toBe(true)
    await sidebar.getByRole('button', { name: 'Pet', exact: true }).click()
    await expect(
      page.getByRole('region', { name: t('chat.transcript') }).getByText('allow', { exact: true })
    ).toBeVisible()
    await expect(
      sidebar.getByRole('button', { name: t('space.menu', { name: 'Pet' }), exact: true })
    ).toHaveText('Pet')

    await expect(sidebar.getByRole('button', { name: 'Pet', exact: true })).toHaveAttribute(
      'aria-current',
      'page'
    )
    await boardItem.click()
    await sidebar.getByRole('button', { name: new RegExp(`^${t('boardMenu.idle')}`) }).click()
    await expect(page.getByRole('main')).toContainText('Default task')
    await expect(page.getByRole('main')).toContainText('Pet task')
    await expect(
      page.locator('.title-bar').getByRole('heading', { name: t('board.title'), exact: true })
    ).toBeVisible()
    await page.keyboard.press(modBinding(hostPlatform, 'k'))
    await expect(page.getByRole('dialog', { name: t('palette.title') })).toBeVisible()
    await page.getByLabel(t('palette.search')).fill('Default task')
    await expect(
      page.getByRole('dialog').getByRole('button', { name: 'Default task', exact: true })
    ).toBeVisible()
    await page.getByLabel(t('palette.search')).fill('')
    await page.evaluate((sessionId) => {
      void window.moly.sendPrompt(sessionId, 'PERMISSION')
    }, ids.sessionId)
    const palette = page.getByRole('dialog', { name: t('palette.title') })
    await expect(palette.getByRole('button', { name: /^Allow/ })).toBeVisible()
    await page.getByLabel(t('palette.search')).press('a')
    expect(
      await page.evaluate(() =>
        window.moly.getPendingAttention().then((attention) => attention.requests.length)
      )
    ).toBe(1)
    await page.getByLabel(t('palette.search')).fill('')
    await page.keyboard.press(modBinding(hostPlatform, '1'))
    await expect(palette).toHaveCount(0)
    await expect(
      sidebar.getByRole('button', { name: t('space.menu', { name: 'Pet' }), exact: true })
    ).toHaveText('Pet')

    await expect(
      sidebar.getByRole('button', {
        name: t('sidebar.placeNeedsYou', { name: 'Pet' }),
        exact: true
      })
    ).toHaveAttribute('aria-current', 'page')
    await boardNeedsYou.click()
    await sidebar.getByRole('button', { name: new RegExp(`^${t('boardMenu.now')}`) }).click()
    const card = strip.getByRole('article').filter({ hasText: 'Pet task' })
    await card.focus()
    await page.keyboard.press('n')
    await card.getByRole('button', { name: t('needsYou.denyWithoutReason') }).click()
    await expect(card).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('name, permissions, account chips, MCP switches and commits save as they change, in dark, with no identity Save or permission dropdown', async () => {
  const launched = await launch(async (dir) => {
    const state = defaultState()
    for (const id of ['first', 'second']) {
      const configDir = join(dir, 'accounts', id)
      await mkdir(configDir, { recursive: true })
      state.aiAccounts.push({
        id,
        vendor: 'claude',
        label: `Login ${id}`,
        email: null,
        configDir,
        createdAt: '2026-01-01T00:00:00.000Z'
      })
    }
    state.spaces[0].identity.claudeAccountIds = ['first']
    state.mcpServers.push({
      id: 'docs',
      name: 'docs',
      transport: 'http',
      url: 'https://docs.example.test/mcp'
    })
    await mkdir(join(dir, 'user-data'), { recursive: true })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
  })
  const { page } = launched
  const space = (): Promise<Space> =>
    page.evaluate(() => window.moly.getState().then((s) => s.spaces[0]))
  try {
    const before = await space()
    await page.evaluate(() => window.moly.updateSettings({ appearance: 'dark' }))
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page
      .getByRole('navigation', { name: t('sidebar.label') })
      .getByRole('button', { name: t('settings.title'), exact: true })
      .click()
    const settingsNav = page.getByRole('navigation', { name: t('settings.sidebar') })
    await settingsNav.getByRole('button', { name: 'Default', exact: true }).click()
    const settings = page.getByRole('region', {
      name: t('settings.scopeTitle', { name: 'Default' }),
      exact: true
    })
    await expect(settings.getByRole('button', { name: t('identity.save') })).toHaveCount(0)
    await expect(settings.getByRole('combobox', { name: t('settings.permissions') })).toHaveCount(0)

    const ask = settings
      .getByRole('radiogroup', { name: t('settings.permissions'), exact: true })
      .getByRole('radio', { name: t('permissionModes.ask.name'), exact: true })
    await ask.click()
    await expect(ask).toBeChecked()
    await expect.poll(async () => (await space()).permissionPolicy).toBe('ask')

    await settings
      .getByRole('button', { name: t('spaceAccounts.addTo', { agent: 'Claude' }), exact: true })
      .click()
    await settings.getByRole('menuitem').filter({ hasText: 'Login second' }).click()
    await expect
      .poll(async () => (await space()).identity.claudeAccountIds)
      .toEqual(['first', 'second'])
    await settings
      .getByRole('button', {
        name: t('spaceAccounts.remove', { name: 'Login first' }),
        exact: true
      })
      .click()
    await expect.poll(async () => (await space()).identity.claudeAccountIds).toEqual(['second'])

    const docs = settings.getByRole('switch', { name: 'docs', exact: true })
    await expect(docs).toHaveAttribute('aria-checked', 'false')
    // The off knob stays white in dark, apart from the dark control colour of its track.
    expect(
      await docs.evaluate((toggle) => ({
        knob: getComputedStyle(toggle, '::after').backgroundColor,
        control: getComputedStyle(document.body).getPropertyValue('--control').trim()
      }))
    ).toEqual({ knob: 'rgb(255, 255, 255)', control: '#25283b' })
    await docs.click()
    await expect(docs).toHaveAttribute('aria-checked', 'true')
    await expect.poll(async () => (await space()).mcpServerIds).toEqual(['docs'])

    await settings.getByLabel(t('identity.commitName'), { exact: true }).fill('Default author')
    await settings
      .getByLabel(t('identity.commitEmail'), { exact: true })
      .fill('default@example.com')
    await settings.getByLabel(t('identity.commitEmail'), { exact: true }).press('Enter')
    await expect
      .poll(async () => (await space()).identity)
      .toMatchObject({
        commitName: 'Default author',
        commitEmail: 'default@example.com'
      })

    const name = settings.getByLabel(t('space.name'), { exact: true })
    await name.fill('Home')
    await name.press('Enter')
    await expect.poll(async () => (await space()).name).toBe('Home')
    await expect(settingsNav.getByRole('button', { name: 'Home', exact: true })).toBeVisible()
    expect(await page.evaluate(() => window.moly.getState().then((s) => s.spaces))).toEqual([
      {
        ...before,
        name: 'Home',
        permissionPolicy: 'ask',
        mcpServerIds: ['docs'],
        identity: {
          ...before.identity,
          claudeAccountIds: ['second'],
          commitName: 'Default author',
          commitEmail: 'default@example.com'
        }
      }
    ])
  } finally {
    await close(launched)
  }
})

test('Linear accounts and the disconnected space link use the space accounts', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    await page
      .getByRole('navigation', { name: t('sidebar.label') })
      .getByRole('button', { name: t('settings.title'), exact: true })
      .click()
    await page
      .getByRole('navigation', { name: t('settings.sidebar') })
      .getByRole('button', { name: 'Default', exact: true })
      .click()
    await expect(
      page
        .getByRole('region', { name: t('settings.scopeTitle', { name: 'Default' }), exact: true })
        .getByLabel(t('spaceAccounts.linear'), { exact: true })
    ).toHaveValue('')
    await page
      .getByRole('navigation', { name: t('settings.sidebar') })
      .getByRole('button', { name: t('settings.accounts'), exact: true })
      .click()
    await expect(page.locator('section[aria-label="Linear"]')).toContainText(t('accounts.none'))
    const windowDefault = page.getByRole('switch', {
      name: t('limits.startWindowForNewAccounts'),
      exact: true
    })
    await expect(windowDefault).toHaveAttribute('aria-checked', 'true')
    await windowDefault.click()
    await expect(windowDefault).toHaveAttribute('aria-checked', 'false')
    await expect
      .poll(() =>
        page.evaluate(async () => (await window.moly.getState()).settings.startWindowForNewAccounts)
      )
      .toBe(false)

    await expect(page.getByLabel(t('linear.key.label'), { exact: true })).toHaveAttribute(
      'type',
      'password'
    )
    await page
      .getByRole('navigation', { name: t('settings.sidebar') })
      .getByRole('button', { name: 'Default', exact: true })
      .click()
    await page
      .getByText(t('linear.title'), { exact: true })
      .locator('xpath=ancestor::div[1]')
      .getByRole('button', { name: t('spaceTools.setUp'), exact: true })
      .click()
    await expect(page.getByText(t('linear.key.none'), { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Connect Linear', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: t('ticketSource.identity'), exact: true }).click()
    await expect(page.getByLabel(t('spaceAccounts.linear'), { exact: true })).toHaveValue('')
  } finally {
    await close(launched)
  }
})

test('Higgsfield connections are listed in Accounts and picked in the space', async () => {
  const launched = await launch(async (dir) => {
    const state = defaultState()
    state.higgsfieldAccounts.push({
      id: 'higgsfield',
      label: 'artist@example.test',
      signedOut: true,
      createdAt: '2026-01-01T00:00:00.000Z'
    })
    await mkdir(join(dir, 'user-data'), { recursive: true })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
  })
  const { page } = launched
  try {
    await page
      .getByRole('navigation', { name: t('sidebar.label') })
      .getByRole('button', { name: t('settings.title'), exact: true })
      .click()
    await page
      .getByRole('navigation', { name: t('settings.sidebar') })
      .getByRole('button', { name: t('settings.accounts'), exact: true })
      .click()
    const group = page.locator(`section[aria-label="${t('higgsfield.title')}"]`)
    await expect(group).toContainText('artist@example.test')
    await expect(group).toContainText(t('higgsfield.signedOut'))
    await expect(
      group.getByRole('button', { name: t('higgsfield.add'), exact: true })
    ).toBeVisible()
    await page
      .getByRole('navigation', { name: t('settings.sidebar') })
      .getByRole('button', { name: 'Default', exact: true })
      .click()
    const picker = page
      .getByRole('region', { name: t('settings.scopeTitle', { name: 'Default' }), exact: true })
      .getByRole('combobox', { name: t('spaceAccounts.higgsfield'), exact: true })
    await expect(picker).toHaveValue('')
    await picker.selectOption('higgsfield')
    await expect
      .poll(() => page.evaluate(async () => (await window.moly.getState()).spaces[0].identity))
      .toMatchObject({ higgsfieldAccountId: 'higgsfield' })
  } finally {
    await close(launched)
  }
})
