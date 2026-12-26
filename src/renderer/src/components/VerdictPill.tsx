import type { Verdict } from '../../../shared/comparison-results'
import { plural, t } from '../strings/t'
import { Pill, type Tone } from './Pill'

const TONE: Record<Verdict['kind'], Tone> = {
  passed: 'done',
  failed: 'error',
  left: 'wait',
  waiting: 'wait'
}

export function VerdictPill({ verdict: { kind, count } }: { verdict: Verdict }): React.JSX.Element {
  return (
    <Pill tone={TONE[kind]}>
      {kind === 'waiting'
        ? t('compare.result.verdict.waiting')
        : plural(`compare.result.verdict.${kind}`, count)}
    </Pill>
  )
}
