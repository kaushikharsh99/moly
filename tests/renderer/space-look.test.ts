import { stubScrollIntoView, stubResizeObserver } from '../fixtures/dom'
// @vitest-environment jsdom
import { CommandPalette } from '../../src/renderer/src/components/CommandPalette'
import { readFileSync } from 'node:fs'
import { Sidebar } from '../../src/renderer/src/components/Sidebar'
import { act, createElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { createSpace } from '../../src/main/spaces'
import { SPACE_ICONS } from '../../src/shared/space-look'
import { SpaceDialog } from '../../src/renderer/src/components/SpaceDialog'
import { SpaceMark } from '../../src/renderer/src/components/SpaceMark'
import { SettingsTitle } from '../../src/renderer/src/components/SettingsTitle'
import { SpaceTag } from '../../src/renderer/src/components/SpaceTag'
import { SpacePage } from '../../src/renderer/src/components/settings/SpacePage'
import { backdropColor } from '../../src/renderer/src/space-navigation'
import { spaceSwitchTransition } from '../../src/renderer/src/space-switch-motion'
import App from '../../src/renderer/src/App'
import { useMoly } from '../../src/renderer/src/store'
import { t } from '../../src/renderer/src/strings/t'
import { button, change, click, flush, get, mockMoly, render } from '../fixtures/dom'

const initial = useMoly.getState()
beforeEach(() => {
  useMoly.setState(initial, true)
  stubResizeObserver()
  stubScrollIntoView()
})

it('draws all 24 colored glyphs without a chip or external assets', () => {
  expect(SPACE_ICONS).toHaveLength(24)
  for (const icon of SPACE_ICONS) {
    const { container, unmount } = render(createElement(SpaceMark, { space: { icon, color: 9 } }))
    expect(container.querySelector('svg')?.children.length).toBeGreaterThan(0)
    expect(container.querySelector('[data-space-icon]')?.getAttribute('style')).toContain(
      'var(--space-9)'
    )
    const mark = get(container, 'span')
    expect(mark.style.background).toBe('')
    expect(mark.style.color).toContain('color-mix')
    expect(container.querySelector('img, image, use')).toBeNull()
    unmount()
  }
})

it('creates with a name, icon and color and previews edits before saving', async () => {
  const state = defaultState()
  useMoly.setState({ state })
  const create = vi.fn().mockResolvedValue({})
  const onClose = vi.fn()
  mockMoly({ createSpace: create })
  const { container } = render(createElement(SpaceDialog, { onClose }))
  expect(container.textContent).toContain(t('space.new'))
  expect(container.querySelectorAll('[aria-pressed]')).toHaveLength(34)
  expect(button(container, t('space.colors.1')).getAttribute('aria-pressed')).toBe('true')
  await change(get(container, 'input'), 'Work')
  await click(button(container, t('space.icons.paw')))
  await click(button(container, t('space.colors.8')))
  const preview = container.querySelector('[aria-label="Frame preview"]')
  expect(preview?.getAttribute('style')).toContain('var(--space-8)')
  expect(preview?.querySelector('[data-space-icon="paw"]')).not.toBeNull()
  await act(async () => get(container, 'form').requestSubmit())
  expect(create).toHaveBeenCalledWith('Work', { icon: 'paw', color: 8 })
  expect(onClose).toHaveBeenCalledOnce()
})

it('edits all appearance fields atomically in the same dialog and reports failures', async () => {
  const state = defaultState()
  const space = createSpace(state, 'Work', { icon: 'leaf', color: 7 })
  useMoly.setState({ state })
  const updateSpace = vi.fn().mockRejectedValue(new Error('Duplicate name'))
  const onClose = vi.fn()
  mockMoly({ updateSpace })
  const { container } = render(createElement(SpaceDialog, { space, onClose }))
  expect(get(container, 'dialog').getAttribute('aria-label')).toBe(t('space.edit'))
  expect(button(container, t('space.icons.leaf')).getAttribute('aria-pressed')).toBe('true')
  await change(get(container, 'input'), 'Personal')
  await click(button(container, t('space.colors.2')))
  await act(async () => get(container, 'form').requestSubmit())
  expect(updateSpace).toHaveBeenCalledWith(space.id, { name: 'Personal', icon: 'leaf', color: 2 })
  expect(container.querySelector('[role="alert"]')?.textContent).toBe('Duplicate name')
  expect(onClose).not.toHaveBeenCalled()
})

it('starts settings with the name, icon and color rows and saves the look at once and the name on blur or Enter, re-tinting the scoped frame', async () => {
  const state = defaultState()
  const space = state.spaces[0]
  useMoly.setState({ state })
  const updateSpace = vi.fn(async (_id, patch) => {
    Object.assign(space, patch)
    useMoly.setState({ state: structuredClone(state) })
    return state
  })
  mockMoly({
    updateSpace,
    checkAccounts: vi.fn(async () => []),
    listPlugins: vi.fn(async () => [])
  })
  const { container, rerender } = render(createElement(SpacePage, { state, space }))
  const look = get(get(container, 'section'), 'section')
  expect(look.querySelector(`input[aria-label="${t('space.name')}"]`)).not.toBeNull()
  const pickers = [...look.querySelectorAll('[role="group"]')]
  expect(pickers.map((group) => group.getAttribute('aria-label'))).toEqual([
    t('space.icon'),
    t('space.color')
  ])
  await click(button(container, t('space.icons.moon')))
  expect(updateSpace).toHaveBeenLastCalledWith(space.id, { icon: 'moon' })
  rerender(createElement(SpacePage, { state, space }))
  await click(button(container, t('space.colors.9')))
  expect(updateSpace).toHaveBeenLastCalledWith(space.id, { color: 9 })
  expect(
    backdropColor(state, {
      selectedSessionId: null,
      emptySpaceId: null,
      settingsView: 'general',
      settingsSpaceId: space.id,
      settingsProjectId: null
    })
  ).toBe(9)
  rerender(createElement(SpacePage, { state, space }))
  expect(button(container, t('space.icons.moon')).getAttribute('aria-pressed')).toBe('true')
  expect(button(container, t('space.colors.9')).getAttribute('aria-pressed')).toBe('true')
  expect(look.querySelectorAll('[aria-pressed="true"]')).toHaveLength(2)
  for (const mark of look.querySelectorAll<HTMLElement>('[data-space-icon]')) {
    expect(mark.style.color).toContain(
      mark.dataset.spaceIcon === 'moon' ? 'var(--space-9)' : 'var(--muted)'
    )
  }
  const input = get(container, `input[aria-label="${t('space.name')}"]`)
  updateSpace.mockClear()
  await act(async () => input.focus())
  await change(input, 'Acme ')
  await change(input, 'Acme Corp')
  expect(updateSpace).not.toHaveBeenCalled()
  await act(async () => input.blur())
  expect(updateSpace).toHaveBeenLastCalledWith(space.id, { name: 'Acme Corp' })
  rerender(createElement(SpacePage, { state, space }))
  updateSpace.mockClear()
  await act(async () => input.focus())
  await change(input, ' ')
  await act(async () => input.blur())
  expect(updateSpace).not.toHaveBeenCalled()
  expect(input.value).toBe('Acme Corp')
  await act(async () => input.focus())
  await change(input, 'Personal')
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  )
  expect(updateSpace).toHaveBeenLastCalledWith(space.id, { name: 'Personal' })
})

it('lays the space page out from name and look down to isolation, with Delete space last', async () => {
  const state = defaultState()
  const space = createSpace(state, 'Work')
  useMoly.setState({ state })
  mockMoly({ checkAccounts: vi.fn(async () => []), listPlugins: vi.fn(async () => []) })
  const { container } = render(createElement(SpacePage, { state, space }))
  await flush()
  expect(
    get(get(container, 'section'), 'section').querySelector(
      `input[aria-label="${t('space.name')}"]`
    )
  ).not.toBeNull()
  expect([...container.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
    t('settings.permissions'),
    t('spaceAccounts.title'),
    t('spaceCommits.title'),
    t('spaceTools.title'),
    t('spaceIsolation.title')
  ])
  const buttons = container.querySelectorAll('button')
  expect(buttons[buttons.length - 1].textContent).toBe(t('delete.spaceButton'))
})

it('picking a permission mode on the space page saves it as the space policy', async () => {
  const state = defaultState()
  const space = state.spaces[0]
  const updateSpace = vi.fn(async () => state)
  mockMoly({ updateSpace, checkAccounts: vi.fn(async () => []) })
  const { container } = render(createElement(SpacePage, { state, space }))
  await click(button(container, t('permissionModes.ask.name')))
  expect(updateSpace).toHaveBeenCalledExactlyOnceWith(space.id, { permissionPolicy: 'ask' })
})

it('frames the chosen icon and rings the chosen color in a neutral tone, not the space color', () => {
  const rule = (selector: string): string =>
    css.match(new RegExp(`${selector.replace(/[.[\]'=]/g, '\\$&')}\\s*{([^}]+)}`))?.[1] ?? ''
  expect(rule(".space-icon-option[aria-pressed='true']")).toMatch(
    /outline: [\d.]+px solid var\(--fg-2\)/
  )
  expect(rule(".space-color-option[aria-pressed='true']")).toMatch(/0 0 0 4px var\(--fg-2\)/)
})

it('space tags use the same icon and color as space marks', () => {
  const state = defaultState()
  const space = createSpace(state, 'Work', { icon: 'diamond', color: 2 })
  useMoly.setState({ state })
  const { container } = render(createElement(SpaceTag, { space }))
  expect(container.querySelector('[data-space-icon="diamond"]')?.getAttribute('style')).toContain(
    'var(--space-2)'
  )
  expect(container.textContent).toBe('Work')
})

it('shows the shared space mark in the settings title', () => {
  const state = defaultState()
  createSpace(state, 'Other')
  state.spaces[0].icon = 'paw'
  useMoly.setState({ state, settingsView: 'general', settingsSpaceId: state.spaces[0].id })
  const { container } = render(createElement(SettingsTitle, { state }))
  expect(container.querySelector('h1 [data-space-icon="paw"]')).not.toBeNull()
})

it('uses shared marks in command palette space results', async () => {
  const state = defaultState()
  createSpace(state, 'Work', { icon: 'paw', color: 8 })
  useMoly.setState({ state })
  mockMoly({})
  stubScrollIntoView()
  const { container } = render(createElement(CommandPalette, { state }))
  await change(get(container, 'input'), 'Work')
  expect(container.querySelector('[data-space-icon="paw"]')).not.toBeNull()
})

const css = readFileSync('src/renderer/src/main.css', 'utf8')
const theme = readFileSync('src/renderer/src/theme.css', 'utf8')

it('crossfades the frame color over the same time the next space slides in', () => {
  expect(css).toMatch(/@property --space-color\s*{[^}]*syntax: '<color>';[^}]*inherits: true;/)
  useMoly.setState({ state: defaultState(), selectedSessionId: null })
  mockMoly({ getOptions: vi.fn(async () => []) })
  const { container } = render(createElement(App))
  const frame = container.querySelector<HTMLElement>('.window-frame')
  expect(frame?.style.transition).toContain(spaceSwitchTransition('--space-color'))
})

it('keeps every color above 3:1 contrast on both themes and every space-tinted frame', () => {
  const rgb = (hex: string): number[] =>
    hex.match(/[a-f0-9]{2}/gi)?.map((v) => parseInt(v, 16)) ?? []
  const token = (source: string, name: string): number[] => {
    const hex = source.match(new RegExp(`--${name}: (#\\w{6})`))?.[1]
    if (!hex) throw new Error(`Missing theme token ${name}`)
    return rgb(hex)
  }
  const mix = (a: number[], b: number[], weight: number): number[] =>
    a.map((v, i) => v * weight + b[i] * (1 - weight))
  const luminance = (color: number[]): number =>
    color.reduce((sum, value, i) => {
      const channel = value / 255
      return (
        sum +
        (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4) *
          [0.2126, 0.7152, 0.0722][i]
      )
    }, 0)
  const frameRule = css.match(/\.window-frame\s*{([^}]+)}/)?.[1]
  expect(frameRule).toBeDefined()
  const frameShares = [...(frameRule ?? '').matchAll(/var\(--space-color\) (\d+)%/g)].map(
    (match) => Number(match[1]) / 100
  )
  expect(frameShares.length).toBeGreaterThan(0)
  const overlay = (source: string, name: string, background: number[]): number[] => {
    const channels = source.match(new RegExp(`--${name}: rgba\\(([^)]+)\\)`))?.[1]
    if (!channels) throw new Error(`Missing overlay token ${name}`)
    const [r, g, b, alpha] = channels.split(',').map(Number)
    return mix([r, g, b], background, alpha)
  }
  const colors = Array.from({ length: 10 }, (_, i) => token(theme, `space-${i}`))
  for (const source of theme.split("[data-theme='dark']")) {
    const backgrounds = ['bg', 'bg-side', 'bg-well', 'control'].map((name) => token(source, name))
    for (const frame of colors) {
      for (const amount of frameShares) {
        backgrounds.push(mix(frame, token(source, 'frame-mix'), amount))
      }
    }
    const surfaces = backgrounds.flatMap((background) => [
      background,
      ...['fill', 'fill-2', 'menu', 'sel'].map((name) => overlay(source, name, background))
    ])
    for (const [index, color] of colors.entries()) {
      const percentage = source.match(new RegExp(`--space-glyph-${index}: (\\d+)%`))?.[1]
      expect(percentage).toBeDefined()
      const weight = Number(percentage) / 100
      const minimumContrast = (share: number): number => {
        const ink = luminance(mix(color, token(source, 'fg'), share))
        return Math.min(
          ...surfaces.map((background) => {
            const surface = luminance(background)
            return (Math.max(ink, surface) + 0.05) / (Math.min(ink, surface) + 0.05)
          })
        )
      }
      expect(minimumContrast(weight)).toBeGreaterThanOrEqual(3)
      if (weight < 1) expect(minimumContrast(weight + 0.01)).toBeLessThan(3)
    }
  }
})

it.each([false, true])(
  're-tints sidebar, dots, Board tags, palette and settings marks together (active space: %s)',
  async (active) => {
    const state = defaultState()
    const space = createSpace(state, 'Work', { icon: 'paw', color: 8 })
    useMoly.setState({
      state,
      settingsView: 'general',
      settingsSpaceId: space.id,
      selectedSpaceId: active ? space.id : state.spaces[0].id
    })
    stubScrollIntoView()
    mockMoly({})
    const view = (): React.JSX.Element =>
      createElement(
        'div',
        null,
        createElement(Sidebar, { state }),
        createElement(SpaceTag, { space }),
        createElement(SettingsTitle, { state }),
        createElement(CommandPalette, { state })
      )
    const { container, rerender } = render(view())
    await change(get(container, 'input'), 'Work')
    const marks = (): HTMLElement[] => [
      ...container.querySelectorAll<HTMLElement>('[data-space-icon="paw"]')
    ]
    expect(marks().length).toBe(4)
    expect(marks().every((mark) => mark.style.color.includes('var(--space-8)'))).toBe(true)
    space.color = 2
    act(() => useMoly.setState({ state: structuredClone(state) }))
    rerender(view())
    expect(marks().length).toBe(4)
    expect(marks().every((mark) => mark.style.color.includes('var(--space-2)'))).toBe(true)
  }
)

it('keeps space tabs compact with an eighteen-pixel glyph', () => {
  expect(css.match(/\.space-tab\s*{([^}]+)}/)?.[1]).toContain('width: 30px')
  expect(css.match(/\.space-tab\s*{([^}]+)}/)?.[1]).toContain('height: 30px')
  expect(css.match(/\.space-tab > \.space-glyph\s*{([^}]+)}/)?.[1]).toContain('width: 18px')
})
