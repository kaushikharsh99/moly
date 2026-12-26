import type { AgentKind, LocalMergeBar } from '../../../shared/types'
import { agentName } from '../format'
import { refusedText } from '../local-merge-text'
import { t } from '../strings/t'
import { StatusGlyph } from './StatusGlyph'

export type Refusal = { agent: AgentKind } & ({ bar: LocalMergeBar } | { error: string })

function reasonOf(refusal: Refusal): string {
  if ('error' in refusal) return refusal.error
  const { bar } = refusal
  const agent = agentName(refusal.agent)
  if (bar.kind === 'refused') return refusedText(bar)
  return t(bar.kind === 'in-folder' ? 'compare.refused.inFolder' : 'compare.refused.clash', {
    agent
  })
}

export function CompareRefusal({
  refusal,
  busy,
  onRetry
}: {
  refusal: Refusal
  busy: boolean
  onRetry: () => void
}): React.JSX.Element {
  const files = 'bar' in refusal && 'files' in refusal.bar ? refusal.bar.files : []
  return (
    <section role="alert" className="card flex items-start gap-2.5 px-3 py-2.5 text-xs">
      <StatusGlyph state="warning" />
      <div className="min-w-0 flex-1">
        <b className="font-medium">
          {t('compare.refused.title', { agent: agentName(refusal.agent) })}
        </b>
        <p className="mt-1 max-w-[76ch] text-fg-2">{reasonOf(refusal)}</p>
        {files.length > 0 && (
          <ul
            aria-label={t('localMerge.bar.files')}
            className="mt-1.5 max-h-24 overflow-y-auto font-mono text-muted"
          >
            {files.map((file) => (
              <li key={file} className="truncate" title={file}>
                {file}
              </li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className="btn shrink-0" disabled={busy} onClick={onRetry}>
        {t('compare.refused.retry')}
      </button>
    </section>
  )
}
