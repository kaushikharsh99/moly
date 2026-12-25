import { useAbout } from '../hooks'
import { crossfade } from '../page-transition'
import { openSettings, useMoly } from '../store'
import { t } from '../strings/t'

export function AppVersion(): React.JSX.Element | null {
  const view = useMoly((store) => store.settingsView)
  const about = useAbout()
  if (!about) return null
  return (
    <button
      type="button"
      className="app-version"
      aria-label={t('settings.aboutVersion', { version: about.version })}
      aria-current={view === 'about' || view === 'changelog' ? 'page' : undefined}
      title={t('settings.aboutVersion', { version: about.version })}
      onClick={() => crossfade(() => openSettings('about'))}
    >
      {t('settings.version', { version: about.version })}
    </button>
  )
}
