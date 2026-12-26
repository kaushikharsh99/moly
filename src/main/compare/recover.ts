import { dropBrokenComparisons } from '../../shared/comparison'
import { messageOf } from '../../shared/errors'
import { t } from '../../renderer/src/strings/t'
import { finishDecision } from './decide'
import { comparisonIn, type CompareDeps } from './deps'
import { refreshComparison } from './results'
import { sendTexts } from './start'

// Once the sessions resumed at launch: goes on with whatever a quit or a crash cut short.
export async function recoverComparisons(d: CompareDeps): Promise<void> {
  await Promise.all(
    d.store.get().comparisons.map(({ id }) =>
      d.queue
        .run(id, () => recover(d, id))
        .catch((error: unknown) => {
          d.report(messageOf(error))
        })
    )
  )
}

async function recover(d: CompareDeps, id: string): Promise<void> {
  const { decision } = comparisonIn(d.store.get(), id)
  if (!decision) return restart(d, id)
  await finishDecision(d, id)
}

async function restart(d: CompareDeps, id: string): Promise<void> {
  const state = d.store.update((draft) => {
    for (const member of comparisonIn(draft, id).members)
      if (member.branch === null) member.notStarted ??= t('compare.cutOff')
    dropBrokenComparisons(draft)
  })
  if (!state.comparisons.some((comparison) => comparison.id === id)) return
  await sendTexts(d, id)
  // Waits for this step to end, as it runs in the same queue.
  void refreshComparison(d, id)
}
