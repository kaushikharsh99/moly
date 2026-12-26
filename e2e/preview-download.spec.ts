import { expect, test } from '@playwright/test'
import { openFixture } from './frontend-fixture'

test('a download link in the preview is cancelled without a dialog or window', async () => {
  const fixture = await openFixture()
  const { page, app } = fixture.launched
  try {
    const windows = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
    await fixture.preview.eval(`(() => {
      const link = document.createElement('a')
      link.id = 'file-link'
      link.href = '/src/main.tsx'
      link.download = 'main.tsx'
      link.textContent = 'file'
      document.body.append(link)
    })()`)
    await fixture.preview.click('#file-link')
    await expect(
      page.getByText('main.tsx is a download, and the preview does not save files', {
        exact: true
      })
    ).toBeVisible()
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(
      windows
    )
  } finally {
    await fixture.close()
  }
})
