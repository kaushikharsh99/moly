import { expect, test } from '@playwright/test'
import { defaultState } from '../src/main/store'
import { t } from '../src/renderer/src/strings/t'
import { expectClearAtWidths, expectHiddenByQuestion, THERE_AND_BACK } from './card-fixture'
import { openFixture, sendEvent, sides } from './frontend-fixture'

test('the update card takes the corner when it fits and leaves the chat free', async () => {
  const fixture = await openFixture()
  const { app, page } = fixture.launched
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(960, 800))
    await sendEvent(app, {
      type: 'update-ready',
      update: { shortCommit: 'bbbbbbb', tasks: 3, failure: null }
    })
    const card = page.getByRole('region', { name: t('updateCard.title'), exact: true })
    await expect(card.getByRole('button', { name: t('updateCard.restart') })).toBeVisible()
    const preview = page.getByRole('region', { name: t('preview.title'), exact: true })
    await expect
      .poll(async () => (await sides(card)).right <= (await sides(preview)).left)
      .toBe(true)
    const composer = await sides(page.locator('.composer'))
    expect((await sides(card)).bottom).toBeLessThanOrEqual(composer.top)

    const found = { ...defaultState().cliUpdates.claude, installed: '1.0.0', latest: '1.0.1' }
    await sendEvent(app, {
      type: 'cli-updates',
      status: { updates: { claude: found, codex: found }, running: [], updating: [] }
    })
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(960, 600))
    await expect(card.getByRole('listitem')).toHaveCount(3)
    await expect
      .poll(async () => (await sides(card)).top)
      .toBeGreaterThanOrEqual((await sides(page.locator('.title-bar'))).bottom)
    const last = card.getByRole('button', { name: t('updateCard.later') }).last()
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeInViewport({ ratio: 1 })
    expect((await sides(card)).bottom).toBeLessThanOrEqual(
      (await sides(page.locator('.composer'))).top
    )

    // The narrowest chat a wider window leaves beside the preview still holds the whole card.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 800))
    await expect
      .poll(async () => (await sides(card)).left - (await sides(page.locator('.chat-foot'))).left)
      .toBeGreaterThanOrEqual(0)

    await preview.getByRole('button', { name: t('preview.close'), exact: true }).click()
    await expect(preview).toHaveCount(0)
    const alone = await sides(card)
    expect(alone.right).toBeGreaterThan(composer.right)
    expect(alone.bottom).toBeLessThanOrEqual((await sides(page.locator('.composer'))).top)

    await expectClearAtWidths(page, card, THERE_AND_BACK, 1800)
    await expectHiddenByQuestion(page, card, fixture.sessionId)

    await page.evaluate((id) => window.moly.navigatePreview(id, 'about:blank'), fixture.sessionId)
    await expect(preview).toBeVisible()
    await expectClearAtWidths(page, card)
  } finally {
    await fixture.close()
  }
})
