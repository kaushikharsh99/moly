import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { openFixture } from './frontend-fixture'

test('fixture serves the worktree in the preview', async () => {
  const fixture = await openFixture()
  try {
    expect(await fixture.preview.eval('!!document.querySelector(\'[data-testid="page"]\')')).toBe(
      true
    )
    const file = join(fixture.worktree, 'src/App.tsx')
    const original = await readFile(file, 'utf8')
    await writeFile(file, original.replace('Plans', 'Updated plans'))
    await expect
      .poll(() =>
        fixture.preview.eval(
          'document.querySelector(\'[data-testid="title"]\')?.textContent.trim()'
        )
      )
      .toBe('Updated plans')
    expect(await readFile(join(fixture.launched.repo, 'src/App.tsx'), 'utf8')).toBe(original)
  } finally {
    await fixture.close()
  }
})
