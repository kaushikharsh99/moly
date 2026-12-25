import type { BrowserWindow, BrowserWindowConstructorOptions, TitleBarOverlay } from 'electron'
import type { Platform } from '../shared/platform'
import type { ResolvedTheme } from '../shared/types'

// The theme.css --bg values, so a resize never shows a band of another colour.
export const WINDOW_BACKGROUND: Record<ResolvedTheme, string> = {
  light: '#ffffff',
  dark: '#12131f',
  aurora: '#101522',
  mono: '#000000'
}
// The theme.css --fg values.
const WINDOW_TEXT: Record<ResolvedTheme, string> = {
  light: '#14162b',
  dark: '#ecedf7',
  aurora: '#f1f5ff',
  mono: '#f5f5f5'
}
// One short of the 52 px title row, so the row's bottom hairline runs on under the caption buttons.
const CAPTION_HEIGHT = 51

// The Windows caption buttons drawn on Moly's own --bg, in its --fg.
function captionColors(theme: ResolvedTheme): TitleBarOverlay {
  return {
    color: WINDOW_BACKGROUND[theme],
    symbolColor: WINDOW_TEXT[theme],
    height: CAPTION_HEIGHT
  }
}

export function windowChrome(
  platform: Platform,
  theme: ResolvedTheme
): Pick<
  BrowserWindowConstructorOptions,
  'titleBarStyle' | 'trafficLightPosition' | 'titleBarOverlay'
> {
  return platform === 'windows'
    ? { titleBarStyle: 'hidden', titleBarOverlay: captionColors(theme) }
    : { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 12, y: 23 } }
}

/** A framed window on Windows shows the application menu as a menu bar; Moly's windows never do. */
export function hideMenuBar(
  window: Pick<BrowserWindow, 'setMenuBarVisibility'>,
  platform: Platform
): void {
  if (platform === 'windows') window.setMenuBarVisibility(false)
}

/** Repaints the Windows caption buttons after a theme change. */
export function paintCaption(
  window: Pick<BrowserWindow, 'setTitleBarOverlay'>,
  platform: Platform,
  theme: ResolvedTheme
): void {
  if (platform === 'windows') window.setTitleBarOverlay(captionColors(theme))
}
