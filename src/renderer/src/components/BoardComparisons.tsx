import { Columns3 } from 'lucide-react'
import type { AppState } from '../../../shared/types'
import type { BoardComparison } from '../board-comparisons'
import { resultGlyph, WORD_GLYPH } from '../comparison-view'
import { ageLabel, agentName } from '../format'
import { openComparison, selectTask, useMoly } from '../store'
import { plural, t } from '../strings/t'
import { AgentLogo } from './AgentLogo'
import { AskActions, AskBody } from './AskParts'
import { SpaceTag } from './SpaceTag'
import { StatusGlyph } from './StatusGlyph'
import { VerdictPill } from './VerdictPill'

type Member = BoardComparison['members'][number]

export function ComparisonRunning({
  state,
  comparison,
  filtered
}: {
  state: AppState
  comparison: BoardComparison
  filtered: boolean
}): React.JSX.Element {
  const { id, title, space, members } = comparison
  return (
    <section aria-label={title} className="mt-3.5 first-of-type:mt-0">
      <h4 className="mb-0.5 flex h-7 items-center gap-2 border-b border-line font-semibold text-fg-2">
        <Columns3 className="lucide size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 truncate" title={title}>
          {title}
        </span>
        <span className="shrink-0 text-xs font-normal text-muted">
          {plural('compare.comparing', members.length)}
        </span>
        <button type="button" className="btn btn-ghost" onClick={() => openComparison(id)}>
          {t('compare.open')}
        </button>
        {!filtered && (
          <span className="ml-auto shrink-0 font-normal">
            <SpaceTag always space={space} />
          </span>
        )}
      </h4>
      <ul>
        {members.map((member) => (
          <MemberRow key={member.agent} state={state} member={member} />
        ))}
      </ul>
    </section>
  )
}

function MemberRow({ state, member }: { state: AppState; member: Member }): React.JSX.Element {
  const { agent, taskId, word } = member
  const session = state.sessions.find((session) => session.taskId === taskId && !session.checker)
  const lastLine = useMoly((store) => (session ? store.lastLine[session.id] : undefined))
  const line = word === 'running' && lastLine ? lastLine : t(`compare.state.${word}`)
  return (
    <li className="row -mx-2 grid h-[34px] grid-cols-[14px_14px_96px_minmax(0,1fr)] items-center gap-x-2.5 rounded-md px-2">
      <StatusGlyph state={WORD_GLYPH[word]} label={t(`compare.state.${word}`)} />
      <AgentLogo agent={agent} decorative />
      <span className="truncate font-medium">{agentName(agent)}</span>
      <span className="truncate text-xs text-muted">{line}</span>
      {taskId && (
        <button
          type="button"
          className="row-open rounded-md"
          aria-label={t('board.openSession', { agent: agentName(agent) })}
          onClick={() => selectTask(taskId)}
        />
      )}
    </li>
  )
}

export function ComparisonReady({
  comparison,
  filtered,
  now
}: {
  comparison: BoardComparison
  filtered: boolean
  now: Date
}): React.JSX.Element {
  const { id, title, space, members, usable, phase, since } = comparison
  const heading =
    phase === 'deciding'
      ? t('compare.unfinished')
      : usable > 0
        ? plural('compare.ready', usable)
        : t('compare.noneReady')
  return (
    <article className="ask" aria-label={title}>
      <div className="flex min-w-0 items-center gap-2">
        <StatusGlyph state="waiting" />
        <Columns3 className="lucide size-3.5 shrink-0 text-muted" aria-hidden />
        <b className="min-w-0 truncate font-medium" title={title}>
          {title}
        </b>
        {!filtered && <SpaceTag always space={space} />}
        <span className="shrink-0 text-xs text-muted">{heading}</span>
        <span className="num ml-auto shrink-0 text-[11px] text-muted">{ageLabel(since, now)}</span>
      </div>
      <AskBody>
        <ul className="grid gap-1 text-xs text-fg-2">
          {members.map(({ agent, word, verdict }) => (
            <li key={agent} className="flex items-center gap-2">
              <StatusGlyph state={resultGlyph(word, verdict)} />
              <AgentLogo agent={agent} decorative />
              <span className="font-medium">{agentName(agent)}</span>
              {word === 'finished' && verdict ? (
                <VerdictPill verdict={verdict} />
              ) : (
                <span className="text-muted">{t(`compare.state.${word}`)}</span>
              )}
            </li>
          ))}
        </ul>
      </AskBody>
      <AskActions>
        <button type="button" className="btn btn-primary" onClick={() => openComparison(id)}>
          <Columns3 />
          {t('compare.results')}
        </button>
      </AskActions>
    </article>
  )
}
