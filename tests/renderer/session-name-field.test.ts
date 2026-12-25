// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { act, createElement } from 'react'
import { expect, it, vi } from 'vitest'
import { SessionNameField } from '../../src/renderer/src/components/SessionNameField'
import { t } from '../../src/renderer/src/strings/t'
import { sessionOf } from '../fixtures/session'
import { button, change, click, get, mockMoly, render } from '../fixtures/dom'

function field(editable = true): {
  container: HTMLElement
  renameSession: ReturnType<typeof vi.fn>
} {
  const renameSession = vi.fn(async () => ({}))
  mockMoly({ renameSession })
  const session = sessionOf('s', { name: 'Fix login' })
  const { container } = render(createElement(SessionNameField, { session, editable }))
  return { container, renameSession }
}

async function key(input: HTMLInputElement, name: string): Promise<void> {
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
  })
}

it('a click on the name opens a field; Enter saves the new name', async () => {
  const { container, renameSession } = field()
  await click(button(container, 'Fix login'))
  const input = get(container, 'input')
  expect(input.value).toBe('Fix login')
  expect(document.activeElement).toBe(input)
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length])
  expect(input.classList.contains('input')).toBe(false)
  expect(input.classList.contains('session-name-input')).toBe(true)
  await change(input, 'Fix logout')
  await key(input, 'Enter')
  expect(renameSession).toHaveBeenCalledWith('s', 'Fix logout')
  expect(container.querySelector('input')).toBeNull()
})

it('a click outside saves', async () => {
  const { container, renameSession } = field()
  await click(button(container, 'Fix login'))
  await change(get(container, 'input'), 'Review')
  await act(async () => get(container, 'input').blur())
  expect(renameSession).toHaveBeenCalledWith('s', 'Review')
})

it('Esc restores the previous name', async () => {
  const { container, renameSession } = field()
  await click(button(container, 'Fix login'))
  await change(get(container, 'input'), 'Something else')
  await key(get(container, 'input'), 'Escape')
  expect(renameSession).not.toHaveBeenCalled()
  expect(container.textContent).toBe('Fix login')
})

it('the clear button empties the field and saving it asks for the default name', async () => {
  const { container, renameSession } = field()
  await click(button(container, 'Fix login'))
  await click(button(container, t('session.clearName')))
  expect(get(container, 'input').value).toBe('')
  await key(get(container, 'input'), 'Enter')
  expect(renameSession).toHaveBeenCalledWith('s', '')
})

it('an unchanged name saves nothing and a read-only name is plain text', async () => {
  const { container, renameSession } = field()
  await click(button(container, 'Fix login'))
  await key(get(container, 'input'), 'Enter')
  expect(renameSession).not.toHaveBeenCalled()
  expect(field(false).container.querySelector('button')).toBeNull()
})

it('a blur while the field closes after Esc saves nothing', async () => {
  const { container, renameSession } = field()
  await click(button(container, 'Fix login'))
  const input = get(container, 'input')
  await change(input, 'Discarded')
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  })
  expect(renameSession).not.toHaveBeenCalled()
})

const css = readFileSync('src/renderer/src/main.css', 'utf8')
function rule(selector: string): string {
  const escaped = selector.replace(/[.:()]/g, '\\$&')
  const match = css.match(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*(?:,[^{}]+)?{([^}]+)}`))
  expect(match).not.toBeNull()
  return match?.[1] ?? ''
}
function px(block: string, property: string, index = 0): number {
  const match = block.match(new RegExp(`${property}:\\s*([^;]+);`))
  return Number.parseInt((match?.[1] ?? '').split(/\s+/)[index] ?? '', 10)
}

it.each(['input', 'textarea'])('header %s fields are excluded from window dragging', (tag) => {
  expect(rule(`.title-bar ${tag}`)).toMatch(/-webkit-app-region: no-drag;/)
})

it('the empty header remains a window drag region', () => {
  expect(rule('.title-bar')).toMatch(/-webkit-app-region: drag;/)
})

it('the header field sizes to its text', () => {
  expect(rule('.title-bar .session-name-input')).toMatch(/field-sizing: content;/)
})

it('the header field has 6px inner padding on both sides and its ring drawn inside', () => {
  const input = rule('.title-bar .session-name-input')
  expect(px(input, 'padding', 3)).toBe(6)
  expect(px(input, 'padding', 1)).toBeGreaterThanOrEqual(6)
  expect(rule('.session-name-edit:focus-within')).toMatch(/outline-offset: -2px;/)
})

it('the header padding is offset by the margin so the name does not move', () => {
  expect(px(rule('.title-bar .session-name-edit'), 'margin-left')).toBe(
    -px(rule('.title-bar .session-name-input'), 'padding', 3)
  )
})

it('the sidebar field keeps its own padding and row ring', () => {
  expect(rule('.session-name-input')).toMatch(/padding: 0 24px 0 0;/)
  expect(rule('.side-row .session-name-edit:focus-within')).toMatch(/outline: none;/)
  expect(rule('.side-row:has(.session-name-input:focus)')).toMatch(
    /outline: 2px solid var\(--focus\);/
  )
})

it('puts the sidebar button after the title, whose drag area would swallow its clicks', () => {
  const source = readFileSync('src/renderer/src/components/TitleBar.tsx', 'utf8')
  expect(source.indexOf('onClick={toggleSidebar}')).toBeGreaterThan(source.indexOf('working-title'))
})
