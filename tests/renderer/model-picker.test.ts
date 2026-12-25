// @vitest-environment jsdom
import { createElement } from 'react'
import { expect, it, vi } from 'vitest'
import type { SessionConfigOption } from '@agentclientprotocol/sdk'
import { ModelPicker } from '../../src/renderer/src/components/ModelPicker'
import { button, click, mockMoly, render } from '../fixtures/dom'

const options: SessionConfigOption[] = [
  {
    id: 'model',
    type: 'select',
    category: 'model',
    name: 'Model',
    currentValue: 'opus',
    options: [
      { value: 'default', name: 'Default (recommended)' },
      { value: 'opus', name: 'Opus 5.5' },
      { value: 'sonnet', name: 'Sonnet' }
    ]
  },
  {
    id: 'effort',
    type: 'select',
    category: 'thought_level',
    name: 'Effort',
    currentValue: 'high',
    options: ['low', 'medium', 'high', 'max'].map((value) => ({
      value,
      name: value[0].toUpperCase() + value.slice(1)
    }))
  }
]
function picker(
  agent: 'claude' | 'codex' | 'grok' = 'claude',
  config = options,
  modelName: string | null = null,
  effortName: string | null = null
): ReturnType<typeof render> {
  return render(
    createElement(ModelPicker, { sessionId: 's', agent, options: config, modelName, effortName })
  )
}
it('lists only real models and checks only the current selection', async () => {
  const { container } = picker()
  await click(button(container, 'Model and effort'))
  const rows = [...container.querySelectorAll('li button')]
  expect(rows.map((row) => row.textContent)).toEqual(['Opus 5.5', 'Sonnet'])
  expect(rows.map((row) => row.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
})
it('offers only real effort levels and selects the effective level', async () => {
  const setOption = vi.fn(async () => {})
  mockMoly({ setOption })
  const { container } = picker()
  await click(button(container, 'Model and effort'))
  expect(
    [...container.querySelectorAll('[aria-pressed]:not(ul button)')].map((row) => row.textContent)
  ).toEqual(['Low', 'Medium', 'High', 'Max'])
  expect(container.querySelector('[aria-pressed=true]:not(ul button)')?.textContent).toBe('High')
  await click(button(container, 'Max'))
  expect(setOption).toHaveBeenCalledWith('s', 'effort', 'max')
})
it('shows the real model and effort on the trigger', () => {
  const { container } = picker()
  const trigger = button(container, 'Model and effort')
  expect(trigger.textContent).toBe('Opus 5.5·High')
  expect(trigger.disabled).toBe(false)
  expect(trigger.querySelector('.lucide-chevron-down')).not.toBeNull()
})
it('reuses the session logo', () => {
  const agent = 'claude'
  const { container } = picker(agent)
  const logo = container.querySelector<HTMLElement>('.agent-logo')
  expect(logo).not.toBeNull()
  expect(logo?.getAttribute('role')).toBe('img')
  expect(logo?.getAttribute('aria-label')).toBe('Claude')
})

it('displays the saved agent name while offline', () => {
  const { container } = picker('claude', [], 'Opus 5.5', 'High')
  const trigger = button(container, 'Model and effort')
  expect(trigger.textContent).toBe('Opus 5.5·High')
  expect(trigger.disabled).toBe(true)
  expect(trigger.querySelector('.lucide-chevron-down')).toBeNull()
})
it('uses the saved model name for an unresolved default without a description', () => {
  const { container } = picker(
    'claude',
    options.map((option) =>
      option.type === 'select' && option.category === 'model'
        ? { ...option, currentValue: 'default' }
        : option
    ),
    'Opus 5.5'
  )
  expect(button(container, 'Model and effort').textContent).toBe('Opus 5.5·High')
})
