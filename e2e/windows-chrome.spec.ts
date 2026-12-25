import { realpathSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { defaultState } from '../src/main/store'
import { t } from '../src/renderer/src/strings/t'
import {
  close,
  launch,
  openOrchestrator,
  openSpace,
  seedStartAccount,
  waitForAgentStart,
  type Launched
} from './launch'

// The renderer draws for Windows; the real frame stays macOS, so the Window Controls Overlay is
// absent and main.css reserves its fallback: three 46 px caption buttons.
const CAPTION_FALLBACK_WIDTH = 138
const THEMES = ['light', 'dark'] as const

function launchForWindows(): Promise<Launched> {
  return launch(async (dir) => {
    const state = defaultState()
    state.projects.push({
      id: 'project',
      spaceId: state.spaces[0].id,
      name: 'notes-app',
      slug: 'notes-app',
      repoPath: realpathSync(join(dir, 'notes-app')),
      secrets: [],
      overrides: {}
    })
    await seedStartAccount(dir, state)
    return { MOLY_RENDERER_PLATFORM: 'windows' }
  })
}

async function setTheme(page: Page, appearance: (typeof THEMES)[number]): Promise<void> {
  await page.evaluate((appearance) => window.moly.updateSettings({ appearance }), appearance)
  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe(appearance)
}

// The right edge of every control in the title row, against the window width less the reserve.
function titleControlsClear(page: Page): Promise<{ widest: number; limit: number }> {
  return page.evaluate((reserve) => {
    const controls = document.querySelectorAll('.title-bar :is(button, input, a, [role=group])')
    const rights = [...controls]
      .map((control) => control.getBoundingClientRect())
      .filter((box) => box.width > 0)
      .map((box) => box.right)
    return { widest: Math.max(...rights), limit: window.innerWidth - reserve }
  }, CAPTION_FALLBACK_WIDTH)
}

async function capture(page: Page, info: TestInfo, name: string): Promise<void> {
  await page.screenshot({ path: info.outputPath(`${name}.png`), animations: 'disabled' })
}

test('the title bar leaves the caption buttons room and its menu reaches the app actions', async () => {
  const info = test.info()
  const launched = await launchForWindows()
  const { app, page } = launched
  try {
    const menuButton = page.locator('.title-bar').getByRole('button', { name: t('menu.label') })
    for (const width of [1280, 960])
      for (const collapsed of [false, true])
        for (const theme of THEMES) {
          await app.evaluate(
            ({ BrowserWindow }, width) => BrowserWindow.getAllWindows()[0].setSize(width, 820),
            width
          )
          await page.evaluate(
            (sidebarCollapsed) => window.moly.updateSettings({ sidebarCollapsed }),
            collapsed
          )
          await setTheme(page, theme)
          await expect(menuButton).toBeVisible()
          await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width)
          const { widest, limit } = await titleControlsClear(page)
          expect(widest).toBeLessThanOrEqual(limit)
          await capture(page, info, `title-${width}-${collapsed ? 'rail' : 'sidebar'}-${theme}`)
        }
    await menuButton.click()
    const rows = page.getByRole('menu', { name: t('menu.label') }).getByRole('menuitem')
    await expect(rows).toHaveText([
      `${t('settings.title')}Ctrl+,`,
      t('menu.whatsNew'),
      t('diagnostics.menu'),
      t('quit.restart'),
      t('menu.quit')
    ])
    await expect(rows.last()).toBeInViewport({ ratio: 1 })
    await capture(page, info, 'menu-open')
    await page.keyboard.press('Escape')
    await expect(rows).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('every screen uses the Windows fonts and thin scrollbars', async () => {
  const info = test.info()
  const launched = await launchForWindows()
  const { page } = launched
  try {
    const sessionId = await page.evaluate(async () => {
      const { session } = await window.moly.createTask({
        projectId: 'project',
        title: 'Windows chrome',
        agent: 'claude'
      })
      return session.id
    })
    await openSpace(page, 'Default')
    await waitForAgentStart(page, sessionId)
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    const menu = page.locator('.title-bar').getByRole('button', { name: t('menu.label') })
    const screens: [string, () => Promise<void>][] = [
      ['session', async () => {}],
      [
        'board',
        () =>
          page
            .getByRole('group', { name: t('sidebar.boardAndSpaces') })
            .getByRole('button')
            .first()
            .click()
      ],
      ['orchestrator', () => openOrchestrator(page)],
      ['skills', () => page.getByRole('button', { name: t('config.title'), exact: true }).click()],
      [
        'settings',
        async () => {
          await menu.click()
          await page.getByRole('menuitem', { name: new RegExp(`^${t('settings.title')}`) }).click()
        }
      ]
    ]
    for (const [name, open] of screens) {
      await open()
      if (name === 'orchestrator')
        await expect(
          page.getByRole('region', { name: t('orchestrator.tasks'), exact: true })
        ).toBeVisible()
      if (name === 'session')
        await expect(sidebar.getByRole('button', { name: /Windows chrome/ }).first()).toBeVisible()
      for (const theme of THEMES) {
        await setTheme(page, theme)
        const seen = await page.evaluate(() => {
          const scroller = [...document.querySelectorAll('main *, nav *')].find((element) =>
            ['auto', 'scroll'].includes(getComputedStyle(element).overflowY)
          )
          return {
            font: getComputedStyle(document.body).fontFamily,
            scrollbar: scroller ? getComputedStyle(scroller).scrollbarWidth : null
          }
        })
        expect(seen.font).toContain('Segoe UI')
        expect(seen.scrollbar).toBe('thin')
        const { widest, limit } = await titleControlsClear(page)
        expect(widest).toBeLessThanOrEqual(limit)
        await capture(page, info, `screen-${name}-${theme}`)
      }
    }
  } finally {
    await close(launched)
  }
})
