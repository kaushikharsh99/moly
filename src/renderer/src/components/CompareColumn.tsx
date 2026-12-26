import { Fragment } from 'react'
import {
  memberSession,
  memberState,
  type Comparison,
  type ComparisonMember
} from '../../../shared/comparison'
import { reportOf } from '../../../shared/comparison-report'
import {
  currentTests,
  memberReview,
  memberTally,
  testable,
  testsSettled,
  verdictOf
} from '../../../shared/comparison-results'
import type { AppState } from '../../../shared/types'
import { checksOf } from '../compare-checks'
import { memberFacts, resultGlyph, wordOf } from '../comparison-view'
import { agentName, roughDurationLabel } from '../format'
import { useNow } from '../hooks'
import { useMoly } from '../store'
import { t } from '../strings/t'
import { AgentLogo } from './AgentLogo'
import { CompareActions } from './CompareActions'
import { CompareChecks } from './CompareChecks'
import { CompareFiles } from './CompareFiles'
import { ComparePart } from './ComparePart'
import { ReportedChanges, ReportedOpen } from './CompareReport'
import { Pill } from './Pill'
import { StatusGlyph } from './StatusGlyph'
import { VerdictPill } from './VerdictPill'

export function CompareColumn({
  state,
  comparison,
  member,
  suggested,
  busy,
  onUse,
  onUndo,
  onRunTests
}: {
  state: AppState
  comparison: Comparison
  member: ComparisonMember
  suggested: boolean
  busy: boolean
  onUse: () => void
  onUndo: (taskId: string) => void
  onRunTests: () => void
}): React.JSX.Element {
  const requests = useMoly((store) => store.requests)
  const quickReplies = useMoly((store) => store.quickReplies)
  const session = memberSession(state, member)
  const turnStartedAt = useMoly((store) =>
    session ? store.liveActivities[session.id]?.turnStartedAt : undefined
  )
  const now = useNow().getTime()
  const { agent, branch, taskId } = member
  const { decision } = comparison
  const name = agentName(agent)
  const word = wordOf(state, comparison, member, { requests, quickReplies })
  const { account, workMs } = memberFacts(state, member, turnStartedAt, now)
  const facts = [
    branch && <span className="font-mono text-[11px]">{branch}</span>,
    workMs !== null && t('compare.page.workedFor', { time: roughDurationLabel(workMs / 1000) }),
    t('compare.page.account', { account })
  ].filter(Boolean)
  const report = member.ended ? reportOf(member.ended.message) : null
  const preset = session?.skillFlow?.name ?? null
  const verdict = word === 'finished' ? verdictOf(memberTally(state, comparison, member)) : null
  const tests = currentTests(member)
  const toRun = !decision && testable(state, member)
  const checks = checksOf(member, memberReview(state, comparison, member), tests, {
    preset: comparison.skillFlowId !== null,
    runs: toRun
  })
  const gone = word === 'discarded' || word === 'removed'
  const working = !decision && ['starting', 'running'].includes(memberState(state, member))
  return (
    <article
      aria-label={name}
      className={`flex min-w-0 flex-col rounded-lg border bg-bg ${word === 'merged' || word === 'kept' ? 'border-st-done' : 'border-line-strong'} ${gone ? 'text-muted' : ''}`}
    >
      <header className="grid gap-1.5 border-b border-line px-3 pt-3 pb-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <AgentLogo agent={agent} decorative />
          <h3 className="font-semibold">{name}</h3>
          {suggested && <Pill tone="info">{t('compare.result.suggested')}</Pill>}
          <span className="ml-auto flex items-center gap-1.5 text-xs">
            <StatusGlyph state={resultGlyph(word, verdict)} />
            {verdict ? <VerdictPill verdict={verdict} /> : t(`compare.state.${word}`)}
          </span>
        </div>
        <p className="flex flex-wrap items-center text-xs break-all text-muted">
          {facts.map((fact, index) => (
            <Fragment key={index}>
              {index > 0 && <span className="sep">{'·'}</span>}
              <span>{fact}</span>
            </Fragment>
          ))}
        </p>
      </header>
      <CompareActions
        state={state}
        comparison={comparison}
        member={member}
        word={word}
        busy={busy}
        onUse={onUse}
        onUndo={onUndo}
      />
      <div className="grid flex-1 content-start gap-3 px-3 py-3 text-[13px]">
        {member.notStarted !== undefined && (
          <ComparePart title={t('compare.page.notStarted')}>
            <p className="break-words text-st-error">{member.notStarted}</p>
          </ComparePart>
        )}
        {member.ended?.error && (word === 'failed' || gone) && (
          <ComparePart title={t('compare.page.whyFailed')}>
            <p className="break-words text-st-error">{member.ended.error}</p>
          </ComparePart>
        )}
        {member.ended ? (
          <ReportedChanges name={name} message={member.ended.message} report={report} />
        ) : (
          taskId && <p className="text-muted">{t('compare.page.notDone', { agent: name })}</p>
        )}
        {!working && member.changes && (
          <>
            <CompareFiles changes={member.changes} />
            <CompareChecks
              preset={preset}
              {...checks}
              onRunTests={toRun && tests && !testsSettled(member) ? onRunTests : null}
            />
          </>
        )}
        {report && <ReportedOpen name={name} open={report.open} />}
      </div>
    </article>
  )
}
