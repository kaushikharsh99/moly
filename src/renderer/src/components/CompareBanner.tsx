import { useState } from 'react'
import type { Comparison } from '../../../shared/comparison'
import { agentName, errorMessage } from '../format'
import type { GlyphState } from '../glyphs'
import { t } from '../strings/t'
import { StatusGlyph } from './StatusGlyph'

interface Told {
  glyph: GlyphState
  title: string
  note?: string
}

function toldBy({ decision }: Comparison): Told | null {
  if (!decision) return null
  if (decision.kind === 'pick' && decision.step === 'merging')
    return {
      glyph: 'running',
      title: t('compare.banner.merging', { agent: agentName(decision.agent) })
    }
  if (decision.step === 'discarding')
    return { glyph: 'running', title: t('compare.banner.discarding') }
  if (decision.kind === 'reject')
    return {
      glyph: 'idle',
      title: t('compare.banner.rejected'),
      note: t('compare.banner.rejectedNote')
    }
  const agent = agentName(decision.agent)
  if (decision.kind === 'keep')
    return decision.step === 'asking'
      ? { glyph: 'running', title: t('compare.banner.asking', { agent }) }
      : {
          glyph: 'done',
          title: t('compare.banner.kept', { agent }),
          note: t('compare.banner.mergedNote')
        }
  return decision.undone
    ? {
        glyph: 'idle',
        title: t('compare.banner.undone', { agent }),
        note: t('compare.banner.undoneNote', { agent })
      }
    : {
        glyph: 'done',
        title: t('compare.banner.merged', { agent }),
        note: t('compare.banner.mergedNote')
      }
}

export function CompareBanner({
  comparison
}: {
  comparison: Comparison
}): React.JSX.Element | null {
  const [error, setError] = useState<string | null>(null)
  const told = toldBy(comparison)
  if (!told) return null
  const step = comparison.decision?.step
  const finish = (): void => {
    setError(null)
    window.moly
      .finishComparison(comparison.id)
      .catch((failure: unknown) => setError(errorMessage(failure)))
  }
  return (
    <section role="status" className="card flex items-start gap-2.5 px-3 py-2.5 text-xs">
      <StatusGlyph state={told.glyph} />
      <div className="min-w-0 flex-1">
        <b className="font-medium">{told.title}</b>
        {told.note && <p className="mt-1 max-w-[76ch] text-muted">{told.note}</p>}
        {error && (
          <p role="alert" className="mt-1 whitespace-pre-line text-st-error">
            {error}
          </p>
        )}
      </div>
      {(step === 'discarding' || step === 'asking') && (
        <button type="button" className="btn shrink-0" onClick={finish}>
          {t(step === 'asking' ? 'compare.refused.retry' : 'compare.banner.finish')}
        </button>
      )}
    </section>
  )
}
