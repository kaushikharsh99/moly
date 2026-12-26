import { closeSync, fsyncSync, openSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { open, rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { renameHeld, renameHeldSync } from './busy-file'
import { hasCode } from './errno'

const BACKUP = '.backup-'
const BACKUPS_KEPT = 5

// Flushed before the rename, so a power loss leaves the old file or the new one, never a cut-off one.
export async function replaceFlushed(filePath: string, contents: string): Promise<void> {
  const temporary = `${filePath}.tmp`
  const handle = await open(temporary, 'w', 0o600)
  try {
    await handle.writeFile(contents, 'utf8')
    await handle.sync()
  } finally {
    await handle.close()
  }
  await renameHeld(temporary, filePath)
}

export function replaceFlushedSync(filePath: string, contents: string | Buffer): void {
  const temporary = `${filePath}.tmp`
  const fd = openSync(temporary, 'w', 0o600)
  try {
    writeFileSync(fd, contents)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  renameHeldSync(temporary, filePath)
}

function backupNumber(filePath: string, name: string): number | null {
  const prefix = `${basename(filePath)}${BACKUP}`
  const number = name.startsWith(prefix) ? name.slice(prefix.length) : ''
  return /^\d+$/.test(number) ? Number(number) : null
}

function backupNumbers(filePath: string): number[] {
  let names: string[]
  try {
    names = readdirSync(dirname(filePath))
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return []
    throw error
  }
  return names
    .map((name) => backupNumber(filePath, name))
    .filter((number) => number !== null)
    .sort((a, b) => b - a)
}

// Newest first. Numbered, not dated, so a clock set back never makes an old backup look new.
export function backupFiles(filePath: string): string[] {
  return backupNumbers(filePath).map((number) => `${filePath}${BACKUP}${number}`)
}

export function newestBackupAt(filePath: string): number | null {
  const [newest] = backupFiles(filePath)
  return newest === undefined ? null : statSync(newest).mtimeMs
}

export async function addBackup(filePath: string, contents: string): Promise<void> {
  const [newest = 0] = backupNumbers(filePath)
  await replaceFlushed(`${filePath}${BACKUP}${newest + 1}`, contents)
  for (const old of backupFiles(filePath).slice(BACKUPS_KEPT))
    await rm(old, { force: true }).catch((error: unknown) => {
      console.error('Could not delete an old state backup', error)
    })
}
