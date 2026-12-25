import { Archive, FolderGit2, GitBranch, Search } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { APPEARANCES, type AppState, type ConversationSnippetSegment } from '../../../shared/types'
import {
  sessionMark,
  sessionNeedsYou,
  paletteModel,
  type PaletteRow,
  conversationRows,
  type ConversationRow
} from '../board-model'
import { useBoardModel } from '../hooks'
import { useConversationSearch } from '../use-conversation-search'
import { currentSpace } from '../space-navigation'
import {
  openNewTask,
  openSettings,
  run,
  select,
  revealConversation,
  selectTask,
  selectSpace,
  toggleSidebar,
  useMoly
} from '../store'
import { modBinding, modHeld, shortcutLabel } from '../../../shared/shortcuts'
import { currentPlatform } from '../platform'
import { t } from '../strings/t'
import { PermissionActions } from './PermissionActions'
import { answerPermissionKey } from '../permission-keys'
import { SpaceMark } from './SpaceMark'
import { StatusGlyph } from './StatusGlyph'
import { sessionGlyph, sessionGlyphLabel } from '../glyphs'
import { NewSessionMenu } from './NewSessionMenu'

type Row = PaletteRow | ConversationRow

function Marked({ segments }: { segments: ConversationSnippetSegment[] }): React.JSX.Element {
  return (
    <>
      {segments.map((segment, index) =>
        segment.match ? (
          <strong key={index}>{segment.text}</strong>
        ) : (
          <Fragment key={index}>{segment.text}</Fragment>
        )
      )}
    </>
  )
}

export function CommandPalette({ state }: { state: AppState }): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const activeRef = useRef<HTMLLIElement>(null)
  const [submenu, setSubmenu] = useState<'newSession' | 'appearance' | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const platform = currentPlatform()
  const requests = useMoly((store) => store.requests)
  const quickReplies = useMoly((store) => store.quickReplies)
  const background = useMoly((store) => store.background)
  const board = useBoardModel(
    state,
    useMoly((store) => store.lastLine)
  )
  const selectedSpaceId = useMoly((store) => store.selectedSpaceId)
  const selectedSessionId = useMoly((store) => store.selectedSessionId)
  const spaceId = currentSpace(state, selectedSpaceId, selectedSessionId)?.id
  const conversations = useConversationSearch(spaceId, query)
  const namedRows = paletteModel(state, board, query)
  const rows: Row[] = [...namedRows, ...conversationRows(state, conversations.matches)]
  const needsYouRows = rows.filter((row) => row.kind === 'needs-you')
  const headings: Record<Row['kind'], string> = {
    'needs-you': t('board.needsYou'),
    conversation: t('palette.conversations'),
    session: t(query.trim() ? 'palette.sessions' : 'palette.recent'),
    space: t('palette.spaces'),
    project: t('sidebar.projects'),
    task: t('palette.tasks'),
    action: t('palette.actions')
  }
  useEffect(() => {
    if (!submenu) activeRef.current?.scrollIntoView({ block: 'nearest' })
  }, [active, query, submenu])
  const close = (): void => useMoly.setState({ paletteOpen: false })
  useEffect(() => ref.current?.showModal(), [])
  const activate = (row: Row): void => {
    if (row.kind === 'action' && (row.id === 'newSession' || row.id === 'appearance')) {
      setSubmenu(row.id)
      return
    }
    close()
    if (row.kind === 'needs-you') {
      const attention = board.needsYou.find((item) => (item.requestId ?? item.sessionId) === row.id)
      if (attention) select(attention.sessionId)
    }
    if (row.kind === 'session') select(row.id)
    if (row.kind === 'conversation') revealConversation(row.sessionId, row.itemId, query)
    if (row.kind === 'space') selectSpace(row.id)
    if (row.kind === 'project') openNewTask(row.id)
    if (row.kind === 'task') selectTask(row.id)
    if (row.kind === 'action') {
      if (row.id === 'newTask') openNewTask(null)
      if (row.id === 'settings') openSettings()
      if (row.id === 'toggleSidebar') toggleSidebar()
    }
  }
  return (
    <dialog
      ref={ref}
      closedby="any"
      onClose={close}
      aria-label={t('palette.title')}
      className="mx-auto mt-[12vh] mb-auto flex max-h-[70vh] w-[600px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[16px] bg-bg p-0 text-fg shadow-pop backdrop:bg-scrim"
      onKeyDown={(event) => {
        if (submenu || !modHeld(event, platform) || event.repeat) return
        const index = Number(event.key) - 1
        if (!/^[1-9]$/.test(event.key)) return
        const row = needsYouRows[index]
        if (!row) return
        event.preventDefault()
        event.stopPropagation()
        activate(row)
      }}
    >
      <label className="flex h-11 flex-none items-center gap-2 border-b border-line px-3 text-muted">
        <Search className="lucide size-4" />
        <input
          className="min-w-0 flex-1 bg-transparent text-[14px] text-fg outline-none"
          aria-label={t('palette.search')}
          placeholder={t('palette.placeholder')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
            setSubmenu(null)
          }}
          onKeyDown={(event) => {
            if (submenu) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setActive(
                Math.max(
                  0,
                  Math.min(rows.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))
                )
              )
            } else if (event.key === 'Enter' && rows[active]) {
              event.preventDefault()
              activate(rows[active])
            }
          }}
        />
      </label>
      <ul className="min-h-0 overflow-auto p-1">
        {submenu === 'appearance'
          ? APPEARANCES.map((appearance) => (
              <li key={appearance}>
                <button
                  type="button"
                  className="menu-item"
                  aria-pressed={state.settings.appearance === appearance}
                  onClick={() => {
                    run(window.moly.updateSettings({ appearance }))
                    close()
                  }}
                >
                  {t(`settings.${appearance}`)}
                </button>
              </li>
            ))
          : submenu === 'newSession'
            ? state.tasks.map((task) => (
                <li key={task.id}>
                  <NewSessionMenu
                    onSelect={close}
                    task={task}
                    className="relative"
                    buttonClassName="menu-item"
                  >
                    {task.title}
                  </NewSessionMenu>
                </li>
              ))
            : rows.map((row, index) => {
                const attention =
                  row.kind === 'needs-you'
                    ? board.needsYou.find((item) => (item.requestId ?? item.sessionId) === row.id)
                    : undefined
                const attentionSession = state.sessions.find(
                  (session) => session.id === attention?.sessionId
                )
                const request = attention
                  ? requests.find((request) => request.requestId === attention.requestId)
                  : undefined
                const session =
                  row.kind === 'conversation'
                    ? row.session
                    : row.kind === 'session'
                      ? state.sessions.find((session) => session.id === row.id)
                      : undefined
                const task = state.tasks.find(
                  (task) =>
                    task.id === (session?.taskId ?? (row.kind === 'task' ? row.id : undefined))
                )
                const project = state.projects.find(
                  (project) =>
                    project.id ===
                    (task?.projectId ?? (row.kind === 'project' ? row.id : undefined))
                )
                const space =
                  attention?.space ??
                  state.spaces.find(
                    (space) =>
                      space.id === (project?.spaceId ?? (row.kind === 'space' ? row.id : undefined))
                  )
                const n = needsYouRows.indexOf(row) + 1
                const mark = session
                  ? sessionMark(session, state.sessions, { requests, quickReplies, background })
                  : null
                return (
                  <Fragment key={`${row.kind}:${row.id}`}>
                    {rows[index - 1]?.kind !== row.kind && (
                      <li className="px-2 pt-2 pb-1 text-[11px] font-semibold text-muted">
                        {headings[row.kind]}
                      </li>
                    )}
                    <li
                      ref={index === active ? activeRef : undefined}
                      onMouseMove={() => setActive(index)}
                      onKeyDown={
                        row.kind === 'needs-you' ? answerPermissionKey(request) : undefined
                      }
                    >
                      <div
                        className={`row grid min-h-8 grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-[4px] px-2 ${index === active ? 'bg-sel' : ''}`}
                      >
                        <span className="grid place-items-center">
                          {mark && (
                            <StatusGlyph
                              state={sessionGlyph(mark)}
                              label={sessionGlyphLabel(mark)}
                            />
                          )}
                          {attention && (
                            <StatusGlyph
                              state={
                                attentionSession &&
                                sessionNeedsYou(attentionSession, requests, quickReplies)
                                  ? 'waiting'
                                  : 'error'
                              }
                            />
                          )}
                          {row.kind === 'space' && space && <SpaceMark space={space} />}
                          {row.kind === 'project' && (
                            <FolderGit2 className="lucide size-3.5 text-muted" />
                          )}
                          {row.kind === 'task' && (
                            <GitBranch className="lucide size-3.5 text-muted" />
                          )}
                        </span>
                        <span className="min-w-0 py-1">
                          {row.kind === 'session' ? (
                            <>
                              <span
                                className={`block truncate [&_strong]:font-semibold ${row.text.untitled ? 'text-muted italic' : ''}`}
                              >
                                <Marked segments={row.text.title} />
                              </span>
                              <span className="block truncate text-xs text-muted [&_strong]:font-semibold [&_strong]:text-[var(--fg-2)]">
                                <Marked segments={row.text.detail} />
                              </span>
                            </>
                          ) : (
                            <span className="block truncate font-medium">
                              {row.kind === 'conversation' ? row.heading : row.label}
                            </span>
                          )}
                          {row.kind === 'conversation' && (
                            <span className="block truncate text-xs">
                              <Marked segments={row.segments} />
                            </span>
                          )}
                        </span>
                        <span className="row-acts text-xs text-muted">
                          {session?.archivedAt && (
                            <span className="flex flex-none items-center gap-1 whitespace-nowrap">
                              <Archive className="lucide size-3.5" />
                              {t('palette.archived')}
                            </span>
                          )}
                          {state.spaces.length > 1 && row.kind !== 'space' && space?.name}
                          {request && <PermissionActions request={request} />}
                          {n > 0 && n <= 9 && (
                            <span className="num text-[11px]">
                              {shortcutLabel(modBinding(platform, String(n)), platform)}
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          className="row-open rounded-[4px]"
                          aria-label={row.label}
                          onClick={() => activate(row)}
                        />
                      </div>
                    </li>
                  </Fragment>
                )
              })}
      </ul>
      {conversations.failure && (
        <p role="alert" className="p-3 text-xs">
          {conversations.failure}
        </p>
      )}
      {((rows.length === 0 && !conversations.failure) ||
        (submenu === 'newSession' && state.tasks.length === 0)) && (
        <p className="p-4 text-center text-xs text-muted">{t('palette.empty')}</p>
      )}
    </dialog>
  )
}
