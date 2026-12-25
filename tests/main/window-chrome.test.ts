import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { APPEARANCES } from '../../src/shared/types'
import {
  WINDOW_BACKGROUND,
  hideMenuBar,
  paintCaption,
  windowChrome
} from '../../src/main/window-chrome'

it('keeps the macOS traffic lights where they are today', () => {
  expect(windowChrome('mac', 'dark')).toEqual({
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 12, y: 23 }
  })
})

it('lets Windows draw its caption buttons over the title row', () => {
  expect(windowChrome('windows', 'light')).toMatchObject({
    titleBarStyle: 'hidden',
    titleBarOverlay: { height: 51 }
  })
})

it('takes the caption colours from the theme tokens', () => {
  const css = readFileSync('src/renderer/src/theme.css', 'utf8')
  const token = (theme: string, name: string): string | undefined =>
    css.slice(css.indexOf(theme)).match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1]
  for (const theme of APPEARANCES) {
    if (theme === 'system') continue
    const block = `[data-theme='${theme}'] {`
    expect(windowChrome('windows', theme).titleBarOverlay).toMatchObject({
      color: token(block, 'bg'),
      symbolColor: token(block, 'fg')
    })
    expect(WINDOW_BACKGROUND[theme]).toBe(token(block, 'bg'))
  }
})

it('repaints the caption buttons on Windows only', () => {
  const windows = { setTitleBarOverlay: vi.fn() }
  paintCaption(windows, 'windows', 'dark')
  expect(windows.setTitleBarOverlay).toHaveBeenCalledExactlyOnceWith(
    windowChrome('windows', 'dark').titleBarOverlay
  )
  const mac = { setTitleBarOverlay: vi.fn() }
  paintCaption(mac, 'mac', 'dark')
  expect(mac.setTitleBarOverlay).not.toHaveBeenCalled()
})

it('hides the menu bar on Windows only', () => {
  const windows = { setMenuBarVisibility: vi.fn() }
  hideMenuBar(windows, 'windows')
  expect(windows.setMenuBarVisibility).toHaveBeenCalledExactlyOnceWith(false)
  const mac = { setMenuBarVisibility: vi.fn() }
  hideMenuBar(mac, 'mac')
  expect(mac.setMenuBarVisibility).not.toHaveBeenCalled()
})
