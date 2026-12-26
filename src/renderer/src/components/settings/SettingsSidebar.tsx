import { crossfade } from '../../page-transition'
import {
  ArrowLeft,
  Bell,
  Blocks,
  Columns3,
  FolderGit2,
  Keyboard,
  Cable,
  PanelsTopLeft,
  SlidersHorizontal,
  TriangleAlert,
  UserRound,
  type LucideIcon
} from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { sidebarItems } from '../../../../shared/sidebar-order'
import type { AppState } from '../../../../shared/types'
import { projectName } from '../../board-model'
import { mcpServersMissingSecrets } from '../../mcp-server-view'
import {
  accountsToSignIn,
  APP_PAGES,
  currentSettingsRow,
  PAGE_TITLES,
  settingsProjects,
  type AppPage,
  type SettingsRow
} from '../../settings-pages'
import { closeSettings, openSettings, run, useMoly } from '../../store'
import { plural, t } from '../../strings/t'
import { SidebarFoot } from '../SidebarFoot'
import { SpaceMark } from '../SpaceMark'

const APP_ICONS: Record<AppPage, LucideIcon> = {
  general: SlidersHorizontal,
  accounts: UserRound,
  agents: Blocks,
  compare: Columns3,
  mcp: Cable,
  apps: PanelsTopLeft,
  notifications: Bell,
  shortcuts: Keyboard
}

export function SettingsSidebar({ state }: { state: AppState }): React.JSX.Element {
  useEffect(() => {
    run(window.moly.checkAccounts())
  }, [])
  const current = useMoly(
    (store) =>
      store.settingsView &&
      currentSettingsRow(state, store.settingsView, store.settingsSpaceId, store.settingsProjectId)
  )
  const toSignIn = useMoly((store) => accountsToSignIn(state, store.accountHealth))
  const missingSecrets = useMoly((store) =>
    mcpServersMissingSecrets(state.mcpServers, store.mcpSecrets)
  )
  const projects = settingsProjects(state)
  function row(key: SettingsRow, icon: ReactNode, label: string, open: () => void): ReactNode {
    const selected = current === key
    return (
      <button
        key={key}
        type="button"
        className={`side-row row ${selected ? 'is-selected' : ''}`}
        aria-current={selected ? 'page' : undefined}
        onClick={() => crossfade(open)}
      >
        {icon}
        <span className="min-w-0 truncate" title={label}>
          {label}
        </span>
        {key === 'accounts' && toSignIn > 0 && (
          <RowWarning count={toSignIn} label={plural('settings.accountsToSignIn', toSignIn)} />
        )}
        {key === 'mcp' && missingSecrets > 0 && (
          <RowWarning
            count={missingSecrets}
            label={plural('settings.mcpSecretsMissing', missingSecrets)}
          />
        )}
      </button>
    )
  }
  return (
    <nav aria-label={t('settings.sidebar')} className="side-panel flex min-h-0 min-w-0 flex-col">
      <div className="side-panel-head">
        <button
          type="button"
          className="icon-btn"
          aria-label={t('settings.close')}
          title={t('settings.close')}
          onClick={() => crossfade(closeSettings)}
        >
          <ArrowLeft />
        </button>
        <b>{t('settings.title')}</b>
      </div>
      <div className="min-h-0 flex-1 overflow-auto pb-2">
        <h2 className="sr-only">{t('settings.app')}</h2>
        {APP_PAGES.map((page) => {
          const Icon = APP_ICONS[page]
          return row(page, <Icon />, t(PAGE_TITLES[page]), () => openSettings(page))
        })}
        <h2 className="side-panel-label">{t('settings.spaces')}</h2>
        {sidebarItems(state.spaces).map((space) =>
          row(`space:${space.id}`, <SpaceMark space={space} />, space.name, () =>
            openSettings('general', space.id)
          )
        )}
        {projects.length > 0 && <h2 className="side-panel-label">{t('settings.projects')}</h2>}
        {projects.map((project) =>
          row(`project:${project.id}`, <FolderGit2 />, projectName(state, project), () =>
            openSettings('general', null, project.id)
          )
        )}
      </div>
      <SidebarFoot state={state} />
    </nav>
  )
}

function RowWarning({ count, label }: { count: number; label: string }): React.JSX.Element {
  return (
    <span
      className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-[11px] text-fg-2"
      title={label}
    >
      <TriangleAlert aria-hidden="true" className="size-[13px]" />
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}
