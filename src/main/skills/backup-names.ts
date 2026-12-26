import { basename, relative, sep } from 'node:path'
import { t } from '../../renderer/src/strings/t'
import { walk } from '../config/fs-safe'

export class UnsupportedBackupName extends Error {}

export function checkBackupPath(path: string): void {
  if (
    path.includes('\\') ||
    path.split('/').some((part) => {
      const folded = part
        .toLowerCase()
        .replace(/[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g, '')
      return /^(?:\.git|git~1)[ .]*(?::|$)/.test(folded)
    })
  )
    throw new UnsupportedBackupName(t('skillBackup.unsupportedName', { path }))
}

export async function checkBackupNames(folder: string): Promise<void> {
  for (const entry of await walk(folder, { maxDepth: Infinity }))
    checkBackupPath([basename(folder), ...relative(folder, entry.path).split(sep)].join('/'))
}
