import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { openFixture } from './frontend-fixture'

test('source: verified file:line, shared component, fallback', async () => {
  const fixture = await openFixture()
  try {
    const { page } = fixture.launched
    const panel = page.getByRole('region', { name: 'Preview', exact: true })
    const dock = page.getByRole('region', { name: 'Frontend pins' })
    const pin = (n: number): ReturnType<typeof dock.getByRole> =>
      dock.getByRole('listitem', { name: `Pin ${n}`, exact: true })

    await panel.getByRole('button', { name: 'Frontend', exact: true }).click()
    const select = dock.getByRole('button', { name: 'Select' })
    await select.click()
    await expect(select).toHaveAttribute('aria-pressed', 'true')

    await fixture.preview.click('[data-testid=card-action]')
    await expect(pin(1)).toContainText(/src\/Card\.tsx:\d+/)
    await expect(pin(1)).toContainText('Shared component Card, 2 places')
    await expect(pin(1)).not.toContainText('(unverified)')
    const card = await readFile(join(fixture.worktree, 'src/Card.tsx'), 'utf8')
    const buttonLine = card.split('\n').findIndex((line) => line.includes('<button')) + 1
    const shown = Number(/src\/Card\.tsx:(\d+)/.exec((await pin(1).textContent()) ?? '')?.[1])
    expect(Math.abs(shown - buttonLine)).toBeLessThanOrEqual(15)

    await fixture.preview.click('[data-testid=list] li')
    await expect(pin(2)).toContainText(/src\/App\.tsx:\d+/)
    await expect(pin(2)).toContainText('5 elements made by this line')
    await expect(pin(2)).not.toContainText('Shared component')

    await fixture.preview.eval(
      `document.body.insertAdjacentHTML('afterbegin', '<div id="plain">plain</div>')`
    )
    await fixture.preview.click('#plain')
    await expect(pin(3)).toContainText('No source found. The agent gets the selector.')
  } finally {
    await fixture.close()
  }
})
