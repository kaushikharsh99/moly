import { expect, test } from '@playwright/test'
import { t } from '../src/renderer/src/strings/t'
import { modBinding } from '../src/shared/shortcuts'
import { hostPlatform } from '../tests/test-home'
import { close, launch } from './launch'

test('dragging the sidebar edge resizes it within its bounds and Settings keeps the width', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    const edge = page.getByRole('separator', { name: t('sidebar.resize') })
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    const width = (): Promise<number> =>
      sidebar.evaluate((element) => Math.round(element.getBoundingClientRect().width))
    const drag = async (from: number, to: number): Promise<void> => {
      await page.mouse.move(from, 400)
      await page.mouse.down()
      await page.mouse.move(to, 400, { steps: 5 })
      expect(await width()).toBe(Math.min(420, Math.max(220, to)))
      await page.mouse.up()
    }
    await expect(edge).toHaveAttribute('aria-valuenow', '248')
    await drag(248, 340)
    await expect(edge).toHaveAttribute('aria-valuenow', '340')
    await drag(340, 700)
    await expect(edge).toHaveAttribute('aria-valuenow', '420')
    await drag(420, 60)
    await expect(edge).toHaveAttribute('aria-valuenow', '220')
    await drag(220, 300)
    await expect(edge).toHaveAttribute('aria-valuenow', '300')

    await page.getByRole('button', { name: t('settings.title'), exact: true }).click()
    await expect(page.getByRole('navigation', { name: t('settings.sidebar') })).toHaveCSS(
      'width',
      '300px'
    )
    await page.getByRole('button', { name: t('sidebar.work'), exact: true }).click()
    await page.getByRole('button', { name: t('sidebar.collapse'), exact: true }).click()
    await expect(edge).toHaveCount(0)
    await page.getByRole('button', { name: t('sidebar.expand'), exact: true }).click()
    await edge.dblclick()
    await expect(edge).toHaveAttribute('aria-valuenow', '248')

    await page.mouse.move(248, 400)
    await page.mouse.down()
    await page.mouse.move(320, 400)
    await page.keyboard.press(modBinding(hostPlatform, '\\'))
    await expect(edge).toHaveCount(0)
    await page.mouse.up()
    await expect(page.locator('[data-resizing]')).toHaveCount(0)
    await page.getByRole('button', { name: t('sidebar.expand'), exact: true }).click()
    await expect(edge).toHaveAttribute('aria-valuenow', '320')
  } finally {
    await close(launched)
  }
})
