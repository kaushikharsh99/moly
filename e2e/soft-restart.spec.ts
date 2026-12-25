import { access, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type ElectronApplication } from '@playwright/test'
import type { BaseWindow, MessageBoxOptions } from 'electron'
import { plural, t } from '../src/renderer/src/strings/t'
import type { AppState } from '../src/shared/types'
import {
  close,
  exitCopy,
  launch,
  launchApp,
  quitCopy,
  waitForAgentStart,
  watchReplies
} from './launch'

test('soft restart closes an unfinished progress render without an error dialog', async () => {
  const launched = await launch()
  const { app, page } = launched
  try {
    await app.evaluate(({ app, dialog }) => {
      const errors: string[] = []
      const state = { errors, renders: 0, relaunches: 0, quits: 0 }
      Object.assign(globalThis, { restartTest: state })
      dialog.showErrorBox = (_title, content) => {
        errors.push(content)
      }
      dialog.showMessageBox = async (
        ...args: [options: MessageBoxOptions] | [window: BaseWindow, options: MessageBoxOptions]
      ) => {
        const options = args.length === 1 ? args[0] : args[1]
        if (options.type === 'error') errors.push(options.message)
        return { response: 0, checkboxChecked: false }
      }
      app.relaunch = () => {
        state.relaunches++
      }
      app.quit = () => {
        state.quits++
      }
      app.once('browser-window-created', (_event, window) => {
        window.webContents.executeJavaScript = () => {
          state.renders++
          return new Promise((_resolve, reject) => {
            window.once('closed', () => {
              reject(new Error('Render frame was disposed before the request completed'))
            })
          })
        }
        // Ensure a render is in flight even when shutdown finishes before the data URL loads.
        queueMicrotask(() => window.webContents.emit('did-finish-load'))
      })
    })
    await page.evaluate(() => window.moly.softRestart())
    const state = await app.evaluate(
      () =>
        (
          globalThis as typeof globalThis & {
            restartTest: { errors: string[]; renders: number; relaunches: number; quits: number }
          }
        ).restartTest
    )
    expect(state.renders).toBeGreaterThan(0)
    expect(state.relaunches).toBe(1)
    expect(state.quits).toBe(1)
    expect(state.errors).toEqual([])
    await expect(
      access(join(launched.dir, 'user-data', 'restart-problems.jsonl'))
    ).rejects.toMatchObject({
      code: 'ENOENT'
    })
  } finally {
    try {
      await exitCopy(launched)
    } finally {
      await close(launched)
    }
  }
})

test('soft quit stops the work without relaunching, and the next launch offers it until Resume all', async () => {
  test.setTimeout(90_000)
  const launched = await launch()
  const { app, page, dir } = launched
  let relaunched: ElectronApplication | undefined
  try {
    const sessionId = await page.evaluate(async () => {
      const picked = await window.moly.pickRepo()
      if (!picked) throw new Error('The folder picker returned no repository')
      const state = await window.moly.getState()
      const project = await window.moly.addProject({
        repoPath: picked.repoPath,
        spaceId: state.spaces[0].id
      })
      const { session } = await window.moly.createTask({
        projectId: project.id,
        title: 'Soft quit work',
        agent: 'claude'
      })
      return session.id
    })
    await waitForAgentStart(page, sessionId)
    const replied = await watchReplies(page)
    await page.evaluate((id) => window.moly.sendPrompt(id, 'HOLD'), sessionId)
    await replied(sessionId)
    await app.evaluate(({ app, dialog }) => {
      const state = { relaunches: 0, quits: 0, buttons: [] as string[] }
      Object.assign(globalThis, { quitTest: state })
      dialog.showMessageBox = async (
        ...args: [options: MessageBoxOptions] | [window: BaseWindow, options: MessageBoxOptions]
      ) => {
        const options = args.length === 1 ? args[0] : args[1]
        state.buttons = options.buttons ?? []
        return { response: 0, checkboxChecked: false }
      }
      app.relaunch = () => {
        state.relaunches++
      }
      app.quit = () => {
        state.quits++
      }
      app.emit('before-quit', { preventDefault: () => {} })
    })
    const title = t('restart.quitTitle')
    await expect
      .poll(
        () =>
          app.evaluate(
            ({ BrowserWindow }, title) =>
              BrowserWindow.getAllWindows().some((window) => window.getTitle() === title),
            title
          ),
        { timeout: 30_000 }
      )
      .toBe(true)
    await app.evaluate(({ BrowserWindow }, title) => {
      const progress = BrowserWindow.getAllWindows().find((window) => window.getTitle() === title)
      const url = 'moly-restart:now'
      progress?.webContents.emit('will-navigate', { url, preventDefault: () => {} }, url)
    }, title)
    const outcome = (): Promise<{ relaunches: number; quits: number; buttons: string[] }> =>
      app.evaluate(
        () =>
          (
            globalThis as typeof globalThis & {
              quitTest: { relaunches: number; quits: number; buttons: string[] }
            }
          ).quitTest
      )
    await expect.poll(async () => (await outcome()).quits, { timeout: 30_000 }).toBe(1)
    expect(await outcome()).toEqual({
      relaunches: 0,
      quits: 1,
      buttons: [t('quit.soft'), t('quit.now'), t('quit.cancel')]
    })
    await exitCopy(launched)
    const saved: AppState = JSON.parse(await readFile(join(dir, 'user-data/state.json'), 'utf8'))
    expect(saved.closedByQuit).toBe(true)
    expect(saved.sessions.find(({ id }) => id === sessionId)?.restartWork).toEqual([])

    relaunched = await launchApp({
      MOLY_USER_DATA: join(dir, 'user-data'),
      MOLY_WORKTREE_ROOT: join(dir, 'worktrees')
    })
    const reopened = await relaunched.firstWindow()
    const offer = reopened.getByRole('status').filter({ hasText: plural('quitOffer.stopped', 1) })
    await expect(offer).toBeVisible({ timeout: 30_000 })
    const held = await reopened.evaluate(async (id) => {
      const state = await window.moly.getState()
      return {
        closedByQuit: state.closedByQuit,
        session: state.sessions.find((session) => session.id === id),
        prompts: state.pendingPrompts.map(({ sessionId, origin, status, text }) => ({
          sessionId,
          origin,
          status,
          text
        }))
      }
    }, sessionId)
    expect(held.closedByQuit).toBeUndefined()
    expect(held.session).toMatchObject({ quitWork: [], status: 'idle' })
    expect(held.prompts).toEqual([
      expect.objectContaining({ sessionId, origin: 'continue', status: 'queued' })
    ])
    expect(held.prompts[0].text).toContain(t('prompts.quitNotice'))
    await offer.getByRole('button', { name: t('quitOffer.resumeAll') }).click()
    await expect(offer).toBeHidden()
    await expect
      .poll(
        () =>
          reopened.evaluate(async (id) => {
            const state = await window.moly.getState()
            const session = state.sessions.find((session) => session.id === id)
            return {
              waiting: session?.quitWork,
              prompts: state.pendingPrompts.length,
              status: session?.status
            }
          }, sessionId),
        { timeout: 30_000 }
      )
      .toEqual({ waiting: undefined, prompts: 0, status: 'idle' })
  } finally {
    if (relaunched) await quitCopy(relaunched, dir)
    await close(launched)
  }
})
