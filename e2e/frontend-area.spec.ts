import { expect, test } from '@playwright/test'
import { RECORD_JPEGS, jpegs, openFixture } from './frontend-fixture'

type Rect = { x: number; y: number; width: number; height: number }

test('area and page pins', async () => {
  const fixture = await openFixture()
  try {
    const { page, app } = fixture.launched
    await app.evaluate(RECORD_JPEGS)
    const panel = page.getByRole('region', { name: 'Preview', exact: true })
    const dock = page.getByRole('region', { name: 'Frontend pins' })
    const pin = (n: number): ReturnType<typeof dock.getByRole> =>
      dock.getByRole('listitem', { name: `Pin ${n}`, exact: true })

    await panel.getByRole('button', { name: 'Frontend', exact: true }).click()
    const select = dock.getByRole('button', { name: 'Select' })
    await select.click()
    await expect(select).toHaveAttribute('aria-pressed', 'true')

    await fixture.preview.eval(`(() => {
      const top = document.querySelector('[data-testid=list]').getBoundingClientRect().top;
      window.scrollTo({ top: scrollY + top - 30, behavior: 'instant' });
    })()`)
    const list = await fixture.preview.eval<Rect>(`(() => {
      const { x, y, width, height } = document.querySelector('[data-testid=list]').getBoundingClientRect();
      return { x, y, width, height };
    })()`)
    expect(await fixture.preview.eval<number>('window.scrollY')).toBeGreaterThan(100)
    await fixture.preview.drag(
      { x: Math.round(list.x + 10), y: Math.round(list.y + 4) },
      { x: Math.round(list.x + list.width - 10), y: Math.round(list.y + list.height - 4) },
      ['shift']
    )
    await expect(pin(1)).toContainText('ul · li.item ×5')
    await expect(pin(1)).toContainText(/src\/App\.tsx:\d+/)
    await expect(pin(1)).toContainText('Crop')
    await expect(dock.getByRole('listitem')).toHaveCount(1)

    const [crop] = await jpegs(fixture)
    expect(crop.width).toBeLessThanOrEqual(600)
    expect(crop.height).toBeLessThanOrEqual(300)
    expect(Math.abs(crop.width / crop.height / (list.width / list.height) - 1)).toBeLessThan(0.02)
    expect(crop.outlinePixels).toBe(0)

    await dock.getByRole('button', { name: 'Whole page' }).click()
    await expect(pin(2)).toContainText('Whole page · / · Frontend fixture')
    await expect(pin(2).getByText('Whole page · /')).toHaveAttribute(
      'title',
      /^Component App\nApp: .*Card ×2/
    )
    await expect(pin(2)).toContainText('Snapshot')
    const taken = await jpegs(fixture)
    expect(taken).toHaveLength(2)
    expect(taken[1].width).toBeLessThanOrEqual(640)
    expect(taken[1].height).toBeLessThanOrEqual(400)
    expect(taken[1].outlinePixels).toBe(0)
  } finally {
    await fixture.close()
  }
})
