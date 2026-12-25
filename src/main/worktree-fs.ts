import {
  lstat,
  mkdir,
  readlink,
  realpath,
  rename,
  rm,
  symlink,
  type FileHandle
} from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { t } from '../renderer/src/strings/t'
import { isNetworkPath } from '../shared/path-rules'
import { hasCode, unlessCode } from './errno'
import { git } from './git'
import {
  below,
  hasGitName,
  isDevicePath,
  isGitName,
  isUnsafeName,
  realPathOf,
  within
} from './path-check'
import { openNoFollow } from './open-no-follow'
import { platform } from './platform'
import { hasModeBits } from './posix-owner'

export type WorktreeState =
  | { type: 'file'; mode: number; size: number; mtimeMs: number; ino: number }
  | { type: 'symlink'; target: string }

function unsafe(): Error {
  return new Error(t('checkpoint.unsafePath'))
}

// Revalidate on every operation; a prior source verification is not an access grant.
async function containedPath(
  worktree: string,
  file: string,
  createParents = false
): Promise<string> {
  const root = await realpath(worktree)
  const name = isAbsolute(file) ? relative(resolve(worktree), file) : file
  const parts = name.split(platform === 'windows' ? /[\\/]/ : '/').filter((part) => part !== '.')
  if (!parts.length || parts.some(isUnsafeName) || isDevicePath(file) || name.includes('\0'))
    throw unsafe()
  let parent = root
  for (const part of parts.slice(0, -1)) {
    const next = join(parent, part)
    if (createParents) await unlessCode('EEXIST', undefined, mkdir(next))
    const state = await lstat(next)
    if (!state.isDirectory() || state.isSymbolicLink()) throw unsafe()
    const real = await realpath(next)
    // Compare parents so disk casing and Unicode normalization can differ from Git's names.
    // A short name such as GIT~1 or GI5B2F~1 reaches .git under a name no lexical rule knows.
    if (dirname(real) !== parent || isGitName(basename(real))) throw unsafe()
    parent = real
  }
  if ((await realpath(parent)) !== parent) throw unsafe()
  const target = join(parent, parts[parts.length - 1])
  if (await isGitEntry(parent, target)) throw unsafe()
  return target
}

// Another name for the folder's .git entry, such as a short name like GI5B2F~1 or a hard link: compared by
// the entry itself, without following links.
async function isGitEntry(parent: string, path: string): Promise<boolean> {
  const [entry, gitEntry] = await Promise.all([
    unlessCode('ENOENT', null, lstat(path)),
    unlessCode('ENOENT', null, lstat(join(parent, '.git')))
  ])
  return (
    entry !== null && gitEntry !== null && entry.dev === gitEntry.dev && entry.ino === gitEntry.ino
  )
}

// True when the path, with every symlink on it resolved, is the worktree or below it and outside .git.
export async function isInsideWorktree(worktree: string, path: string): Promise<boolean> {
  if (!path || path.includes('\0')) return false
  const asked = resolve(worktree, path)
  // Looking up a network path makes Windows sign in to its host.
  if (isNetworkPath(asked, platform) && !within(asked, worktree)) return false
  const root = await realpath(worktree)
  const real = await realPathOf(asked)
  return real !== null && within(real, root) && !hasGitName(relative(root, real))
}

export async function stateInWorktree(
  worktree: string,
  file: string
): Promise<WorktreeState | null> {
  try {
    const path = await containedPath(worktree, file)
    const state = await lstat(path)
    if (state.isSymbolicLink()) {
      return { type: 'symlink', target: await readlink(path) }
    }
    if (!state.isFile()) throw unsafe()
    return {
      type: 'file',
      mode: state.mode & 0o111 ? 0o755 : 0o644,
      size: state.size,
      mtimeMs: state.mtimeMs,
      ino: state.ino
    }
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return null
    throw error
  }
}

type ReadOpened<T> = (handle: FileHandle, size: number) => Promise<T>

// The final component is never followed, and the path is checked again once open, so a file swapped
// in between is refused.
async function readChecked<T>(
  locate: () => Promise<{ path: string; recheck: () => Promise<void> }>,
  read: ReadOpened<T>
): Promise<T | null> {
  try {
    const { path, recheck } = await locate()
    const handle = await openNoFollow(path, 'read')
    try {
      const opened = await handle.stat({ bigint: true })
      if (!opened.isFile()) throw unsafe()
      await recheck()
      const current = await lstat(path, { bigint: true })
      if (current.dev !== opened.dev || current.ino !== opened.ino) throw unsafe()
      return await read(handle, Number(opened.size))
    } finally {
      await handle.close()
    }
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return null
    if (hasCode(error, 'ELOOP')) throw unsafe()
    throw error
  }
}

function readOpened<T>(worktree: string, file: string, read: ReadOpened<T>): Promise<T | null> {
  return readChecked(
    async () => ({
      path: await containedPath(worktree, file),
      recheck: async () => {
        await containedPath(worktree, file)
      }
    }),
    read
  )
}

export function readInWorktree(
  worktree: string,
  file: string,
  signal?: AbortSignal
): Promise<Buffer | null> {
  return readOpened(worktree, file, (handle) => handle.readFile({ signal }))
}

const READ_CHUNK_BYTES = 64 * 1024

// The size is checked when opened and again while reading, so a file that grows is still refused.
async function readBounded(
  handle: FileHandle,
  size: number,
  maxBytes: number
): Promise<Buffer | 'tooLarge'> {
  if (size > maxBytes) return 'tooLarge'
  const chunks: Buffer[] = []
  let total = 0
  for (;;) {
    const { bytesRead, buffer } = await handle.read({ buffer: Buffer.alloc(READ_CHUNK_BYTES) })
    if (bytesRead === 0) return Buffer.concat(chunks, total)
    total += bytesRead
    if (total > maxBytes) return 'tooLarge'
    chunks.push(buffer.subarray(0, bytesRead))
  }
}

export function readBoundedInWorktree(
  worktree: string,
  file: string,
  maxBytes: number
): Promise<Buffer | 'tooLarge' | null> {
  return readOpened(worktree, file, (handle, size) => readBounded(handle, size, maxBytes))
}

const PACKAGE_NAME = /^(?:@[\w.~-]+\/)?[\w.~-]+$/

function packagePath(rel: string): string[] {
  const parts = rel.split('/').filter((part) => part !== '.')
  const name = parts.at(-1) ?? ''
  if (
    isAbsolute(rel) ||
    rel.includes('\0') ||
    rel.includes('\\') ||
    parts.some((part) => part === '' || part === '..') ||
    !(name === 'package.json' || name.endsWith('.css'))
  )
    throw unsafe()
  return parts
}

async function packageDirectory(worktree: string, dir: string, pkg: string): Promise<string> {
  if (!PACKAGE_NAME.test(pkg) || pkg.split('/').some((part) => part === '.' || part === '..'))
    throw unsafe()
  const modules = await containedPath(worktree, join(dir, 'node_modules'))
  const real = await realpath(join(modules, pkg))
  if (!(await lstat(real)).isDirectory()) throw unsafe()
  return real
}

// Package files are theme data only. The package folder may be a link out of the worktree (a linked
// node_modules or a package store), so its files are confined to its real folder instead.
// `directories` keeps each package's folder for the length of one theme read.
export function readPackageFile(
  worktree: string,
  dir: string,
  pkg: string,
  rel: string,
  options: { maxBytes: number; directories?: Map<string, Promise<string>> }
): Promise<Buffer | 'tooLarge' | null> {
  return readChecked(
    async () => {
      const parts = packagePath(rel)
      const key = `${dir}\0${pkg}`
      let found = options.directories?.get(key)
      if (!found) {
        found = packageDirectory(worktree, dir, pkg)
        options.directories?.set(key, found)
      }
      const directory = await found
      const path = join(directory, ...parts)
      return {
        path,
        recheck: async () => {
          if (!below(await realpath(path), directory)) throw unsafe()
        }
      }
    },
    (handle, size) => readBounded(handle, size, options.maxBytes)
  )
}

export async function stageInWorktree(
  worktree: string,
  file: string,
  content: { write: (file: FileHandle) => Promise<void>; mode: number } | { target: string }
): Promise<string> {
  await containedPath(worktree, file, true)
  const temporary = join(dirname(file), `.moly-${randomUUID()}`)
  const path = await containedPath(worktree, temporary)
  try {
    if ('target' in content) await symlink(content.target, path).catch(linkRefused(file))
    else {
      const handle = await openNoFollow(path, 'create', { fileMode: content.mode })
      try {
        await content.write(handle)
        if (hasModeBits(platform)) await handle.chmod(content.mode)
      } finally {
        await handle.close()
      }
    }
    await containedPath(worktree, temporary)
    return temporary
  } catch (error) {
    await rm(path, { force: true })
    throw error
  }
}

// Without Developer Mode Windows refuses to create a symbolic link with EPERM.
const linkRefused =
  (file: string) =>
  (error: unknown): never => {
    if (platform === 'windows' && hasCode(error, 'EPERM')) {
      throw new Error(t('checkpoint.linkNotAllowed', { path: file }), { cause: error })
    }
    throw error
  }

async function assertFileOrLink(path: string): Promise<void> {
  const state = await unlessCode('ENOENT', null, lstat(path))
  if (state && !state.isFile() && !state.isSymbolicLink()) throw unsafe()
}

export async function renameInWorktree(
  worktree: string,
  from: string,
  to: string,
  move: (from: string, to: string) => Promise<void> = rename
): Promise<void> {
  const source = await containedPath(worktree, from)
  const destination = await containedPath(worktree, to)
  await assertFileOrLink(source)
  await assertFileOrLink(destination)
  await move(source, destination)
}

export async function removeInWorktree(worktree: string, file: string): Promise<void> {
  const path = await containedPath(worktree, file)
  await assertFileOrLink(path)
  await rm(path, { force: true })
}

export async function writeAtomicInWorktree(
  worktree: string,
  file: string,
  bytes: Buffer,
  mode: number
): Promise<void> {
  const temporary = await stageInWorktree(worktree, file, {
    write: (file) => file.writeFile(bytes),
    mode
  })
  try {
    if ((await stateInWorktree(worktree, file))?.type === 'symlink') throw unsafe()
    await renameInWorktree(worktree, temporary, file)
  } finally {
    await removeInWorktree(worktree, temporary)
  }
}

export async function listWorktreeFiles(
  worktree: string,
  env: NodeJS.ProcessEnv,
  signal?: AbortSignal
): Promise<string[]> {
  return (
    await git(
      worktree,
      ['ls-files', '-z', '-c', '-o', '--exclude-standard', '--deduplicate'],
      env,
      signal
    )
  )
    .split('\0')
    .filter(Boolean)
}
