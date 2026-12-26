import { currentLanguage, t } from '../renderer/src/strings/t'
import type { SweptArea } from '../shared/types'
import type { StateStore } from './store'

// A recovered state may not list files it once did. The first run of a sweep after a recovery keeps
// what it finds unlisted and records it; later runs delete only what became unlisted since.
export function deletable(
  store: Pick<StateStore, 'read' | 'update'>,
  area: SweptArea,
  orphans: string[]
): string[] {
  const recovery = store.read((state) => state.recovery)
  if (!recovery) return orphans
  const kept = recovery.kept[area]
  if (kept) return orphans.filter((name) => !kept.includes(name))
  store.update((draft) => {
    if (draft.recovery) draft.recovery.kept[area] = orphans
  })
  return []
}

export function recoveryNotice({
  recoveredFrom,
  restoredAt
}: Pick<StateStore, 'recoveredFrom' | 'restoredAt'>): { message: string; detail: string } | null {
  if (recoveredFrom === null && restoredAt === null) return null
  const time = new Intl.DateTimeFormat(currentLanguage(), {
    dateStyle: 'medium',
    timeStyle: 'short'
  })
  return {
    message: restoredAt
      ? t('errors.stateRestored', { time: time.format(restoredAt) })
      : t('errors.stateRecovered'),
    detail: [
      ...(recoveredFrom === null ? [] : [t('errors.stateDamagedFile', { path: recoveredFrom })]),
      t('errors.stateFilesKept')
    ].join('\n\n')
  }
}
