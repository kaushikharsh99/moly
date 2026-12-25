import { isActiveHelper, type SpawnedHelper } from '../background-count'
import { ChevronDown } from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { sessionWorking, isStoppable, stoppedWork } from '../../../shared/background'
import type { BackgroundItem, PermissionRequest } from '../../../shared/types'
import {
  backgroundRow,
  backgroundSummary,
  lastLines,
  spawnedRow,
  type RowUsage
} from '../background-rows'
import { useNow } from '../hooks'
import { run, select, toggleBackground, useMoly } from '../store'
import { t } from '../strings/t'
import { StatusGlyph } from './StatusGlyph'
import { AgentLogo } from './AgentLogo'

const ROW_COLUMNS = 'grid-cols-[14px_minmax(0,1fr)_auto_56px_100px]'

const TICK_MS = 1000
const OUTPUT_POLL_MS = 1500

// Sessions this one spawned and, apart, the agent's helpers and background tasks. The agent's own
// helpers have no Stop, the adapter cannot stop one.
export function BackgroundStrip({
  sessionId,
  items,
  requests,
  helpers
}: {
  sessionId: string
  items: BackgroundItem[]
  requests: PermissionRequest[]
  helpers: SpawnedHelper[]
}): React.JSX.Element | null {
  const open = useMoly((store) => store.backgroundOpen)
  const activeHelpers = helpers.filter(isActiveHelper)
  if (items.length + activeHelpers.length === 0) return null
  const waiting = new Set(requests.flatMap(({ helper }) => (helper ? [helper.id] : [])))
  const summary = backgroundSummary(items, waiting, activeHelpers)
  const stoppableHelpers = activeHelpers.filter(({ session }) => sessionWorking(session))
  const stoppableTasks = items.filter(isStoppable)
  const canStopAll = stoppableHelpers.length + stoppableTasks.length > 0
  const sessionIds = stoppableHelpers.map(({ session }) => session.id)
  const taskIds = stoppableTasks.map(({ id }) => id)
  const stop = (sessions: string[], tasks: string[]): void =>
    run(window.moly.stopBackground(sessionId, sessions, tasks), sessionId)
  return (
    <section
      aria-label={t('background.label')}
      className="mb-1.5 overflow-hidden rounded-md border border-line"
    >
      <div className="flex items-center">
        <button
          type="button"
          className="flex h-[30px] min-w-0 flex-1 items-center gap-2 px-2.5 text-left text-xs text-fg-2 hover:bg-fill"
          aria-expanded={open}
          onClick={toggleBackground}
        >
          <StatusGlyph state={summary.glyph} />
          <span className="min-w-0 truncate">
            {summary.parts.map((part, index) => (
              <Fragment key={part}>
                {index > 0 && <span className="sep">{'·'}</span>}
                {part}
              </Fragment>
            ))}
          </span>
          <ChevronDown className={`lucide ml-auto size-3.5 ${open ? 'rotate-180' : ''}`} />
        </button>
        {canStopAll && (
          <button
            type="button"
            className="btn btn-ghost mr-1.5 shrink-0"
            title={t('background.stopAllTitle', {
              work: stoppedWork(
                stoppableHelpers.map(({ session }) => session.name),
                taskIds.length
              )
            })}
            onClick={() => stop(sessionIds, taskIds)}
          >
            {t('background.stopAll')}
          </button>
        )}
      </div>
      {open && (
        <BackgroundRows
          helpers={activeHelpers}
          sessionId={sessionId}
          items={items}
          waiting={waiting}
          sessionIds={sessionIds}
          taskIds={taskIds}
          onStop={stop}
        />
      )}
    </section>
  )
}

// Mounted only while open, so the per-second clock runs only while durations show.
function BackgroundRows({
  sessionId,
  items,
  waiting,
  helpers,
  sessionIds,
  taskIds,
  onStop
}: {
  sessionId: string
  items: BackgroundItem[]
  waiting: ReadonlySet<string>
  helpers: SpawnedHelper[]
  sessionIds: string[]
  taskIds: string[]
  onStop: (sessionIds: string[], taskIds: string[]) => void
}): React.JSX.Element {
  const now = useNow(TICK_MS)
  const [opened, setOpened] = useState<string | null>(null)
  return (
    <div
      className={
        items.some(
          (item) => item.kind === 'task' && item.id === opened && (item.command || item.hasOutput)
        )
          ? undefined
          : 'max-h-[200px] overflow-y-auto'
      }
    >
      {helpers.length > 0 && (
        <RowGroup
          title={t('background.sessions')}
          stopLabel={t('background.stopSessions')}
          canStop={sessionIds.length > 0}
          onStop={() => onStop(sessionIds, [])}
        >
          {helpers.map((helper) => {
            const row = spawnedRow(helper, now)
            return (
              <li
                key={row.id}
                className={`row grid h-8 ${ROW_COLUMNS} items-center gap-x-2 border-t border-line pr-1.5 pl-2.5 text-xs text-muted hover:bg-fill`}
              >
                <StatusGlyph state={row.glyph} />
                <span className="flex min-w-0 items-center gap-2">
                  <b className="truncate font-medium text-fg">{row.name}</b>
                  <AgentLogo agent={row.agent} title={null} decorative />
                </span>
                <span className="num text-right text-[11px]">
                  {row.tokens ?? t('header.noContext')}
                </span>
                <span className="num text-right text-[11px]">{row.duration}</span>
                <span className="row-acts">
                  {row.canStop && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      aria-label={t('background.stopLabel', { name: row.name })}
                      onClick={() => onStop([row.id], [])}
                    >
                      {t('background.stop')}
                    </button>
                  )}
                </span>
                <button
                  type="button"
                  className="row-open"
                  aria-label={t('board.openSession', { agent: row.name })}
                  onClick={() => select(row.id)}
                />
              </li>
            )
          })}
        </RowGroup>
      )}
      {items.length > 0 && (
        <RowGroup
          title={t('background.tasks')}
          stopLabel={t('background.stopTasks')}
          canStop={taskIds.length > 0}
          onStop={() => onStop([], taskIds)}
        >
          {items.map((item) => {
            const row = backgroundRow(item, now, waiting)
            const name = row.name || row.kindLabel
            const expanded = opened === row.id && row.openable
            const label = (
              <>
                {row.name && <b className="truncate font-medium text-fg">{row.name}</b>}
                <span className="flex-none">{row.kindLabel}</span>
                {item.kind === 'helper' && (
                  <span className="flex-none">{t('background.helperCannotStop')}</span>
                )}
              </>
            )
            return (
              <li key={`${item.kind}:${row.id}`} className="border-t border-line">
                <div
                  className={`grid min-h-8 ${ROW_COLUMNS} items-start gap-x-2 pr-1.5 pl-2.5 text-xs text-muted hover:bg-fill`}
                >
                  <span className="flex h-8 items-center">
                    <StatusGlyph state={row.glyph} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex h-8 items-center">
                      {row.openable ? (
                        <button
                          type="button"
                          className="flex min-w-0 items-baseline gap-2 text-left"
                          aria-expanded={expanded}
                          aria-label={t('background.openLabel', { name })}
                          onClick={() => setOpened(expanded ? null : row.id)}
                        >
                          {label}
                        </button>
                      ) : (
                        <span className="flex min-w-0 items-baseline gap-2">{label}</span>
                      )}
                    </div>
                    {row.progress && (
                      <p className="-mt-2 truncate text-[11px] leading-4" title={row.progress}>
                        {row.progress}
                      </p>
                    )}
                  </div>
                  <span className="flex h-8 items-center justify-end text-[11px]">
                    {row.usage && <Usage usage={row.usage} />}
                  </span>
                  <span className="num flex h-8 items-center justify-end text-[11px]">
                    {row.duration}
                  </span>
                  <span className="flex h-8 items-center justify-end gap-1">
                    {item.kind === 'task' && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        aria-label={t('background.askLabel', { name })}
                        onClick={() => run(window.moly.askTask(sessionId, row.id), sessionId)}
                      >
                        {t('background.ask')}
                      </button>
                    )}
                    {row.canStop && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        aria-label={t('background.stopLabel', { name })}
                        onClick={() => onStop([], [row.id])}
                      >
                        {t('background.stop')}
                      </button>
                    )}
                  </span>
                </div>
                {expanded && <TaskDetail sessionId={sessionId} item={item} />}
              </li>
            )
          })}
        </RowGroup>
      )}
    </div>
  )
}

function RowGroup({
  title,
  stopLabel,
  canStop,
  onStop,
  children
}: {
  title: string
  stopLabel: string
  canStop: boolean
  onStop: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div role="group" aria-label={title}>
      <div className="flex h-6 items-center justify-between border-t border-line pr-1.5 pl-2.5">
        <h3 className="text-[11px] font-semibold text-fg-2">{title}</h3>
        {canStop && (
          <button type="button" className="btn btn-ghost" onClick={onStop}>
            {stopLabel}
          </button>
        )}
      </div>
      <ul>{children}</ul>
    </div>
  )
}

// Mounted only while its row is open, so the output is read only while it shows and no longer
// once the task ends and the row goes.
function TaskDetail({
  sessionId,
  item
}: {
  sessionId: string
  item: BackgroundItem
}): React.JSX.Element {
  const [output, setOutput] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const readable = item.hasOutput === true
  useEffect(() => {
    if (!readable) return
    let current = true
    let reading = false
    const read = (): void => {
      if (reading) return
      reading = true
      window.moly
        .taskOutput(sessionId, item.id)
        .then(
          (text) => {
            if (!current) return
            setOutput(text)
            setFailed(false)
          },
          () => current && setFailed(true)
        )
        .finally(() => {
          reading = false
        })
    }
    read()
    const timer = setInterval(read, OUTPUT_POLL_MS)
    return () => {
      current = false
      clearInterval(timer)
    }
  }, [sessionId, item.id, readable])
  return (
    <div className="border-t border-line pl-8 pr-2.5 py-2 text-[11px] text-muted">
      {item.command && (
        <>
          <div>{t('background.command')}</div>
          <pre className="mt-0.5 whitespace-pre-wrap break-all text-fg-2">{item.command}</pre>
        </>
      )}
      {failed ? (
        <p role="alert" className="mt-2">
          {t('background.outputUnavailable')}
        </p>
      ) : (
        output?.trim() && (
          <>
            <div className="mt-2">{t('background.output')}</div>
            <pre className="mt-0.5 whitespace-pre-wrap break-all text-fg-2">
              {lastLines(output)}
            </pre>
          </>
        )
      )}
    </div>
  )
}

function Usage({ usage }: { usage: RowUsage }): React.JSX.Element {
  if ('context' in usage) {
    return (
      <>
        <span className="num">{usage.context}</span> {t('background.context')}
      </>
    )
  }
  return (
    <>
      <span className="num">{usage.tokens}</span>
      <span className="sep">{'·'}</span>
      {usage.toolUses}
    </>
  )
}
