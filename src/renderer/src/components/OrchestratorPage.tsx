import { ChevronRight, Rocket, Ticket } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import type {
  DaySummary,
  OrchestratorEvent,
  OrchestratorState
} from '../../../shared/orchestrator/state'
import type { AppState, Project } from '../../../shared/types'
import type { ChatLine } from '../chat-lines'
import { dayOf } from '../../../shared/day'
import { limitLines, limitsReached } from '../../../shared/orchestrator/spend'
import { pastedTicket } from '../orchestrator-links'
import { daysToRead } from '../archived-days'
import { eventLines } from '../orchestrator-lines'
import { summaryLine } from '../orchestrator-summary'
import { lidSummary } from '../lid-view'
import {
  OPEN_PANEL,
  run,
  setOrchestrator,
  showOrchestratorTask,
  showOrchestratorView,
  toggleOrchestratorPanel,
  toggleOrchestratorTask,
  useMoly
} from '../store'
import { t } from '../strings/t'
import { OrchestratorIcon } from './OrchestratorIcon'
import { TaskLinkContext, type TaskLinks } from '../task-links'
import { AutopilotStops } from './AutopilotStops'
import { LidGlyph } from './LidGlyph'
import { ChatView } from './ChatView'
import { FastModeChip, FastModeStatus } from './FastMode'
import { ORCHESTRATOR_PANEL_ID, OrchestratorPanel } from './OrchestratorPanel'
import { AutopilotAndChecks } from './OrchestratorSettings'
import { OrchestratorQuestions } from './OrchestratorQuestion'
import { OrchestratorReadOnly } from './OrchestratorReadOnly'
import { OrchestratorSetAside } from './OrchestratorSetAside'
import { OrchestratorTasks } from './OrchestratorTasks'

const NO_TEXT: string[] = []

// The project's orchestrator: its conversation with the author, the engine's events among the
// messages, and the work beside it.
export function OrchestratorPage({
  state,
  project,
  sessionId
}: {
  state: AppState
  project: Project
  sessionId: string
}): React.JSX.Element {
  const orchestrator = useMoly((store) => store.orchestrators[project.id])
  const panel = useMoly((store) => store.orchestratorPanels[project.id]) ?? OPEN_PANEL
  const draft = useMoly((store) => store.drafts[sessionId]) ?? ''
  useEffect(() => {
    if (useMoly.getState().orchestrators[project.id]) return
    run(
      window.moly.getOrchestrator(project.id).then((loaded) => {
        if (!useMoly.getState().orchestrators[project.id]) setOrchestrator(loaded)
      })
    )
  }, [project.id])
  const openFolds = useMoly((store) => store.openFolds[sessionId]) ?? NO_TEXT
  const { lines, archivedDays } = useArchivedDays(project.id, orchestrator, openFolds)
  // Every engine event replaces the state; links follow only ids and titles, so messages are not
  // parsed again on each event.
  const taskIds = useMoly(
    useShallow((store) => store.orchestrators[project.id]?.tasks.map(({ id }) => id) ?? NO_TEXT)
  )
  const taskTitles = useMoly(
    useShallow(
      (store) => store.orchestrators[project.id]?.tasks.map(({ title }) => title) ?? NO_TEXT
    )
  )
  const links = useMemo<TaskLinks>(
    () => ({
      tasks: taskIds.map((id, index) => ({ id, title: taskTitles[index] })),
      open: (taskId) => showOrchestratorTask(project.id, taskId)
    }),
    [taskIds, taskTitles, project.id]
  )
  const ticket = pastedTicket(draft)
  const stopped = orchestrator
    ? limitLines(orchestrator, limitsReached(orchestrator, state.sessions, dayOf(new Date())))
    : []
  return (
    <TaskLinkContext.Provider value={links}>
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <ChatView
            state={state}
            sessionId={sessionId}
            lines={lines}
            archivedDays={archivedDays}
            empty={
              <div className="grid justify-items-center gap-2 pt-16 text-center text-[13px] text-muted">
                <span className="empty-icon" aria-hidden="true">
                  <OrchestratorIcon />
                </span>
                <p>{t('orchestrator.empty')}</p>
              </div>
            }
            placeholder={t(
              orchestrator?.goals.length ? 'orchestrator.placeholder' : 'orchestrator.empty'
            )}
            aboveComposer={
              <>
                {orchestrator && (
                  <OrchestratorQuestions state={state} orchestrator={orchestrator} />
                )}
                {orchestrator && <OrchestratorReadOnly orchestrator={orchestrator} />}
                {orchestrator && <OrchestratorSetAside orchestrator={orchestrator} />}
                {orchestrator && <AutopilotStops orchestrator={orchestrator} />}
                {orchestrator && (
                  <SummaryButton
                    orchestrator={orchestrator}
                    open={panel.open}
                    onToggle={() => toggleOrchestratorPanel(project.id)}
                  />
                )}
                {stopped.length > 0 && (
                  <ul role="status" className="mb-2 grid gap-1 px-1 text-xs text-st-paused">
                    {stopped.map(({ key, text }) => (
                      <li key={key}>{text}</li>
                    ))}
                  </ul>
                )}
                {ticket && (
                  <p
                    role="status"
                    className="mb-1.5 flex items-center gap-2 rounded-md bg-bg-well px-2.5 py-[7px] text-xs text-fg-2"
                  >
                    <Ticket className="lucide size-3.5 text-muted" />
                    <span className="num text-[11px] text-fg">{ticket}</span>
                    <span>{t('orchestrator.becomesGoal')}</span>
                  </p>
                )}
              </>
            }
          />
        </div>
        {panel.open && (
          <OrchestratorPanel
            shown={panel.shown}
            view={panel.view}
            onView={(view) => showOrchestratorView(project.id, view)}
            onClose={() => toggleOrchestratorPanel(project.id)}
            tools={orchestrator && <FastModeChip state={state} orchestrator={orchestrator} />}
            status={orchestrator && <FastModeStatus fastMode={orchestrator.settings.fastMode} />}
          >
            {orchestrator &&
              (panel.view === 'work' ? (
                <OrchestratorTasks
                  state={state}
                  orchestrator={orchestrator}
                  shown={panel.shown}
                  openTaskId={panel.openTaskId}
                  onToggleTask={(taskId) => toggleOrchestratorTask(project.id, taskId)}
                  onTalk={() => useMoly.setState({ composerFocusFor: sessionId })}
                  onSettings={() => showOrchestratorView(project.id, 'settings')}
                />
              ) : (
                <AutopilotAndChecks orchestrator={orchestrator} state={state} />
              ))}
          </OrchestratorPanel>
        )}
      </div>
    </TaskLinkContext.Provider>
  )
}

// The chat's lines, with the archived events of every past day the author opened among them, and
// the past days still to read. A day is read when its block opens, and again when the archive has
// taken more of its events, because those left the log meanwhile.
function useArchivedDays(
  projectId: string,
  orchestrator: OrchestratorState | undefined,
  openFolds: readonly string[]
): { lines: ChatLine[] | undefined; archivedDays: DaySummary[] } {
  const [read, setRead] = useState<Record<string, OrchestratorEvent[]>>({})
  const tried = useRef(new Set<string>())
  const summaries = orchestrator?.archive.days
  useEffect(() => {
    if (!summaries) return
    const open = new Set(openFolds)
    for (const day of tried.current) if (!open.has(`fold:${day}`)) tried.current.delete(day)
    const counts = Object.fromEntries(
      Object.entries(read).map(([day, events]) => [day, events.length])
    )
    for (const day of daysToRead(summaries, open, counts, tried.current)) {
      tried.current.add(day)
      run(
        window.moly.getOrchestratorArchivedDay(projectId, day).then((events) => {
          tried.current.delete(day)
          setRead((known) => ({ ...known, [day]: events }))
        })
      )
    }
  }, [summaries, openFolds, projectId, read])
  const lines = useMemo(() => {
    if (!orchestrator) return undefined
    const archived = Object.keys(read)
      .sort()
      .flatMap((day) => read[day])
    return eventLines(orchestrator, new Date(), archived)
  }, [orchestrator, read])
  const archivedDays = useMemo(
    () => (summaries ?? []).filter(({ day }) => !read[day]),
    [summaries, read]
  )
  return { lines, archivedDays }
}

function SummaryButton({
  orchestrator,
  open,
  onToggle
}: {
  orchestrator: OrchestratorState
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  const { parts, needYou } = summaryLine(orchestrator)
  const lidStatus = useMoly((store) => store.lidStatus)
  const lid = lidSummary(lidStatus)
  const separator = <span className="text-faint">·</span>
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={open ? ORCHESTRATOR_PANEL_ID : undefined}
      className="mb-2 flex min-h-[30px] w-full flex-wrap items-center gap-1.5 rounded-md border border-line py-1.5 pr-1.5 pl-2.5 text-xs text-fg-2 hover:bg-fill"
      onClick={onToggle}
    >
      <Rocket className="lucide size-3.5 shrink-0 text-muted" />
      {parts.map((part, index) => (
        <Fragment key={part}>
          {index > 0 && separator}
          <span>{part}</span>
        </Fragment>
      ))}
      {needYou && (
        <>
          {separator}
          <span className="text-st-wait">{needYou}</span>
        </>
      )}
      {lid && (
        <>
          {separator}
          <span className="flex items-center gap-1">
            <LidGlyph kind="holding" />
            {lid}
          </span>
        </>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-1 pl-2 text-muted">
        <ChevronRight className="lucide size-3.5" />
        {t(open ? 'orchestrator.summary.hide' : 'orchestrator.summary.show')}
      </span>
    </button>
  )
}
