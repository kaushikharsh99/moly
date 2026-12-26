import { AppsPage } from './settings/AppsPage'
import type { AppState } from '../../../shared/types'
import { settingsScope, settingsTitle } from '../settings-scope'
import { useMoly } from '../store'
import { t } from '../strings/t'
import { ChangelogPanel } from './ChangelogPanel'
import { LinearPage } from './LinearPage'
import { JiraPage } from './JiraPage'
import { McpServersEditor } from './McpServersEditor'
import { Page } from './Page'
import { PluginsEditor } from './PluginsEditor'
import { ProjectSettings } from './ProjectSettings'
import { ShortcutsSettings } from './ShortcutsSettings'
import { AboutPage } from './settings/AboutPage'
import { AccountsPage } from './settings/AccountsPage'
import { AgentsPage } from './settings/AgentsPage'
import { CompareSettingsPage } from './settings/CompareSettingsPage'
import { GeneralPage } from './settings/GeneralPage'
import { NotificationsPage } from './settings/NotificationsPage'
import { SpacePage } from './settings/SpacePage'

export function SettingsPanel({ state }: { state: AppState }): React.JSX.Element | null {
  const view = useMoly((store) => store.settingsView)
  const spaceId = useMoly((store) => store.settingsSpaceId)
  const projectId = useMoly((store) => store.settingsProjectId)
  const { settings } = state
  const space = state.spaces.find(({ id }) => id === spaceId)
  switch (view) {
    case 'apps':
      return <AppsPage state={state} />
    case 'accounts':
      return <AccountsPage state={state} />
    case 'agents':
      return <AgentsPage settings={settings} />
    case 'compare':
      return <CompareSettingsPage state={state} />
    case 'mcp':
      return (
        <Page title={t('mcp.title')}>
          <McpServersEditor state={state} />
        </Page>
      )
    case 'notifications':
      return <NotificationsPage settings={settings} />
    case 'shortcuts':
      return <ShortcutsSettings state={state} />
    case 'about':
      return <AboutPage />
    case 'changelog':
      return <ChangelogPanel />
    case 'linear':
      return space ? <LinearPage key={space.id} state={state} space={space} /> : null
    case 'jira':
      return space ? <JiraPage key={space.id} state={state} space={space} /> : null
    case 'plugins':
      return space ? (
        <Page title={t('plugins.title')}>
          <PluginsEditor key={space.id} space={space} />
        </Page>
      ) : null
    case 'general': {
      const scope = settingsScope(state, spaceId, projectId)
      if (scope.kind === 'project')
        return (
          <Page title={settingsTitle(scope)}>
            <ProjectSettings
              key={scope.project.id}
              state={state}
              project={scope.project}
              space={scope.space}
            />
          </Page>
        )
      if (scope.kind === 'space')
        return <SpacePage key={scope.space.id} state={state} space={scope.space} />
      return <GeneralPage settings={settings} />
    }
    case 'config':
    case null:
      return null
  }
}
