import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { checkBackupNames, UnsupportedBackupName } from '../../../src/main/skills/backup-names'
import { tempRoot, writeSkill } from '../../fixtures/skills'

it('accepts a skill with nested files', async () => {
  const folder = join(tempRoot('backup-names'), 'alpha')
  await writeSkill(folder, 'alpha')
  await mkdir(join(folder, 'scripts', 'lib'), { recursive: true })
  await writeFile(join(folder, 'scripts', 'lib', 'run.sh'), 'echo hi')
  await expect(checkBackupNames(folder)).resolves.toBeUndefined()
})

it('names a nested git folder with / on every system', async () => {
  const folder = join(tempRoot('backup-names'), 'alpha')
  await mkdir(join(folder, 'vendor', '.git'), { recursive: true })
  const refusal = checkBackupNames(folder)
  await expect(refusal).rejects.toBeInstanceOf(UnsupportedBackupName)
  await expect(refusal).rejects.toThrow('alpha/vendor/.git')
})
