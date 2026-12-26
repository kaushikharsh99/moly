import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { profileEnv } from '../../../src/main/env/home-env'
import { inspectSkillSource } from '../../../src/main/skills/import-skills'
import { linkFolder } from '../../fixtures/fs'
import { onWindows } from '../../fixtures/platform'
import { tempRoot, writeSkill } from '../../fixtures/skills'
import { hostPlatform } from '../../test-home'

vi.mock('electron', () => ({ app: { getPath: () => '/unused' } }))
afterEach(() => vi.unstubAllEnvs())

it('adds a folder named like an archive as a folder', async () => {
  const root = tempRoot('import-skills')
  await writeSkill(join(root, 'pack.zip', 'alpha'), 'alpha')
  const found = await inspectSkillSource(
    join(root, 'library'),
    { kind: 'zip', location: join(root, 'pack.zip') },
    {}
  )
  expect(found.map((skill) => skill.name)).toEqual(['alpha'])
})

it('adds a link to a skill folder like the folder it points at', async () => {
  const root = tempRoot('import-skills')
  await writeSkill(join(root, 'real'), 'alpha')
  await linkFolder(join(root, 'real'), join(root, 'link'))
  const found = await inspectSkillSource(
    join(root, 'library'),
    { kind: 'folder', location: join(root, 'link') },
    {}
  )
  expect(found.map((skill) => skill.name)).toEqual(['alpha'])
})

it.each(['~/mine', ...(onWindows ? ['~\\mine'] : [])])(
  'expands %s to the home',
  async (location) => {
    const root = tempRoot('import-skills')
    await writeSkill(join(root, 'mine', 'alpha'), 'alpha')
    for (const [name, value] of Object.entries(profileEnv(root, hostPlatform)))
      vi.stubEnv(name, value)
    const found = await inspectSkillSource(join(root, 'library'), { kind: 'folder', location }, {})
    expect(found.map((skill) => skill.name)).toEqual(['alpha'])
  }
)

it('still rejects a plain file given as a folder', async () => {
  const root = tempRoot('import-skills')
  await writeFile(join(root, 'file'), 'x')
  await expect(
    inspectSkillSource(join(root, 'library'), { kind: 'folder', location: join(root, 'file') }, {})
  ).rejects.toThrow('is a file, not a skill folder')
})
