import { messageOf } from '../../shared/errors'
import { randomUUID } from 'node:crypto'
import {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  realpath,
  rename,
  rm,
  rmdir,
  stat,
  writeFile
} from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { t } from '../../renderer/src/strings/t'
import { LocalizedError } from '../../shared/localized-error'
import { cpTree } from '../config/fs-safe'
import { within } from '../path-check'
import { atPath, unlessCode } from '../errno'
import { hashSkillFolder, STAMP_FILE } from './content-hash'
import { removeTree, writableFolders } from './tree'
import {
  classifySkillFolder,
  linkedCopy,
  linkedFrom,
  placementPath,
  restamp,
  SKILL_NAME_PATTERN,
  stampContent,
  stampedCopies
} from './placement-state'
import type { SkillPlacementResult, SkillRefreshResult, SkillTarget } from '../../shared/types'

export class SkillTargetUnavailable extends LocalizedError {
  constructor(options?: ErrorOptions) {
    super('skillTools.targetUnavailable', {}, options)
  }
}

export function validateSkillName(name: string): void {
  if (!SKILL_NAME_PATTERN.test(name)) {
    throw new Error(t('skills.invalidName'))
  }
}

export async function trash(path: string, skillsDir: string): Promise<string> {
  const root = join(dirname(skillsDir), '.molylab-trash')
  await atPath(root, mkdir(root, { recursive: true }))
  // Windows allows no ':' in a folder name.
  const time = new Date().toISOString().replaceAll(':', '-')
  const slot = await atPath(root, mkdtemp(join(root, `${time}-`)))
  const destination = join(slot, basename(path))
  try {
    await atPath(path, rename(path, destination))
  } catch (error) {
    await atPath(slot, rmdir(slot))
    throw error
  }
  return destination
}

export async function untrash(trashed: string, path: string): Promise<void> {
  await atPath(path, rename(trashed, path))
  await atPath(dirname(trashed), rmdir(dirname(trashed)))
}

export function rollbackFailed(
  error: unknown,
  rollbackError: unknown,
  path: string
): AggregateError {
  return new AggregateError(
    [error, rollbackError],
    t('skills.replaceRollbackFailed', {
      detail: `${messageOf(error)}; ${messageOf(rollbackError)}`,
      path
    }),
    { cause: error }
  )
}

export async function checkFolders(
  skillsDir: string,
  missing: 'refuse' | 'create' | 'allow'
): Promise<void> {
  async function ensureFolder(folder: string): Promise<void> {
    const info = await unlessCode('ENOENT', null, lstat(folder))
    if (info) {
      if (!info.isDirectory()) throw new SkillTargetUnavailable()
      return
    }
    if (missing === 'allow') return
    if (missing === 'refuse') throw new SkillTargetUnavailable()
    await ensureFolder(dirname(folder))
    await atPath(folder, unlessCode('EEXIST', undefined, mkdir(folder)))
    if (!(await lstat(folder)).isDirectory()) throw new SkillTargetUnavailable()
  }
  for (const folder of [dirname(dirname(skillsDir)), dirname(skillsDir), skillsDir])
    await ensureFolder(folder)
}

export async function cleanSkillStaging(skillsDir: string): Promise<void> {
  async function clean(root: string, prefix: string): Promise<void> {
    if (!(await unlessCode('ENOENT', null, lstat(root)))?.isDirectory()) return
    for (const name of await atPath(root, readdir(root))) {
      if (!name.startsWith(prefix)) continue
      const path = join(root, name)
      if ((await atPath(path, lstat(path))).isDirectory()) await removeTree(path)
    }
  }
  // A linked ancestor must not redirect crash recovery into another folder.
  for (const folder of [dirname(dirname(skillsDir)), dirname(skillsDir)]) {
    if (!(await unlessCode('ENOENT', null, lstat(folder)))?.isDirectory()) return
  }
  await clean(skillsDir, '.molylab-staging-')
  await clean(join(dirname(skillsDir), '.molylab-staging'), '')
}

export async function placeSkill(
  library: string,
  name: string,
  skillsDir: string,
  {
    replace = false,
    destination,
    agentApproved = false
  }: { replace?: boolean; destination?: string; agentApproved?: boolean } = {}
): Promise<SkillPlacementResult> {
  validateSkillName(name)
  const source = join(library, name)
  const path = destination ?? (await placementPath(skillsDir, name))
  const libraryHash = await hashSkillFolder(source)
  const state = await classifySkillFolder(path, name, libraryHash)
  if ((state === 'foreign' || state === 'edited') && !replace) return { state, path, skipped: [] }
  if (agentApproved) await checkFolders(skillsDir, 'create')
  else await atPath(skillsDir, mkdir(skillsDir, { recursive: true }))
  const guard = agentApproved
    ? { root: await realpath(dirname(dirname(skillsDir))), skillsDir: await realpath(skillsDir) }
    : undefined
  await checkTarget()
  if (state === 'current') {
    await checkInside(path)
    await restamp(path, name, libraryHash)
    return { state: 'current', path, skipped: [] }
  }
  const stagingRoot = guard?.skillsDir ?? join(dirname(skillsDir), '.molylab-staging')
  if (!agentApproved) await atPath(stagingRoot, mkdir(stagingRoot, { recursive: true }))
  const staging = join(
    stagingRoot,
    (agentApproved ? '.molylab-staging-' : '') + name + '-' + randomUUID()
  )
  async function checkTarget(): Promise<void> {
    if (!guard) return
    await checkFolders(skillsDir, 'refuse')
    if (
      (await realpath(skillsDir)) !== guard.skillsDir ||
      (await realpath(dirname(dirname(skillsDir)))) !== guard.root
    )
      throw new SkillTargetUnavailable()
  }
  async function checkInside(p: string): Promise<void> {
    if (!guard) return
    const info = await atPath(p, lstat(p))
    if (!info.isDirectory() || !within(await atPath(p, realpath(p)), guard.root))
      throw new SkillTargetUnavailable()
  }
  let previous: string | undefined
  try {
    const { skipped } = await atPath(source, cpTree(source, staging))
    await checkInside(staging)
    await checkTarget()
    await checkInside(staging)
    await writableFolders(staging)
    const contentHash = await hashSkillFolder(staging)
    const stamp = join(staging, STAMP_FILE)
    await atPath(stamp, rm(stamp, { force: true }))
    await atPath(
      stamp,
      writeFile(stamp, stampContent(name, libraryHash, contentHash), { flag: 'wx' })
    )
    const latest = await classifySkillFolder(path, name, libraryHash)
    if (latest !== state) return { state: latest, path, skipped: [] }
    await checkTarget()
    if (state !== 'absent') {
      previous = await trash(path, skillsDir)
      await checkTarget()
    }
    await atPath(path, rename(staging, path))
    await checkInside(path)
    return { state: 'current', path, skipped }
  } catch (error) {
    try {
      await checkTarget()
    } catch (targetError) {
      if (targetError instanceof SkillTargetUnavailable)
        throw new SkillTargetUnavailable({ cause: error })
      if (targetError instanceof Error) {
        targetError.cause = error
        throw targetError
      }
      throw new Error(messageOf(error), { cause: targetError })
    }
    if (previous) {
      try {
        await untrash(previous, path)
      } catch (rollbackError) {
        throw rollbackFailed(error, rollbackError, previous)
      }
    }
    throw error
  } finally {
    if (
      !guard ||
      (await unlessCode('ENOENT', null, unlessCode('ENOTDIR', null, lstat(staging))))?.isDirectory()
    )
      await removeTree(staging)
  }
}

export async function removeSkill(
  name: string,
  skillsDir: string,
  discardEdit = false,
  library?: string,
  {
    agentApproved = false,
    siblings = []
  }: { agentApproved?: boolean; siblings?: readonly SkillTarget[] } = {}
): Promise<SkillPlacementResult> {
  validateSkillName(name)
  const path = await placementPath(skillsDir, name)
  const linked = await linkedCopy(path, siblings)
  const source = library ? join(library, name) : undefined
  const sourceInfo = source ? await atPath(source, unlessCode('ENOENT', null, lstat(source))) : null
  const libraryHash =
    source && sourceInfo?.isDirectory() ? await hashSkillFolder(source) : undefined
  const state = await classifySkillFolder(linked?.folder ?? path, name, libraryHash)
  // Removing a link discards nothing: the folder it points at stays as it is.
  const removable = linked
    ? state === 'current' || state === 'outdated' || state === 'edited'
    : state === 'current' ||
      state === 'outdated' ||
      (discardEdit && state === 'edited' && libraryHash === undefined)
  if (!removable) return { state, path, skipped: [] }
  const linker = linked ? null : await linkedFrom(path, siblings)
  if (linker) throw new Error(t('skills.linkedFrom', { vendor: t(`vendor.${linker}`) }))
  if (agentApproved) await checkFolders(skillsDir, 'refuse')
  await trash(path, skillsDir)
  return { state: 'absent', path, skipped: [] }
}

export async function refreshSkill(
  library: string,
  name: string,
  targets: string[]
): Promise<SkillRefreshResult> {
  validateSkillName(name)
  const source = join(library, name)
  if ((await atPath(source, unlessCode('ENOENT', null, stat(source)))) === null) {
    throw new Error(t('skills.libraryMissing', { name }))
  }
  const hash = await hashSkillFolder(source)
  const result: SkillRefreshResult = { updated: 0, edited: [], failed: [] }
  for (const dir of targets) {
    let copies: { name: string; folder: string }[]
    try {
      copies = await stampedCopies(dir)
    } catch (error) {
      result.failed.push({ path: dir, message: messageOf(error) })
      continue
    }
    for (const { folder: path } of copies.filter((copy) => copy.name === name)) {
      try {
        const state = await classifySkillFolder(path, name, hash)
        if (state === 'edited') result.edited.push(path)
        else if (state === 'current') await restamp(path, name, hash)
        else if (state === 'outdated') {
          const placed = await placeSkill(library, name, dir, { destination: path })
          if (placed.state === 'current') result.updated++
          else if (placed.state === 'edited') result.edited.push(path)
        }
      } catch (error) {
        result.failed.push({ path, message: messageOf(error) })
      }
    }
  }
  return result
}
