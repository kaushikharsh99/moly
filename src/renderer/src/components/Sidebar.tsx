import { MAX_MISSES } from '../../../shared/schedule-time'
import { pauseOffscreen } from '../offscreen-motion'
import { ClearPreviousSessionsDialog } from './ClearPreviousSessionsDialog'
import { deletionDaysLeft } from '../../../shared/sessions'
import { placeLabel, shortcutTooltip } from '../shortcut-tooltip'
import { useSidebarSwipe } from '../sidebar-swipe'
import { spaceShortcut } from '../../../shared/shortcuts'
import { RefusedMoveTooltip } from './RefusedMoveTooltip'
import { SpaceTabs } from './SpaceTabs'
import { BoardMenu } from './BoardMenu'
import { Disclosure } from './Disclosure'
import { isLiveSession } from '../../../shared/sessions'
import { currentSpace } from '../space-navigation'
import { LimitsButton } from './LimitsButton'
import { SidebarFoot } from './SidebarFoot'
import { crossfade } from '../page-transition'
import { projectMovable, sidebarItems } from '../../../shared/sidebar-order'
import { SidebarDragContext, useSidebarDragProvider } from '../sidebar-drag'
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Archive,
  CalendarClock,
  ChevronRight,
  Columns3,
  Copy,
  Eraser,
  Sparkles,
  History,
  FolderGit2,
  GitBranch,
  Globe,
  LayoutGrid,
  ListX,
  Plus,
  Settings,
  Unlink,
  Trash2
} from 'lucide-react'
import {
  comparisonOf,
  held,
  type Comparison,
  type ComparisonMember,
  type MemberWord
} from '../../../shared/comparison'
import { pastTaskSessions, continuedTo, removalUnfinished } from '../../../shared/sessions'
import { pauseText } from '../limits'
import { SpaceMark } from './SpaceMark'
import { useCopyFeedback } from '../hooks'
import { RowMenu } from './RowMenu'
import { RemoveSessionDialog } from './RemoveSessionDialog'
import { DeleteDialog } from './DeleteDialog'
import { SpaceDialog } from './SpaceDialog'
import { NextRunLabel } from './NextRunLabel'
import { ScheduleDialog } from './ScheduleDialog'
import type { AppState, DeletionTarget, Project, Session, Task, Space } from '../../../shared/types'
import {
  sessionMark,
  needsAttention,
  projectAttention,
  projectFolder,
  projectName,
  spaceAttention
} from '../board-model'
import { agentName, badgeLabel, monogram } from '../format'
import { useShallow } from 'zustand/react/shallow'
import { createPortal } from 'react-dom'
import { sessionGlyph, sessionGlyphLabel } from '../glyphs'
import {
  archiveSession,
  isBoardSelected,
  openComparison,
  openNewTask,
  openNewProject,
  openOrchestrator,
  openOrchestratorTask,
  openOrchestratorTasksPanel,
  openSettings,
  selectSpace,
  selectTask,
  run,
  select,
  toggleSidebar,
  setPreviousSessionsExpanded,
  useMoly
} from '../store'
import { plural, t } from '../strings/t'
import { NewSessionMenu } from './NewSessionMenu'
import { AgentLogo } from './AgentLogo'
import { OrchestratorIcon } from './OrchestratorIcon'
import { SessionNameField } from './SessionNameField'
import { StatusGlyph } from './StatusGlyph'
import { WORD_GLYPH, wordOf } from '../comparison-view'
import { dotReason } from '../skill-flow-look'
import {
  builderWorks,
  type BuilderWorks,
  claimedTaskIds,
  foreignRows,
  type FoldedTasks,
  keepInView,
  orchestratorRows,
  type OrchestratorRows,
  orchestratorWorking,
  type TaskRow
} from '../orchestrator-rows'

// Queued and backlog tasks an opened fold lists; the Tasks panel holds the rest.
const FOLDED_SHOWN = 6

export function Sidebar({ state }: { state: AppState }): React.JSX.Element {
  const drag = useSidebarDragProvider(state)
  const space = useMoly((store) =>
    currentSpace(state, store.selectedSpaceId, store.selectedSessionId)
  )
  const onBoard = useMoly(isBoardSelected)
  const orchestrators = useMoly((store) => store.orchestrators)
  const claimed = useMemo(() => claimedTaskIds(Object.values(orchestrators)), [orchestrators])
  const works = useMemo(() => builderWorks(state), [state])
  const { ref: swipeRef, moving } = useSidebarSwipe(state, onBoard ? undefined : space?.id)
  const projects = sidebarItems(state.projects.filter((project) => project.spaceId === space?.id))
  const [removing, setRemoving] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<DeletionTarget | null>(null)
  const confirmDialogs = (
    <>
      {removing && (
        <RemoveSessionDialog
          key={removing}
          sessionId={removing}
          onClose={() => setRemoving(null)}
        />
      )}
      {deleting && (
        <DeleteDialog
          key={`${deleting.kind}:${deleting.id}`}
          target={deleting}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
  const [editingSpace, setEditingSpace] = useState<Space | 'new' | null>(null)
  const spaceDialog = editingSpace && (
    <SpaceDialog
      space={editingSpace === 'new' ? undefined : editingSpace}
      onClose={() => setEditingSpace(null)}
    />
  )
  const background = useMoly((store) => store.background)
  const requests = useMoly((store) => store.requests)
  const quickReplies = useMoly((store) => store.quickReplies)
  const selectedSessionId = useMoly((store) => store.selectedSessionId)
  const selectedTaskId = state.sessions.find(({ id }) => id === selectedSessionId)?.taskId
  const viewedProjectId = state.tasks.find(({ id }) => id === selectedTaskId)?.projectId ?? null
  const spaces = sidebarItems(state.spaces).map((item) => ({
    item,
    status: spaceAttention(state, requests, quickReplies, item.id, background)
  }))
  const waiting = spaces.filter(({ status }) => needsAttention(status)).length

  if (state.settings.sidebarCollapsed) {
    return (
      <SidebarDragContext.Provider value={drag}>
        <nav
          ref={swipeRef}
          aria-label={t('sidebar.rail')}
          className={`side-rail flex min-h-0 flex-col ${moving ? 'overflow-hidden' : ''}`}
        >
          <div className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto overflow-x-hidden pb-2 pt-1">
            <button
              type="button"
              className={`rail-item ${onBoard ? 'is-selected' : ''}`}
              aria-label={placeLabel(t('sidebar.board'), waiting > 0)}
              aria-current={onBoard ? 'page' : undefined}
              title={shortcutTooltip(
                waiting > 0 ? t('sidebar.waiting', { count: waiting }) : t('sidebar.board'),
                state.settings.shortcuts.board
              )}
              onClick={() => select(null)}
            >
              <LayoutGrid />
              {waiting > 0 && (
                <span className="badge" aria-hidden="true">
                  {badgeLabel(waiting)}
                </span>
              )}
            </button>
            <div className="h-px w-9 flex-none bg-line" />
            {spaces.map(({ item, status }, index) => {
              const selected = !onBoard && item.id === space?.id
              const dragProps = drag({ kind: 'spaces', id: item.id })
              return (
                <button
                  key={item.id}
                  {...dragProps}
                  type="button"
                  className={`rail-item relative ${selected ? 'is-selected' : ''}`}
                  aria-label={placeLabel(item.name, needsAttention(status))}
                  title={shortcutTooltip(item.name, spaceShortcut(state.settings.shortcuts, index))}
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => selectSpace(item.id)}
                >
                  <SpaceMark space={item} />
                  {dragProps['data-drop'] === 'refused' && (
                    <RefusedMoveTooltip fixed className="w-48" />
                  )}
                  {needsAttention(status) && (
                    <span className="rail-mark [&>svg]:size-4">
                      <StatusGlyph state={status} />
                    </span>
                  )}
                </button>
              )
            })}
            <div className="h-px w-9 flex-none bg-line" />
            <div className="flex flex-none flex-col items-center gap-2">
              {projects.map((project) => {
                const tasks = state.tasks.filter((task) => task.projectId === project.id)
                const sessions = state.sessions.filter((session) =>
                  tasks.some((task) => task.id === session.taskId)
                )
                const selected = sessions.some((session) => session.id === selectedSessionId)
                const attention = projectAttention(state, requests, quickReplies, project.id)
                const label = attention
                  ? t('sidebar.projectState', {
                      project: projectName(state, project),
                      state: t(`status.${attention}`)
                    })
                  : projectName(state, project)
                return (
                  <button
                    key={project.id}
                    {...drag({ kind: 'projects', id: project.id })}
                    type="button"
                    className={`rail-item ${selected ? 'is-selected' : ''}`}
                    aria-label={label}
                    title={label}
                    onClick={toggleSidebar}
                  >
                    <span
                      className={`num text-[15px] font-semibold ${selected ? 'text-accent-ink' : 'text-muted'}`}
                    >
                      {monogram(projectName(state, project))}
                    </span>
                    {attention && (
                      <span className="rail-mark [&>svg]:size-4">
                        <StatusGlyph state={attention} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex flex-none flex-col self-center gap-2 pb-2 pt-2">
            <button
              type="button"
              className="rail-item"
              aria-label={t('config.title')}
              title={t('config.title')}
              onClick={() => crossfade(() => openSettings('config'))}
            >
              <Sparkles />
            </button>
            {space && <LimitsButton key={space.id} state={state} space={space} rail />}
            <button
              type="button"
              className="rail-item"
              aria-label={t('settings.title')}
              title={t('settings.title')}
              onClick={() => crossfade(() => openSettings())}
            >
              <Settings />
            </button>
          </div>
          {confirmDialogs}
        </nav>
      </SidebarDragContext.Provider>
    )
  }

  return (
    <SidebarDragContext.Provider value={drag}>
      <nav
        ref={swipeRef}
        aria-label={t('sidebar.label')}
        className={`flex min-h-0 min-w-0 flex-col ${moving ? 'overflow-hidden' : ''}`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <SpaceTabs
            shortcuts={state.settings.shortcuts}
            spaces={spaces}
            space={space}
            onEdit={setEditingSpace}
            onDelete={(id) => setDeleting({ kind: 'space', id })}
          />
          {onBoard ? (
            <BoardMenu state={state} />
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-2">
                <div className="mx-4 mt-3.5 mb-1 flex items-center justify-between">
                  <h2 className="text-[11px] font-semibold text-muted">{t('sidebar.projects')}</h2>
                  <button
                    type="button"
                    className="icon-btn sm"
                    aria-label={t('sidebar.addProject')}
                    title={t('sidebar.addProject')}
                    onClick={openNewProject}
                  >
                    <Plus />
                  </button>
                </div>
                {projects.length === 0 && (
                  <p className="mx-4 flex items-center gap-2 text-xs text-muted">
                    <FolderGit2 className="lucide size-3.5" aria-hidden="true" />
                    {t('sidebar.noProjects')}
                  </p>
                )}
                <ul>
                  {projects.map((project) => (
                    <ProjectTree
                      key={project.id}
                      project={project}
                      claimed={claimed}
                      works={works}
                      viewedProjectId={viewedProjectId}
                      viewedTaskId={selectedTaskId ?? null}
                      onRemove={setRemoving}
                      onDelete={setDeleting}
                      state={state}
                      selectedSessionId={selectedSessionId}
                    />
                  ))}
                </ul>
              </div>
            </>
          )}
          <SidebarFoot state={state} />
          {spaceDialog}
          {confirmDialogs}
        </div>
      </nav>
    </SidebarDragContext.Provider>
  )
}

interface TreeProps {
  onRemove: (id: string) => void
  onDelete: (target: DeletionTarget) => void
  state: AppState
  selectedSessionId: string | null
  viewedTaskId: string | null
}

function ProjectTree({
  project,
  claimed,
  works,
  viewedProjectId,
  ...tree
}: TreeProps & {
  project: Project
  claimed: ReadonlySet<string>
  works: BuilderWorks
  viewedProjectId: string | null
}): React.JSX.Element {
  const row = useRef<HTMLButtonElement>(null)
  const reveal = useMoly((store) => store.revealProjectId === project.id)
  useEffect(() => {
    if (!reveal || !row.current) return
    row.current.scrollIntoView({ block: 'nearest' })
    row.current.focus({ preventScroll: true })
    useMoly.setState({ revealProjectId: null })
  }, [reveal])
  const drag = useContext(SidebarDragContext)
  const name = projectName(tree.state, project)
  const folder = projectFolder(tree.state, project)
  const addTask = t('sidebar.addTask', { project: name })
  const movable = projectMovable(tree.state, project.id)
  const orchestrators = useMoly((store) => store.orchestrators)
  const rows = keepInView(
    orchestratorRows(orchestrators[project.id], works, new Date()),
    tree.viewedTaskId
  )
  const projectTasks = tree.state.tasks.filter((task) => task.projectId === project.id)
  const comparisons = tree.state.comparisons.filter(({ projectId }) => projectId === project.id)
  const foreign = keepInView(
    foreignRows(Object.values(orchestrators), tree.state.tasks, works, project.id),
    tree.viewedTaskId
  )
  const ledRow = (led: TaskRow): ReactNode => {
    const task = projectTasks.find(({ id }) => id === led.molyTaskId)
    return task ? (
      <TaskTree key={led.id} task={task} led={led} {...tree} />
    ) : (
      <LedTaskRow key={led.id} led={led} projectId={project.id} />
    )
  }
  return (
    <li {...drag({ kind: 'projects', id: project.id })}>
      <div className="side-row row group relative">
        <FolderGit2 />
        <span className="truncate group-hover:mr-14 group-focus-within:mr-14">
          {folder && <span className="num text-muted">{folder}</span>}
          {project.name}
        </span>
        <button
          type="button"
          ref={row}
          className="row-open rounded-md"
          aria-label={name}
          title={name}
          onClick={() => openNewTask(project.id)}
        />
        <RowMenu className="absolute right-8 z-[1]" label={t('space.menu', { name })}>
          {tree.state.spaces.length > 1 && (
            <p className="px-2 pt-1 pb-0.5 text-[11px] font-semibold text-muted">
              {t('space.move')}
            </p>
          )}
          {tree.state.spaces
            .filter((space) => space.id !== project.spaceId)
            .map((space) => (
              <button
                key={space.id}
                type="button"
                role="menuitem"
                className="menu-item disabled:opacity-50"
                disabled={!movable}
                title={!movable ? t('space.moveRefused') : undefined}
                onClick={() => run(window.moly.moveProject(project.id, space.id))}
              >
                <SpaceMark space={space} />
                {space.name}
              </button>
            ))}
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => openSettings('general', null, project.id)}
          >
            <Settings className="lucide size-3.5" />
            {t('settings.title')}
          </button>
          <div role="separator" className="my-1 border-t border-line" />
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => tree.onDelete({ kind: 'project', id: project.id })}
          >
            <Trash2 className="lucide size-3.5" />
            {t('delete.projectMenu')}
          </button>
        </RowMenu>
        <button
          type="button"
          className="icon-btn sm absolute right-2 z-[1] opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={addTask}
          title={addTask}
          onClick={() => openNewTask(project.id)}
        >
          <Plus />
        </button>
      </div>
      <ul>
        <OrchestratorRow
          projectId={project.id}
          rows={rows}
          working={orchestratorWorking(orchestrators[project.id])}
          talking={tree.state.sessions.some(
            (session) =>
              session.id === tree.selectedSessionId &&
              tree.state.tasks.some(
                (task) =>
                  task.id === session.taskId &&
                  task.projectId === project.id &&
                  task.orchestratorHome
              )
          )}
        />
        {rows.tasks.map(ledRow)}
        <FoldedLine key={`own:${viewedProjectId}`} folded={rows.folded}>
          {ledRow}
        </FoldedLine>
        {rows.finished > 0 && (
          <li>
            <div className="side-row h-[26px] pl-10 text-xs text-muted">
              <StatusGlyph state="done" />
              {t('orchestrator.row.finished', { count: rows.finished })}
            </div>
          </li>
        )}
        {comparisons.map((comparison) => (
          <ComparisonTree key={comparison.id} comparison={comparison} {...tree} />
        ))}
        {sidebarItems(
          // The Orchestrator row stands for the worktree that holds its conversation.
          projectTasks.filter(
            (task) =>
              !task.orchestratorHome && !claimed.has(task.id) && !comparisonOf(tree.state, task.id)
          )
        ).map((task) => (
          <TaskTree key={task.id} task={task} {...tree} />
        ))}
        {foreign.tasks.map(ledRow)}
        <FoldedLine key={`foreign:${viewedProjectId}`} folded={foreign.folded}>
          {ledRow}
        </FoldedLine>
      </ul>
    </li>
  )
}

function OrchestratorRow({
  projectId,
  rows,
  working,
  talking
}: {
  projectId: string
  rows: OrchestratorRows
  working: boolean
  talking: boolean
}): React.JSX.Element {
  const opening = useMoly((store) => store.openingOrchestrator === projectId)
  return (
    <li>
      <div className={`side-row group relative pl-6 ${talking ? 'is-selected' : ''}`}>
        <OrchestratorIcon
          ref={working ? pauseOffscreen : undefined}
          className={working ? 'lucide orchestrator-turning' : 'lucide'}
        />
        <span className="truncate">{t('orchestrator.title')}</span>
        {opening && (
          <span className="orchestrator-opening flex-none text-xs text-muted">
            {t('orchestrator.row.opening')}
          </span>
        )}
        {rows.badge && <RowCount badge={rows.badge} />}
        <button
          type="button"
          className="row-open rounded-md"
          aria-label={t('orchestrator.title')}
          aria-current={talking ? 'page' : undefined}
          aria-busy={opening}
          onClick={() => run(openOrchestrator(projectId))}
        />
      </div>
    </li>
  )
}

function RowCount({ badge }: { badge: NonNullable<OrchestratorRows['badge']> }): React.JSX.Element {
  const title = plural(
    badge.kind === 'needs-you' ? 'orchestrator.row.needsYou' : 'orchestrator.row.working',
    badge.count
  )
  return (
    <span
      className={badge.kind === 'needs-you' ? 'badge ml-auto' : 'num ml-auto flex-none text-muted'}
      role="img"
      aria-label={title}
      title={title}
    >
      {badgeLabel(badge.count)}
    </span>
  )
}

function stepText(led: TaskRow): string {
  const word = t(`orchestrator.word.${led.word}`)
  return led.checks && led.word === 'checking'
    ? t('orchestrator.row.checks', { word, ...led.checks })
    : word
}

function foldLabel(folded: FoldedTasks): string {
  return (['queued', 'putAside', 'onHold'] as const)
    .filter((kind) => folded[kind] > 0)
    .map((kind) => t(`orchestrator.row.folded.${kind}`, { count: folded[kind] }))
    .join(' · ')
}

// Keyed by the project in view, so it folds again once the author views another project.
function FoldedLine({
  folded,
  children
}: {
  folded: FoldedTasks
  children: (led: TaskRow) => ReactNode
}): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  if (folded.tasks.length === 0) return null
  const firstHidden = folded.tasks.at(FOLDED_SHOWN)
  return (
    <>
      <li>
        <button
          type="button"
          className="side-row h-[26px] w-[calc(100%-16px)] pl-10 text-left text-muted"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <ChevronRight className={`lucide size-3.5 ${open ? 'rotate-90' : ''}`} />
          <span className="truncate">{foldLabel(folded)}</span>
        </button>
      </li>
      {open && folded.tasks.slice(0, FOLDED_SHOWN).map(children)}
      {open && firstHidden && (
        <li>
          <button
            type="button"
            className="side-row h-[26px] w-[calc(100%-16px)] pl-14 text-left text-xs text-muted"
            onClick={() => run(openOrchestratorTasksPanel(firstHidden.orchestratorProjectId))}
          >
            <span className="truncate">
              {t('orchestrator.row.more', { count: folded.tasks.length - FOLDED_SHOWN })}
            </span>
          </button>
        </li>
      )}
    </>
  )
}

function LedTaskRow({ led, projectId }: { led: TaskRow; projectId: string }): React.JSX.Element {
  const word = t(`orchestrator.word.${led.word}`)
  return (
    <li>
      <div className="side-row group relative h-[26px] pl-10">
        <StatusGlyph state={led.glyph} label={word} />
        <span className="truncate">{led.title}</span>
        <span className="ml-auto flex-none text-[11px] text-muted">{stepText(led)}</span>
        <button
          type="button"
          className="row-open rounded-md"
          aria-label={led.title}
          onClick={() =>
            led.molyTaskId
              ? selectTask(led.molyTaskId)
              : run(openOrchestratorTask(projectId, led.id))
          }
        />
      </div>
    </li>
  )
}

// One row per agent under the comparison's own, which opens its page.
function ComparisonTree({
  comparison,
  ...tree
}: TreeProps & { comparison: Comparison }): React.JSX.Element {
  const rowRef = useRef<HTMLDivElement>(null)
  const selected = useMoly((store) => store.comparisonId === comparison.id && !store.settingsView)
  const requests = useMoly((store) => store.requests)
  const quickReplies = useMoly((store) => store.quickReplies)
  const { id, title, members } = comparison
  return (
    <li>
      <div ref={rowRef} className={`side-row group relative pl-6 ${selected ? 'is-selected' : ''}`}>
        <Columns3 />
        <span className="truncate group-hover:mr-7 group-focus-within:mr-7">{title}</span>
        <span
          className="num ml-auto flex-none text-[11px] text-muted group-hover:hidden group-focus-within:hidden"
          title={plural('compare.comparing', members.length)}
        >
          {members.length}
        </span>
        <button
          type="button"
          className="row-open rounded-md"
          aria-label={title}
          aria-current={selected ? 'page' : undefined}
          onClick={() => openComparison(id)}
        />
        <RowMenu
          contextTarget={rowRef}
          className="absolute right-2 z-[1]"
          label={t('compare.menu', { title })}
        >
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => openComparison(id)}
          >
            <Columns3 className="lucide size-3.5" />
            {t('compare.open')}
          </button>
          {comparison.decision?.step === 'done' && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => run(window.moly.removeComparison(id))}
            >
              <ListX className="lucide size-3.5" />
              {t('compare.remove')}
            </button>
          )}
        </RowMenu>
      </div>
      <ul>
        {members.map((member) => {
          const task = tree.state.tasks.find(({ id }) => id === member.taskId)
          const word = wordOf(tree.state, comparison, member, { requests, quickReplies })
          return task ? (
            <TaskTree key={member.agent} task={task} compared={{ member, word }} {...tree} />
          ) : (
            <li key={member.agent} className="side-row h-[26px] pl-10 text-muted">
              <StatusGlyph state={WORD_GLYPH[word]} label={t(`compare.state.${word}`)} />
              <AgentLogo agent={member.agent} decorative />
              <span className={`truncate ${word === 'discarded' ? 'line-through' : ''}`}>
                {agentName(member.agent)}
              </span>
              <span className="ml-auto text-[11px]">{t(`compare.state.${word}`)}</span>
            </li>
          )
        })}
      </ul>
    </li>
  )
}

function TaskTree({
  task,
  led,
  compared,
  state,
  selectedSessionId,
  viewedTaskId,
  onRemove,
  onDelete
}: TreeProps & {
  task: Task
  led?: TaskRow
  compared?: { member: ComparisonMember; word: MemberWord }
}): React.JSX.Element {
  const drag = useContext(SidebarDragContext)
  const rowRef = useRef<HTMLDivElement>(null)
  const ports = useMoly((store) => store.devServers[task.id])
  const word = led && t(`orchestrator.word.${led.word}`)
  const builder = state.sessions.find(({ id }) => id === task.builderSessionId)
  const leader = led && state.projects.find(({ id }) => id === led.orchestratorProjectId)
  const foreign = led && led.orchestratorProjectId !== task.projectId
  const [chevronOpen, setChevronOpen] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  const schedule = state.schedules.find(({ taskId }) => taskId === task.id)
  const pausedHint =
    schedule && schedule.pausedAt !== null
      ? t('schedules.pausedHint', { count: MAX_MISSES })
      : undefined
  const holdsSelected = task.id === viewedTaskId
  const nested = compared !== undefined || (led && !foreign)
  const folds = led || compared
  const sessionsShown = !folds || holdsSelected || chevronOpen
  const hasSessions = state.sessions.some(({ taskId }) => taskId === task.id)
  const liveSessions = sidebarItems(state.sessions).filter(
    (session) => session.taskId === task.id && isLiveSession(session, { includeRemoving: true })
  )
  return (
    <li {...drag({ kind: 'tasks', id: task.id })}>
      {scheduling &&
        // Outside the draggable row, so selecting prompt text does not start a row drag.
        createPortal(
          <ScheduleDialog state={state} taskId={task.id} onClose={() => setScheduling(false)} />,
          document.body
        )}
      <div ref={rowRef} className={`side-row group relative ${nested ? 'h-[26px] pl-10' : 'pl-6'}`}>
        {folds && !holdsSelected && hasSessions && (
          <button
            type="button"
            className={`absolute ${foreign ? 'left-0' : 'left-4'} z-[1] flex size-6 items-center justify-center text-muted`}
            aria-expanded={chevronOpen}
            aria-label={t('orchestrator.row.sessions', { task: task.title })}
            title={t('orchestrator.row.sessions', { task: task.title })}
            onClick={() => setChevronOpen(!chevronOpen)}
          >
            <ChevronRight className={`lucide size-3 ${chevronOpen ? 'rotate-90' : ''}`} />
          </button>
        )}
        {led ? (
          <>
            <StatusGlyph state={led.glyph} label={word} />
            {builder && <AgentLogo agent={builder.agent} />}
          </>
        ) : compared ? (
          <>
            <StatusGlyph
              state={WORD_GLYPH[compared.word]}
              label={t(`compare.state.${compared.word}`)}
            />
            <AgentLogo agent={compared.member.agent} decorative />
          </>
        ) : (
          <GitBranch />
        )}
        <span
          className="truncate group-hover:mr-14 group-focus-within:mr-14"
          title={compared && task.title}
        >
          {compared ? agentName(compared.member.agent) : task.title}
        </span>
        {(folds || !!ports?.length || schedule) && (
          <span className="ml-auto flex max-w-[45%] shrink-0 items-center gap-1 overflow-hidden text-[11px] text-muted group-hover:hidden group-focus-within:hidden">
            {ports?.map((port) => {
              const text = `:${port}`
              return (
                <span key={port} className="truncate" aria-label={t('sidebar.devServer', { port })}>
                  {text}
                </span>
              )
            })}
            {foreign && leader && (
              <OrchestratorIcon
                className="lucide size-3"
                aria-label={t('orchestrator.row.ledBy', { project: leader.name })}
              >
                <title>{t('orchestrator.row.ledBy', { project: leader.name })}</title>
              </OrchestratorIcon>
            )}
            {schedule && <NextRunLabel schedule={schedule} pausedHint={pausedHint} />}
            {led && <span className="truncate">{stepText(led)}</span>}
            {compared && <span className="truncate">{t(`compare.state.${compared.word}`)}</span>}
          </span>
        )}
        <button
          type="button"
          className="row-open rounded-md"
          aria-label={task.title}
          title={pausedHint}
          onClick={() => selectTask(task.id)}
        />
        <RowMenu
          contextTarget={rowRef}
          className="absolute right-8 z-[1]"
          label={t('sidebar.taskMenu', { task: task.title })}
        >
          <CopyMenuItem value={task.branch} label={t('sidebar.copyBranch')} />
          <CopyMenuItem value={task.worktreePath} label={t('sidebar.copyFolderPath')} />
          {!task.orchestratorHome && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => setScheduling(true)}
            >
              <CalendarClock className="lucide size-3.5" />
              {t('schedules.menu')}
            </button>
          )}
          <div role="separator" className="my-1 border-t border-line" />
          {task.adopted && (
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => run(window.moly.removeTask(task.id))}
            >
              <Unlink className="lucide size-3.5" />
              {t('sidebar.forgetTask')}
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className="menu-item"
            onClick={() => onDelete({ kind: 'task', id: task.id })}
          >
            <Trash2 className="lucide size-3.5" />
            {t('delete.taskMenu')}
          </button>
        </RowMenu>
        <NewSessionMenu
          opensRight
          canHandOver={!led && !task.orchestratorHome && !held(state, task.id)}
          task={task}
          className="absolute right-2"
          buttonClassName="icon-btn sm opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        >
          <Plus />
        </NewSessionMenu>
      </div>
      {sessionsShown && (
        <ul className={nested ? 'pl-4' : undefined}>
          {liveSessions.map((session) => (
            <SessionNode
              key={session.id}
              onRemove={onRemove}
              session={session}
              selected={session.id === selectedSessionId}
            />
          ))}
          <SessionGroup
            taskId={task.id}
            allSessions={state.sessions}
            onRemove={onRemove}
            selectedSessionId={selectedSessionId}
          />
        </ul>
      )}
    </li>
  )
}

function CopyMenuItem({ value, label }: { value: string; label: string }): React.JSX.Element {
  const { feedback, copy } = useCopyFeedback()
  return (
    <button
      type="button"
      role="menuitem"
      className="menu-item"
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation()
        void copy(value)
      }}
    >
      <Copy className="lucide size-3.5" />
      {feedback ? (
        <span role={feedback.status === 'failed' ? 'alert' : 'status'}>
          {t(feedback.status === 'failed' ? 'header.copyFailed' : 'header.copied')}
        </span>
      ) : (
        label
      )}
    </button>
  )
}

function SessionGroup({
  taskId,
  allSessions,
  selectedSessionId,
  onRemove
}: Pick<TreeProps, 'selectedSessionId' | 'onRemove'> & {
  taskId: string
  allSessions: Session[]
}): React.JSX.Element | null {
  const expanded = useMoly(
    (store) => store.state?.settings.expandedPreviousSessions.includes(taskId) ?? false
  )
  const [clearing, setClearing] = useState(false)
  const sessions = pastTaskSessions(allSessions, taskId)
  const clearableCount = sessions.filter((session) => !session.removing).length
  const selectedPastId = sessions.find((session) => session.id === selectedSessionId)?.id
  useEffect(() => {
    if (selectedPastId) setPreviousSessionsExpanded(taskId, true)
  }, [selectedPastId, taskId])
  const open = expanded
  if (sessions.length === 0) return null
  return (
    <li>
      {clearing && (
        <ClearPreviousSessionsDialog
          taskId={taskId}
          count={clearableCount}
          onClose={() => setClearing(false)}
        />
      )}
      <Disclosure
        label={t('sidebar.previousSessions', { count: sessions.length })}
        action={
          clearableCount > 0 && (
            <button
              type="button"
              aria-label={t('sidebar.clearPrevious')}
              title={t('sidebar.clearPrevious')}
              className="icon-btn absolute right-2 top-0 z-[1] opacity-0 group-hover/disclosure:opacity-100 group-focus-within/disclosure:opacity-100 focus-visible:opacity-100"
              onClick={() => setClearing(true)}
            >
              <Eraser className="lucide size-3.5" />
            </button>
          )
        }
        expanded={open}
        onExpandedChange={(expanded) => setPreviousSessionsExpanded(taskId, expanded)}
        buttonClassName="side-row row h-[26px] w-[calc(100%-16px)] pl-[42px] text-xs text-muted"
      >
        <ul>
          {sessions.map((session) => (
            <SessionNode
              key={session.id}
              onRemove={onRemove}
              session={session}
              continuedTo={continuedTo(allSessions, session)}
              selected={session.id === selectedSessionId}
            />
          ))}
        </ul>
      </Disclosure>
    </li>
  )
}

function SessionNode(props: {
  onRemove: (id: string) => void
  session: Session
  continuedTo?: string
  selected: boolean
}): React.JSX.Element {
  const drag = useContext(SidebarDragContext)
  const { session } = props
  const driving = useMoly((store) => store.previews[session.id]?.driven ?? false)
  const driven = driving ? t('preview.driven', { label: session.name }) : null
  const rowRef = useRef<HTMLLIElement>(null)
  const name = agentName(session.agent)
  const state = useMoly((store) => store.state)
  const error = useMoly((store) => store.errors[session.id])
  const chats = useMoly((store) => store.chats[session.id])
  const auto = useMoly((store) => store.state?.settings.switching.autoContinueAtReset)
  const starting = useMoly((store) => Boolean(store.liveActivities[session.id]?.startingSince))
  const mark = useMoly(
    useShallow((store) =>
      sessionMark(session, store.state?.sessions ?? [], {
        requests: store.requests,
        quickReplies: store.quickReplies,
        background: store.background
      })
    )
  )
  const shown = starting && mark.status === 'idle' ? { ...mark, status: 'running' as const } : mark
  const previous = Boolean(session.archivedAt || session.supersededBy)
  const dot = previous ? null : dotReason(session.work)
  const [clockNow, setClockNow] = useState(Date.now)
  const days = session.deleteAfter ? deletionDaysLeft(session.deleteAfter, clockNow) : null
  const deletionLabel =
    days === null
      ? undefined
      : days === 0
        ? t('sidebar.deletedToday')
        : plural('sidebar.deletedIn', days)
  const glyph = session.archivedAt ? 'idle' : sessionGlyph(shown)
  // Only the open session's name is a rename target; elsewhere a click on the row opens it.
  const renamable = props.selected && isLiveSession(session, { includeRemoving: true })
  const spawner = state?.sessions.find(({ id }) => id === session.spawnedBySessionId)
  const reason =
    session.status === 'queued'
      ? chats?.findLast(
          (item) =>
            item.kind === 'notice' && item.text.startsWith(t('startGate.queued', { reason: '' }))
        )
      : null
  return (
    <li
      {...(previous
        ? { 'data-sidebar-id': session.id, draggable: false }
        : drag({ kind: 'sessions', id: session.id }))}
      ref={rowRef}
      title={
        [
          session.removing &&
            t(removalUnfinished(session) ? 'remove.unfinished' : 'remove.removing'),
          removalUnfinished(session) && error,
          session.status === 'queued' &&
            (session.waitingForConnection
              ? t('chat.waitingForConnection')
              : reason?.kind === 'notice'
                ? reason.text
                : t('execution.queued')),
          spawner && state && t('execution.spawnedBy', { label: spawner.name }),
          session.pausedUntil && auto !== undefined && pauseText(session.pausedUntil, auto)
        ]
          .filter(Boolean)
          .join('\n') || undefined
      }
      className={`side-row row group relative h-[26px] pl-[42px] ${props.selected ? 'is-selected' : ''}`}
    >
      {removalUnfinished(session) ? (
        <StatusGlyph state="error" />
      ) : previous ? (
        <span
          title={deletionLabel}
          onMouseEnter={() => setClockNow(Date.now())}
          className="relative z-[1]"
        >
          <History className="lucide size-3.5" />
        </span>
      ) : glyph === 'idle' ? (
        <span className="size-3.5 flex-none" />
      ) : (
        <StatusGlyph state={glyph} label={sessionGlyphLabel(shown)} />
      )}
      <span
        className={`flex min-w-0 flex-1 items-center gap-1.5 ${previous ? 'text-muted group-hover:mr-[72px] group-focus-within:mr-[72px]' : 'group-hover:mr-7 group-focus-within:mr-7'}`}
      >
        <AgentLogo agent={session.agent} />
        <SessionNameField
          session={session}
          editable={renamable}
          className={renamable ? 'relative z-[1]' : ''}
        />
        {dot && (
          <span
            role="img"
            aria-label={t(`work.dot.${dot}`)}
            title={t(`work.dot.${dot}`)}
            className={`relative z-[1] size-1.5 flex-none ${dot === 'stuck' ? 'rounded-full bg-st-wait' : 'rotate-45 bg-st-error'}`}
          />
        )}
      </span>
      {session.archivedAt && (
        <span className="flex-none text-xs text-muted group-hover:hidden group-focus-within:hidden">
          {t('sidebar.archived')}
        </span>
      )}
      {props.continuedTo && (
        <span
          className="max-w-[50%] shrink-[2] truncate text-xs text-muted group-hover:hidden group-focus-within:hidden"
          title={props.continuedTo}
        >
          {t('sidebar.continuedTo', { name: props.continuedTo })}
        </span>
      )}
      <button
        type="button"
        className="row-open rounded-md"
        aria-label={t(session.supersededBy ? 'compact.openHistory' : 'board.openSession', {
          agent: name
        })}
        onClick={(event) => {
          select(session.id)
          if (session.archivedAt) event.currentTarget.blur()
        }}
      />
      {driven && (
        <Globe className="flex-none" aria-label={driven}>
          <title>{driven}</title>
        </Globe>
      )}
      {previous && (
        <button
          type="button"
          className="btn absolute right-2 z-[1] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
          disabled={session.removing}
          onClick={() => run(window.moly.restoreSession(session.id))}
        >
          {t('sidebar.restore')}
        </button>
      )}
      <RowMenu
        contextTarget={rowRef}
        className={previous ? 'absolute right-2 z-[1] [&>button]:hidden' : 'absolute right-2 z-[1]'}
        label={t('sidebar.sessionMenu', { name: session.name })}
      >
        {isLiveSession(session, { includeRemoving: true }) && (
          <>
            <button
              type="button"
              role="menuitem"
              className="menu-item disabled:opacity-50"
              disabled={session.status === 'running' || session.removing}
              title={session.status === 'running' ? t('errors.archive.busy') : undefined}
              onClick={() => run(archiveSession(session.id))}
            >
              <Archive className="lucide size-3.5" />
              {t('sidebar.archive')}
            </button>
            <div role="separator" className="my-1 border-t border-line" />
          </>
        )}
        <button
          type="button"
          role="menuitem"
          className="menu-item disabled:opacity-50"
          disabled={session.status === 'running'}
          title={session.status === 'running' ? t('sidebar.removeBusy') : undefined}
          onClick={() => props.onRemove(session.id)}
        >
          <Trash2 className="lucide size-3.5" />
          {t('sidebar.removeSession')}
        </button>
      </RowMenu>
    </li>
  )
}
