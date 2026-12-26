import { useCallback, useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { comparisonPhase, type Comparison } from '../../../shared/comparison'
import { suggestionOf } from '../../../shared/comparison-results'
import type { AgentKind, AppState } from '../../../shared/types'
import { errorMessage } from '../format'
import { t } from '../strings/t'
import { CompareBanner } from './CompareBanner'
import { CompareColumn } from './CompareColumn'
import { KeepDialog, PickDialog, RejectDialog, UndoDialog } from './CompareDialogs'
import { CompareRefusal, type Refusal } from './CompareRefusal'
import { CompareSuggestion } from './CompareSuggestion'

type Asked =
  | { kind: 'pick'; agent: AgentKind }
  | { kind: 'reject' }
  | { kind: 'undo'; agent: AgentKind; taskId: string }

export function ComparePage({
  state,
  comparison
}: {
  state: AppState
  comparison: Comparison
}): React.JSX.Element {
  const [asked, setAsked] = useState<Asked | null>(null)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [busy, setBusy] = useState(false)
  const { id, title, members, decision } = comparison
  const phase = comparisonPhase(state, comparison)
  const Confirm = comparison.remote ? KeepDialog : PickDialog
  const suggestion = suggestionOf(state, comparison)
  const close = (): void => setAsked(null)
  const refresh = useCallback((): void => {
    window.moly
      .refreshComparison(id)
      .catch((error: unknown) => console.error('Reading the compared results failed', error))
  }, [id])
  useEffect(refresh, [refresh])
  const pick = async (agent: AgentKind): Promise<void> => {
    setRefusal(null)
    const result = await window.moly.pickComparison(id, agent)
    if (result.kind !== 'merged' && result.kind !== 'kept') setRefusal({ agent, bar: result })
  }
  const retry = (agent: AgentKind): void => {
    setBusy(true)
    pick(agent)
      .catch((error: unknown) => setRefusal({ agent, error: errorMessage(error) }))
      .finally(() => setBusy(false))
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="grid gap-4 px-6 pt-5 pb-10">
        <header className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            {!decision && (
              <p className="mt-1 max-w-[76ch] text-xs text-muted">{t('compare.page.intro')}</p>
            )}
          </div>
          {!decision && (
            <button
              type="button"
              className="btn btn-lg shrink-0"
              disabled={busy}
              onClick={() => setAsked({ kind: 'reject' })}
            >
              <Trash2 aria-hidden />
              {t('compare.page.rejectAll')}
            </button>
          )}
        </header>
        <CompareBanner comparison={comparison} />
        {suggestion && <CompareSuggestion suggestion={suggestion} />}
        {refusal && !decision && (
          <CompareRefusal refusal={refusal} busy={busy} onRetry={() => retry(refusal.agent)} />
        )}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3">
          {members.map((member) => (
            <CompareColumn
              key={member.agent}
              state={state}
              comparison={comparison}
              member={member}
              suggested={suggestion?.agent === member.agent}
              busy={busy || phase === 'deciding'}
              onUse={() => setAsked({ kind: 'pick', agent: member.agent })}
              onUndo={(taskId) => setAsked({ kind: 'undo', agent: member.agent, taskId })}
              onRunTests={refresh}
            />
          ))}
        </div>
      </div>
      {asked?.kind === 'pick' && (
        <Confirm
          state={state}
          comparison={comparison}
          agent={asked.agent}
          onConfirm={() => pick(asked.agent)}
          onClose={close}
        />
      )}
      {asked?.kind === 'reject' && (
        <RejectDialog state={state} comparison={comparison} onClose={close} />
      )}
      {asked?.kind === 'undo' && (
        <UndoDialog agent={asked.agent} taskId={asked.taskId} onClose={close} />
      )}
    </div>
  )
}
