// @vitest-environment jsdom
import { AssistantRuntimeProvider, useExternalStoreRuntime } from '@assistant-ui/react'
import { act, createElement } from 'react'
import { afterEach, expect, it, vi, type Mock } from 'vitest'
import type { AgentKind, ChatItem } from '../../src/shared/types'
import { threadConverter } from '../../src/renderer/src/chat-thread'
import { Thread } from '../../src/renderer/src/components/aui/Thread'
import { useMoly } from '../../src/renderer/src/store'
import { button, click, get, mockMoly, render, stubResizeObserver } from '../fixtures/dom'

stubResizeObserver()
HTMLElement.prototype.scrollTo = vi.fn()
afterEach(() => vi.useRealTimers())

function stubClipboard(): Mock<(text: string) => Promise<void>> {
  const writeText = vi.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  return writeText
}

function Chat({
  items,
  streaming = false,
  agent = 'claude',
  orchestratorGoalSessionId
}: {
  items: ChatItem[]
  streaming?: boolean
  agent?: AgentKind
  orchestratorGoalSessionId?: string
}): React.JSX.Element {
  const runtime = useExternalStoreRuntime({
    messages: threadConverter()(items),
    convertMessage: (message) => message,
    isRunning: streaming,
    onNew: async () => undefined
  })
  return createElement(
    AssistantRuntimeProvider,
    { runtime },
    createElement(Thread, {
      agent,
      streaming,
      handoverFile: null,
      orchestratorGoalSessionId,
      chatTextSize: 100,
      onToggleFold: () => undefined
    })
  )
}

const reply: ChatItem = {
  kind: 'agent',
  id: 'a',
  turnId: 't',
  content: [{ type: 'text', text: '**Reply** with `code`' }],
  createdAt: new Date(2026, 10, 15, 14, 32).toISOString(),
  durationMs: 72_000
}

const longTurn: ChatItem[] = [
  { ...reply, id: 'first', content: [{ type: 'text', text: 'Starting work' }] },
  {
    kind: 'thought',
    id: 'thinking',
    turnId: 't',
    content: [{ type: 'text', text: 'Checking progress' }]
  },
  { ...reply, id: 'middle', content: [{ type: 'text', text: '**Interim** report' }] },
  {
    kind: 'thought',
    id: 'waiting',
    turnId: 't',
    content: [{ type: 'text', text: 'Waiting for work' }]
  },
  reply
]

it('copies only the middle piece with its own hover and keyboard focus action', async () => {
  const writeText = stubClipboard()
  const { container } = render(createElement(Chat, { items: longTurn }))
  const piece = [...container.querySelectorAll('div')].find(
    (node) => node.classList.contains('group/piece') && node.textContent?.includes('Interim')
  )
  if (!piece) throw new Error('Missing middle piece')
  const actions = get(piece, 'div[class*="opacity-0"]')
  expect(actions.className).toContain('group-hover/piece:opacity-100')
  expect(actions.className).toContain('group-has-[:focus-visible]/piece:opacity-100')
  const copy = button(actions, 'Copy')
  await click(copy)
  expect(writeText).toHaveBeenCalledExactlyOnceWith('**Interim** report')
  expect(button(piece, 'Copied')).toBeDefined()
})

it('offers exactly one Copy per text piece and no whole-turn copy', async () => {
  const writeText = stubClipboard()
  const { container } = render(createElement(Chat, { items: longTurn }))
  const copies = [...container.querySelectorAll('button')].filter(
    (node) => node.textContent === 'Copy'
  )
  expect(copies).toHaveLength(3)
  for (const copy of copies) await click(copy)
  expect(writeText.mock.calls).toEqual([
    ['Starting work'],
    ['**Interim** report'],
    ['**Reply** with `code`']
  ])
})

it('shows exactly one Copy for a single-piece turn', () => {
  const { container } = render(createElement(Chat, { items: [reply] }))
  expect(button(container, 'Copy')).toBeDefined()
  expect(container.querySelector('[class~="group/piece"]')).toBeNull()
})

it('gives earlier pieces their Copy while a turn streams and the reply its footer once finished', async () => {
  const writeText = stubClipboard()
  const { container, rerender } = render(
    createElement(Chat, { items: longTurn.slice(0, 1), streaming: true })
  )
  expect(container.querySelector('.message-actions')).toBeNull()
  rerender(createElement(Chat, { items: longTurn, streaming: true }))
  expect(container.querySelectorAll('[class~="group/piece"]')).toHaveLength(2)
  expect(container.querySelector('.message-actions')).toBeNull()
  rerender(createElement(Chat, { items: longTurn, streaming: false }))
  await click(button(get(container, 'div[class*="message-actions"]'), 'Copy'))
  expect(writeText).toHaveBeenCalledExactlyOnceWith('**Reply** with `code`')
})

it('places quiet time, duration and Copy below the reply, revealing the line on hover or keyboard focus', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 15, 15))
  const { container } = render(createElement(Chat, { items: [reply] }))
  const actions = container.querySelector('.message-actions')
  expect(actions?.textContent).toBe('14:32·took 1m 12sCopy')
  expect(actions?.className).toContain('text-muted')
  expect(actions?.className).toContain('opacity-0')
  expect(actions?.className).toContain('group-hover/message:opacity-100')
  expect(actions?.className).toContain('group-has-[:focus-visible]/message:opacity-100')
  expect(actions?.className).toContain('transition-opacity')
  expect(actions?.querySelector('time')?.classList.contains('num')).toBe(true)
  const duration = Array.from(actions?.querySelectorAll('span') ?? []).find(
    (span) => span.textContent === 'took 1m 12s'
  )
  expect(duration?.classList.contains('num')).toBe(true)
  expect(button(container, 'Copy').querySelector('svg')).not.toBeNull()
  expect(actions?.parentElement?.className).toContain('group/message')
  expect(actions?.parentElement?.lastElementChild).toBe(actions)
})

it('reserves footer space for every reply with 6 px above and 16 px before the next item', () => {
  const { container } = render(
    createElement(Chat, {
      items: ['first', 'middle', 'last'].map((id) => ({ ...reply, id, turnId: id }))
    })
  )
  const footers = [...container.querySelectorAll<HTMLElement>('.message-actions')]
  expect(footers).toHaveLength(3)
  for (const footer of footers) {
    expect(footer.classList.contains('absolute')).toBe(false)
    expect(footer.classList.contains('top-full')).toBe(false)
    expect(footer.classList.contains('h-3.5')).toBe(true)
    expect(footer.classList.contains('-mt-1')).toBe(true)
    const message = footer.parentElement
    expect(message?.classList.contains('flex-col')).toBe(true)
    expect(message?.classList.contains('gap-2.5')).toBe(true)
    expect(message?.lastElementChild).toBe(footer)
    expect(message?.parentElement?.classList.contains('gap-4')).toBe(true)
    expect(footer.classList.contains('opacity-0')).toBe(true)
    expect(footer.classList.contains('transition-opacity')).toBe(true)
    expect([...footer.classList].filter((name) => name.startsWith('group-'))).toEqual([
      'group-hover/message:opacity-100',
      'group-hover/message:pointer-events-auto',
      'group-has-[:focus-visible]/message:opacity-100',
      'group-has-[:focus-visible]/message:pointer-events-auto'
    ])
  }
})

it('copies Markdown without thoughts or steps and shows green Copied for 1.5 seconds', async () => {
  vi.useFakeTimers()
  const writeText = stubClipboard()
  const items: ChatItem[] = [
    {
      kind: 'thought',
      id: 'thought',
      turnId: 't',
      content: [{ type: 'text', text: 'private thinking' }]
    },
    {
      kind: 'tool',
      id: 'tool',
      turnId: 't',
      title: 'Read',
      toolName: 'Read',
      status: 'completed',
      startedAt: reply.createdAt ?? '',
      content: [{ type: 'content', content: { type: 'text', text: 'tool output' } }]
    },
    reply
  ]
  const { container, unmount } = render(createElement(Chat, { items }))
  await click(button(container, 'Copy'))
  expect(writeText).toHaveBeenCalledExactlyOnceWith('**Reply** with `code`')
  expect(button(container, 'Copied').className).toContain('text-st-done')
  act(() => vi.advanceTimersByTime(1499))
  expect(button(container, 'Copied')).toBeDefined()
  act(() => vi.advanceTimersByTime(1))
  expect(button(container, 'Copy')).toBeDefined()
  await click(button(container, 'Copy'))
  unmount()
  expect(vi.getTimerCount()).toBe(0)
})

it('shows a clear clipboard failure and allows retry', async () => {
  stubClipboard().mockRejectedValueOnce(new Error('denied'))
  const { container } = render(createElement(Chat, { items: [reply] }))
  await click(button(container, 'Copy'))
  expect(get(container, 'span[role="alert"]').textContent).toBe('Could not copy. Try again.')
  await click(button(container, 'Copy'))
  expect(button(container, 'Copied')).toBeDefined()
  expect(container.querySelector('[role="alert"]')).toBeNull()
})

it('shows only Copy for legacy messages and no actions for thoughts alone', () => {
  const legacy: ChatItem = {
    kind: 'agent',
    id: 'old',
    turnId: 'old',
    content: [{ type: 'text', text: 'Old' }]
  }
  const { container, rerender } = render(createElement(Chat, { items: [legacy] }))
  expect(container.querySelector('.message-actions')?.textContent).toBe('Copy')
  rerender(createElement(Chat, { items: [{ ...legacy, kind: 'thought' }] }))
  expect(container.querySelector('.message-actions')).toBeNull()
})

it('shows no footer while the turn runs and time with took on completion', () => {
  const { container, rerender } = render(createElement(Chat, { items: [reply], streaming: true }))
  expect(container.querySelector('.message-actions')).toBeNull()
  rerender(createElement(Chat, { items: [reply], streaming: false }))
  expect(container.querySelector('.message-actions time')).not.toBeNull()
  expect(container.textContent).toContain('took 1m 12s')
})

it('adds the local date when an open conversation crosses midnight', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 15, 23, 59, 45))
  const { container } = render(createElement(Chat, { items: [reply] }))
  expect(container.querySelector('time')?.textContent).toBe('14:32')
  act(() => vi.advanceTimersByTime(30_000))
  expect(container.querySelector('time')?.textContent).toBe('Nov 15, 14:32')
})

it.each([
  ['claude', 'Claude'],
  ['codex', 'Codex'],
  ['grok', 'Grok']
] as const)('heads %s replies with a decorative logo and bold name', (agent, name) => {
  const { container } = render(createElement(Chat, { items: [reply], agent }))
  const author = container.querySelector('.who')
  expect(author?.querySelector('b')?.textContent).toBe(name)
  const logo = author?.querySelector<HTMLElement>('.agent-logo')
  expect(logo?.getAttribute('aria-hidden')).toBe('true')
})

it('keeps the footer Copy on the last non-empty text piece', async () => {
  const writeText = stubClipboard()
  const { container } = render(
    createElement(Chat, {
      items: [...longTurn, { ...reply, id: 'empty', content: [{ type: 'text', text: '' }] }]
    })
  )
  expect(container.querySelectorAll('[class~="group/piece"]')).toHaveLength(2)
  const copies = [...container.querySelectorAll('button')].filter(
    (node) => node.textContent === 'Copy'
  )
  expect(copies).toHaveLength(3)
  await click(button(get(container, 'div[class*="message-actions"]'), 'Copy'))
  expect(writeText).toHaveBeenCalledExactlyOnceWith('**Reply** with `code`')
})

it('shows a clear piece clipboard failure and allows retry', async () => {
  const writeText = stubClipboard().mockRejectedValueOnce(new Error('denied'))
  const { container } = render(createElement(Chat, { items: longTurn }))
  const piece = get(container, 'div[class~="group/piece"]')
  await click(button(piece, 'Copy'))
  expect(get(piece, 'span[role="alert"]').textContent).toBe('Could not copy. Try again.')
  await click(button(piece, 'Copy'))
  expect(button(piece, 'Copied')).toBeDefined()
  expect(piece.querySelector('[role="alert"]')).toBeNull()
  expect(writeText.mock.calls).toEqual([['Starting work'], ['Starting work']])
})

it('gives the whole reply to the orchestrator once, however fast the clicks', async () => {
  let given = (): void => {}
  const giveReplyToOrchestrator = vi.fn(() => new Promise<void>((resolve) => (given = resolve)))
  mockMoly({ giveReplyToOrchestrator })
  const { container } = render(
    createElement(Chat, { items: [reply], orchestratorGoalSessionId: 's' })
  )
  const give = button(container, 'Give to the orchestrator')
  await click(give)
  await click(give)
  expect(giveReplyToOrchestrator).toHaveBeenCalledExactlyOnceWith('s', '**Reply** with `code`')
  await act(async () => given())
  const done = button(container, 'Given to the orchestrator')
  expect(done.disabled).toBe(true)
  expect(done.className).toContain('text-st-done')
})

it('shows why a reply could not be given and lets it be given again', async () => {
  const giveReplyToOrchestrator = vi
    .fn(async () => undefined)
    .mockRejectedValueOnce(new Error('Session not found'))
  mockMoly({ giveReplyToOrchestrator })
  const { container } = render(
    createElement(Chat, { items: [reply], orchestratorGoalSessionId: 's' })
  )
  await click(button(container, 'Give to the orchestrator'))
  expect(useMoly.getState().actionErrors.s).toBe('Session not found')
  await click(button(container, 'Give to the orchestrator'))
  expect(button(container, 'Given to the orchestrator')).toBeDefined()
})

it('offers no Give to the orchestrator where the session has no orchestrator to give to', () => {
  const { container } = render(createElement(Chat, { items: [reply] }))
  expect(container.querySelector('.message-actions')?.textContent).not.toContain('orchestrator')
})
