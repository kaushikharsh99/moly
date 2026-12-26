import type { AgentReport } from '../../../shared/comparison-report'
import { t } from '../strings/t'
import { Markdown } from './aui/markdown'
import { ComparePart } from './ComparePart'

// The agent's own words under the heading it was asked for, or its last message as it is.
export function ReportedChanges({
  name,
  message,
  report
}: {
  name: string
  message: string
  report: AgentReport | null
}): React.JSX.Element {
  if (report)
    return (
      <ComparePart
        title={t('compare.result.changed')}
        note={t('compare.result.saidBy', { agent: name })}
      >
        <Markdown text={report.changed} />
      </ComparePart>
    )
  return (
    <ComparePart title={t('compare.page.report', { agent: name })}>
      {message ? (
        <Markdown text={message} />
      ) : (
        <p className="text-muted">{t('compare.page.noReport', { agent: name })}</p>
      )}
    </ComparePart>
  )
}

export function ReportedOpen({
  name,
  open
}: {
  name: string
  open: string | null
}): React.JSX.Element {
  return (
    <ComparePart
      title={t('compare.result.open')}
      note={open !== null && t('compare.result.saidBy', { agent: name })}
    >
      {open === null ? (
        <p className="text-muted">{t('compare.result.openUnsaid', { agent: name })}</p>
      ) : (
        <Markdown text={open} />
      )}
    </ComparePart>
  )
}
