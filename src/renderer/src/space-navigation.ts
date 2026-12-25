import { projectOfSession } from '../../shared/sessions'
import { lastOpenedSession } from '../../shared/selection'
import { sidebarItems } from '../../shared/sidebar-order'
import type { AppState, SettingsView, Space } from '../../shared/types'
import { boardModel, mostUrgentSession } from './board-model'

export function currentSpace(
  state: AppState,
  selectedSpaceId: string | null,
  sessionId: string | null
): Space | null {
  const session = state.sessions.find(({ id }) => id === sessionId)
  const project = projectOfSession(state, session)
  return (
    state.spaces.find(({ id }) => id === (project?.spaceId ?? selectedSpaceId)) ??
    sidebarItems(state.spaces)[0] ??
    null
  )
}

export function backdropColor(
  state: AppState,
  view: {
    selectedSessionId: string | null
    emptySpaceId: string | null
    settingsView: SettingsView | null
    settingsSpaceId: string | null
    settingsProjectId: string | null
  }
): number | null {
  if (view.settingsView) {
    if (view.settingsView === 'config' || view.settingsView === 'changelog') return null
    const project = state.projects.find(({ id }) => id === view.settingsProjectId)
    return (
      state.spaces.find(({ id }) => id === (project?.spaceId ?? view.settingsSpaceId))?.color ??
      null
    )
  }
  if (view.selectedSessionId)
    return currentSpace(state, null, view.selectedSessionId)?.color ?? null
  return state.spaces.find(({ id }) => id === view.emptySpaceId)?.color ?? null
}

export function spaceSwitchTarget(
  state: AppState,
  opened: string[],
  spaceId: string,
  live: Parameters<typeof boardModel>[1]
): string | null {
  if (!state.spaces.some(({ id }) => id === spaceId)) return null
  const remembered = lastOpenedSession(state, opened, { spaceId }, false)
  if (remembered) return remembered
  const available = {
    ...state,
    spaces: state.spaces.filter(({ id }) => id === spaceId),
    sessions: state.sessions.filter((session) => !session.removing)
  }
  const model = boardModel(available, live)
  return mostUrgentSession(model) ?? lastOpenedSession(state, [], { spaceId })
}

export function sessionAfterArchive(
  state: AppState,
  spaceId: string,
  sessionId: string
): string | null {
  const available = {
    ...state,
    sessions: state.sessions.filter((candidate) => candidate.id !== sessionId)
  }
  return lastOpenedSession(available, state.settings.openedSessions, { spaceId })
}

// The removed session and its project are gone from `next`, so its space comes from `previous`.
export function sessionAfterRemoval(
  previous: AppState,
  next: AppState,
  removedSessionId: string
): { spaceId: string; sessionId: string | null } | null {
  const removed = previous.sessions.find(({ id }) => id === removedSessionId)
  const spaceId = projectOfSession(previous, removed)?.spaceId
  if (!spaceId || !next.spaces.some(({ id }) => id === spaceId)) return null
  return { spaceId, sessionId: lastOpenedSession(next, next.settings.openedSessions, { spaceId }) }
}
