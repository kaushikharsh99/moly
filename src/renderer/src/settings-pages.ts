import { sidebarItems } from '../../shared/sidebar-order'
import type { AccountHealth, AppState, Project, SettingsView } from '../../shared/types'
import { needsAccountSignIn } from './account-health'
import { settingsScope } from './settings-scope'
import type { StringKey } from './strings/t'

export const APP_PAGES = [
  'general',
  'accounts',
  'agents',
  'compare',
  'mcp',
  'apps',
  'notifications',
  'shortcuts'
] as const satisfies readonly SettingsView[]
export type AppPage = (typeof APP_PAGES)[number]

export const PAGE_TITLES: Record<AppPage | 'about', StringKey> = {
  general: 'settings.general',
  accounts: 'settings.accounts',
  agents: 'settings.agents',
  compare: 'compare.settings.title',
  mcp: 'mcp.title',
  apps: 'apps.title',
  notifications: 'settings.notifications',
  shortcuts: 'shortcuts.title',
  about: 'settings.about'
}

// The Settings sidebar row a page belongs to: an App page, the version (About), a space or a project.
export type SettingsRow = AppPage | 'about' | `space:${string}` | `project:${string}`

export function currentSettingsRow(
  state: AppState,
  view: SettingsView,
  spaceId: string | null,
  projectId: string | null
): SettingsRow | null {
  switch (view) {
    case 'config':
      return null
    case 'about':
    case 'changelog':
      return 'about'
    case 'linear':
    case 'jira':
    case 'plugins':
      return state.spaces.some(({ id }) => id === spaceId) ? `space:${spaceId}` : null
    case 'general': {
      const scope = settingsScope(state, spaceId, projectId)
      if (scope.kind === 'project') return `project:${scope.project.id}`
      if (scope.kind === 'space') return `space:${scope.space.id}`
      return 'general'
    }
    default:
      return view
  }
}

// Projects follow their spaces' sidebar order, then their own.
export function settingsProjects(state: AppState): Project[] {
  return sidebarItems(state.spaces).flatMap((space) =>
    sidebarItems(state.projects.filter((project) => project.spaceId === space.id))
  )
}

export function accountsToSignIn(state: AppState, health: Record<string, AccountHealth>): number {
  return [...state.aiAccounts, ...state.githubAccounts].filter(({ id }) =>
    needsAccountSignIn(health[id])
  ).length
}
