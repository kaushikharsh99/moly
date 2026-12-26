import { ExternalLink, GitPullRequest } from 'lucide-react'
import { useState } from 'react'
import { removalUnfinished } from '../../../shared/sessions'
import type { AppState, Session } from '../../../shared/types'
import { askToFix, askToTryAgain, hideNeedsYou, hidePullRow } from '../board-answers'
import { bulkRefusal, pendingQuestion, pickReason, type BulkRefusal } from '../board-model'
import type { BoardComparison } from '../board-comparisons'
import type { LedNeed } from '../board-orchestrators'
import { ageLabel, errorMessage } from '../format'
import { useNow } from '../hooks'
import { arrivals, resultsInOrder, rowKey, type NeedsYou } from '../needs-you'
import { fixAgent, pullRowLine, type PullRow } from '../pull-requests'
import { run, select, useMoly } from '../store'
import { t } from '../strings/t'
import { AgentLogo } from './AgentLogo'
import type { AskWho } from './AskParts'
import { ComparisonReady } from './BoardComparisons'
import { PickBox } from './PickBox'
import { LedNeedCard } from './BoardOrchestrators'
import { FailedTurnButton } from './FailedTurnButton'
import { PermissionAsk } from './PermissionAsk'
import { QuestionAsk } from './QuestionAsk'
import { SpaceTag } from './SpaceTag'
import { StatusGlyph } from './StatusGlyph'

// Keys that showed up since the last change of the list; the first look has none.
function useArrivals(keys: string[]): ReadonlySet<string> {
  const joined = keys.join('\n')
  const [seen, setSeen] = useState({ joined, keys: new Set(keys) })
  const [fresh, setFresh] = useState<ReadonlySet<string>>(() => new Set())
  if (seen.joined !== joined) {
    setSeen({ joined, keys: new Set(keys) })
    setFresh(arrivals(seen.keys, keys))
  }
  return fresh
}

export function NeedsYouList({
  state,
  rows,
  led,
  compared,
  pulls,
  filtered
}: {
  state: AppState
  rows: NeedsYou[]
  led: LedNeed[]
  compared: BoardComparison[]
  pulls: PullRow[]
  filtered: boolean
}): React.JSX.Element {
  const now = useNow()
  const fresh = useArrivals([
    ...led.map(({ key }) => key),
    ...rows.map(rowKey),
    ...compared.map(({ id }) => id),
    ...pulls.map(({ key }) => key)
  ])
  if (rows.length === 0 && led.length === 0 && compared.length === 0 && pulls.length === 0)
    return (
      <p className="flex h-9 items-center gap-2 text-xs text-muted">
        <StatusGlyph state="done" />
        {t('board.nothingNeedsYou')}
      </p>
    )
  const asks = rows.filter((row) => row.kind === 'permission' || row.kind === 'question')
  const results = resultsInOrder(
    rows.filter((row) => row.kind === 'stopped' || row.kind === 'finished'),
    pulls
  )
  const item = (row: NeedsYou): React.JSX.Element => (
    <Arrival key={rowKey(row)} fresh={fresh.has(rowKey(row))}>
      <NeedsYouItem row={row} state={state} filtered={filtered} now={now} />
    </Arrival>
  )
  const cards = led.length + asks.length + compared.length
  return (
    <>
      {cards > 0 && (
        <ul className="grid gap-2">
          {led.map((need) => (
            <Arrival key={need.key} fresh={fresh.has(need.key)}>
              <LedNeedCard need={need} state={state} filtered={filtered} now={now} />
            </Arrival>
          ))}
          {asks.map(item)}
          {compared.map((comparison) => (
            <Arrival key={comparison.id} fresh={fresh.has(comparison.id)}>
              <ComparisonReady comparison={comparison} filtered={filtered} now={now} />
            </Arrival>
          ))}
        </ul>
      )}
      {results.length > 0 && (
        <ul className={cards ? 'mt-2.5' : ''}>
          {results.map((result) =>
            result.kind === 'session' ? (
              item(result.row)
            ) : (
              <Arrival key={result.row.key} fresh={fresh.has(result.row.key)}>
                <PullRequestRow row={result.row} state={state} filtered={filtered} now={now} />
              </Arrival>
            )
          )}
        </ul>
      )}
    </>
  )
}

// A row that arrives while the list is on screen eases in once; the class stays for its lifetime.
function Arrival({
  fresh,
  children
}: {
  fresh: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const [arrived] = useState(fresh)
  return <li className={arrived ? 'arrive rounded-md' : undefined}>{children}</li>
}

function NeedsYouItem({
  row,
  state,
  filtered,
  now
}: {
  row: NeedsYou
  state: AppState
  filtered: boolean
  now: Date
}): React.JSX.Element | null {
  const request = useMoly((store) =>
    store.requests.find((item) => item.requestId === row.requestId)
  )
  const question = useMoly((store) => pendingQuestion(row.sessionId, store.quickReplies))
  const session = state.sessions.find(({ id }) => id === row.sessionId)
  const task = state.tasks.find(({ id }) => id === session?.taskId)
  if (!session || !task) return null
  const who: AskWho = {
    sessionId: session.id,
    agent: session.agent,
    name: session.name,
    worktree: task.title,
    space: filtered ? null : row.space,
    since: row.since,
    helper: request?.helper?.name ?? null,
    refusal: bulkRefusal(session, task)
  }
  if (row.kind === 'permission')
    return request ? (
      <PermissionAsk
        request={request}
        who={who}
        worktreePath={task.worktreePath}
        draftKey={rowKey(row)}
        now={now}
      />
    ) : null
  if (row.kind === 'question')
    return (
      <QuestionAsk
        text={row.title}
        question={question ?? null}
        who={who}
        draftKey={rowKey(row)}
        now={now}
      />
    )
  return (
    <ResultRow
      row={row}
      session={session}
      worktree={task.title}
      refusal={who.refusal}
      filtered={filtered}
      now={now}
    />
  )
}

function ResultRow({
  row,
  session,
  worktree,
  refusal,
  filtered,
  now
}: {
  row: NeedsYou
  session: Session
  worktree: string
  refusal: BulkRefusal | null
  filtered: boolean
  now: Date
}): React.JSX.Element {
  const error = useMoly((store) => store.errors[session.id])
  const actionError = useMoly((store) => store.actionErrors[session.id])
  const lastLine = useMoly((store) => store.lastLine[session.id])
  const stopped = row.kind === 'stopped'
  const status =
    actionError ??
    (session.removing
      ? t(removalUnfinished(session) ? 'remove.unfinished' : 'remove.removing')
      : stopped
        ? (error ?? t('board.stopped'))
        : lastLine || t('needsYou.finished'))
  const line = [status, pickReason(refusal)].filter(Boolean).join(' · ')
  return (
    <div className="row grid min-h-[34px] grid-cols-[16px_14px_14px_minmax(0,1fr)_auto_32px] items-center gap-x-2 rounded-md px-3">
      <PickBox sessionId={session.id} name={session.name} worktree={worktree} refusal={refusal} />
      <StatusGlyph state={stopped ? 'error' : 'done'} />
      <AgentLogo agent={session.agent} />
      <span className="flex min-w-0 items-center gap-2">
        <b className="max-w-[60%] shrink-0 truncate font-medium" title={worktree}>
          {worktree}
        </b>
        {!filtered && <SpaceTag always space={row.space} />}
        <span className="truncate text-xs text-muted" title={line}>
          {line}
        </span>
      </span>
      <span className="row-acts">
        {!session.removing && (
          <button type="button" className="btn" onClick={() => select(session.id)}>
            {t(stopped ? 'needsYou.seeWhatWentWrong' : 'needsYou.seeResult')}
          </button>
        )}
        {stopped &&
          !session.removing &&
          (session.failedTurn ? (
            <FailedTurnButton session={session} className="btn btn-primary" />
          ) : (
            <button type="button" className="btn" onClick={() => askToTryAgain(session.id)}>
              {t('needsYou.tryAgain', { agent: session.name })}
            </button>
          ))}
        <button
          type="button"
          className="btn btn-ghost"
          title={t('needsYou.hideHint')}
          onClick={() => hideNeedsYou(row)}
        >
          {t('needsYou.hide')}
        </button>
      </span>
      <span className="num text-right text-[11px] text-muted">{ageLabel(row.since, now)}</span>
    </div>
  )
}

function PullRequestRow({
  row,
  state,
  filtered,
  now
}: {
  row: PullRow
  state: AppState
  filtered: boolean
  now: Date
}): React.JSX.Element {
  const opener = useMoly((store) => store.pullRequests.openers[row.taskId])
  const asked = useMoly((store) => store.askedPulls[row.key])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const agent = fixAgent(state.sessions, row.taskId, opener)
  // A disabled button shows no tooltip, so the reason it is disabled joins the line.
  const blocked =
    row.wait.kind === 'fix' && !asked && agent.kind !== 'ready'
      ? t(agent.kind === 'none' ? 'pullRequests.noAgent' : 'pullRequests.allPaused')
      : null
  const line =
    error ?? [pullRowLine(row.pull, row.wait), blocked].filter((part) => part).join(' · ')
  const fix = (): void => {
    if (agent.kind !== 'ready') return
    setSending(true)
    setError(null)
    askToFix(row, agent.session)
      .catch((cause: unknown) => setError(errorMessage(cause)))
      .finally(() => setSending(false))
  }
  return (
    <div className="row grid min-h-[34px] grid-cols-[16px_14px_14px_minmax(0,1fr)_auto_32px] items-center gap-x-2 rounded-md px-3">
      <span />
      <StatusGlyph state={row.wait.kind === 'fix' ? 'error' : 'waiting'} />
      <GitPullRequest aria-hidden className="size-3.5 text-muted" />
      <span className="flex min-w-0 items-center gap-2">
        <b className="max-w-[60%] shrink-0 truncate font-medium" title={row.title}>
          {row.title}
        </b>
        {!filtered && <SpaceTag always space={row.space} />}
        <span
          className="num shrink-0 text-xs text-muted"
          title={t('pullRequests.label', { number: row.pull.number })}
        >
          {t('pullRequests.number', { number: row.pull.number })}
        </span>
        <span className={`truncate text-xs ${error ? 'text-st-error' : 'text-muted'}`} title={line}>
          {line}
        </span>
      </span>
      <span className="row-acts">
        {row.wait.kind === 'review' ? (
          <button
            type="button"
            className="btn"
            onClick={() => run(window.moly.openExternal(row.pull.url))}
          >
            {t('pullRequests.reviewOnGithub')}
            <ExternalLink />
          </button>
        ) : asked ? (
          <button type="button" className="btn" disabled>
            {t('pullRequests.asked', { agent: asked })}
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            disabled={agent.kind !== 'ready' || sending}
            onClick={fix}
          >
            {agent.kind === 'ready'
              ? t('pullRequests.fix', { agent: agent.session.name })
              : t('pullRequests.fixAnyAgent')}
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost"
          title={t('pullRequests.hideHint')}
          onClick={() => hidePullRow(row)}
        >
          {t('needsYou.hide')}
        </button>
      </span>
      <span className="num text-right text-[11px] text-muted">{ageLabel(row.since, now)}</span>
    </div>
  )
}
