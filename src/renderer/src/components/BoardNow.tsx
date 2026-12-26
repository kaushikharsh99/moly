import { pauseOffscreen } from '../offscreen-motion'
import { FolderPlus, GitPullRequest, Plus } from 'lucide-react'
import { shortcutLabel } from '../../../shared/shortcuts'
import { currentPlatform } from '../platform'
import type { AppState } from '../../../shared/types'
import { bulkRefusal, pickReason, type BoardCard } from '../board-model'
import type { BoardContent, RunningGroup } from '../board-menu'
import { agentName, ageLabel } from '../format'
import { sessionGlyph, sessionGlyphLabel } from '../glyphs'
import { useNow } from '../hooks'
import type { WorktreePull } from '../../../shared/pull-requests'
import { problemLine, pullHeadline, type BoardPulls } from '../pull-requests'
import { openNewProject, select, useMoly } from '../store'
import { t } from '../strings/t'
import { AgentLogo } from './AgentLogo'
import { LedRunning } from './BoardOrchestrators'
import { ComparisonRunning } from './BoardComparisons'
import { BoardPage, BoardSection } from './BoardPage'
import { PausedStatus } from './PausedStatus'
import { PickBox } from './PickBox'
import { NeedsYouList } from './NeedsYouList'
import { SpaceTag } from './SpaceTag'
import { StatusGlyph } from './StatusGlyph'

export function BoardNow({
  state,
  content,
  pulls,
  filter
}: {
  state: AppState
  content: BoardContent
  pulls: BoardPulls
  filter: string | null
}): React.JSX.Element {
  if (state.projects.length === 0) return <FirstRun />
  const space = state.spaces.find(({ id }) => id === filter)
  return (
    <BoardPage>
      <BoardSection
        title={t('board.needsYou')}
        count={
          content.needsYou.length +
          content.led.needs.length +
          content.compared.length +
          pulls.rows.length
        }
      >
        <NeedsYouList
          state={state}
          rows={content.needsYou}
          led={content.led.needs}
          compared={content.compared}
          pulls={pulls.rows}
          filtered={space !== undefined}
        />
      </BoardSection>
      <BoardSection title={t('board.runningTitle')} count={content.runningCount}>
        {content.running.length === 0 &&
        content.led.groups.length === 0 &&
        content.comparing.length === 0 ? (
          <NothingRunning state={state} space={space?.name ?? null} />
        ) : (
          <>
            {content.led.groups.map((group) => (
              <LedRunning key={group.projectId} group={group} filtered={space !== undefined} />
            ))}
            {content.comparing.map((comparison) => (
              <ComparisonRunning
                key={comparison.id}
                state={state}
                comparison={comparison}
                filtered={space !== undefined}
              />
            ))}
            {content.running.map((group) => (
              <Running
                key={group.lane.taskId}
                group={group}
                pull={pulls.worktrees[group.lane.taskId] ?? null}
                filtered={space !== undefined}
              />
            ))}
          </>
        )}
      </BoardSection>
    </BoardPage>
  )
}

function FirstRun(): React.JSX.Element {
  return (
    <div className="mx-auto mt-[72px] grid max-w-[380px] justify-items-center gap-2 text-center">
      <span className="empty-icon" aria-hidden="true">
        <FolderPlus />
      </span>
      <h2 className="text-[15px] font-semibold">{t('board.firstRunTitle')}</h2>
      <p className="text-xs text-muted">{t('board.firstRunBody')}</p>
      <button type="button" className="btn btn-primary btn-lg mt-2" onClick={openNewProject}>
        <Plus />
        {t('board.addProjectFolder')}
      </button>
    </div>
  )
}

function NothingRunning({
  state,
  space
}: {
  state: AppState
  space: string | null
}): React.JSX.Element {
  const [before, after] = (
    space === null
      ? t('board.nothingRunning', { key: '\0' })
      : t('board.nothingRunningIn', { space, key: '\0' })
  ).split('\0')
  return (
    <p className="flex h-[34px] items-center gap-2 text-xs text-muted">
      <StatusGlyph state="idle" />
      <span>
        {before}
        <kbd className="num mx-1 rounded border border-line-strong bg-control px-1">
          {shortcutLabel(state.settings.shortcuts.palette, currentPlatform())}
        </kbd>
        {after}
      </span>
    </p>
  )
}

function PullLine({ pull }: { pull: WorktreePull }): React.JSX.Element {
  if (pull.kind === 'failed') {
    const line = problemLine(pull.problem)
    return (
      <span className="min-w-0 truncate text-xs font-normal text-muted" title={pull.detail ?? line}>
        {line}
      </span>
    )
  }
  const headline = pullHeadline(pull.pull)
  return (
    <span
      className="flex min-w-0 items-center gap-[5px] text-xs font-normal text-muted"
      title={t('pullRequests.label', { number: pull.pull.number })}
    >
      <GitPullRequest aria-hidden className="size-3.5 shrink-0" />
      <span className="num shrink-0">{t('pullRequests.number', { number: pull.pull.number })}</span>
      {headline && (
        <span className="truncate" title={headline}>
          {headline}
        </span>
      )}
    </span>
  )
}

function Running({
  group,
  pull,
  filtered
}: {
  group: RunningGroup
  pull: WorktreePull | null
  filtered: boolean
}): React.JSX.Element {
  const now = useNow()
  return (
    <section aria-label={group.lane.title} className="mt-3.5 first-of-type:mt-0">
      <h4 className="mb-0.5 flex h-7 items-center gap-2 border-b border-line font-semibold text-fg-2">
        <span className="min-w-0 max-w-[60%] shrink-0 truncate" title={group.lane.title}>
          {group.lane.title}
        </span>
        {pull && <PullLine pull={pull} />}
        {!filtered && (
          <span className="ml-auto shrink-0 font-normal">
            <SpaceTag always space={group.lane.space} />
          </span>
        )}
      </h4>
      <ul>
        {group.cards.map((card) => (
          <RunningRow key={card.sessionId} card={card} worktree={group.lane.title} now={now} />
        ))}
      </ul>
    </section>
  )
}

function RunningRow({
  card,
  worktree,
  now
}: {
  card: BoardCard
  worktree: string
  now: Date
}): React.JSX.Element {
  const session = useMoly((store) => store.state?.sessions.find(({ id }) => id === card.sessionId))
  const task = useMoly((store) => store.state?.tasks.find(({ id }) => id === session?.taskId))
  const refusal = bulkRefusal(session, task)
  const reason = pickReason(refusal)
  const turnStartedAt = useMoly((store) => store.liveActivities[card.sessionId]?.turnStartedAt)
  const line =
    card.paused && session?.pausedUntil ? (
      <PausedStatus until={session.pausedUntil} />
    ) : session?.waitingForConnection ? (
      t('chat.waitingForConnection')
    ) : (
      card.lastLine
    )
  return (
    <li className="row -mx-2 grid h-[34px] grid-cols-[16px_14px_14px_96px_minmax(0,1fr)_44px] items-center gap-x-2.5 rounded-md px-2">
      <PickBox sessionId={card.sessionId} name={card.name} worktree={worktree} refusal={refusal} />
      <StatusGlyph state={sessionGlyph(card)} label={sessionGlyphLabel(card)} />
      <AgentLogo agent={card.agent} />
      <span className="truncate font-medium">{card.name}</span>
      <span className="flex min-w-0 gap-1 text-xs text-muted">
        <span
          ref={card.status === 'running' ? pauseOffscreen : undefined}
          className={`truncate ${card.status === 'running' ? 'caret' : ''}`}
        >
          {line}
        </span>
        {reason && <span className="shrink-0">· {reason}</span>}
      </span>
      <span className="num text-right text-[11px] text-muted">
        {turnStartedAt && !card.paused ? ageLabel(turnStartedAt, now) : ''}
      </span>
      <button
        type="button"
        className="row-open rounded-md"
        aria-label={t('board.openSession', { agent: agentName(card.agent) })}
        onClick={() => select(card.sessionId)}
      />
    </li>
  )
}
