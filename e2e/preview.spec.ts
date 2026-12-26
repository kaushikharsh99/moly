import { createServer } from 'node:http'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page, type ElectronApplication } from '@playwright/test'
import type { PreviewState } from '../src/shared/types'
import { launch, close } from './launch'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { openFixture } from './frontend-fixture'

function cdpResult(reply: string): { data: string; targetInfos: unknown[] } {
  return JSON.parse(reply.slice(reply.indexOf('cdp: ') + 'cdp: '.length))
}

async function fixture(title: string): Promise<{ url: string; close(): Promise<void> }> {
  const server = createServer((_req, res) => res.end(`<title>${title}</title><h1>${title}</h1>`))
  await new Promise<void>((resolve) => server.listen(0, resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing fixture port')
  return {
    url: `http://127.0.0.1:${address.port}/`,
    close: (): Promise<void> =>
      new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
  }
}

async function prompt(page: Page, sessionId: string, text: string): Promise<string> {
  return page.evaluate(
    async ({ sessionId, text }) => {
      const replies = new Map<string, string>()
      const done = Promise.withResolvers<void>()
      const timeout = setTimeout(() => done.reject(new Error('Agent reply timed out')), 10000)
      const unsubscribe = window.moly.onEvent((event) => {
        if (!('sessionId' in event) || event.sessionId !== sessionId) return
        if (event.type === 'chat' && event.item.kind === 'agent')
          replies.set(
            event.item.id,
            event.item.content.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('')
          )
        if (event.type === 'chat-append')
          replies.set(event.itemId, (replies.get(event.itemId) ?? '') + event.text)
        if (event.type === 'chat' && event.item.kind === 'turn-end') done.resolve()
      })
      try {
        await Promise.all([window.moly.sendPrompt(sessionId, text), done.promise])
        return [...replies.values()].join('')
      } finally {
        clearTimeout(timeout)
        unsubscribe()
      }
    },
    { sessionId, text }
  )
}

async function previewOf(page: Page, taskId: string): Promise<PreviewState | undefined> {
  return page.evaluate(
    async (id) => (await window.moly.getPreviews()).find((p) => p.sessionId === id),
    taskId
  )
}

async function contentsIdsAt(app: ElectronApplication, url: string): Promise<number[]> {
  return app.evaluate(
    ({ webContents }, url) =>
      webContents
        .getAllWebContents()
        .filter((wc) => wc.getURL() === url)
        .map((wc) => wc.id),
    url
  )
}

test('the compact menu covers the embedded preview until it closes', async () => {
  const { launched, sessionId, url, close } = await openFixture()
  const { app, page } = launched
  const previewVisible = (): Promise<boolean | undefined> =>
    app.evaluate(({ BrowserWindow, WebContentsView }, pageUrl) => {
      const views = BrowserWindow.getAllWindows().flatMap((window) => window.contentView.children)
      return views
        .find((view) => view instanceof WebContentsView && view.webContents.getURL() === pageUrl)
        ?.getVisible()
    }, url)
  try {
    await prompt(page, sessionId, 'Hello')
    const trigger = page.getByRole('button', { name: t('compact.more') })
    await expect.poll(previewVisible).toBe(true)
    await trigger.click()
    await expect(page.getByRole('menu')).toBeVisible()
    await expect.poll(previewVisible).toBe(false)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    await expect.poll(previewVisible).toBe(true)
  } finally {
    await close()
  }
})

test('preview: user opens, agent drives through the gateway, spaces stay apart', async () => {
  const a = await fixture('Fixture A')
  const b = await fixture('Fixture B')
  const launched = await launch()
  const { page, app, dir, repo } = launched
  try {
    const secondRepo = join(dir, 'second')
    const env = fixtureGitEnv(dir)
    await runGit(env, dir, 'init', '-b', 'main', secondRepo)
    await writeFile(join(secondRepo, 'README.md'), 'fixture')
    await runGit(env, secondRepo, 'add', '.')
    await runGit(env, secondRepo, 'commit', '-m', 'Initial fixture')
    const {
      tasks: [one, two],
      spaceName
    } = await page.evaluate(
      async ({ repo, secondRepo }) => {
        const state = await window.moly.getState()
        const s2 = await window.moly.createSpace('S2')
        const p1 = await window.moly.addProject({ repoPath: repo, spaceId: state.spaces[0].id })
        const p2 = await window.moly.addProject({ repoPath: secondRepo, spaceId: s2.id })
        const tasks = await Promise.all(
          [p1, p2].map((project, i) =>
            window.moly.createTask({
              projectId: project.id,
              title: `Preview ${i + 1}`,
              agent: 'claude'
            })
          )
        )
        return { tasks, spaceName: state.spaces[0].name }
      },
      { repo, secondRepo }
    )
    const selectTask = async (spaceName: string, title: string): Promise<void> => {
      const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
      await sidebar.getByRole('button', { name: spaceName, exact: true }).click()
      await sidebar.getByRole('button', { name: title, exact: true }).click()
    }
    await selectTask(spaceName, 'Preview 1')
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
    const url = page.getByRole('textbox', { name: 'Preview URL' })
    await url.fill(a.url.replace('http://', ''))
    await url.press('Enter')
    await expect.poll(() => previewOf(page, one.session.id).then((p) => p?.title)).toBe('Fixture A')
    const targets = await prompt(page, one.session.id, 'CDP Target.getTargets {}')
    expect(targets).toContain(a.url)
    expect(cdpResult(targets).targetInfos).toHaveLength(1)
    await expect.poll(() => previewOf(page, one.session.id).then((p) => p?.driven)).toBe(false)
    const titleReply = await prompt(
      page,
      one.session.id,
      'CDP_PAGE Runtime.evaluate {"expression":"document.title"}'
    )
    expect(titleReply).toContain('Fixture A')
    const replies = [targets, titleReply]
    for (const method of ['SystemInfo.getInfo', 'Target.getTargets', 'Target.activateTarget']) {
      const reply = await prompt(page, one.session.id, `CDP_PAGE ${method} {}`)
      expect(reply).toContain(`cdp-error: ${method} is not available in the Moly preview`)
      replies.push(reply)
    }
    for (const reply of replies) expect(reply).not.toContain(page.url())
    const crossSite = b.url.replace('127.0.0.1', 'localhost')
    await prompt(
      page,
      one.session.id,
      `CDP_PAGE Page.navigate ${JSON.stringify({ url: crossSite })}`
    )
    await expect(url).toHaveValue(crossSite)
    const navigation = await prompt(
      page,
      one.session.id,
      'CDP_PAGE Runtime.evaluate {"expression":"location.href"}'
    )
    expect(navigation).toContain(crossSite)
    expect(navigation).not.toContain('cdp-closed')
    expect(
      await page.evaluate(
        (id) =>
          window.moly.getState().then((s) => s.sessions.find((s) => s.id === id)?.preview?.url),
        one.session.id
      )
    ).toBe(crossSite)
    const crossSiteIds = await contentsIdsAt(app, crossSite)
    await selectTask('S2', 'Preview 2')
    expect(await contentsIdsAt(app, crossSite)).toEqual(crossSiteIds)
    await expect(page.getByRole('region', { name: 'Preview', exact: true })).toHaveCount(0)
    // macOS delivers the window focus event late; focusing here keeps it out of the counts below.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.focus())
    const screenshot = await prompt(page, one.session.id, 'CDP_PAGE Page.captureScreenshot {}')
    expect(cdpResult(screenshot).data.length).toBeGreaterThan(1000)
    const contentsId = (await contentsIdsAt(app, crossSite))[0]
    expect(contentsId).toBeDefined()
    await app.evaluate(({ app, webContents }, id) => {
      const counts = { preview: 0, window: 0 }
      Object.assign(globalThis, { previewFocusCounts: counts })
      webContents.fromId(id ?? -1)?.on('focus', () => counts.preview++)
      app.on('browser-window-focus', () => counts.window++)
    }, contentsId)
    expect(await prompt(page, one.session.id, 'CDP_PAGE Page.bringToFront {}')).toContain('cdp: {}')
    await prompt(page, one.session.id, 'CDP_PAGE Runtime.evaluate {"expression":"1"}')
    expect(await app.evaluate(() => Reflect.get(globalThis, 'previewFocusCounts'))).toEqual({
      preview: 0,
      window: 0
    })
    await selectTask(spaceName, 'Preview 1')
    const held = prompt(page, one.session.id, 'CDP_HOLD')
    await expect.poll(() => previewOf(page, one.session.id).then((p) => p?.driven)).toBe(true)
    await page.getByRole('button', { name: 'Close preview', exact: true }).click()
    expect(await held).toContain('cdp-held')
    expect(await prompt(page, one.session.id, 'hello')).toContain('cdp-closed: 1011')
    expect((await previewOf(page, one.session.id))?.open).toBe(false)
    await page.evaluate(({ id, url }) => window.moly.navigatePreview(id, url), {
      id: one.session.id,
      url: a.url
    })
    await expect
      .poll(() =>
        prompt(page, one.session.id, 'CDP_PAGE Runtime.evaluate {"expression":"location.href"}')
      )
      .toContain(a.url)
    expect(
      await prompt(
        page,
        one.session.id,
        `CDP_PAGE Runtime.evaluate ${JSON.stringify({ expression: 'document.cookie = "s=1; path=/"' })}`
      )
    ).toContain('"value":"s=1; path=/"')
    expect(
      await prompt(
        page,
        one.session.id,
        'CDP_PAGE Runtime.evaluate {"expression":"document.cookie"}'
      )
    ).toContain('"value":"s=1"')
    await page.evaluate(({ id, url }) => window.moly.navigatePreview(id, url), {
      id: two.session.id,
      url: a.url
    })
    await expect
      .poll(() =>
        prompt(page, two.session.id, 'CDP_PAGE Runtime.evaluate {"expression":"location.href"}')
      )
      .toContain(a.url)
    expect(
      await prompt(page, two.session.id, 'CDP_PAGE Runtime.evaluate {"expression":"innerWidth"}')
    ).toContain('"value":1000')
    const backgroundShot = await prompt(page, two.session.id, 'CDP_PAGE Page.captureScreenshot {}')
    expect(cdpResult(backgroundShot).data.length).toBeGreaterThan(1000)
    expect(
      await prompt(
        page,
        two.session.id,
        'CDP_PAGE Runtime.evaluate {"expression":"document.cookie"}'
      )
    ).toContain('"value":""')
    expect(await prompt(page, one.session.id, `CDP_ROUTE ${two.session.id}`)).toContain(
      'cdp-upgrade: 403'
    )
    await selectTask(spaceName, 'Preview 1')
    const sibling = await page.evaluate(async (taskId) => {
      const { session } = await window.moly.createSession({ taskId, agent: 'claude' })
      await window.moly.renameSession(session.id, 'Sibling browser')
      return session
    }, one.task.id)
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await sidebar
      .getByRole('listitem')
      .filter({ hasText: 'Sibling browser' })
      .last()
      .getByRole('button', { name: 'Open Claude', exact: true })
      .click()
    await expect(page.getByRole('region', { name: 'Preview', exact: true })).toHaveCount(0)
    await page.evaluate(({ id, url }) => window.moly.navigatePreview(id, url), {
      id: sibling.id,
      url: b.url
    })
    await expect.poll(() => previewOf(page, sibling.id).then((p) => p?.title)).toBe('Fixture B')
    expect((await previewOf(page, one.session.id))?.url).toBe(a.url)
    expect(
      await prompt(page, sibling.id, 'CDP_PAGE Runtime.evaluate {"expression":"document.cookie"}')
    ).toContain('"value":"s=1"')
    expect(await prompt(page, one.session.id, `CDP_ROUTE ${sibling.id}`)).toContain(
      'cdp-upgrade: 403'
    )
    await page.evaluate((id) => window.moly.setPreviewDevice(id, 'phone'), sibling.id)
    expect((await previewOf(page, one.session.id))?.device).toBeNull()
    await page.evaluate((id) => window.moly.archiveSession(id), sibling.id)
    expect(await previewOf(page, sibling.id)).toBeUndefined()
    await selectTask(spaceName, 'Preview 1')
    const before = await contentsIdsAt(app, a.url)
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].setSize(1600, 900)
    })
    await page.getByRole('button', { name: 'Separate window', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Bring back', exact: true })).toBeVisible()
    expect((await previewOf(page, one.session.id))?.placement).toBe('window')
    expect(await contentsIdsAt(app, a.url)).toEqual(before)
    expect(
      await prompt(page, one.session.id, 'CDP_PAGE Runtime.evaluate {"expression":"1"}')
    ).toContain('"value":1')
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.getTitle() === 'Preview 1')
        ?.close()
    )
    await expect.poll(() => previewOf(page, one.session.id).then((p) => p?.placement)).toBe('panel')
  } finally {
    await close(launched)
    await Promise.all([a.close(), b.close()])
  }
})
