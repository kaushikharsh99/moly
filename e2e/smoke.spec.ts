import { hashSkillFolder } from '../src/main/skills/content-hash'
import { writeLibraryIndex } from '../src/main/skills/library-index'
import { mkdtempSync, rmSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import { parseChangelog } from '../src/renderer/src/changelog'
import { formatDay } from '../src/renderer/src/format'
import { plural, t } from '../src/renderer/src/strings/t'
import type { AppState, Project } from '../src/shared/types'
import {
  addProjectOnFirstRun,
  answerQuitNow,
  boxOf,
  launchApp,
  launch,
  close,
  openSpace,
  quitCopy,
  quitRunningCopy,
  seedStartAccount,
  TURN,
  waitForAgentStart,
  watchReplies,
  type Launched
} from './launch'
import { fixtureBin, fixturePath } from './host'
import { makeClaudeBase, makeCodexBase } from '../tests/fixtures/config-fixtures'
import { createOwnConfigSet } from '../src/main/config/own-set'
import { solidPng } from '../tests/fixtures/png'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { defaultShortcuts, modBinding } from '../src/shared/shortcuts'
import { hostPlatform } from '../tests/test-home'

// Adds notes-app to the first space and shows that space, where its projects and sessions are.
async function addFixtureProject(page: Page): Promise<Project> {
  const { project, spaceName } = await page.evaluate(async () => {
    const picked = await window.moly.pickRepo()
    if (!picked) throw new Error('The folder picker returned no repository')
    const state = await window.moly.getState()
    const project = await window.moly.addProject({
      repoPath: picked.repoPath,
      spaceId: state.spaces[0].id
    })
    return { project, spaceName: state.spaces[0].name }
  })
  await openSpace(page, spaceName)
  return project
}

test('closing the window keeps the app running; quit exits', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'moly-e2e-'))
  const userData = join(dir, 'user-data')
  const app = await launchApp({
    MOLY_USER_DATA: userData,
    MOLY_WORKTREE_ROOT: join(dir, 'worktrees')
  })
  const pid = app.process().pid

  try {
    expect(await app.evaluate(({ app }) => app.getPath('userData'))).toBe(userData)
    const windowStates = (): Promise<boolean[]> =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.isVisible()))

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())

    await expect.poll(windowStates).toEqual([false])
    expect(await app.evaluate(({ app }) => app.isReady())).toBe(true)

    await quitRunningCopy(app, dir)
  } finally {
    await close({ app, pid, dir })
  }
})

test('quit lists working sessions, Cancel keeps work running, and Quit now remembers it', async () => {
  test.setTimeout(90_000)
  const launched = await launch()
  const { app, page, dir } = launched
  try {
    const project = await addFixtureProject(page)
    const sessionId = await page.evaluate(async (projectId) => {
      const { session } = await window.moly.createTask({
        projectId,
        title: 'Quit work',
        agent: 'claude'
      })
      return session.id
    }, project.id)
    await waitForAgentStart(page, sessionId, TURN)
    const replied = await watchReplies(page)
    await page.evaluate(async (id) => {
      await window.moly.sendPrompt(id, 'HOLD')
      await window.moly.sendPrompt(id, 'queued work')
    }, sessionId)
    await replied(sessionId, TURN)
    const options = await app.evaluate(async ({ app, dialog }) => {
      const shown = new Promise<Electron.MessageBoxOptions>((resolve) => {
        Object.assign(dialog, {
          showMessageBox: async (_window: unknown, options: Electron.MessageBoxOptions) => {
            resolve(options)
            return { response: 2, checkboxChecked: false }
          }
        })
      })
      app.quit()
      return shown
    })
    expect(options.buttons).toEqual([t('quit.soft'), t('quit.now'), t('quit.cancel')])
    expect(options.defaultId).toBe(0)
    expect(options.cancelId).toBe(2)
    expect(options.detail).toContain(t('quit.turn'))
    expect(options.detail).toContain(t('quit.queued.one'))
    expect(await page.evaluate(() => window.moly.getState())).toMatchObject({
      pendingPrompts: expect.arrayContaining([
        expect.objectContaining({ sessionId, text: 'queued work' })
      ])
    })
    await answerQuitNow(app)
    await quitRunningCopy(app, dir, TURN)
    const saved: AppState = JSON.parse(await readFile(join(dir, 'user-data/state.json'), 'utf8'))
    expect(saved.closedByQuit).toBe(true)
    expect(saved.sessions.find(({ id }) => id === sessionId)?.restartWork).toEqual([])
    expect(saved.pendingPrompts.some((prompt) => prompt.text === 'queued work')).toBe(true)
  } finally {
    await close(launched)
  }
})

test('the window stays on its own page and IPC answers only that page with valid requests', async () => {
  const launched = await launch()
  const { app, page, dir } = launched
  try {
    await expect(
      page.evaluate(() => window.moly.updateSettings(JSON.parse('{"keepAwake":"always"}')))
    ).rejects.toThrow(
      t('errors.ipc.invalid', { method: 'updateSettings', name: 'patch.keepAwake' })
    )
    expect((await page.evaluate(() => window.moly.getState())).settings.keepAwake).toBe('agent')

    const navigationPrevented = await app.evaluate(({ BrowserWindow }) => {
      let prevented = false
      BrowserWindow.getAllWindows()[0].webContents.emit('will-navigate', {
        url: 'https://example.com/',
        preventDefault: () => {
          prevented = true
        }
      })
      return prevented
    })
    expect(navigationPrevented).toBe(true)
    expect(await page.evaluate(() => window.open('about:blank') === null)).toBe(true)

    const blank = join(dir, 'blank.html')
    await writeFile(blank, '<!doctype html><title>Other window</title>')
    const answer = await app.evaluate(async ({ app, BrowserWindow }, file) => {
      const other = new BrowserWindow({
        show: false,
        webPreferences: { preload: `${app.getAppPath()}/out/preload/index.js` }
      })
      try {
        await other.loadFile(file)
        return await other.webContents.executeJavaScript(
          'window.moly.getState().then(() => "answered", (error) => error.message)'
        )
      } finally {
        other.destroy()
      }
    }, blank)
    expect(answer).toContain(t('errors.ipc.sender', { method: 'getState' }))
  } finally {
    await close(launched)
  }
})

test('add project, create worktree, chat', async () => {
  const launched = await launch(seedStartAccount)
  const { page } = launched
  try {
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await addProjectOnFirstRun(page)
    await page.getByRole('button', { name: t('project.openFolder'), exact: true }).click()
    await expect(sidebar.getByText('notes-app')).toBeVisible()

    await page
      .getByRole('main')
      .getByRole('button', { name: t('board.newTask'), exact: true })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await dialog.getByLabel(t('newTask.titleLabel')).fill('Add notes')
    await dialog.getByRole('radio', { name: t('vendor.claude') }).check()
    await dialog.getByRole('button', { name: t('newTask.create') }).click()
    await expect(sidebar.getByText('Add notes')).toBeVisible()

    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await expect(composer).toBeFocused()
    await composer.fill('WRITE notes.txt')
    await composer.press('Enter')
    const transcript = page.getByRole('region', { name: t('chat.transcript') })
    await expect(transcript.getByText('echo: WRITE notes.txt')).toBeVisible()
    await expect(sidebar.getByRole('img', { name: t('status.done') })).toBeVisible()
    await composer.fill('QUESTION')
    await composer.press('Enter')
    const recommended = page.getByRole('button', { name: /Yes, file it/ })
    await expect(recommended).toBeVisible()
    await recommended.click()
    await expect(recommended).toHaveCount(0)
    await expect(transcript.getByText('Yes, file it', { exact: true })).toBeVisible()
    await expect(transcript.getByText(/"action":"accept"/)).toBeVisible()
    await composer.fill('QUESTION')
    await composer.press('Enter')
    await page.getByRole('button', { name: t('quickReplies.elsewhere'), exact: true }).click()
    await expect(composer).toBeFocused()
    await expect(recommended).toHaveCount(0)
    const collapsedQuestion = page.getByRole('button', { name: /Claude asks · .* options/ })
    await expect(collapsedQuestion).toBeVisible()
    await collapsedQuestion.click()
    await expect(recommended).toBeVisible()
    await composer.press('Escape')
    await expect(collapsedQuestion).toBeVisible()
    await collapsedQuestion.click()
    await composer.fill('Yes, but without item 6')
    await expect(collapsedQuestion).toBeVisible()
    await composer.evaluate((element) => {
      if (element instanceof HTMLTextAreaElement) element.setSelectionRange(3, 3)
    })
    await collapsedQuestion.click()
    await expect(recommended).toBeVisible()
    await expect(composer).toBeFocused()
    await expect(composer).toHaveValue('Yes, but without item 6')
    expect(
      await composer.evaluate((element) =>
        element instanceof HTMLTextAreaElement ? element.selectionStart : null
      )
    ).toBe(3)
    await composer.fill('')
    await expect(recommended).toBeVisible()
    await composer.press('1')
    await expect(composer).toHaveValue('1')
    await expect(collapsedQuestion).toBeVisible()
    await composer.fill('')
    await expect(collapsedQuestion).toBeVisible()
    await composer.fill('Yes, but without item 6')
    await composer.press('Enter')
    await expect(
      transcript.getByText(/"question_0_custom":"Yes, but without item 6"/)
    ).toBeVisible()
    await expect(collapsedQuestion).toHaveCount(0)
    await composer.fill('AIR')
    await composer.press('Enter')
    await expect(transcript.getByText('root output', { exact: true })).toBeVisible()
    await expect(transcript.getByText('child output', { exact: true })).toHaveCount(0)
    await transcript.getByRole('button', { expanded: false, name: /step/ }).last().click()
    await expect(transcript.getByText('Check output', { exact: true })).toBeVisible()
    await expect(transcript.getByText('ok', { exact: true })).toBeVisible()
    await sidebar.getByRole('button', { name: t('sidebar.boardAll'), exact: true }).click()
    await sidebar.getByRole('button', { name: t('settings.title'), exact: true }).click()
    await page
      .getByRole('navigation', { name: t('settings.sidebar') })
      .getByRole('button', { name: 'Default', exact: true })
      .click()
    await page
      .getByRole('radiogroup', { name: t('settings.permissions'), exact: true })
      .getByRole('radio', { name: t('permissionModes.ask.name'), exact: true })
      .click()
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const state = await window.moly.getState()
          return {
            policy: state.spaces[0].permissionPolicy,
            sessions: state.sessions.map((s) => s.policy)
          }
        })
      )
      .toEqual({ policy: 'ask', sessions: ['ask'] })
  } finally {
    await close(launched)
  }
})

test('board is home: Allow from the board, rail', async () => {
  const launched = await launch()
  const { app, page } = launched
  try {
    const project = await addFixtureProject(page)
    const spaceId = project.spaceId
    const sessionId = await page.evaluate(async (projectId) => {
      const { session } = await window.moly.createTask({
        projectId,
        title: 'Add notes',
        agent: 'claude'
      })
      return session.id
    }, project.id)
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await sidebar.getByRole('button', { name: t('sidebar.boardAll'), exact: true }).click()
    const strip = page.getByRole('region', { name: t('board.needsYou') })

    await page.evaluate(
      async (ids) => {
        await window.moly.updateSpace(ids.spaceId, { permissionPolicy: 'ask' })
        await window.moly.sendPrompt(ids.sessionId, 'PERMISSION')
      },
      { spaceId, sessionId }
    )
    await expect(strip.getByRole('img', { name: t('status.waiting') })).toBeVisible()
    await expect(strip).toContainText('Add notes')
    await expect(strip.getByRole('button', { name: t('board.deny') })).toBeVisible()
    await expect(strip.getByRole('button', { name: t('needsYou.seeResult') })).toHaveCount(0)

    await strip.getByRole('button', { name: t('board.allow') }).click()
    await expect(strip.getByRole('article')).toHaveCount(0)

    await openSpace(page, 'Default')
    const transcript = page.getByRole('region', { name: t('chat.transcript') })
    await expect(transcript.getByText('allow', { exact: true })).toBeVisible()

    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await composer.fill('PERMISSION')
    await composer.press('Enter')
    await expect(page.getByRole('group', { name: t('permission.label') })).toBeVisible()
    await composer.fill('use rg')
    await composer.press('Enter')
    await expect(transcript.getByText('reject', { exact: true })).toBeVisible()
    // The reason is steered into the denied turn, or starts the next one when that turn already ended.
    await expect(transcript.getByText('use rg', { exact: true })).toBeVisible()

    const boardItem = sidebar.getByRole('button', {
      name: t('sidebar.placeNeedsYou', { name: t('sidebar.boardAll') }),
      exact: true
    })
    await page.evaluate((id) => window.moly.sendPrompt(id, 'PERMISSION'), sessionId)
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('moly:respondPermission')
      ipcMain.handle(
        'moly:respondPermission',
        () =>
          new Promise((_resolve, reject) => Object.assign(globalThis, { rejectPermission: reject }))
      )
    })
    await boardItem.click()
    await strip.getByRole('button', { name: t('board.deny') }).click()
    await strip.getByRole('button', { name: t('needsYou.denyWithoutReason') }).click()
    await sidebar.getByRole('button', { name: t('settings.title'), exact: true }).click()
    await expect.poll(() => app.evaluate(() => 'rejectPermission' in globalThis)).toBe(true)
    await app.evaluate(() =>
      (globalThis as { rejectPermission?: (error: Error) => void }).rejectPermission?.(
        new Error('Permission response failed')
      )
    )
    await page.getByRole('button', { name: t('settings.close'), exact: true }).click()
    await boardItem.click()
    await expect(strip.getByRole('listitem')).toContainText('Permission response failed')
    await expect(
      page.getByRole('alert').filter({ hasText: 'Permission response failed' })
    ).toHaveCount(0)

    await page.getByRole('button', { name: t('sidebar.collapse') }).click()
    const rail = page.getByRole('navigation', { name: t('sidebar.rail') })
    await expect(rail).toBeVisible()
    expect((await rail.boundingBox())?.width).toBe(84)
    const geometry = await rail.evaluate((nav) => {
      const railBox = nav.getBoundingClientRect()
      const tiles = [...nav.querySelectorAll<HTMLElement>('.rail-item')]
      return {
        tiles: tiles.map((tile) => {
          const box = tile.getBoundingClientRect()
          return {
            width: box.width,
            height: box.height,
            centred: Math.abs(box.x + box.width / 2 - railBox.x - railBox.width / 2) < 1,
            belowTitle: box.top >= 52
          }
        }),
        icons: [...nav.querySelectorAll('.rail-item > .lucide, .rail-item > .space-glyph')].map(
          (icon) => {
            const box = icon.getBoundingClientRect()
            return [box.width, box.height]
          }
        ),
        indicators: [...nav.querySelectorAll('.badge, .rail-mark')].map((indicator) => {
          const tile = indicator.closest('.rail-item')
          if (!tile) throw new Error('Missing indicator tile')
          const box = indicator.getBoundingClientRect()
          const parent = indicator.matches('.badge') ? railBox : tile.getBoundingClientRect()
          return {
            contained:
              box.left >= parent.left &&
              box.right <= parent.right &&
              box.top >= parent.top &&
              box.bottom <= parent.bottom,
            height: box.height
          }
        }),
        separators: [...nav.querySelectorAll('.bg-line')].map(
          (separator) => separator.getBoundingClientRect().width
        ),
        gap: tiles[1].getBoundingClientRect().top - tiles[0].getBoundingClientRect().bottom
      }
    })
    expect(geometry.tiles.length).toBeGreaterThan(4)
    for (const tile of geometry.tiles) {
      expect(tile).toEqual({ width: 36, height: 36, centred: true, belowTitle: true })
    }
    for (const icon of geometry.icons) expect(icon).toEqual([18, 18])
    expect(geometry.indicators.length).toBeGreaterThanOrEqual(2)
    for (const indicator of geometry.indicators) {
      expect(indicator.contained).toBe(true)
      expect([16, 20]).toContain(indicator.height)
    }
    expect(geometry.separators).toEqual([36, 36])
    expect(geometry.gap).toBe(17)
    const settingsBottomGap = await rail
      .getByRole('button', { name: t('settings.title'), exact: true })
      .evaluate((button) => {
        const nav = button.closest('nav')
        if (!nav) throw new Error('Missing sidebar rail')
        return nav.getBoundingClientRect().bottom - button.getBoundingClientRect().bottom
      })
    expect(settingsBottomGap).toBe(8)
    const expand = page.getByRole('button', { name: t('sidebar.expand') })
    const board = rail.getByRole('button', {
      name: t('sidebar.placeNeedsYou', { name: t('sidebar.board') }),
      exact: true
    })
    expect((await expand.boundingBox())?.y).toBeLessThan((await board.boundingBox())?.y ?? 0)
    await expect(
      rail.getByRole('button', {
        name: t('sidebar.placeNeedsYou', { name: 'Default' }),
        exact: true
      })
    ).toBeVisible()
    await expect(
      rail.getByRole('button', {
        name: t('sidebar.placeNeedsYou', { name: t('sidebar.board') }),
        exact: true
      })
    ).toHaveAttribute('aria-current', 'page')
    await expect
      .poll(() =>
        page.evaluate(async () => (await window.moly.getState()).settings.sidebarCollapsed)
      )
      .toBe(true)
  } finally {
    await close(launched)
  }
})

test('queued prompts can be edited, reordered, deleted and steered while a turn runs', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    const project = await addFixtureProject(page)
    const sessionId = await page.evaluate(async (projectId) => {
      const { session } = await window.moly.createTask({
        projectId,
        title: 'Queue work',
        agent: 'claude'
      })
      return session.id
    }, project.id)
    await openSpace(page, 'Default')
    await page.evaluate(async (id) => {
      await window.moly.sendPrompt(id, 'HOLD')
      await window.moly.sendPrompt(id, 'first queued')
      await window.moly.sendPrompt(id, 'second queued')
      await window.moly.sendPrompt(id, '/goal finish')
    }, sessionId)
    const queue = page.getByRole('region', { name: t('queue.label') })
    await expect(queue.getByRole('listitem')).toHaveCount(3)
    const first = queue.getByRole('listitem').first()
    await first.getByRole('button', { name: t('queue.edit'), exact: true }).click()
    const edit = first.getByRole('textbox', { name: t('queue.edit') })
    await expect(edit).toBeFocused()
    await edit.fill(Array.from({ length: 12 }, (_, index) => `Step ${index + 1}`).join('\n'))
    await expect
      .poll(() => edit.evaluate((field) => field.clientHeight >= field.scrollHeight))
      .toBe(true)
    await edit.fill('edited first')
    await first.getByRole('button', { name: t('queue.save'), exact: true }).click()
    const second = queue.getByRole('listitem').filter({ hasText: 'second queued' })
    await second.getByRole('button', { name: t('queue.up') }).click()
    await expect(queue.getByRole('listitem').first()).toContainText('second queued')
    await second.getByRole('button', { name: t('queue.down') }).click()
    await expect(queue.getByRole('listitem').first()).toContainText('edited first')
    await second
      .getByRole('button', { name: t('queue.drag') })
      .dragTo(queue.getByRole('listitem').filter({ hasText: 'edited first' }))
    await expect(queue.getByRole('listitem').first()).toContainText('second queued')
    await second
      .getByRole('button', { name: t('queue.drag') })
      .dragTo(queue.getByRole('listitem').filter({ hasText: 'edited first' }))
    await expect(queue.getByRole('listitem').first()).toContainText('edited first')
    await second.getByRole('button', { name: t('queue.delete') }).click()
    await expect(queue.getByRole('listitem')).toHaveCount(2)
    await expect(
      queue
        .getByRole('listitem')
        .filter({ hasText: '/goal finish' })
        .getByRole('button', { name: t('queue.steer'), exact: true })
    ).toHaveCount(0)
    await queue
      .getByRole('listitem')
      .filter({ hasText: 'edited first' })
      .getByRole('button', { name: t('queue.steer'), exact: true })
      .click()
    await expect(queue.getByRole('listitem')).toHaveCount(1)
    await expect(
      page
        .getByRole('region', { name: t('chat.transcript') })
        .getByText('edited first', { exact: true })
    ).toBeVisible()
    await page.setViewportSize({ width: 960, height: 720 })
    await page.evaluate(async (id) => {
      await window.moly.sendPrompt(id, 'x'.repeat(600))
    }, sessionId)
    await expect(queue.getByRole('listitem')).toHaveCount(2)
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true)
  } finally {
    await close(launched)
  }
})

test('Settings shows build details and opens the same changelog as Help', async () => {
  const launched = await launch()
  const { page, app } = launched
  try {
    const about = await page.evaluate(() => window.moly.getAbout())
    expect(about.version).toBe(await app.evaluate(({ app }) => app.getVersion()))
    expect(about.builtAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(about.changelog).toContain('0.1.0')
    await page
      .getByRole('button', { name: t('settings.aboutVersion', { version: about.version }) })
      .click()
    const label = t('settings.build', {
      version: about.version,
      builtAt: formatDay(about.builtAt)
    })
    await expect(page.getByText(label, { exact: true })).toBeVisible()
    await page
      .getByRole('region', { name: t('settings.about') })
      .getByRole('button', { name: t('settings.openChangelog'), exact: true })
      .click()
    const entry = parseChangelog(about.changelog)[0]
    const firstChange = entry.groups[0].changes[0].text
    const changelog = page.getByRole('region', { name: t('settings.changelog') })
    await expect(changelog).toBeVisible()
    await expect(changelog).toContainText(entry.version)
    await expect(changelog).toContainText(firstChange)
    await page.getByRole('button', { name: t('settings.close'), exact: true }).click()
    await page.getByRole('button', { name: t('sidebar.boardAll'), exact: true }).click()
    await app.evaluate(
      ({ Menu }, labels) => {
        const help = Menu.getApplicationMenu()?.items.find((item) => item.label === labels.help)
        const changelog = help?.submenu?.items.find((item) => item.label === labels.changelog)
        if (!changelog) throw new Error('Changelog menu item missing')
        changelog.click()
      },
      { help: t('settings.help'), changelog: t('settings.changelog') }
    )
    await expect(changelog).toBeVisible()
    await expect(changelog).toContainText(entry.version)
    await expect(changelog).toContainText(firstChange)
  } finally {
    await close(launched)
  }
})

// Adds notes-app and a Claude task named title, then opens its chat from the space tab once its
// agent has started. With a prompt, the space asks for permission first and the prompt is sent
// before the chat opens.
async function openChat(page: Page, title: string, prompt?: string): Promise<void> {
  const project = await addFixtureProject(page)
  const sessionId = await page.evaluate(
    async ({ title, prompt, projectId, spaceId }) => {
      const { session } = await window.moly.createTask({
        projectId,
        title,
        agent: 'claude'
      })
      if (prompt) {
        await window.moly.updateSpace(spaceId, { permissionPolicy: 'ask' })
        await window.moly.sendPrompt(session.id, prompt)
      }
      return session.id
    },
    { title, prompt, projectId: project.id, spaceId: project.spaceId }
  )
  await openSpace(page, 'Default')
  await waitForAgentStart(page, sessionId)
}

const closeFromMenu = (app: ElectronApplication): Promise<void> =>
  app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById('close')?.click())

function sidebarSessions(page: Page): Locator {
  return page
    .getByRole('navigation', { name: t('sidebar.label') })
    .getByRole('button', { name: t('board.openSession', { agent: t('vendor.claude') }) })
}

async function createAnotherSession(page: Page, app: ElectronApplication): Promise<void> {
  const id = await page.evaluate(async () => {
    const state = await window.moly.getState()
    return (await window.moly.createSession({ taskId: state.tasks[0].id, agent: 'claude' })).session
      .id
  })
  await app.evaluate(
    ({ BrowserWindow }, sessionId) =>
      BrowserWindow.getAllWindows()[0].webContents.send('moly:event', {
        type: 'focus-session',
        sessionId
      }),
    id
  )
}

test('a waiting question survives killing Moly and its answer resumes the same session', async () => {
  const launched = await launch()
  const { app, page, dir } = launched
  let restarted: ElectronApplication | undefined
  try {
    await openChat(page, 'Waiting question', 'QUESTION')
    await expect(page.getByRole('button', { name: /Yes, file it/ })).toBeVisible()
    const sessionId = await page.evaluate(async () => (await window.moly.getState()).sessions[0].id)
    const child = app.process()
    const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()))
    child.kill('SIGKILL')
    await exited
    restarted = await launchApp({
      MOLY_USER_DATA: join(dir, 'user-data'),
      MOLY_WORKTREE_ROOT: join(dir, 'worktrees')
    })
    const reopened = await restarted.firstWindow()
    const reply = reopened.getByRole('button', { name: /Yes, file it/ })
    await expect(reply).toBeVisible()
    await expect(reopened.getByRole('img', { name: t('status.waiting') }).first()).toBeVisible()
    await reply.click()
    await expect(reply).toHaveCount(0)
    const answer = 'Answer to your question "File the issue?": Yes, file it'
    await expect(reopened.getByText(`echo: ${answer}`, { exact: true })).toBeVisible()
    const state = await reopened.evaluate(() => window.moly.getState())
    expect(state.sessions.map(({ id }) => id)).toEqual([sessionId])
    expect(state.sessions[0].pendingQuestion).toBeUndefined()
  } finally {
    if (restarted) await quitCopy(restarted, dir)
    await close(launched)
  }
})

test('the last session reopens after relaunch without title bar tabs', async () => {
  const launched = await launch()
  const { app, page, dir } = launched
  let restarted: ElectronApplication | undefined
  try {
    const bounds = await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      return { content: window.getContentBounds(), window: window.getBounds() }
    })
    expect(bounds.content).toEqual(bounds.window)
    await openChat(page, 'Saved session', 'hi')
    await expect(page.getByText('echo: hi', { exact: true })).toBeVisible()
    await expect(page.getByRole('tablist')).toHaveCount(0)
    await quitCopy(app, dir)
    restarted = await launchApp({
      MOLY_USER_DATA: join(dir, 'user-data'),
      MOLY_WORKTREE_ROOT: join(dir, 'worktrees')
    })
    const relaunched = restarted
    const reopened = await relaunched.firstWindow()
    await expect(reopened.getByText('echo: hi', { exact: true })).toBeVisible()
    const startedSessions = (): Promise<number> =>
      reopened.evaluate(
        async () => Object.keys((await window.moly.getPendingAttention()).steering ?? {}).length
      )
    await expect(reopened.getByRole('textbox', { name: t('chat.composerLabel') })).toBeVisible()
    await expect(reopened.getByRole('tablist')).toHaveCount(0)
    await expect.poll(startedSessions).toBe(1)
    await closeFromMenu(relaunched)
    await expect
      .poll(() =>
        relaunched.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())
      )
      .toBe(false)
  } finally {
    if (restarted) await quitCopy(restarted, dir)
    await close(launched)
  }
})

test('a project gets its orchestrator when it is added and again on start', async () => {
  const launched = await launch()
  const { app, page, dir } = launched
  let restarted: ElectronApplication | undefined
  try {
    const project = await addFixtureProject(page)
    const file = join(dir, 'user-data', 'orchestrators', `${project.id}.json`)
    const orchestratorOf = async (): Promise<unknown> =>
      JSON.parse(await readFile(file, 'utf8').catch(() => 'null'))
    await expect.poll(orchestratorOf).toMatchObject({ projectId: project.id })
    await quitCopy(app, dir)
    await rm(file)
    restarted = await launchApp({
      MOLY_USER_DATA: join(dir, 'user-data'),
      MOLY_WORKTREE_ROOT: join(dir, 'worktrees')
    })
    await expect.poll(orchestratorOf).toMatchObject({ projectId: project.id })
  } finally {
    if (restarted) await quitCopy(restarted, dir)
    await close(launched)
  }
})

test('work completed in a hidden window remains unread until the chat is viewed', async () => {
  const launched = await launch()
  const { app, page } = launched
  try {
    await openChat(page, 'Unseen completion')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide())
    const id = await page.evaluate(async () => (await window.moly.getState()).sessions[0].id)
    await page.evaluate((sessionId) => window.moly.sendPrompt(sessionId, 'hi'), id)
    const unread = (): Promise<boolean | undefined> =>
      page.evaluate(
        async (sessionId) =>
          (await window.moly.getState()).sessions.find(({ id }) => id === sessionId)?.unread,
        id
      )
    await expect.poll(unread).toBe(true)
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      window.showInactive()
      window.webContents.send('moly:event', {
        type: 'window',
        fullScreen: window.isFullScreen(),
        active: true
      })
    })
    await expect.poll(unread).toBe(false)
  } finally {
    await close(launched)
  }
})

test('a renderer reload restores the permission on the board and in its chat', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    await openChat(page, 'Reload permissions', 'PERMISSION')
    await expect(page.getByRole('group', { name: t('permission.label') })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('group', { name: t('permission.label') })).toBeVisible()
    await page
      .getByRole('navigation', { name: t('sidebar.label') })
      .getByRole('button', {
        name: t('sidebar.placeNeedsYou', { name: t('sidebar.boardAll') }),
        exact: true
      })
      .click()
    const strip = page.getByRole('region', { name: t('board.needsYou') })
    await expect(strip.getByRole('button', { name: t('board.allow'), exact: true })).toBeVisible()
    await openSpace(page, 'Default')
    await expect(page.getByRole('group', { name: t('permission.label') })).toBeVisible()
    await page.keyboard.press('a')
    await expect(
      page.getByRole('region', { name: t('chat.transcript') }).getByText('allow', { exact: true })
    ).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('task creation from the sidebar focuses the new chat', async () => {
  const launched = await launch(seedStartAccount)
  const { page } = launched
  try {
    await addFixtureProject(page)
    await page.getByRole('button', { name: t('sidebar.addTask', { project: 'notes-app' }) }).click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await expect(dialog.getByLabel(t('newTask.titleLabel'))).toHaveValue('')
    await expect(dialog.getByRole('radiogroup', { name: t('newTask.account') })).toContainText(
      'Test account'
    )
    await dialog.getByRole('button', { name: t('newTask.create') }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('textbox', { name: t('chat.composerLabel') })).toBeFocused()
    const task = await page.evaluate(async () => (await window.moly.getState()).tasks[0])
    await page.getByRole('textbox', { name: t('chat.composerLabel') }).fill('Name this task')
    await page.getByRole('textbox', { name: t('chat.composerLabel') }).press('Enter')
    await expect
      .poll(() => page.evaluate(async () => (await window.moly.getState()).tasks[0].title))
      .toBe('Name this task')
    const saved = await page.evaluate(async () => (await window.moly.getState()).tasks[0])
    expect(saved.branch).toBe(task.branch)
    expect(saved.worktreePath).toBe(task.worktreePath)
    expect(
      await page.evaluate(async () => (await window.moly.getState()).sessions[0].accountId)
    ).toBe('start-account')
  } finally {
    await close(launched)
  }
})

test('New task dialog keeps Tab inside, closes on Escape from anywhere and returns focus', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    await addFixtureProject(page)
    const opener = page.getByRole('button', { name: t('board.newTask'), exact: true }).first()
    await opener.click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await expect(dialog.getByLabel(t('newTask.titleLabel'))).toBeFocused()

    const focusIsInDialog = (): Promise<boolean> =>
      page.evaluate(() => document.activeElement?.closest('dialog') != null)
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key)
      expect(await focusIsInDialog()).toBe(true)
    }

    await dialog.getByRole('heading', { name: t('newTask.title') }).click()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
  } finally {
    await close(launched)
  }
})

test('the New worktree dialog closes and opens the new chat while its agent is still starting', async () => {
  const launched = await launch(seedStartAccount)
  const { page, hold } = launched
  try {
    await openChat(page, 'Open chat')
    await writeFile(hold, '')

    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await sidebar
      .getByRole('button', { name: t('sidebar.addTask', { project: 'notes-app' }) })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await dialog.getByLabel(t('newTask.titleLabel')).fill('Slow start')
    await dialog.locator('button[type="submit"]').click()

    // The held agent has not initialized, yet the task is saved and opened.
    await expect(dialog).toBeHidden()
    await expect(sidebar.getByText('Slow start')).toBeVisible()
    await expect(page.getByRole('banner')).toContainText('Slow start')

    await rm(hold)
    const sessionId = await page.evaluate(
      async () => (await window.moly.getState()).sessions.at(-1)?.id ?? ''
    )
    await waitForAgentStart(page, sessionId)
  } finally {
    await close(launched)
  }
})

test('A and D answer the permission card only while no dialog is open', async () => {
  const launched = await launch(seedStartAccount)
  const { page } = launched
  try {
    await openChat(page, 'Add notes', 'PERMISSION')
    await expect(page.getByRole('group', { name: t('permission.label') })).toBeVisible()

    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await sidebar
      .getByRole('button', { name: t('sidebar.addTask', { project: 'notes-app' }) })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await dialog.getByRole('radio', { name: t('vendor.claude') }).focus()
    await page.keyboard.press('a')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await page.keyboard.press('d')

    const transcript = page.getByRole('region', { name: t('chat.transcript') })
    await expect(transcript.getByText('reject', { exact: true })).toBeVisible()
    await expect(transcript.getByText('allow', { exact: true })).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('a long Always allow command stays inside the permission card at 960 px', async () => {
  const launched = await launch()
  const { page, app } = launched
  try {
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setContentSize(960, 600)
    )
    const command =
      'git log --oneline --graph --decorate --all --since=2025-01-01 --author=someone@example.com --format=%H -- src/main/agents src/renderer/src/components'
    await openChat(page, 'Add notes', `ALWAYS ${command}`)

    const card = page.getByRole('group', { name: t('permission.label') })
    const allow = card.getByRole('button', { name: t('permission.allow'), exact: true })
    const always = card.getByRole('button', {
      name: t('permission.alwaysAllow.claude', { title: command })
    })
    const deny = card.getByRole('button', { name: t('permission.deny'), exact: true })
    const [cardBox, allowBox, alwaysBox, denyBox] = await Promise.all(
      [card, allow, always, deny].map(boxOf)
    )
    expect(new Set([allowBox, alwaysBox, denyBox].map((box) => Math.round(box.y))).size).toBe(1)
    expect(denyBox.x + denyBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width)
    await expect(always).toHaveAttribute(
      'title',
      t('permission.alwaysAllow.claude', { title: command })
    )
  } finally {
    await close(launched)
  }
})

test('the model picker resets search and keeps effort options within its bounds', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    await openChat(page, 'Add notes')
    const picker = page.getByRole('button', { name: t('model.label') })
    await picker.click()
    const search = page.getByRole('searchbox', { name: t('model.search') })
    await search.fill('sma')
    await page.keyboard.press('Escape')
    await picker.click()

    await expect(search).toHaveValue('')
    const dialog = page.getByRole('dialog', { name: t('model.label') })
    await expect(dialog).not.toContainText('Default')
    await expect(picker).toContainText('Big')
    await expect(picker.locator('.agent-logo')).toBeVisible()
    const effort = dialog.getByRole('group', { name: t('model.effort') })
    await expect(effort.getByRole('button')).toHaveCount(6)
    const layout = await dialog.evaluate(async (element) => {
      await Promise.all(element.getAnimations().map(({ finished }) => finished))
      const bounds = element.getBoundingClientRect()
      const options = [...element.querySelectorAll('[aria-pressed]')]
      return {
        width: bounds.width,
        count: options.length,
        fits: options.every((option) => {
          const rect = option.getBoundingClientRect()
          return rect.left >= bounds.left && rect.right <= bounds.right
        })
      }
    })
    expect(layout.width).toBe(340)
    expect(layout.count).toBeGreaterThan(0)
    expect(layout.fits).toBe(true)
    const [labelBox, groupBox, ...effortBoxes] = await Promise.all(
      [
        dialog.getByText(t('model.effort'), { exact: true }),
        effort,
        ...(await effort.getByRole('button').all())
      ].map(boxOf)
    )
    expect(groupBox.x - (labelBox.x + labelBox.width)).toBeCloseTo(8)
    for (const box of effortBoxes) {
      expect(box.y + box.height / 2).toBeCloseTo(labelBox.y + labelBox.height / 2)
    }
    await effort.getByRole('button', { name: 'Ultra' }).click()
    await expect(picker).toContainText('Ultra')
  } finally {
    await close(launched)
  }
})

test('Close preserves the selected session while a dialog is open', async () => {
  const launched = await launch()
  const { app, page } = launched
  try {
    await openChat(page, 'Behind the dialog')
    const session = sidebarSessions(page).first().locator('..')
    await page
      .getByRole('navigation', { name: t('sidebar.label') })
      .getByRole('button', { name: t('sidebar.addTask', { project: 'notes-app' }) })
      .click()
    const dialog = page.getByRole('dialog', { name: t('newTask.title') })
    await expect(dialog).toBeVisible()

    await closeFromMenu(app)
    await expect(session).toHaveClass(/is-selected/)
    expect(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())
    ).toBe(true)

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await closeFromMenu(app)
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()))
      .toBe(false)
  } finally {
    await close(launched)
  }
})

test('a prompt that fails to send stays in the composer', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    await openChat(page, 'Missing folder')
    const worktree = await page.evaluate(
      async () => (await window.moly.getState()).tasks[0].worktreePath
    )
    rmSync(worktree, { recursive: true, force: true })

    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await pickImage(page)
    await composer.pressSequentially('keep this text')
    await composer.press('Enter')
    await expect(
      page.getByRole('alert').filter({ hasText: t('errors.taskFolderMissing', { path: worktree }) })
    ).toBeVisible()
    await expect(composer).toHaveValue('[Image #1] keep this text')
    await expect(thumbnails(page)).toHaveCount(1)
  } finally {
    await close(launched)
  }
})

test('an unsent draft stays with its session when the selection changes', async () => {
  const launched = await launch()
  const { app, page } = launched
  try {
    await openChat(page, 'Draft one')
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await pickImage(page)
    await composer.pressSequentially('draft for one')

    await createAnotherSession(page, app)
    await expect(sidebarSessions(page).nth(1).locator('..')).toHaveClass(/is-selected/)
    await expect(composer).toHaveValue('')
    await composer.fill('draft for two')

    await sidebarSessions(page).nth(0).click()
    await expect(composer).toHaveValue('[Image #1] draft for one')
    await expect(composer).toBeFocused()
    await expect(thumbnails(page)).toHaveCount(1)
    await sidebarSessions(page).nth(1).click()
    await expect(composer).toHaveValue('draft for two')
    await expect(composer).toBeFocused()
    await expect(thumbnails(page)).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('a failed CLI version read stays visible after another selection', async () => {
  const launched = await launch()
  const { app, page } = launched
  try {
    await openChat(page, 'Unreadable CLI')
    await app.evaluate(
      ({ ipcMain }, message) => {
        ipcMain.removeHandler('moly:getCliCheck')
        ipcMain.handle('moly:getCliCheck', () => {
          throw new Error(message)
        })
      },
      t('errors.cliVersionFailed', { bin: 'claude' })
    )
    await page.reload()

    await expect(page.getByRole('textbox', { name: t('chat.composerLabel') })).toBeVisible()
    const about = page.getByRole('button', { name: /^About Moly / })
    await about.click()
    await expect(page.getByText(t('errors.cliVersionFailed', { bin: 'claude' }))).toBeVisible()
    await page.getByRole('button', { name: t('settings.close'), exact: true }).click()
    await page.getByRole('button', { name: t('sidebar.boardAll'), exact: true }).click()
    await openSpace(page, 'Default')
    await about.click()
    await expect(page.getByText(t('errors.cliVersionFailed', { bin: 'claude' }))).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('Close returns from Settings to the previous session or Board', async () => {
  const launched = await launch()
  const { app, page } = launched
  try {
    await openChat(page, 'Back from settings')
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    const settings = sidebar.getByRole('button', { name: t('settings.title'), exact: true })
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    const windowVisible = (): Promise<boolean> =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())

    await settings.click()
    await expect(composer).toHaveCount(0)
    await expect(page.getByRole('button', { name: t('settings.back'), exact: true })).toHaveCount(0)
    const settingsNav = page.getByRole('navigation', { name: t('settings.sidebar') })
    const openChangelog = page.getByRole('button', {
      name: t('settings.openChangelog'),
      exact: true
    })
    await page.getByRole('button', { name: /^About Moly / }).click()
    await openChangelog.click()
    await page.getByRole('button', { name: t('settings.back'), exact: true }).click()
    await openChangelog.click()
    await page.getByRole('button', { name: t('settings.back'), exact: true }).focus()
    await page.keyboard.press(modBinding(hostPlatform, '['))
    await expect(page.getByRole('button', { name: t('settings.back'), exact: true })).toHaveCount(0)
    await settingsNav.getByRole('button', { name: t('settings.agents'), exact: true }).click()
    const settingsInput = page.getByLabel(t('settings.idleReaperMinutes'), { exact: true })
    await settingsInput.focus()
    await page.keyboard.press('Escape')
    await expect(settingsInput).not.toBeFocused()
    await expect(composer).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(composer).toBeVisible()

    await settings.click()
    await expect(settingsNav).toBeVisible()
    await closeFromMenu(app)
    await expect(composer).toBeVisible()
    await expect(sidebarSessions(page).first().locator('..')).toHaveClass(/is-selected/)
    expect(await windowVisible()).toBe(true)

    await page.getByRole('button', { name: t('sidebar.boardAll'), exact: true }).click()
    await settings.click()
    await expect(settingsNav).toBeVisible()
    await closeFromMenu(app)
    await expect(
      sidebar.getByRole('button', { name: t('sidebar.boardAll'), exact: true })
    ).toHaveClass(/is-selected/)
    expect(await windowVisible()).toBe(true)
  } finally {
    await close(launched)
  }
})

async function launchTwoClaudeAccounts(
  fakeFile: 'fake-limit' | 'fake-usage',
  content: string,
  tweak: (state: AppState) => void = () => {}
): Promise<{ launched: Launched; accountB: string }> {
  let accountB = ''
  const launched = await launch(async (dir) => {
    const root = join(dir, 'accounts')
    const base = join(dir, 'claude-base')
    const state = defaultState()
    for (const id of ['A', 'B']) {
      const configDir = join(root, id)
      await mkdir(configDir, { recursive: true })
      state.aiAccounts.push({
        id,
        vendor: 'claude',
        label: id,
        configDir,
        email: null,
        createdAt: new Date().toISOString()
      })
      await writeFile(join(configDir, '.stub-status.json'), JSON.stringify({ loggedIn: true }))
      if (id === 'A') await writeFile(join(configDir, fakeFile), content)
      else accountB = configDir
    }
    state.spaces[0].identity.claudeAccountIds = ['A', 'B']
    await mkdir(base, { recursive: true })
    await mkdir(join(dir, 'user-data'), { recursive: true })
    tweak(state)
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
    return {
      MOLY_ACCOUNTS_ROOT: root,
      MOLY_CLAUDE_BASE: base,
      MOLY_RESOLVING_SHELL_ENV: '1',
      PATH: fixturePath([fixtureBin()])
    }
  })
  return { launched, accountB }
}

test('a Grok session runs in a space with a Grok account', async () => {
  let accountDir = ''
  let molyHome = ''
  const launched = await launch(async (dir) => {
    molyHome = join(dir, 'moly')
    accountDir = join(dir, 'grok-account')
    await mkdir(accountDir, { recursive: true })
    await writeFile(join(accountDir, 'auth.json'), '{}')
    const state = defaultState()
    state.aiAccounts.push({
      id: 'G',
      vendor: 'grok',
      label: 'G',
      configDir: accountDir,
      email: null,
      createdAt: new Date().toISOString()
    })
    state.spaces[0].identity.grokAccountId = 'G'
    state.spaces.push({
      ...state.spaces[0],
      id: 'bare',
      name: 'Bare',
      identity: { ...state.spaces[0].identity, grokAccountId: null }
    })
    await mkdir(join(dir, 'user-data'), { recursive: true })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
    return { MOLY_HOME: molyHome, MOLY_ACCOUNTS_ROOT: join(dir, 'accounts') }
  })
  try {
    const { page } = launched
    const project = await addFixtureProject(page)
    const spaceId = project.spaceId
    const { task } = await page.evaluate(
      (projectId) => window.moly.createTask({ projectId, title: 'Grok', agent: 'claude' }),
      project.id
    )
    await page
      .getByRole('button', { name: t('sidebar.addSession', { task: task.title }), exact: true })
      .first()
      .click()
    const menu = page.getByRole('menu', { name: t('newSession.title', { task: task.title }) })
    await expect(menu).toBeVisible()
    expect(await menu.evaluate((element) => element.matches(':popover-open'))).toBe(true)
    const bounds = await menu.boundingBox()
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
    if (!bounds) throw new Error('Missing new session menu bounds')
    expect(await menu.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
    expect(
      await menu
        .locator('.new-session-heading')
        .evaluate((element) => element.scrollWidth <= element.clientWidth)
    ).toBe(true)
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.y).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width)
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height)
    const grok = page.getByRole('menuitem', { name: /^Grok/ })
    await expect(grok).toBeEnabled()
    const details = grok.locator('.new-session-details')
    const nameBounds = await details.locator(':scope > span').first().boundingBox()
    const accountBounds = await details.locator(':scope > span').last().boundingBox()
    if (!nameBounds || !accountBounds) throw new Error('Missing agent or account details')
    expect(accountBounds.y).toBeGreaterThanOrEqual(nameBounds.y + nameBounds.height)
    await grok.click()
    await expect(
      page
        .getByRole('main')
        .getByRole('img', { name: t('vendor.grok'), exact: true })
        .first()
    ).toBeVisible()
    const session = (await page.evaluate(() => window.moly.getState())).sessions.find(
      ({ agent }) => agent === 'grok'
    )
    if (!session) throw new Error('No Grok session was created')
    const env = async (name: string): Promise<void> => {
      await page.evaluate(
        ([id, text]) => window.moly.sendPrompt(id, text),
        [session.id, `ENV ${name}`]
      )
    }
    await env('HOME')
    await expect(
      page.getByText(`env:HOME=${join(molyHome, 'homes', spaceId)}`, { exact: true })
    ).toBeVisible()
    await env('GROK_HOME')
    await expect(page.getByText(`env:GROK_HOME=${accountDir}`, { exact: true })).toBeVisible()
    await env('CLAUDE_CONFIG_DIR')
    await expect(page.getByText('env:CLAUDE_CONFIG_DIR=unset', { exact: true })).toBeVisible()

    const bareRepo = join(launched.dir, 'bare-app')
    const gitEnv = fixtureGitEnv(launched.dir)
    await runGit(gitEnv, launched.dir, 'init', '-b', 'main', bareRepo)
    await writeFile(join(bareRepo, 'README.md'), 'fixture\n')
    await runGit(gitEnv, bareRepo, 'add', '.')
    await runGit(gitEnv, bareRepo, 'commit', '-m', 'Initial fixture')
    const bare = await page.evaluate(
      (repoPath) => window.moly.addProject({ repoPath, spaceId: 'bare' }),
      bareRepo
    )
    const second = await page.evaluate(
      (projectId) => window.moly.createTask({ projectId, title: 'Plain', agent: 'claude' }),
      bare.id
    )
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await sidebar.getByRole('button', { name: 'Bare', exact: true }).click()
    await page
      .getByRole('button', {
        name: t('sidebar.addSession', { task: second.task.title }),
        exact: true
      })
      .first()
      .click()
    const disabled = page.getByRole('menuitem', { name: 'Grok', exact: true })
    await expect(disabled).toBeDisabled()
    await expect(disabled).toHaveAttribute(
      'title',
      t('newTask.noAccount', { agent: t('vendor.grok') })
    )
  } finally {
    await close(launched)
  }
})

test('limit hit shows the card; switching continues on the second account', async () => {
  const now = new Date(2099, 0, 1, 23, 59)
  const { launched, accountB } = await launchTwoClaudeAccounts(
    'fake-limit',
    String(now.getTime() / 1000 + 59),
    (state) => {
      state.settings.switching.autoSwitchSameVendor = false
    }
  )
  try {
    const { page } = launched
    // Keep the reset in the main process's future and on the renderer's fixed local day.
    await page.clock.setFixedTime(now)
    const project = await addFixtureProject(page)
    const { session } = await page.evaluate(
      (projectId) => window.moly.createTask({ projectId, title: 'Limits', agent: 'claude' }),
      project.id
    )
    await page.getByRole('button', { name: 'Open Claude', exact: true }).first().click()
    await page.evaluate((id) => window.moly.sendPrompt(id, 'hi'), session.id)
    const card = page.getByRole('region', { name: 'Limit reached' })
    await expect(card).toContainText('Claude hit its 5-hour limit. It resets at 23:59.')
    await expect(card.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByText(/Paused — continues at 23:59/).first()).toBeVisible()
    await card.getByRole('button', { name: 'Switch account', exact: true }).click()
    await card.getByRole('menuitem', { name: /^Claude B/ }).click()
    await expect(
      page.getByText('echo: Continue where you left off.', { exact: true })
    ).toBeVisible()
    await expect(
      page.getByText(t('switching.continuing', { label: 'B' }), { exact: true })
    ).toBeVisible()
    await expect(card).toHaveCount(0)
    await page.evaluate((id) => window.moly.sendPrompt(id, 'ENV CLAUDE_CONFIG_DIR'), session.id)
    await expect(page.getByText(`env:CLAUDE_CONFIG_DIR=${accountB}`, { exact: true })).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('switching a working session asks, stops the turn and continues on the other account', async () => {
  const { launched, accountB } = await launchTwoClaudeAccounts('fake-usage', '0.1 4070908800')
  try {
    const { page } = launched
    const project = await addFixtureProject(page)
    const { session } = await page.evaluate(
      (projectId) =>
        window.moly.createTask({ projectId, title: 'Working switch', agent: 'claude' }),
      project.id
    )
    await page.getByRole('button', { name: 'Open Claude', exact: true }).first().click()
    await page.evaluate((id) => window.moly.sendPrompt(id, 'HOLD'), session.id)
    const current = async (): Promise<{ accountId?: string | null; status?: string }> =>
      page.evaluate(async (id) => {
        const found = (await window.moly.getState()).sessions.find((item) => item.id === id)
        return { accountId: found?.accountId, status: found?.status }
      }, session.id)
    await expect.poll(current).toEqual({ accountId: 'A', status: 'running' })
    const question = page.getByRole('dialog', { name: t('switching.workingTitle') })
    const pickB = async (): Promise<void> => {
      await page.locator('.title-content').getByRole('button', { name: 'A', exact: true }).click()
      await page
        .getByRole('dialog', { name: 'A' })
        .getByRole('button', { name: /^Claude B/ })
        .click()
      await expect(question).toContainText(t('switching.workingQuestion', { label: 'B' }))
    }
    await pickB()
    await question.getByRole('button', { name: t('common.cancel'), exact: true }).click()
    await expect(question).toHaveCount(0)
    expect(await current()).toEqual({ accountId: 'A', status: 'running' })
    await pickB()
    await question.getByRole('button', { name: t('switching.switch'), exact: true }).click()
    await expect(
      page.getByText('echo: Continue where you left off.', { exact: true })
    ).toBeVisible()
    await expect(
      page.getByText(t('switching.continuing', { label: 'B' }), { exact: true })
    ).toBeVisible()
    expect((await current()).accountId).toBe('B')
    await page.evaluate((id) => window.moly.sendPrompt(id, 'ENV CLAUDE_CONFIG_DIR'), session.id)
    await expect(page.getByText(`env:CLAUDE_CONFIG_DIR=${accountB}`, { exact: true })).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('freezing an account moves its working session in one question and keeps new sessions off it', async () => {
  test.setTimeout(90_000)
  const { launched, accountB } = await launchTwoClaudeAccounts('fake-usage', '0.1 4070908800')
  try {
    const { page } = launched
    const project = await addFixtureProject(page)
    const { session, task } = await page.evaluate(
      (projectId) => window.moly.createTask({ projectId, title: 'Freeze', agent: 'claude' }),
      project.id
    )
    await page.getByRole('button', { name: 'Open Claude', exact: true }).first().click()
    await page.evaluate((id) => window.moly.sendPrompt(id, 'HOLD'), session.id)
    const current = async (): Promise<{ accountId?: string | null; status?: string }> =>
      page.evaluate(async (id) => {
        const found = (await window.moly.getState()).sessions.find((item) => item.id === id)
        return { accountId: found?.accountId, status: found?.status }
      }, session.id)
    await expect.poll(current, TURN).toEqual({ accountId: 'A', status: 'running' })
    const limits = page.getByRole('dialog', { name: t('limits.button'), exact: true })
    const rowA = limits.locator('.limits-row').filter({ has: page.getByText('A', { exact: true }) })
    const menuA = limits.getByRole('button', { name: t('limits.rowMenu', { account: 'A' }) })
    const limitsButton = page.getByRole('button', { name: new RegExp(`^${t('limits.button')} · `) })
    await limitsButton.click()
    await expect(menuA).toHaveCSS('opacity', '0')
    const focused = (): Promise<boolean> => menuA.evaluate((el) => el === document.activeElement)
    for (let step = 0; step < 10 && !(await focused()); step++) await page.keyboard.press('Tab')
    await expect(menuA).toBeFocused()
    await expect(menuA).toHaveCSS('opacity', '1')
    await page.mouse.click(1, 1)
    await limitsButton.click()
    await rowA.hover()
    await expect(menuA).toHaveCSS('opacity', '1')
    await menuA.click()
    await limits.getByRole('menuitem', { name: t('limits.freeze.action'), exact: true }).click()
    await limits.getByRole('radio', { name: t('limits.freeze.untilUnfrozen'), exact: true }).click()
    await limits.getByRole('button', { name: t('limits.freeze.confirm'), exact: true }).click()
    const question = page.getByRole('dialog', { name: t('limits.freeze.moveTitle') })
    await expect(question).toContainText(/Move 1 session to B/)
    await expect(limits).toHaveCount(0)
    await question.getByRole('button', { name: t('limits.freeze.move'), exact: true }).click()
    await expect(page.getByText('echo: Continue where you left off.', { exact: true })).toBeVisible(
      TURN
    )
    expect((await current()).accountId).toBe('B')
    await page.evaluate((id) => window.moly.sendPrompt(id, 'ENV CLAUDE_CONFIG_DIR'), session.id)
    await expect(page.getByText(`env:CLAUDE_CONFIG_DIR=${accountB}`, { exact: true })).toBeVisible(
      TURN
    )
    const next = await page
      .evaluate(
        async (taskId) =>
          (await window.moly.createSession({ taskId, agent: 'claude', accountId: 'A' })).session,
        task.id
      )
      .catch((error: unknown) => String(error))
    expect(next).toContain(t('limits.freeze.accountFrozen', { label: 'A' }))
    await limitsButton.click()
    await expect(rowA).toContainText(t('limits.frozenTag.plain'))
    await menuA.focus()
    await menuA.press('Enter')
    await limits.getByRole('menuitem', { name: t('limits.freeze.unfreeze'), exact: true }).click()
    await expect(rowA).not.toContainText(t('limits.frozenTag.plain'))
  } finally {
    await close(launched)
  }
})

test('manual switch offers to move peer sessions and makes the target primary', async () => {
  const { launched } = await launchTwoClaudeAccounts('fake-usage', '0.1 4070908800')
  try {
    const { page } = launched
    const project = await addFixtureProject(page)
    const { session, task } = await page.evaluate(
      (projectId) => window.moly.createTask({ projectId, title: 'Move peers', agent: 'claude' }),
      project.id
    )
    const peer = await page.evaluate(
      async (taskId) => (await window.moly.createSession({ taskId, agent: 'claude' })).session,
      task.id
    )
    await page.evaluate((id) => window.moly.renameSession(id, 'Switch source'), session.id)
    await page
      .getByRole('navigation', { name: t('sidebar.label') })
      .locator('li')
      .filter({ hasText: 'Switch source', hasNot: page.locator('li') })
      .getByRole('button', { name: 'Open Claude', exact: true })
      .click()
    await page.evaluate((id) => window.moly.switchAccount(id, 'B', false), session.id)
    await expect(
      page.getByText(plural('switching.otherSessions', 1, { account: 'A' }), { exact: true })
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: t('switching.onlyThisOne'), exact: true })
    ).toBeVisible()
    await page.getByRole('button', { name: t('switching.switchThemToo'), exact: true }).click()
    await expect
      .poll(async () =>
        page.evaluate(
          async (id) =>
            (await window.moly.getState()).sessions.find((item) => item.id === id)?.accountId,
          peer.id
        )
      )
      .toBe('B')
    await expect
      .poll(async () =>
        page.evaluate(
          async () => (await window.moly.getState()).spaces[0].identity.claudeAccountIds[0]
        )
      )
      .toBe('B')
    await expect(page.getByText(/^echo:.*(frozen|freeze|account)/i)).toHaveCount(0)
    const next = await page.evaluate(
      async (taskId) => (await window.moly.createSession({ taskId, agent: 'claude' })).session,
      task.id
    )
    expect(next.accountId).toBe('B')
  } finally {
    await close(launched)
  }
})

test('auto-switch at threshold', async () => {
  const { launched, accountB } = await launchTwoClaudeAccounts(
    'fake-usage',
    `0.99 ${Math.floor(Date.now() / 1000) + 3600}`,
    (state) => {
      state.settings.switching.autoSwitchSameVendor = true
    }
  )
  try {
    const { page } = launched
    const project = await addFixtureProject(page)
    const { session } = await page.evaluate(
      (projectId) => window.moly.createTask({ projectId, title: 'Limits', agent: 'claude' }),
      project.id
    )
    await page.getByRole('button', { name: 'Open Claude', exact: true }).first().click()
    await page.evaluate((id) => window.moly.sendPrompt(id, 'hi'), session.id)
    await expect(page.getByText('Switched to B (A at 99% used).', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'B', exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Limit reached' })).toHaveCount(0)
    await page.evaluate((id) => window.moly.sendPrompt(id, 'ENV CLAUDE_CONFIG_DIR'), session.id)
    await expect(page.getByText(`env:CLAUDE_CONFIG_DIR=${accountB}`, { exact: true })).toBeVisible()
  } finally {
    await close(launched)
  }
})

function thumbnails(page: Page): Locator {
  return page.locator('.composer').getByAltText(t('images.thumbnail'))
}

async function pickImage(page: Page, width = 10, height = 10, total = 1): Promise<void> {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: t('images.attach') }).click()
  await (
    await chooser
  ).setFiles({ name: 'image.png', mimeType: 'image/png', buffer: solidPng(width, height) })
  await expect(page.getByLabel(t('images.preparing'))).toHaveCount(0)
  await expect(thumbnails(page)).toHaveCount(total)
}

test('images attach by picker, paste and drop, are sent shrunk, show in the chat and leave no file', async () => {
  const launched = await launch()
  const { page, dir } = launched
  try {
    const sent = page
      .getByRole('region', { name: t('chat.transcript') })
      .locator('img[src^="data:image/"]')
    await openChat(page, 'Images')
    await pickImage(page, 3000, 1500)
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    for (const [index, kind] of (['paste', 'drop'] as const).entries()) {
      await composer.evaluate(
        (element, { bytes, kind }) => {
          const transfer = new DataTransfer()
          transfer.items.add(new File([new Uint8Array(bytes)], 'small.png', { type: 'image/png' }))
          element.dispatchEvent(
            kind === 'paste'
              ? new ClipboardEvent('paste', {
                  clipboardData: transfer,
                  bubbles: true,
                  cancelable: true
                })
              : new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })
          )
        },
        { bytes: [...solidPng(10, 10)], kind }
      )
      await expect(thumbnails(page)).toHaveCount(index + 2)
    }
    await page
      .getByRole('button', { name: t('images.remove') })
      .nth(2)
      .click()
    await composer.press('Home')
    await composer.pressSequentially('IMAGES ')
    await composer.press('Enter')
    await expect(
      page.getByText('images:image/png 2000x1000,image/png 10x10', { exact: true })
    ).toBeVisible()
    await expect(sent).toHaveCount(2)
    await expect.poll(() => readdir(join(dir, 'user-data', 'prompt-images'))).toEqual([])
    expect(await readFile(join(dir, 'user-data', 'state.json'), 'utf8')).not.toContain(
      'iVBORw0KGgo'
    )
    await page.evaluate(async () => {
      const state = await window.moly.getState()
      await window.moly.restartSession(state.sessions[0].id)
    })
    await expect(sent).toHaveCount(2)
    await pickImage(page)
    await composer.press('Enter')
    await expect(sent).toHaveCount(3)
    await pickImage(page)
    await page.getByRole('button', { name: t('chat.send'), exact: true }).click()
    await expect(sent).toHaveCount(4)
  } finally {
    await close(launched)
  }
})

test('a pasted image sits in the text, goes to the agent where it was written and opens from its chip', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    await openChat(page, 'Image order')
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await composer.pressSequentially('ORDER first ')
    await composer.evaluate(
      (element, bytes) => {
        const transfer = new DataTransfer()
        transfer.items.add(new File([new Uint8Array(bytes)], 'one.png', { type: 'image/png' }))
        element.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true })
        )
      },
      [...solidPng(10, 10)]
    )
    await expect(composer).toHaveValue('ORDER first [Image #1] ')
    await composer.pressSequentially('second')
    await pickImage(page, 10, 10, 2)
    await expect(composer).toHaveValue('ORDER first [Image #1] second [Image #2] ')
    await expect(page.locator('.composer')).toContainText('#2')
    await composer.pressSequentially('tail')
    await composer.press('Enter')
    await expect(
      page.getByText(
        'order:"ORDER first "|"[Image #1]"|<image>|" second "|"[Image #2]"|<image>|" tail"',
        { exact: true }
      )
    ).toBeVisible()
    const transcript = page.getByRole('region', { name: t('chat.transcript') })
    await transcript.getByRole('button', { name: t('images.chip', { number: 2 }) }).click()
    await expect(page.getByRole('dialog', { name: t('chat.image') })).toBeVisible()
    await page.keyboard.press('Escape')
  } finally {
    await close(launched)
  }
})

test('deleting a chip removes its image and removing a thumbnail removes its chip', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    await openChat(page, 'Chip delete')
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await pickImage(page)
    await expect(composer).toHaveValue('[Image #1] ')
    await composer.press('Backspace')
    await composer.press('Backspace')
    await expect(composer).toHaveValue('')
    await expect(thumbnails(page)).toHaveCount(0)
    await pickImage(page)
    await page.getByRole('button', { name: t('images.remove') }).click()
    await expect(composer).toHaveValue(' ')
    await expect(thumbnails(page)).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('an image a tool returns shows as a thumbnail in the chat for both result shapes, never as text', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    const transcript = page.getByRole('region', { name: t('chat.transcript') })
    const shots = transcript.locator('img[src^="data:image/png;base64,"]')
    await openChat(page, 'Tool images')
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    for (const [index, prompt] of ['TOOL_IMAGE_ACP', 'TOOL_IMAGE_MCP'].entries()) {
      await composer.fill(prompt)
      await composer.press('Enter')
      await transcript
        .getByRole('button', { name: /^1 step(?: ·|$)/ })
        .nth(index)
        .click()
      await expect(shots).toHaveCount(index + 1)
    }
    await expect(transcript.getByText('Took a screenshot')).toBeVisible()
    await expect(transcript.getByText('iVBORw0KGgo')).toHaveCount(0)
    expect(
      await shots.first().evaluate((img) => {
        const { maxWidth, maxHeight } = getComputedStyle(img)
        return { maxWidth, maxHeight }
      })
    ).toEqual({ maxWidth: '248px', maxHeight: '150px' })
    await shots.first().click()
    const zoomed = page.getByRole('dialog', { name: t('chat.image') })
    await expect(zoomed.locator('img')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(zoomed).toBeHidden()
  } finally {
    await close(launched)
  }
})

test('a file that is not an image is refused with a message', async () => {
  const launched = await launch()
  try {
    const { page } = launched
    await openChat(page, 'Wrong image')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: t('images.attach') }).click()
    await (
      await chooser
    ).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') })
    await expect(
      page.getByRole('alert').filter({ hasText: t('images.unsupportedType') })
    ).toBeVisible()
    await expect(page.getByRole('button', { name: t('images.remove') })).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('a queued prompt keeps its chip and image through an edit', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    await openChat(page, 'Image queue', 'HOLD')
    await pickImage(page)
    await page.getByRole('button', { name: t('chat.send'), exact: true }).click()
    const queue = page.getByRole('region', { name: t('queue.label') })
    await expect(queue).toContainText(plural('images.count', 1))
    await queue.getByRole('button', { name: t('queue.edit'), exact: true }).click()
    await expect(queue.getByRole('textbox')).toHaveValue('[Image #1] ')
    await queue.getByRole('textbox').pressSequentially('edited')
    await queue.getByRole('button', { name: t('queue.save'), exact: true }).click()
    await expect(queue.getByRole('textbox')).toHaveCount(0)
    await expect(queue).toContainText(plural('images.count', 1))
  } finally {
    await close(launched)
  }
})

test('Remove in the sidebar reopens the session viewed before, then the empty space, and leaves the worktree in Idle', async () => {
  const launched = await launch()
  const { app, page } = launched
  try {
    await openChat(page, 'Remove session')
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    const removeFromMenu = async (row: Locator): Promise<void> => {
      await row.hover()
      await row
        .getByRole('button', {
          name: t('sidebar.sessionMenu', { name: t('session.defaultName') })
        })
        .click()
      await row.getByRole('menuitem', { name: t('sidebar.removeSession') }).click()
      const dialog = page.getByRole('dialog', { name: t('remove.title') })
      await expect(dialog.getByRole('button', { name: t('common.cancel') })).toBeFocused()
      await dialog.getByRole('button', { name: t('remove.confirm'), exact: true }).click()
      await expect(dialog).toBeHidden()
    }
    await createAnotherSession(page, app)
    await expect(sidebarSessions(page).nth(1).locator('..')).toHaveClass(/is-selected/)
    await removeFromMenu(sidebarSessions(page).nth(1).locator('..'))
    await expect(sidebarSessions(page)).toHaveCount(1)
    await expect(sidebarSessions(page).first().locator('..')).toHaveClass(/is-selected/)

    await removeFromMenu(sidebarSessions(page).first().locator('..'))
    await expect(sidebarSessions(page)).toHaveCount(0)
    await expect(page.getByText(t('space.noLiveSessions'))).toBeVisible()
    await expect(
      sidebar.getByRole('button', { name: t('sidebar.boardAll'), exact: true })
    ).not.toHaveClass(/is-selected/)
    await sidebar.getByRole('button', { name: t('sidebar.boardAll'), exact: true }).click()
    await sidebar.getByRole('button', { name: new RegExp(`^${t('boardMenu.idle')}`) }).click()
    await expect(page.getByRole('region', { name: t('idle.finished') })).toContainText(
      'Remove session'
    )
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const state = await window.moly.getState()
          return { sessions: state.sessions.length, tasks: state.tasks.map(({ title }) => title) }
        })
      )
      .toEqual({ sessions: 0, tasks: ['Remove session'] })
  } finally {
    await close(launched)
  }
})

for (const appearance of ['light', 'dark'] as const) {
  test(`chat Markdown stays within 960 px and opens browser links · ${appearance}`, async () => {
    const launched = await launch()
    const { app, page } = launched
    try {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(960, 1800))
      await page.evaluate((appearance) => window.moly.updateSettings({ appearance }), appearance)
      const columns = Array.from({ length: 30 }, (_, index) => `Column ${index + 1}`)
      const reply = [
        // Blank lines separate the heading from the fake agent's `echo: ` prompt prefix.
        '',
        '',
        '# Markdown review',
        '**Bold** and *italic*, with `inline code`.',
        '## Lists',
        '- First\n  - Nested\n- Second',
        '1. Ordered\n2. Another',
        '> A quote with a hairline.',
        '[Example](https://example.com) and http://127.0.0.1:8931/',
        'file:///moly-missing-file/prototype.html',
        '```ts\nconst answer: number = 42\n// ' + 'long '.repeat(100) + '\n```',
        '```unknown\nplain code\n```',
        '```\nno language\n```',
        `| ${columns.join(' | ')} |\n| ${columns.map(() => '---').join(' | ')} |\n| ${columns.map(() => 'Value').join(' | ')} |`,
        '<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>'
      ].join('\n\n')
      await openChat(page, 'Markdown review', reply)
      const markdown = page.locator('.chat-markdown')
      await expect(markdown.locator('td')).toHaveCount(30)
      await expect(markdown.locator('.hljs-keyword')).toContainText('const')
      const actions = page.locator('.message-actions')
      await actions.scrollIntoViewIfNeeded()
      // The real cursor reaches the hidden window and can take the hover away, so hover again.
      const hoverUntilActionsOpacity = (target: Locator, opacity: string): Promise<void> =>
        expect(async () => {
          await target.hover()
          await expect(actions).toHaveCSS('opacity', opacity, { timeout: 1000 })
        }).toPass({ timeout: 15_000 })
      await hoverUntilActionsOpacity(
        page.getByRole('navigation', { name: t('sidebar.label') }),
        '0'
      )
      await hoverUntilActionsOpacity(markdown.locator(':scope > :last-child'), '1')
      await expect(actions.locator('time')).toHaveText(/\d{2}:\d{2}/)
      await expect(actions).toContainText('took ')
      const now = Date.now()
      await page.clock.install({ time: now })
      await page.clock.pauseAt(now + 1000)
      // Parallel test copies share the system clipboard, so record what the app writes instead.
      const copied = await page.evaluateHandle(() => {
        const texts: string[] = []
        navigator.clipboard.writeText = async (text) => {
          texts.push(text)
        }
        return texts
      })
      // A click needs the hover, which the real cursor can take away; a key press does not.
      await actions.getByRole('button', { name: t('chat.copyReply'), exact: true }).press('Enter')
      await expect(actions.getByRole('button', { name: t('header.copied') })).toBeVisible()
      expect(await copied.jsonValue()).toEqual([`echo: ${reply}`])
      await page.clock.runFor(1500)
      await expect(
        actions.getByRole('button', { name: t('chat.copyReply'), exact: true })
      ).toBeVisible()
      await page.clock.resume()
      const transcript = page.getByRole('region', { name: t('chat.transcript') })
      const bounds = await transcript.boundingBox()
      const messageBounds = await markdown.boundingBox()
      if (!bounds || !messageBounds) throw new Error('Missing chat bounds')
      expect(messageBounds.x + messageBounds.width).toBeLessThanOrEqual(bounds.x + bounds.width)
      expect(await transcript.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
      for (const selector of ['.chat-table', 'pre:first-of-type']) {
        expect(
          await markdown
            .locator(selector)
            .first()
            .evaluate((node) => node.scrollWidth > node.clientWidth)
        ).toBe(true)
      }
      await app.evaluate(({ shell }) => {
        const state = globalThis as typeof globalThis & { openedUrls: string[] }
        state.openedUrls = []
        shell.openExternal = async (url) => {
          state.openedUrls.push(url)
        }
      })
      const appUrl = page.url()
      await markdown.getByRole('link', { name: 'http://127.0.0.1:8931/', exact: true }).click()
      await expect(page).toHaveURL(appUrl)
      await expect
        .poll(() =>
          app.evaluate(
            () => (globalThis as typeof globalThis & { openedUrls: string[] }).openedUrls
          )
        )
        .toEqual(['http://127.0.0.1:8931/'])
      await markdown
        .getByRole('link', { name: 'file:///moly-missing-file/prototype.html', exact: true })
        .click()
      await expect(markdown.getByRole('alert')).toHaveText(t('chat.fileLinkMissing'))
      await expect(page).toHaveURL(appUrl)
      await test.info().attach(`chat-markdown-${appearance}`, {
        body: await markdown.screenshot(),
        contentType: 'image/png'
      })
    } finally {
      await close(launched)
    }
  })
}

test('Skills shows library, toggles placements in an own-config space and keeps Overview read-only', async () => {
  let ownConfigDir = ''
  const launched = await launch(async (dir) => {
    const claudeBase = makeClaudeBase(dir, {
      skills: { alpha: '---\nname: alpha\ndescription: Alpha skill\n---\nAlpha body' }
    })
    const codexBase = makeCodexBase(dir)
    const realHome = join(dir, 'real-home')
    await mkdir(realHome, { recursive: true })
    await writeFile(
      join(realHome, '.claude.json'),
      JSON.stringify({
        mcpServers: {
          fixture: {
            type: 'http',
            url: 'https://example.test/mcp',
            headers: { Authorization: 'Bearer fixture-secret' }
          }
        }
      })
    )
    const library = join(dir, 'moly', 'skills')
    await mkdir(join(library, 'alpha'), { recursive: true })
    await writeFile(
      join(library, 'alpha', 'SKILL.md'),
      '---\nname: alpha\ndescription: Alpha skill\n---\nAlpha body'
    )
    await writeLibraryIndex(library, {
      version: 1,
      skills: {
        alpha: {
          source: { kind: 'folder', path: '/source/alpha' },
          hash: await hashSkillFolder(join(library, 'alpha')),
          tags: ['quality'],
          addedAt: '2026-11-14'
        }
      }
    })
    ownConfigDir = join(dir, 'moly', 'spaces', 'pet', 'config')
    await createOwnConfigSet({
      root: ownConfigDir,
      from: 'empty',
      claudeBase,
      codexBase,
      agentsBase: join(dir, 'agents')
    })
    const state = defaultState()
    state.spaces.push({
      ...state.spaces[0],
      id: 'pet',
      name: 'Pet',
      configMode: 'own',
      ownConfigDir
    })
    await mkdir(join(dir, 'user-data'), { recursive: true })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
    return {
      MOLY_CLAUDE_BASE: claudeBase,
      MOLY_CODEX_BASE: codexBase,
      MOLY_REAL_HOME: realHome,
      MOLY_HOME: join(dir, 'moly')
    }
  })
  try {
    const { page } = launched
    await page.getByRole('button', { name: 'Skills', exact: true }).click()
    const screen = page.getByRole('region', { name: 'Skills', exact: true })
    const panel = page.getByRole('navigation', { name: t('skills.sidebar'), exact: true })
    await panel.getByRole('button', { name: t('skills.library'), exact: true }).click()
    const card = screen.getByRole('article').filter({
      has: page.getByRole('heading', {
        name: `alpha ${t('skillBatch.removeOne', { name: 'alpha' })}`,
        exact: true
      })
    })
    await expect(card.getByRole('button', { name: 'alpha', exact: true })).toBeVisible()
    await expect(card.getByText('quality', { exact: true })).toBeVisible()
    await panel.getByRole('button', { name: 'Pet', exact: true }).click()
    const toggle = screen.getByRole('switch', { name: 'alpha · On here', exact: true })
    await expect(toggle).not.toBeChecked()
    await toggle.click()
    await expect(toggle).toBeChecked()
    const copiedSkill = join(ownConfigDir, 'claude', 'skills', 'alpha', 'SKILL.md')
    expect(await readFile(copiedSkill, 'utf8')).toContain('Alpha body')
    await expect(screen.getByText(t('skills.grokNextMessage'), { exact: true })).toBeVisible()
    await toggle.click()
    await expect(toggle).not.toBeChecked()
    await panel.getByRole('button', { name: t('skills.agentConfig'), exact: true }).click()
    await expect(screen.getByRole('region', { name: 'MCP servers', exact: true })).toContainText(
      '***'
    )
    await expect(screen.getByRole('region', { name: 'Skills', exact: true })).toHaveCount(0)
    await expect(screen.getByRole('button', { name: 'Copy to…', exact: true })).toHaveCount(0)
    await expect(page.locator('body')).not.toContainText('fixture-secret')
  } finally {
    await close(launched)
  }
})

test('chat text keys scale only the chat column and View reset leaves Board on Command+0', async () => {
  const launched = await launch()
  const { page, app } = launched
  try {
    await openChat(page, 'Chat text size')
    const column = page.locator('.chat-text')
    const header = page.getByRole('banner')
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    const headerBox = await boxOf(header)
    const sidebarBox = await boxOf(sidebar)
    await page.keyboard.press(modBinding(hostPlatform, '='))
    await expect(column).toHaveCSS('zoom', '1.1')
    const dialogSize = await column.evaluate(async (element) => {
      const dialog = document.createElement('dialog')
      const child = document.createElement('div')
      child.style.width = '200px'
      child.style.height = '100px'
      dialog.append(child)
      element.append(dialog)
      try {
        dialog.showModal()
        await Promise.all(dialog.getAnimations().map(({ finished }) => finished))
        const { width, height } = child.getBoundingClientRect()
        return { width, height }
      } finally {
        dialog.close()
        dialog.remove()
      }
    })
    expect(Math.abs(dialogSize.width - 200)).toBeLessThanOrEqual(1)
    expect(Math.abs(dialogSize.height - 100)).toBeLessThanOrEqual(1)
    await expect(page.getByRole('status').filter({ hasText: 'Chat text 110%' })).toBeVisible()
    expect(await boxOf(header)).toEqual(headerBox)
    expect(await boxOf(sidebar)).toEqual(sidebarBox)
    expect(
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.getZoomFactor()
      )
    ).toBe(1)
    await page.keyboard.press(modBinding(hostPlatform, '-'))
    await expect(column).toHaveCSS('zoom', '1')
    await page.keyboard.press(modBinding(hostPlatform, '='))
    await page.keyboard.press(defaultShortcuts(hostPlatform).chatTextReset)
    await expect(column).toHaveCSS('zoom', '1')
    await page.keyboard.press(modBinding(hostPlatform, '='))
    await app.evaluate(({ Menu }) => {
      const reset = Menu.getApplicationMenu()?.getMenuItemById('reset-chat-text-size')
      if (!reset) throw new Error('Missing chat text reset')
      reset.click()
    })
    await expect(column).toHaveCSS('zoom', '1')
    await page.keyboard.press(modBinding(hostPlatform, '0'))
    await expect(column).toHaveCount(0)
  } finally {
    await close(launched)
  }
})
