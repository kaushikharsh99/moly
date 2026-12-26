import { ArrowLeft } from 'lucide-react'
import { SpaceMark } from './SpaceMark'
import { useEffect, useRef } from 'react'
import type { AppState, SettingsView } from '../../../shared/types'
import { backSettings, useMoly } from '../store'
import { t } from '../strings/t'
import { settingsScope, settingsTitle } from '../settings-scope'
import { PAGE_TITLES } from '../settings-pages'

export function SettingsTitle({ state }: { state: AppState }): React.JSX.Element {
  const view = useMoly((store) => store.settingsView)
  const spaceId = useMoly((store) => store.settingsSpaceId)
  const projectId = useMoly((store) => store.settingsProjectId)
  const canGoBack = useMoly((store) => store.settingsHistory.length > 0)
  const scope = settingsScope(state, spaceId, projectId)
  const titles: Record<SettingsView, string> = {
    accounts: t(PAGE_TITLES.accounts),
    apps: t(PAGE_TITLES.apps),
    agents: t(PAGE_TITLES.agents),
    compare: t(PAGE_TITLES.compare),
    mcp: t(PAGE_TITLES.mcp),
    notifications: t(PAGE_TITLES.notifications),
    shortcuts: t(PAGE_TITLES.shortcuts),
    about: t(PAGE_TITLES.about),
    general: settingsTitle(scope),
    changelog: t('settings.changelog'),
    linear:
      scope.kind === 'space'
        ? t('linear.scopeTitle', { name: scope.space.name })
        : t('linear.title'),
    jira:
      scope.kind === 'space' ? t('jira.scopeTitle', { name: scope.space.name }) : t('jira.title'),
    plugins:
      scope.kind === 'space'
        ? t('plugins.scopeTitle', { name: scope.space.name })
        : t('plugins.title'),
    config: t('config.title')
  }
  const title = titles[view ?? 'general']
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [view, spaceId, projectId])
  return (
    <>
      {canGoBack && (
        <button
          type="button"
          className="icon-btn"
          aria-label={t('settings.back')}
          title={t('settings.back')}
          onClick={backSettings}
        >
          <ArrowLeft />
        </button>
      )}
      <h1 ref={heading} tabIndex={-1} className="flex items-center gap-2">
        {view === 'general' && scope.kind === 'space' && <SpaceMark space={scope.space} />}
        {title}
      </h1>
    </>
  )
}
