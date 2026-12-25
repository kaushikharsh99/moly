// @vitest-environment jsdom
import { act, createElement } from 'react'
import { expect, it, vi } from 'vitest'
import { SidebarResizer } from '../../src/renderer/src/components/SidebarResizer'
import { mockMoly, render } from '../fixtures/dom'

function resizer(width: number): { press: (key: string) => void; handle: Element; save: unknown } {
  const save = vi.fn().mockResolvedValue(undefined)
  mockMoly({ updateSettings: save })
  const { container } = render(createElement(SidebarResizer, { width }))
  const handle = container.querySelector('[role="separator"]')
  if (!handle) throw new Error('Missing the resize handle')
  const press = (key: string): void =>
    act(() => void handle.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
  return { press, handle, save }
}

it('widens and narrows with the arrow keys', () => {
  const { press, save } = resizer(300)
  press('ArrowRight')
  press('ArrowLeft')
  expect(save).toHaveBeenNthCalledWith(1, { sidebarWidth: 320 })
  expect(save).toHaveBeenNthCalledWith(2, { sidebarWidth: 280 })
})

it('stops at its narrowest and widest', () => {
  const widest = resizer(420)
  widest.press('ArrowRight')
  expect(widest.save).not.toHaveBeenCalled()
  const narrow = resizer(230)
  narrow.press('ArrowLeft')
  expect(narrow.save).toHaveBeenCalledExactlyOnceWith({ sidebarWidth: 220 })
})

it('returns to the default width on a double click', () => {
  const { handle, save } = resizer(300)
  act(() => void handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
  expect(save).toHaveBeenCalledExactlyOnceWith({ sidebarWidth: 248 })
})
