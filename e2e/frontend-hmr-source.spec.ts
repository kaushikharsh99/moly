import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { openFixture } from './frontend-fixture'

test('source: a pick after an agent edit and hot reload resolves to the current file', async () => {
  const fixture = await openFixture()
  try {
    const { page } = fixture.launched
    const panel = page.getByRole('region', { name: 'Preview', exact: true })
    const dock = page.getByRole('region', { name: 'Frontend pins' })
    const pin = (n: number): ReturnType<typeof dock.getByRole> =>
      dock.getByRole('listitem', { name: `Pin ${n}`, exact: true })
    const file = join(fixture.worktree, 'src/App.tsx')

    await panel.getByRole('button', { name: 'Frontend', exact: true }).click()
    const select = dock.getByRole('button', { name: 'Select' })
    await select.click()
    await expect(select).toHaveAttribute('aria-pressed', 'true')

    await fixture.preview.click('[data-testid=title]')
    await expect(pin(1)).toContainText(/src\/App\.tsx:\d+/)

    const original = await readFile(file, 'utf8')
    await writeFile(
      file,
      original.replace('      <h1', '      {/* edited */}\n      <h1').replace('Plans', 'Plans v2')
    )
    await expect
      .poll(() =>
        fixture.preview.eval<string>(`document.querySelector('[data-testid=title]').textContent`)
      )
      .toContain('Plans v2')

    const edited = await readFile(file, 'utf8')
    const leadLine = edited.split('\n').findIndex((text) => text.includes('data-testid="lead"')) + 1
    await fixture.preview.click('[data-testid=lead]')
    await expect(pin(2)).toContainText(/src\/App\.tsx:\d+/)
    await expect(pin(2)).not.toContainText('(unverified)')
    const shown = Number(/src\/App\.tsx:(\d+)/.exec((await pin(2).textContent()) ?? '')?.[1])
    expect(Math.abs(shown - leadLine)).toBeLessThanOrEqual(1)
  } finally {
    await fixture.close()
  }
})
