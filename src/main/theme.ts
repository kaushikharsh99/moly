import type { AppState, MolyEvent, ResolvedTheme, Settings, SettingsPatch } from '../shared/types'
import type { StateStore } from './store'

function nativeSource(appearance: Settings['appearance']): 'light' | 'dark' | 'system' {
  return appearance === 'aurora' || appearance === 'mono' ? 'dark' : appearance
}

interface ThemeDeps {
  store: StateStore
  emit: (event: MolyEvent) => void
  native: {
    themeSource: ReturnType<typeof nativeSource>
    readonly shouldUseDarkColors: boolean
    on(event: 'updated', cb: () => void): unknown
    removeListener(event: 'updated', cb: () => void): unknown
  }
}

export class ThemeService {
  private current: ResolvedTheme
  private readonly emitIfChanged = (): void => {
    const resolved = this.resolved()
    if (resolved === this.current) return
    this.current = resolved
    this.deps.emit({ type: 'theme', resolved })
  }

  constructor(private readonly deps: ThemeDeps) {
    deps.native.themeSource = nativeSource(deps.store.read((state) => state.settings.appearance))
    this.current = this.resolved()
    deps.native.on('updated', this.emitIfChanged)
  }

  resolved(): ResolvedTheme {
    const appearance = this.deps.store.read((state) => state.settings.appearance)
    if (appearance !== 'system') return appearance
    return this.deps.native.shouldUseDarkColors ? 'dark' : 'light'
  }

  updateSettings(patch: SettingsPatch): AppState {
    const state = this.deps.store.update((draft) => {
      const { switching, notifications, compare, ...rest } = patch
      Object.assign(draft.settings, rest)
      Object.assign(draft.settings.switching, switching)
      Object.assign(draft.settings.notifications, notifications)
      Object.assign(draft.settings.compare, compare)
    })
    this.deps.native.themeSource = nativeSource(state.settings.appearance)
    this.emitIfChanged()
    return state
  }

  dispose(): void {
    this.deps.native.removeListener('updated', this.emitIfChanged)
  }
}
