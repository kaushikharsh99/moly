import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { boardContent, menuCounts } from '../../src/renderer/src/board-menu'
import { boardModel } from '../../src/renderer/src/board-model'
import {
  agentChoices,
  chosenAgents,
  firstLeftOut,
  startBlock,
  type AgentChoice
} from '../../src/renderer/src/compare-choice'
import { memberFacts, resultGlyph, wordOf } from '../../src/renderer/src/comparison-view'
import { CompareColumn } from '../../src/renderer/src/components/CompareColumn'
import { plural, t } from '../../src/renderer/src/strings/t'
import { defaultState } from '../../src/main/store'
import type { ComparedAgent, Comparison } from '../../src/shared/comparison'
import {
  AGENT_KINDS,
  type AgentKind,
  type AppState,
  type PermissionRequest
} from '../../src/shared/types'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf, taskOf } from '../fixtures/session'

const NOW = Date.parse('2026-11-08T12:00:00.000Z')
const quiet = {
  requests: [] as PermissionRequest[],
  quickReplies: {},
  lastLine: {},
  background: {},
  orchestrators: {}
}
let state: AppState
let comparison: Comparison

it('marks a finished result by its checks, never with a tick beside a failed one', () => {
  expect(resultGlyph('finished', { kind: 'failed', count: 1 })).toBe('error')
  expect(resultGlyph('finished', { kind: 'left', count: 1 })).toBe('waiting')
  expect(resultGlyph('finished', { kind: 'passed', count: 1 })).toBe('done')
  expect(resultGlyph('finished', null)).toBe('done')
  expect(resultGlyph('running', { kind: 'failed', count: 1 })).toBe('running')
})

function addAccount(id: string, vendor: AgentKind): void {
  state.aiAccounts.push({ id, vendor, label: id, configDir: `/${id}`, email: null, createdAt: '' })
}

beforeEach(() => {
  state = defaultState()
  state.projects.push({
    id: 'project',
    spaceId: state.spaces[0].id,
    repoPath: '/repo',
    name: 'repo',
    slug: 'repo',
    secrets: [],
    overrides: {}
  })
  const ended = { outcome: 'finished' as const, message: 'Done', account: 'Old', workMs: 7 }
  comparison = comparisonFor([memberFor('claude', { ended }), memberFor('codex', { ended })])
  state.comparisons = [comparison]
  state.tasks = [taskOf('claude'), taskOf('codex'), taskOf('own')]
  state.sessions = [
    sessionOf('claude', { hasRunTurn: true, unread: true }),
    sessionOf('codex', { agent: 'codex', hasRunTurn: true, status: 'running' }),
    sessionOf('own', { unread: true })
  ]
})

describe('a comparison on the Board', () => {
  const content = (spaceId: string | null = null): ReturnType<typeof boardContent> =>
    boardContent(boardModel(state, quiet), spaceId)

  it('is one group while an agent works, and its tasks have no rows of their own', () => {
    const { comparing, running, needsYou, idle } = content()
    expect(comparing.map(({ members }) => members.map(({ word }) => word))).toEqual([
      ['finished', 'running']
    ])
    expect(running).toEqual([])
    expect(needsYou.map(({ sessionId }) => sessionId)).toEqual(['own'])
    expect(idle.map(({ lane }) => lane.taskId)).not.toContain('claude')
  })

  it('waits on the author once every agent is at rest', () => {
    const before = menuCounts(boardModel(state, quiet), null).waiting
    state.sessions[1].status = 'error'
    const { comparing, compared } = content()
    expect(comparing).toEqual([])
    expect(compared).toMatchObject([{ id: 'comparison', phase: 'ready', usable: 2 }])
    expect(menuCounts(boardModel(state, quiet), null).waiting).toBe(before + 1)
    expect(content('another space').compared).toEqual([])
  })

  it('leaves the Board once decided', () => {
    comparison.decision = { kind: 'pick', agent: 'claude', step: 'done' }
    const { comparing, compared } = content()
    expect([comparing, compared]).toEqual([[], []])
  })
})

describe('what a member shows', () => {
  it('waits for the author while one of its sessions asks', () => {
    const request: PermissionRequest = {
      type: 'permission-request',
      askedAt: '',
      toolKind: null,
      acpSessionId: 'acp',
      sessionId: 'codex',
      requestId: 'r',
      title: 'Run',
      options: []
    }
    const word = (requests: PermissionRequest[]): string =>
      wordOf(state, comparison, comparison.members[1], { requests, quickReplies: {} })
    expect([word([]), word([request])]).toEqual(['running', 'waiting'])
  })

  it('adds the running turn to its time, and reads the record once the task is gone', () => {
    addAccount('work', 'codex')
    Object.assign(state.sessions[1], {
      accountId: 'work',
      cost: { workMs: 1000, reported: 0, todayUsd: 0, day: '2026-11-08' }
    })
    const startedAt = new Date(NOW - 500).toISOString()
    expect(memberFacts(state, comparison.members[1], startedAt, NOW)).toEqual({
      account: 'work',
      workMs: 1500
    })
    expect(memberFacts(state, { ...comparison.members[1], taskId: null }, undefined, NOW)).toEqual({
      account: 'Old',
      workMs: 7
    })
  })

  it('has its files once its agent is at rest, also when Moly was closed before the turn ended', () => {
    const total = { files: 1, added: 1, removed: 0 }
    for (const member of comparison.members)
      member.changes = { commit: 'tip', files: [], total, uncommitted: 0 }
    delete comparison.members[0].ended
    const withFiles = (): AgentKind[] =>
      comparison.members
        .filter((member) =>
          renderToStaticMarkup(
            createElement(CompareColumn, {
              state,
              comparison,
              member,
              suggested: false,
              busy: false,
              onUse: () => undefined,
              onUndo: () => undefined,
              onRunTests: () => undefined
            })
          ).includes(plural('compare.result.files', 1))
        )
        .map(({ agent }) => agent)
    expect(withFiles()).toEqual(['claude'])
    comparison.decision = { kind: 'keep', agent: 'codex', step: 'done' }
    expect(withFiles()).toEqual(['claude', 'codex'])
  })
})

describe('the agents offered in the dialog', () => {
  it('say why one cannot start, and start the picked or else the best account', () => {
    for (const [id, vendor] of [
      ['claude-1', 'claude'],
      ['claude-2', 'claude'],
      ['codex-1', 'codex']
    ] as const)
      addAccount(id, vendor)
    const { identity } = state.spaces[0]
    identity.claudeAccountIds = ['claude-1', 'claude-2']
    identity.codexAccountIds = ['codex-1']
    const choices = agentChoices(state, 'project', [], NOW)
    expect(choices.map(({ agent, best }) => [agent, best])).toEqual([
      ['claude', 'claude-1'],
      ['codex', 'codex-1'],
      ['grok', undefined]
    ])
    expect(choices[2].reason).toBe(t('newTask.noAccount', { agent: t('vendor.grok') }))

    const chosen = (
      left: AgentKind[],
      picked: Partial<Record<AgentKind, string>>,
      frozen: string[] = []
    ): string[] =>
      chosenAgents(choices, new Set(left), picked, (id) => frozen.includes(id)).map(
        ({ accountId }) => accountId
      )
    expect(chosen([], {})).toEqual(['claude-1', 'codex-1'])
    expect(chosen(['codex'], { claude: 'claude-2' })).toEqual(['claude-2'])
    expect(chosen([], { claude: 'claude-2' }, ['claude-2'])).toEqual(['claude-1', 'codex-1'])
    expect(chosen([], { claude: 'gone' })).toEqual(['claude-1', 'codex-1'])
  })
})

describe('the settings a comparison starts from', () => {
  it('leave out agents without an account first, then those past the account limit', () => {
    const choices = (without: AgentKind): AgentChoice[] =>
      AGENT_KINDS.map((agent) => ({
        agent,
        accounts: [],
        best: agent === without ? undefined : agent,
        reason: null
      }))
    const out = (without: AgentKind, agents: AgentKind[], maxAccounts: 2 | 3): AgentKind[] => [
      ...firstLeftOut(choices(without), { agents, maxAccounts })
    ]
    expect(out('codex', ['claude', 'codex', 'grok'], 2)).toEqual(['codex'])
    expect(out('codex', ['claude', 'codex'], 3)).toEqual(['codex', 'grok'])
    expect(out('claude', ['claude', 'codex', 'grok'], 3)).toEqual(['claude'])
  })

  it('say why it cannot start', () => {
    const agents = (count: number): ComparedAgent[] =>
      AGENT_KINDS.slice(0, count).map((agent) => ({ agent, accountId: agent }))
    const free = { needsPreset: false, maxAccounts: 2 as const }
    const strict = { needsPreset: true, maxAccounts: 3 as const }
    expect(startBlock(agents(1), null, free, true)).toBe(t('compare.start.pickMore'))
    expect(startBlock(agents(3), null, free, true)).toBe(t('compare.overLimit', { limit: 2 }))
    expect(startBlock(agents(2), null, free, true)).toBeNull()
    expect(startBlock(agents(3), null, strict, true)).toBe(t('compare.needsPreset'))
    expect(startBlock(agents(3), null, strict, false)).toBe(t('compare.noPresets'))
    expect(startBlock(agents(3), 'review', strict, true)).toBeNull()
  })
})
