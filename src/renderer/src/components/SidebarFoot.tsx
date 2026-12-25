import { House, Settings, Sparkles } from 'lucide-react'
import type { AppState } from '../../../shared/types'
import { crossfade } from '../page-transition'
import { currentSpace } from '../space-navigation'
import { closeSettings, openSettings, useMoly } from '../store'
import { t } from '../strings/t'
import { AppVersion } from './AppVersion'
import { LimitsButton } from './LimitsButton'

export function SidebarFoot({ state }: { state: AppState }): React.JSX.Element {
  const view = useMoly((store) => store.settingsView)
  const space = useMoly((store) =>
    currentSpace(state, store.selectedSpaceId, store.selectedSessionId)
  )
  const inSettings = view !== null && view !== 'config'
  return (
    <div className="sidebar-foot">
      <button
        type="button"
        className={`icon-btn ${view === null ? 'is-selected' : ''}`}
        aria-label={t('sidebar.work')}
        title={t('sidebar.work')}
        onClick={() => {
          if (view !== null) crossfade(closeSettings)
        }}
      >
        <House />
      </button>
      <button
        type="button"
        className={`icon-btn ${view === 'config' ? 'is-selected' : ''}`}
        aria-label={t('config.title')}
        title={t('config.title')}
        onClick={() => crossfade(() => openSettings('config'))}
      >
        <Sparkles />
      </button>
      <button
        type="button"
        className={`icon-btn ${inSettings ? 'is-selected' : ''}`}
        aria-label={t('settings.title')}
        title={t('settings.title')}
        onClick={() => crossfade(() => openSettings())}
      >
        <Settings />
      </button>
      {space && <LimitsButton key={space.id} state={state} space={space} />}
      <AppVersion />
    </div>
  )
}
