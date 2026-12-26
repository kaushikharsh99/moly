import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { t } from '../renderer/src/strings/t'
import type { Platform } from '../shared/platform'
import { removeFolder } from './busy-file'
import { hasCode } from './errno'
import { recordExit } from './exit-log'
import { isPlainName } from './path-check'
import { paths } from './paths'
import { SPACE_PARTITION_PREFIX, spacePartitionName } from './preview/urls'
import { deletable } from './state-recovery'
import type { StateStore } from './store'

// Space ids are random UUIDs, which Electron writes to disk unescaped. A folder of any other shape is
// never swept, so a live space whose name Electron escaped or folded cannot look orphaned.
const SWEPT_FOLDER = new RegExp(
  `^${SPACE_PARTITION_PREFIX}[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$`,
  'i'
)

export async function removeSpacePartition(spaceId: string, platform: Platform): Promise<void> {
  if (!isPlainName(spaceId)) throw new Error(t('errors.unknown.space', { id: spaceId }))
  await removeFolder(join(paths.partitionsDir(), spacePartitionName(spaceId)), { platform })
}

// Electron keeps the files of a session opened in this run, and Windows a held cookie file, so a
// deleted space's folder can outlive its deletion; each start removes those left behind.
// deletable() spares what a recovered state may only have forgotten.
export async function sweepSpacePartitions(store: StateStore, platform: Platform): Promise<void> {
  const root = paths.partitionsDir()
  const names = await readdir(root).catch((error: unknown) => {
    if (hasCode(error, 'ENOENT')) return []
    throw error
  })
  const live = new Set(store.get().spaces.map(({ id }) => spacePartitionName(id).toLowerCase()))
  const orphans = names.filter((name) => SWEPT_FOLDER.test(name) && !live.has(name.toLowerCase()))
  for (const name of deletable(store, 'partitions', orphans)) {
    const path = join(root, name)
    await removeFolder(path, { platform }).catch((error: unknown) => {
      recordExit(`Could not delete the browser data folder ${path}`, error)
    })
  }
}
