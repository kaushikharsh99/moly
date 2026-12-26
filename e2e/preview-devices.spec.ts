import { expect, test } from '@playwright/test'
import { openFixture } from './frontend-fixture'
import { MIN_PREVIEW_WIDTH } from '../src/shared/types'

async function stubOpenExternal(
  app: Awaited<ReturnType<typeof openFixture>>['launched']['app']
): Promise<void> {
  await app.evaluate(({ shell }) => {
    const opened: string[] = []
    Object.assign(globalThis, { molyOpenedUrls: opened })
    shell.openExternal = async (url) => {
      opened.push(url)
    }
  })
}

test('device presets', async () => {
  const fixture = await openFixture()
  const { page, app } = fixture.launched
  const panel = page.getByRole('region', { name: 'Preview', exact: true })
  try {
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(1)
    })
    await panel.getByRole('button', { name: 'Full window', exact: true }).click()
    await panel.getByRole('button', { name: 'Phone', exact: true }).click()
    await expect.poll(() => fixture.preview.eval('innerWidth')).toBe(390)
    await panel.getByRole('button', { name: 'Desktop', exact: true }).click()
    const bodyWidth = await panel
      .locator('[aria-busy]')
      .evaluate((body) => Math.round(body.getBoundingClientRect().width))
    await expect.poll(() => fixture.preview.eval('innerWidth')).toBe(bodyWidth)
    await panel.getByRole('button', { name: 'Return to panel', exact: true }).click()
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].setSize(1100, 800)
    })
    await panel.getByRole('button', { name: 'More preview actions', exact: true }).click()
    await page.getByRole('menuitemradio', { name: 'Tablet', exact: true }).click()
    await expect(
      panel.getByText('Tablet needs 820 px; widen the panel or use Full window', { exact: true })
    ).toBeVisible()
    await panel.getByRole('button', { name: 'Full window', exact: true }).click()
    await expect(
      panel.getByText('Tablet needs 820 px; widen the panel or use Full window', { exact: true })
    ).toHaveCount(0)
    await expect.poll(() => fixture.preview.eval('innerWidth')).toBe(820)
  } finally {
    await fixture.close()
  }
})

test('open in browser uses the current page and refuses about:blank', async () => {
  const fixture = await openFixture()
  const { page, app } = fixture.launched
  try {
    await stubOpenExternal(app)
    await fixture.preview.eval('location.hash = "current"')
    await page.getByRole('button', { name: 'Open in browser', exact: true }).click()
    await expect
      .poll(() => app.evaluate(() => Reflect.get(globalThis, 'molyOpenedUrls')))
      .toEqual([`${fixture.url}#current`])
    await page.evaluate(
      (taskId) => window.moly.navigatePreview(taskId, 'about:blank'),
      fixture.sessionId
    )
    await expect.poll(() => fixture.preview.eval('location.href')).toBe('about:blank')
    await page.getByRole('button', { name: 'Open in browser', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText(
      'Only http and https pages open in the browser'
    )
    expect(await app.evaluate(() => Reflect.get(globalThis, 'molyOpenedUrls'))).toEqual([
      `${fixture.url}#current`
    ])
  } finally {
    await fixture.close()
  }
})

test('a narrow panel folds the toolbar into a menu and widening brings it back', async () => {
  const fixture = await openFixture()
  const { page, app } = fixture.launched
  const panel = page.getByRole('region', { name: 'Preview', exact: true })
  const more = panel.getByRole('button', { name: 'More preview actions', exact: true })
  try {
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].setSize(960, 800)
    })
    await expect(more).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Close preview', exact: true })).toBeVisible()
    const resize = panel.getByRole('separator', { name: 'Resize preview' })
    for (let step = 0; step < 40; step += 1) await resize.press('ArrowRight')
    await expect(resize).toHaveAttribute('aria-valuenow', String(MIN_PREVIEW_WIDTH))
    const browser = panel.getByRole('button', { name: 'Open in browser', exact: true })
    const full = panel.getByRole('button', { name: 'Full window', exact: true })
    await expect(browser).toBeVisible()
    await expect(full).toBeVisible()
    expect(
      await panel.locator('.pv-bar').evaluate((bar) => {
        const row = bar.getBoundingClientRect()
        return [...bar.querySelectorAll('button, input')].every((control) => {
          const rect = control.getBoundingClientRect()
          return rect.left >= row.left && rect.right <= row.right
        })
      })
    ).toBe(true)
    expect(
      await panel.locator('.pv-url').evaluate((url) => url.getBoundingClientRect().width)
    ).toBeGreaterThanOrEqual(120)
    await stubOpenExternal(app)
    await browser.click()
    await expect
      .poll(() => app.evaluate(() => Reflect.get(globalThis, 'molyOpenedUrls')))
      .toEqual([fixture.url])
    await full.click()
    await expect(resize).toHaveCount(0)
    await panel.getByRole('button', { name: 'Return to panel', exact: true }).click()
    await expect(resize).toHaveAttribute('aria-valuenow', String(MIN_PREVIEW_WIDTH))
    await more.click()
    await page.getByRole('menuitemradio', { name: 'Phone', exact: true }).click()
    await expect.poll(() => fixture.preview.eval('innerWidth')).toBe(390)
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].setSize(1600, 900)
    })
    for (let step = 0; step < 20; step += 1) await resize.press('ArrowLeft')
    await expect(more).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Open in browser', exact: true })).toBeVisible()
  } finally {
    await fixture.close()
  }
})

for (const appearance of ['light', 'dark'] as const) {
  test(`preview menu overlays the captured page · ${appearance}`, async () => {
    const fixture = await openFixture()
    const { page, app } = fixture.launched
    const panel = page.getByRole('region', { name: 'Preview', exact: true })
    const liveVisible = (): Promise<boolean> =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().some((window) =>
          window.contentView.children.some((view) => view.getVisible())
        )
      )
    try {
      await page.evaluate((appearance) => window.moly.updateSettings({ appearance }), appearance)
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0].setSize(960, 800)
      })
      const more = panel.getByRole('button', { name: 'More preview actions', exact: true })
      await expect.poll(liveVisible).toBe(true)
      await more.click()
      const capture = panel.locator('[aria-busy] img')
      await expect(capture).toBeVisible()
      await expect
        .poll(() => capture.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0)
      await expect.poll(liveVisible).toBe(false)
      await expect(panel.getByRole('menu')).toBeVisible()
      await test.info().attach(`preview-menu-${appearance}`, {
        body: await panel.screenshot(),
        contentType: 'image/png'
      })
      await more.click()
      await expect(capture).toHaveCount(0)
      await expect.poll(liveVisible).toBe(true)
    } finally {
      await fixture.close()
    }
  })
}
