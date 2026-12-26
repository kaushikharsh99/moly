import { isChatTextAction } from '../../shared/chat-text-size'
import { t } from './strings/t'
import { openPalette } from './store'
import { defaultShortcuts } from '../../shared/shortcuts'
import { currentPlatform } from './platform'
import { keyAction } from './key-action'
import { useEffect, type CSSProperties } from 'react'
import { backdropColor } from './space-navigation'
import { spaceSwitchTransition } from './space-switch-motion'
import { CommandPalette } from './components/CommandPalette'
import { SessionSwitcher } from './components/SessionSwitcher'
import { useSessionSwitcher } from './use-session-switcher'
import { NewProjectDialog } from './components/NewProjectDialog'
import { ResumeNotice } from './components/ResumeNotice'
import { LidNotice } from './components/LidNotice'
import { QuitOfferBar } from './components/QuitOffer'
import { Board } from './components/Board'
import { ViewBoundary } from './components/ViewBoundary'
import { NewTaskButton } from './components/NewTaskButton'
import { PreviewPanel } from './components/PreviewPanel'
import { SkillFlowPanel } from './components/SkillFlowPanel'
import { ChatView } from './components/ChatView'
import { ErrorBanner } from './components/ErrorBanner'
import { NewTaskDialog } from './components/NewTaskDialog'
import { ComparePage } from './components/ComparePage'
import { OrchestratorPage } from './components/OrchestratorPage'
import { StarQuestion } from './components/StarQuestion'
import { TaskStrip } from './components/TaskStrip'
import { LostWorkTools } from './components/LostWorkTools'
import { SettingsPanel } from './components/SettingsPanel'
import { SettingsSidebar } from './components/settings/SettingsSidebar'
import { SkillsScreen } from './components/skills/SkillsScreen'
import { Sidebar } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { UpdateCard } from './components/UpdateCard'
import { SidebarResizer } from './components/SidebarResizer'
import { SIDEBAR_SLIDE, railWidth, sidebarWidth } from './rail-width'
import { hasSkillFlow } from './skill-flow-item'
import { dialogOpen, isTextEntry } from './dom'
import {
  changeChatTextSize,
  backSettings,
  closeSettings,
  dismissError,
  loadPreviews,
  loadState,
  railShown,
  select,
  openChatFind,
  selectSpace,
  toggleBackground,
  toggleSidebar,
  useMoly
} from './store'

function AppView(): React.JSX.Element {
  const chatTextNotice = useMoly((store) => store.chatTextNotice)
  const fullScreen = useMoly((store) => store.fullScreen)
  useEffect(() => {
    if (!chatTextNotice) return
    const timer = setTimeout(() => useMoly.setState({ chatTextNotice: null }), 1500)
    return () => clearTimeout(timer)
  }, [chatTextNotice])
  const previews = useMoly((store) => store.previews)
  const state = useMoly((store) => store.state)
  const selectedSessionId = useMoly((store) => store.selectedSessionId)
  const emptySpaceId = useMoly((store) => store.emptySpaceId)
  const comparisonId = useMoly((store) => store.comparisonId)
  const settingsView = useMoly((store) => store.settingsView)
  const settingsSpaceId = useMoly((store) => store.settingsSpaceId)
  const settingsProjectId = useMoly((store) => store.settingsProjectId)
  const newProject = useMoly((store) => store.newProject)
  const paletteOpen = useMoly((store) => store.paletteOpen)
  const newTask = useMoly((store) => store.newTask)
  const appError = useMoly((store) => store.appError)
  const boardView = useMoly((store) => store.boardView)

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.repeat || event.isComposing || dialogOpen()) return
      const store = useMoly.getState()
      const platform = currentPlatform()
      const decision = keyAction(
        store.state?.settings.shortcuts ?? defaultShortcuts(platform),
        store.state?.spaces ?? [],
        event,
        platform
      )
      const action = decision?.action
      if (action && isChatTextAction(action)) {
        event.preventDefault()
        changeChatTextSize(action)
      } else if (action === 'palette') {
        event.preventDefault()
        openPalette()
      } else if (action === 'find') {
        if (store.selectedSessionId && !store.settingsView) {
          event.preventDefault()
          openChatFind(store.selectedSessionId)
          document.querySelector<HTMLInputElement>('[data-chat-find]')?.select()
        }
      } else if (action === 'board') {
        event.preventDefault()
        select(null)
      } else if (action === 'sidebar') {
        event.preventDefault()
        toggleSidebar()
      } else if (action === 'background') {
        event.preventDefault()
        toggleBackground()
      } else if (decision?.action === 'space') {
        event.preventDefault()
        selectSpace(decision.spaceId)
      } else if (store.settingsView) {
        if (action === 'back') {
          event.preventDefault()
          backSettings()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          if (isTextEntry(event.target) && document.activeElement instanceof HTMLElement) {
            document.activeElement.blur()
          } else closeSettings()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const { view: switcherView, switcher, release } = useSessionSwitcher()

  const taskId = state?.sessions.find(({ id }) => id === selectedSessionId)?.taskId
  const task = state?.tasks.find(({ id }) => id === taskId)
  const selectedPreview = selectedSessionId ? previews[selectedSessionId] : undefined
  const preview = selectedPreview?.open ? selectedPreview : undefined
  const selected = state?.sessions.find(({ id }) => id === selectedSessionId)
  const hasFlow = selected !== undefined && hasSkillFlow(selected)
  const skillFlowShown = useMoly((store) =>
    Boolean(selectedSessionId && store.skillFlowPanels[selectedSessionId])
  )

  if (!state)
    return (
      <div className="grid h-full grid-rows-[52px_minmax(0,1fr)] bg-bg">
        <header className="title-bar border-b border-line" />
        <main className="flex min-h-0 flex-col">
          {appError && (
            <ErrorBanner message={appError} onRetry={() => void loadState().then(loadPreviews)} />
          )}
        </main>
      </div>
    )
  const rail = railShown(state, settingsView)
  const notices = (
    <>
      <QuitOfferBar state={state} />
      <ResumeNotice />
      <LidNotice />
      {appError && <ErrorBanner message={appError} onDismiss={dismissError} />}
    </>
  )
  const orchestratorProject = task?.orchestratorHome
    ? state.projects.find(({ id }) => id === task.projectId)
    : undefined
  const comparison = state.comparisons.find(({ id }) => id === comparisonId)
  const color = backdropColor(state, {
    emptySpaceId,
    selectedSessionId,
    settingsView,
    settingsSpaceId,
    settingsProjectId
  })
  return (
    <div
      style={
        {
          '--space-color': color === null ? 'var(--frame-neutral)' : `var(--space-${color})`,
          '--rail-width': `${railWidth(fullScreen, currentPlatform())}px`,
          '--sidebar-width': sidebarWidth(state.settings.sidebarWidth),
          transition: `${spaceSwitchTransition('--space-color')}, grid-template-columns ${SIDEBAR_SLIDE}`,
          gridTemplateColumns: `var(${rail ? '--rail-width' : '--sidebar-width'}) minmax(0,1fr)`
        } as CSSProperties
      }
      className="window-frame grid h-full grid-rows-[52px_minmax(0,1fr)]"
    >
      {chatTextNotice && (
        <div
          role="status"
          className="pointer-events-none fixed top-14 left-1/2 z-50 -translate-x-1/2 rounded-md bg-fg px-3 py-[7px] text-xs text-bg shadow-pop"
        >
          {t('chatText.notice', { size: chatTextNotice.size })}
        </div>
      )}
      <TitleBar state={state} />
      {settingsView === 'config' ? (
        <SkillsScreen notices={notices} />
      ) : (
        <>
          {settingsView ? (
            <SettingsSidebar state={state} />
          ) : (
            <ViewBoundary
              key={rail ? 'rail' : 'full'}
              title={t('sidebar.failed.title')}
              body={t('sidebar.failed.body')}
              compact={rail}
            >
              <Sidebar state={state} />
            </ViewBoundary>
          )}
          <main className="working-card flex min-h-0 min-w-0 flex-col bg-bg">
            {notices}
            {settingsView ? (
              <SettingsPanel state={state} />
            ) : selectedSessionId && orchestratorProject ? (
              <OrchestratorPage
                key={selectedSessionId}
                state={state}
                project={orchestratorProject}
                sessionId={selectedSessionId}
              />
            ) : selectedSessionId ? (
              <div className="relative flex min-h-0 min-w-0 flex-1">
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                  {task?.builderSessionId && <TaskStrip task={task} />}
                  {selected && !(hasFlow && skillFlowShown) && <LostWorkTools session={selected} />}
                  <ChatView key={selectedSessionId} state={state} sessionId={selectedSessionId} />
                </div>
                {selected && hasFlow && skillFlowShown ? (
                  <SkillFlowPanel key={selected.id} session={selected} />
                ) : (
                  task &&
                  preview?.open && (
                    <PreviewPanel
                      key={preview.sessionId}
                      task={task}
                      preview={preview}
                      state={state}
                    />
                  )
                )}
              </div>
            ) : comparison ? (
              <ComparePage key={comparison.id} state={state} comparison={comparison} />
            ) : emptySpaceId ? (
              <div className="flex flex-1 flex-col items-center gap-3 pt-12">
                <b className="text-[15px] font-semibold">{t('space.noLiveSessions')}</b>
                {state.projects.some((project) => project.spaceId === emptySpaceId) && (
                  <NewTaskButton spaceId={emptySpaceId} />
                )}
              </div>
            ) : (
              <ViewBoundary
                key={`${boardView.page}:${boardView.spaceId}`}
                title={t('board.failed.title')}
                body={t('board.failed.body')}
              >
                <Board state={state} />
              </ViewBoundary>
            )}
          </main>
        </>
      )}
      {!rail && <SidebarResizer width={state.settings.sidebarWidth} />}
      <UpdateCard state={state} />
      <StarQuestion accounts={state.githubAccounts} />
      {newProject && <NewProjectDialog state={state} {...newProject} />}
      {paletteOpen && <CommandPalette state={state} />}
      {switcherView?.shown && (
        <SessionSwitcher state={state} view={switcherView} switcher={switcher} release={release} />
      )}
      {newTask && <NewTaskDialog state={state} {...newTask} />}
    </div>
  )
}

// Keyed on the language so every component, memoised text included, draws again in it. The remount
// drops local state such as open dialogs; the language changes only from General settings.
export default function App(): React.JSX.Element {
  const language = useMoly((store) => store.language)
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  return <AppView key={language} />
}
