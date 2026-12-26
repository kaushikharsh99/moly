import { messageOf } from '../../shared/errors'
import { lstat, mkdir, readdir, rename, stat } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { belowTilde } from '../../shared/home-path'
import type {
  SkillCandidate,
  SkillImportInput,
  SkillSource,
  SkillActivityActor,
  SkillActivityPlace
} from '../../shared/types'
import { t } from '../../renderer/src/strings/t'
import { cpTree } from '../config/fs-safe'
import { SKIPPED_DIRS } from '../config/readers/skills'
import { codeOf, unlessCode } from '../errno'
import { platform } from '../platform'
import { appendSkillActivity } from './activity'
import { findSkills } from './discover'
import { readSkillMeta } from './skill-meta'
import { checkSkillFormat, SkillFormatRefusal } from './skill-format'
import { readLibraryIndex, writeLibraryIndex, type LibraryIndex } from './library-index'
import { checkBackupNames } from './backup-names'
import { hashSkillFolder } from './content-hash'
import {
  placeSkill,
  removeSkill,
  validateSkillName,
  trash,
  SkillTargetUnavailable
} from './placement'
import { removeTree, withTempDir, writableFolders } from './tree'
import { classifyPlacement } from './placement-state'
import { withGitSkills } from './sources/git'
import { extractSkillZip } from './sources/zip'

export function skillImportFailure(input: SkillImportInput, error: unknown): Error {
  if (error instanceof SkillTargetUnavailable || error instanceof SkillFormatRefusal) return error
  const source =
    input.kind === 'git'
      ? input.location.replace(/(https?:\/\/|ssh:\/\/)[^/@]*@/gi, '$1').replace(/[?#].*$/, '')
      : input.location
  const reason =
    codeOf(error) !== 'UNKNOWN'
      ? t('config.unreadable', { path: source, code: codeOf(error) })
      : messageOf(error)
  return new Error(t('skills.importFailed', { source, reason }))
}

async function resolveOnDisk(input: SkillImportInput): Promise<SkillImportInput> {
  if (input.kind === 'git') return input
  const inHome = belowTilde(input.location, platform)
  const location = inHome === null ? input.location : join(homedir(), inHome)
  const info = await stat(location)
  if (info.isDirectory()) return { kind: 'folder', location }
  if (input.kind === 'folder') throw new Error(t('skills.folderNotDirectory', { path: location }))
  return { kind: 'zip', location }
}

async function withSource<T>(
  requested: SkillImportInput,
  env: NodeJS.ProcessEnv,
  work: (folder: string, source: SkillSource) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  async function visit(folder: string, source: SkillSource): Promise<T> {
    signal?.throwIfAborted()
    return work(folder, source)
  }
  try {
    signal?.throwIfAborted()
    const input = await resolveOnDisk(requested)
    if (input.kind === 'git')
      return await withGitSkills(input.location, env, visit, undefined, signal)
    if (input.kind === 'folder')
      return await visit(input.location, { kind: 'folder', path: input.location })
    return await withTempDir(tmpdir(), 'moly-skill-zip-', async (temp) => {
      await extractSkillZip(input.location, temp)
      return visit(temp, { kind: 'zip', file: input.location })
    })
  } catch (error) {
    throw skillImportFailure(requested, error)
  }
}

async function candidates(
  library: string,
  folder: string,
  source: SkillSource
): Promise<{
  index: LibraryIndex
  found: (SkillCandidate & { folder: string; display: string })[]
}> {
  const index = await readLibraryIndex(library)
  const found = await findSkills(folder)
  if (!found.length) throw new Error(t('skills.importEmpty'))
  const result: (SkillCandidate & { folder: string; display: string })[] = []
  const names = new Set<string>()
  for (const skill of found) {
    const display =
      source.kind === 'zip' ? join(source.file, relative(folder, skill.file)) : skill.file
    const meta = await readSkillMeta(skill.folder, display)
    if (!meta.ok) throw new Error(meta.error)
    validateSkillName(meta.name)
    if (names.has(meta.name)) throw new Error(t('skills.importDuplicate', { name: meta.name }))
    names.add(meta.name)
    result.push({
      name: meta.name,
      description: meta.description,
      path: relative(folder, skill.folder) || '.',
      exists: Object.hasOwn(index.skills, meta.name),
      folder: skill.folder,
      display
    })
  }
  return { index, found: result }
}

export async function inspectSkillSource(
  library: string,
  input: SkillImportInput,
  env: NodeJS.ProcessEnv,
  signal?: AbortSignal
): Promise<SkillCandidate[]> {
  return withSource(
    input,
    env,
    async (folder, source) =>
      (await candidates(library, folder, source)).found.map(
        ({ name, description, path, exists }) => ({
          name,
          description,
          path,
          exists
        })
      ),
    signal
  )
}

export function checkImportSelection(names: string[], found: SkillCandidate[]): void {
  if (
    !names.length ||
    new Set(names).size !== names.length ||
    names.some((name) => !found.some((skill) => skill.name === name))
  )
    throw new Error(t('skills.importSelection'))
  for (const skill of found)
    if (names.includes(skill.name) && skill.exists)
      throw new Error(t('skills.importDuplicate', { name: skill.name }))
}

export function importedSource(
  source: SkillSource,
  root: string,
  skillFolder: string
): SkillSource {
  const subpath = relative(root, skillFolder)
  if (source.kind === 'folder') return { kind: 'folder', path: join(source.path, subpath) }
  if (source.kind === 'git')
    return { ...source, subpath: [source.subpath, subpath].filter(Boolean).join('/') }
  return source
}

export async function addSkills(
  library: string,
  input: SkillImportInput,
  names: string[],
  targets: string[],
  env: NodeJS.ProcessEnv,
  {
    adoptedFrom,
    approved,
    placeOf = () => undefined,
    signal
  }: {
    adoptedFrom?: string
    approved?: { source: SkillSource; actor: SkillActivityActor }
    placeOf?: (dir: string) => SkillActivityPlace | undefined
    signal?: AbortSignal
  } = {}
): Promise<{ skipped: string[] }> {
  const result = await withSource(
    input,
    env,
    async (folder, source) => {
      await mkdir(library, { recursive: true })
      for (const entry of await readdir(library, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.startsWith('.import-'))
          await removeTree(join(library, entry.name))
      }
      const { index, found } = await candidates(library, folder, source)
      checkImportSelection(names, found)
      const selected = found.filter((skill) => names.includes(skill.name))
      return withTempDir(library, '.import-', async (stage) => {
        const installed: string[] = []
        const placed: { name: string; target: string }[] = []
        const skipped: string[] = []
        try {
          for (const skill of selected) {
            const copy = join(stage, skill.name)
            const result = await cpTree(skill.folder, copy, (name) => SKIPPED_DIRS.has(name))
            skipped.push(...result.skipped.map((path) => `${skill.name}/${path}`))
            await checkBackupNames(copy)
            await writableFolders(copy)
            const meta = await readSkillMeta(copy, skill.display)
            if (!meta.ok) throw new Error(meta.error)
            const issues = checkSkillFormat(meta)
            if (issues.length) throw new SkillFormatRefusal(meta.name, issues)
            const hash = await hashSkillFolder(copy)
            for (const target of targets) {
              const state = await classifyPlacement(target, skill.name, hash)
              if (state !== 'absent' && state !== 'current')
                throw new Error(t('skills.importConflict', { name: skill.name, path: target }))
            }
            index.skills[skill.name] = {
              source:
                adoptedFrom === undefined
                  ? importedSource(approved?.source ?? source, folder, skill.folder)
                  : { kind: 'adopted', path: adoptedFrom },
              hash,
              tags: [],
              placements: targets,
              addedAt: new Date().toISOString()
            }
          }
          for (const skill of selected) {
            signal?.throwIfAborted()
            const destination = join(library, skill.name)
            if ((await unlessCode('ENOENT', null, lstat(destination))) !== null) {
              await trash(destination, library)
            }
            signal?.throwIfAborted()
            await rename(join(stage, skill.name), destination)
            installed.push(skill.name)
            for (const target of targets) {
              signal?.throwIfAborted()
              if (!approved) placed.push({ name: skill.name, target })
              const result = await placeSkill(library, skill.name, target, {
                agentApproved: approved !== undefined
              })
              if (result.state !== 'current')
                throw new Error(t('skills.importConflict', { name: skill.name, path: target }))
              if (approved) placed.push({ name: skill.name, target })
              skipped.push(...result.skipped)
            }
          }
          signal?.throwIfAborted()
          await writeLibraryIndex(library, index)
          return { skipped }
        } catch (error) {
          const rollback = await Promise.allSettled([
            ...placed.map(({ name, target }) =>
              removeSkill(name, target, false, undefined, { agentApproved: approved !== undefined })
            ),
            ...installed.map((name) => removeTree(join(library, name)))
          ])
          const failed = rollback.find((result) => result.status === 'rejected')
          if (failed?.status === 'rejected')
            throw new Error(
              t('skills.importRollback', {
                reason: messageOf(failed.reason)
              }),
              { cause: error }
            )
          throw error
        }
      })
    },
    signal
  )
  for (const name of names) {
    await appendSkillActivity(library, name, 'added', approved?.actor)
    for (const target of targets)
      await appendSkillActivity(library, name, 'turned-on', approved?.actor, placeOf(target))
  }
  return result
}
