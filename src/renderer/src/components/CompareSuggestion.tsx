import { Info } from 'lucide-react'
import type { Suggestion } from '../../../shared/comparison-results'
import { agentName } from '../format'
import { t } from '../strings/t'
import { Pill } from './Pill'

export function CompareSuggestion({
  suggestion: { agent, why }
}: {
  suggestion: Suggestion
}): React.JSX.Element {
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-md bg-bg-well px-3 py-2 text-xs">
      <Info className="size-3.5 flex-none text-muted" aria-hidden />
      <Pill tone="info">{t('compare.result.suggested')}</Pill>
      {t(`compare.result.why.${why}`, { agent: agentName(agent) })}
    </p>
  )
}
