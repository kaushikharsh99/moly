// @vitest-environment jsdom
import { act, createElement, createRef } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Choice } from '../../src/renderer/src/choice'
import { ChoiceMenu } from '../../src/renderer/src/components/ChoiceMenu'
import { RowMenu } from '../../src/renderer/src/components/RowMenu'
import { WindowMenu } from '../../src/renderer/src/components/WindowMenu'
import { usePopover } from '../../src/renderer/src/hooks'
import { t } from '../../src/renderer/src/strings/t'
import { button, click, get, mockMoly, render } from '../fixtures/dom'

beforeEach(() => mockMoly({}))

const focused = (): string | null | undefined =>
  document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent

function focusedElement(): HTMLElement {
  if (!(document.activeElement instanceof HTMLElement)) throw new Error('Nothing has the focus')
  return document.activeElement
}

async function press(key: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  await act(async () => {
    document.activeElement?.dispatchEvent(event)
  })
  return event
}

const item = (label: string, disabled = false): React.JSX.Element =>
  createElement('button', { key: label, type: 'button', role: 'menuitem', disabled }, label)

async function openRowMenu(items: React.JSX.Element[]): Promise<HTMLElement> {
  const menuProps = { label: 'Row actions', className: '', children: items }
  const { container } = render(createElement(RowMenu, menuProps))
  const more = button(container, 'Row actions')
  more.focus()
  await click(more)
  return container
}

async function openChoices(onChoose = vi.fn()): Promise<HTMLButtonElement> {
  const choices: Choice<string>[] = [
    { value: 'low', label: 'Low', line: null },
    { value: 'medium', label: 'Medium', line: 'Not on this plan', disabled: true },
    { value: 'high', label: 'High', line: null }
  ]
  const { container } = render(
    createElement(ChoiceMenu<string>, { label: 'Effort', choices, value: 'low', onChoose })
  )
  const trigger = button(container, 'Effort')
  trigger.focus()
  await click(trigger)
  return trigger
}

it('moves through a row menu from its button and wraps at both ends', async () => {
  await openRowMenu([item('Rename'), item('Settings'), item('Delete')])
  expect(focused()).toBe('Row actions')
  const seen: unknown[] = []
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp']) {
    expect((await press(key)).defaultPrevented).toBe(true)
    seen.push(focused())
  }
  expect(seen).toEqual(['Rename', 'Settings', 'Delete', 'Rename', 'Delete', 'Settings'])
})

it('enters at the last item with Arrow Up and jumps to either end with Home and End', async () => {
  await openRowMenu([item('Rename'), item('Settings'), item('Delete')])
  await press('ArrowUp')
  expect(focused()).toBe('Delete')
  await press('Home')
  expect(focused()).toBe('Rename')
  await press('End')
  expect(focused()).toBe('Delete')
})

it('passes over items that cannot be focused', async () => {
  await openRowMenu([item('Rename', true), item('Settings'), item('Archive', true), item('Delete')])
  await press('ArrowDown')
  expect(focused()).toBe('Settings')
  await press('ArrowDown')
  expect(focused()).toBe('Delete')
  await press('Home')
  expect(focused()).toBe('Settings')
})

it('works in a row menu opened with a right-click', async () => {
  const contextTarget = createRef<HTMLDivElement>()
  const children = [item('Rename'), item('Delete')]
  const menuProps = { label: 'Row actions', className: '', contextTarget, children }
  const { container } = render(
    createElement('div', { ref: contextTarget }, createElement(RowMenu, menuProps))
  )
  await act(async () => {
    get(container, 'div').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
  })
  expect(document.activeElement).toBe(document.body)
  await press('ArrowDown')
  expect(focused()).toBe('Rename')
})

it('reaches a refused choice, so the line that says why can be read', async () => {
  const onChoose = vi.fn()
  await openChoices(onChoose)
  await press('ArrowDown')
  await press('ArrowDown')
  expect(focused()).toBe('Medium')
  await click(focusedElement())
  expect(onChoose).not.toHaveBeenCalled()
  await press('ArrowDown')
  expect(focused()).toBe('High')
})

it('returns focus to the trigger once a choice is made', async () => {
  const onChoose = vi.fn()
  const trigger = await openChoices(onChoose)
  await press('End')
  await click(focusedElement())
  expect(onChoose).toHaveBeenCalledExactlyOnceWith('high')
  expect(document.activeElement).toBe(trigger)
})

it('covers a menu that lays out its own list', async () => {
  const { container } = render(createElement(WindowMenu))
  const trigger = button(container, t('menu.label'))
  trigger.focus()
  await click(trigger)
  await press('ArrowDown')
  expect(focused()).toContain(t('settings.title'))
  await press('End')
  expect(focused()).toBe(t('menu.quit'))
  await press('Escape')
  expect(document.activeElement).toBe(trigger)
})

it('leaves other keys, shortcuts, typing and closed menus alone', async () => {
  const container = await openRowMenu([item('Rename'), item('Delete')])
  for (const [key, init] of [
    ['a', {}],
    ['ArrowRight', {}],
    ['ArrowDown', { altKey: true }],
    ['ArrowDown', { ctrlKey: true }],
    ['ArrowDown', { metaKey: true }],
    ['End', { shiftKey: true }]
  ] as const) {
    expect((await press(key, init)).defaultPrevented).toBe(false)
    expect(focused()).toBe('Row actions')
  }
  const input = document.createElement('input')
  container.append(input)
  input.focus()
  expect((await press('ArrowDown')).defaultPrevented).toBe(false)
  expect(document.activeElement).toBe(input)
  button(container, 'Row actions').focus()
  await press('Escape')
  expect((await press('ArrowDown')).defaultPrevented).toBe(false)
  expect(focused()).toBe('Row actions')
})

it('leaves the arrow keys to a popover that is not a menu', async () => {
  function Card(): React.JSX.Element {
    const { open, setOpen, ref } = usePopover<HTMLDivElement>()
    return createElement(
      'div',
      { ref },
      createElement('button', { 'aria-expanded': open, onClick: () => setOpen(true) }, 'Usage'),
      open && createElement('button', null, 'Refresh')
    )
  }
  const { container } = render(createElement(Card))
  const trigger = button(container, 'Usage')
  trigger.focus()
  await click(trigger)
  expect((await press('ArrowDown')).defaultPrevented).toBe(false)
  expect(document.activeElement).toBe(trigger)
})

it('leaves a key that the focused control has used', async () => {
  const container = await openRowMenu([item('Rename')])
  const radio = document.createElement('button')
  radio.addEventListener('keydown', (event) => event.preventDefault())
  container.append(radio)
  radio.focus()
  await press('ArrowDown')
  expect(document.activeElement).toBe(radio)
})

it('moves only in the menu that was opened last', async () => {
  const menu = (label: string, entry: string): React.JSX.Element => {
    const menuProps = { label, className: '', children: [item(entry)] }
    return createElement(RowMenu, { key: label, ...menuProps })
  }
  const { container } = render(
    createElement('div', null, menu('First', 'Rename'), menu('Second', 'Delete'))
  )
  await click(button(container, 'First'))
  await click(button(container, 'Second'))
  await press('ArrowDown')
  expect(focused()).toBe('Delete')
})
