import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { t } from '../../src/renderer/src/strings/t'
import { removeSpacePartition, sweepSpacePartitions } from '../../src/main/space-partitions'
import { StateStore } from '../../src/main/store'

let userData: string
const stateFile = (): string => join(userData, 'state.json')

async function addPartition(name: string): Promise<string> {
  const path = join(userData, 'Partitions', name)
  await mkdir(path, { recursive: true })
  await writeFile(join(path, 'Cookies'), 'signed in')
  return path
}

const signedIn = (path: string): boolean => existsSync(join(path, 'Cookies'))

beforeEach(async () => {
  userData = await mkdtemp(join(tmpdir(), 'moly-partitions-'))
  vi.stubEnv('MOLY_USER_DATA', userData)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  await rm(userData, { recursive: true, force: true })
})

it("the sweep removes a deleted space's folder and keeps live spaces and other partitions", async () => {
  const store = new StateStore(stateFile())
  const [space] = store.get().spaces
  const orphan = await addPartition(`space-${randomUUID()}`)
  const live = await addPartition(`space-${space.id}`)
  const notUuid = await addPartition('space-built-in')
  const probe = await addPartition('ua-probe-x')
  await sweepSpacePartitions(store, 'mac')
  expect(existsSync(orphan)).toBe(false)
  expect([live, notUuid, probe].every(signedIn)).toBe(true)
})

it('the sweep leaves every folder when the state file could not be read', async () => {
  await writeFile(stateFile(), '{ not json')
  const store = new StateStore(stateFile())
  expect(store.recoveredFrom).not.toBeNull()
  const orphan = await addPartition(`space-${randomUUID()}`)
  await sweepSpacePartitions(store, 'mac')
  await store.flush()
  expect(signedIn(orphan)).toBe(true)
})

it('the sweep is fine without a Partitions folder', async () => {
  await expect(sweepSpacePartitions(new StateStore(stateFile()), 'mac')).resolves.toBeUndefined()
})

it('a space id that is not a plain name is refused and nothing is removed', async () => {
  const probe = await addPartition('ua-probe-x')
  for (const id of ['../x', '..', '', 'a/b', '../../Partitions'])
    await expect(removeSpacePartition(id, 'mac')).rejects.toThrow(t('errors.unknown.space', { id }))
  expect(signedIn(probe)).toBe(true)
})
