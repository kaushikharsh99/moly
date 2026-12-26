import type { LocalMergeBar } from '../../shared/types'
import { plural, t } from './strings/t'

// Under Merge on its own the line says the merge waits instead of asking to try again.
export function refusedText(bar: Extract<LocalMergeBar, { kind: 'refused' }>): string {
  const line = bar.waits ? 'waits' : 'refused'
  switch (bar.reason) {
    case 'detached':
      return t(`localMerge.bar.${line}.detached`, { target: bar.target })
    case 'notOnTarget':
      return t(`localMerge.bar.${line}.notOnTarget`, { current: bar.current, target: bar.target })
    default:
      return plural(`localMerge.bar.${line}.${bar.reason}`, bar.files.length)
  }
}
