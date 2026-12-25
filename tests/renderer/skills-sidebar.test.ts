// @vitest-environment jsdom
import { act, createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from '../../src/renderer/src/App'
import { defaultState } from '../../src/main/store'
import { openSkillsPage, toggleSidebar, useMoly } from '../../src/renderer/src/store'
import { en } from '../../src/renderer/src/strings/en'
import { t } from '../../src/renderer/src/strings/t'
import {
  packCalls,
  packCheck,
  placeRows,
  placeSkills,
  usedCount,
  type PlaceWorld
} from '../../src/renderer/src/components/skills/places'
import { historyDays, tidySuggestions } from '../../src/renderer/src/components/skills/tidy'
import { estimateTokens } from '../../src/shared/skill-tokens'
import type {
  AppState,
  LibrarySkill,
  PackSkill,
  SkillPack,
  SkillUsage,
  SkillsScope,
  SkillsSnapshot
} from '../../src/shared/types'
import {
  button,
  click,
  flush,
  get,
  mockMoly,
  openInSkillsSidebar,
  render,
  stubResizeObserver,
  stubScrollIntoView
} from '../fixtures/dom'
import { target } from '../fixtures/skills'

const skill = (name: string, estimatedTokens = 10): PackSkill => ({
  name,
  description: `${name} skill`,
  path: `/skills/${name}`,
  size: 100,
  estimatedTokens
})
const pack = (
  id: string,
  kind: SkillPack['kind'],
  name: string,
  names: string[],
  extra: Partial<SkillPack> = {}
): SkillPack => ({
  id,
  kind,
  name,
  source: name,
  skills: names.map((value) => skill(value)),
  size: 1000,
  oldVersionsSize: 0,
  ...extra
})

const packs: SkillPack[] = [
  pack('plugin:toolbox@market', 'plugin', 'toolbox', ['brainstorming', 'debugging'], {
    source: 'toolbox@market',
    oldVersionsSize: 5000
  }),
  pack('suite:/base/claude/skills/devkit', 'suite', 'devkit', ['review', 'ship']),
  pack('family:acmecli', 'family', 'acmecli', ['acmecli-a', 'acmecli-b', 'acmecli-c']),
  pack('single', 'single', 'Single skills', ['alpha', 'review'])
]

const base: SkillsScope = {
  scope: { kind: 'base' },
  label: 'All spaces',
  targets: [
    {
      ...target('base:claude', 'claude', '/base/claude/skills', { alpha: 'current' }, [
        { name: 'review', description: '', path: '/base/claude/skills/review' }
      ]),
      suites: [{ name: 'devkit', path: '/base/claude/skills/devkit', count: 2 }]
    },
    target(
      'base:codex',
      'codex',
      '/base/agents/skills',
      {},
      ['acmecli-a', 'acmecli-b', 'acmecli-c'].map((name) => ({
        name,
        description: '',
        path: `/base/agents/skills/${name}`
      }))
    )
  ]
}
const shared: SkillsScope = {
  scope: { kind: 'space', spaceId: 'shared' },
  label: 'Shared',
  targets: [
    target('space:shared:grok', 'grok', '/home/shared/.agents/skills', { alpha: 'current' })
  ]
}
const own: SkillsScope = {
  scope: { kind: 'space', spaceId: 'own' },
  label: 'Own',
  targets: [
    target('space:own:claude', 'claude', '/own/claude/skills', { alpha: 'current' }),
    target('space:own:codex', 'codex', '/own/codex/skills')
  ]
}
const repo: SkillsScope = {
  scope: { kind: 'project', projectId: 'repo' },
  label: 'repo',
  targets: [
    target('project:repo:claude', 'claude', '/repo/.claude/skills', {}, [
      { name: 'deploy', description: 'Ship the site', path: '/repo/.claude/skills/deploy' }
    ])
  ]
}
const site: SkillsScope = {
  scope: { kind: 'project', projectId: 'site' },
  label: 'site',
  targets: []
}

const world: PlaceWorld = {
  scopes: [base, shared, own, repo, site],
  packs,
  skills: [],
  spaces: [
    { id: 'shared', configMode: 'shared', plugins: { enabled: [], disabled: [] } },
    { id: 'own', configMode: 'own', plugins: { enabled: [], disabled: [] } }
  ],
  projects: [
    { id: 'repo', spaceId: 'own' },
    { id: 'site', spaceId: 'shared' }
  ],
  plugins: [{ id: 'toolbox@market', enabledInBase: true }],
  setPlugins: { own: [{ id: 'toolbox@market', enabledInBase: false }] }
}

const days = (firstUsed: number): SkillUsage['days'] =>
  Array.from({ length: 30 }, (_, index) => ({
    day: `2026-10-${String(index + 1).padStart(2, '0')}`,
    calls: index === firstUsed ? 4 : 0
  }))
const usage: SkillUsage = {
  skills: [
    { name: 'brainstorming', pack: 'toolbox', calls: 3, lastCall: '2026-10-30T10:00:00Z' },
    { name: 'brainstorming', calls: 1, lastCall: '2026-10-30T10:00:00Z' },
    { name: 'alpha', calls: 2, lastCall: '2026-10-30T10:00:00Z' },
    { name: 'acmecli-a', calls: 1, lastCall: '2026-10-30T10:00:00Z' }
  ],
  days: days(10),
  projects: []
}

const onNames = (scope: SkillsScope): Record<string, string[]> =>
  Object.fromEntries(
    [...placeSkills(world, scope).packs].map(([id, names]) => [id, [...names].sort()])
  )

it('counts what a new session starts with in each place, from its folders and plugins', () => {
  expect(onNames(base)).toEqual({
    'plugin:toolbox@market': ['brainstorming', 'debugging'],
    'suite:/base/claude/skills/devkit': ['review', 'ship'],
    'family:acmecli': ['acmecli-a', 'acmecli-b', 'acmecli-c'],
    single: ['alpha', 'review']
  })
  expect(onNames(shared)).toEqual(onNames(base))
  expect(onNames(own)).toEqual({ single: ['alpha'] })
  const project = placeSkills(world, repo)
  expect(Object.fromEntries([...project.packs].map(([id, names]) => [id, [...names]]))).toEqual({
    single: ['alpha']
  })
  expect(project.extra).toEqual(new Map([['deploy', estimateTokens('deploy', 'Ship the site')]]))
  expect(onNames(site)).toEqual(onNames(base))
})

it('counts a plugin in a space with its own set from that set, with the space choice on top', () => {
  const owning = (
    setPlugins: PlaceWorld['setPlugins'],
    plugins: PlaceWorld['spaces'][number]['plugins']
  ): PlaceWorld => ({
    ...world,
    spaces: [world.spaces[0], { id: 'own', configMode: 'own', plugins }],
    setPlugins
  })
  const none = { enabled: [], disabled: [] }
  const plugin = packs[0]
  const loaded = owning({ own: [{ id: 'toolbox@market', enabledInBase: true }] }, none)
  expect(packCheck(plugin, placeSkills(world, own))).toBe('off')
  expect(packCheck(plugin, placeSkills(world, repo))).toBe('off')
  expect(packCheck(plugin, placeSkills(loaded, own))).toBe('on')
  expect(packCheck(plugin, placeSkills(loaded, repo))).toBe('on')
  expect(placeRows(loaded).find((row) => row.scope === own)?.count).toBe(3)
  expect(placeRows(world).find((row) => row.scope === own)?.count).toBe(1)
  const ticked = owning({ own: [] }, { enabled: ['toolbox@market'], disabled: [] })
  expect(packCheck(plugin, placeSkills(ticked, own))).toBe('on')
  const unticked = owning(loaded.setPlugins, { enabled: [], disabled: ['toolbox@market'] })
  expect(packCheck(plugin, placeSkills(unticked, own))).toBe('off')
})

it('lists All spaces, each space with its projects under it, with counts and relative cost', () => {
  const rows = placeRows(world)
  expect(rows.map((row) => [row.scope.label, row.nested, row.follows, row.own, row.count])).toEqual(
    [
      ['All spaces', false, false, false, 9],
      ['Shared', false, true, false, 9],
      ['site', true, false, false, 9],
      ['Own', false, false, false, 1],
      ['repo', true, false, true, 2]
    ]
  )
  expect(rows[0].tokens).toBe(90)
  expect(rows[3].tokens).toBe(10)
  expect(rows[4].tokens).toBe(10 + estimateTokens('deploy', 'Ship the site'))
})

it('ticks a pack fully, partly or not at all and counts its skills used in 30 days', () => {
  const inOwn = placeSkills(world, own)
  const [plugin, suite, , single] = packs
  expect(packCheck(single, inOwn)).toBe('mixed')
  expect(packCheck(suite, inOwn)).toBe('off')
  expect(packCheck(single, placeSkills(world, base))).toBe('on')
  expect(usedCount(plugin, usage)).toBe(1)
  expect(packCalls(plugin, usage)).toBe(3)
  expect(usedCount(single, usage)).toBe(1)
  expect(usedCount(suite, usage)).toBe(0)
  expect(usedCount(single, null)).toBe(0)
})

it('suggests turning off unused packs and one copy per name, but nothing for a pack on for Codex', () => {
  const suggestions = tidySuggestions(world, placeSkills(world, base), usage, new Date())
  expect(
    suggestions.map((item) =>
      item.kind === 'clash' ? `clash:${item.name}` : `${item.kind}:${item.pack.name}`
    )
  ).toEqual(['off:devkit', 'clash:review'])
})

it('suggests nothing with less than 7 days of history', () => {
  expect(historyDays(usage)).toBe(20)
  const fresh = { ...usage, days: days(24) }
  expect(historyDays(fresh)).toBe(6)
  expect(tidySuggestions(world, placeSkills(world, base), fresh, new Date())).toEqual([])
  expect(tidySuggestions(world, placeSkills(world, base), null, new Date())).toEqual([])
  expect(historyDays({ ...usage, days: days(-1) })).toBe(0)
})

const snapshot: SkillsSnapshot = {
  scopes: world.scopes,
  packs,
  packErrors: [],
  skills: [],
  presets: [{ id: 'review', name: 'Review', skills: [] }],
  skillFlows: [{ id: 'ship', name: 'Ship', skills: [], kind: 'code' }]
}

function appState(): AppState {
  const state = defaultState()
  const [first] = state.spaces
  state.spaces = [
    { ...first, id: 'shared', name: 'Shared' },
    {
      ...first,
      id: 'own',
      name: 'Own',
      configMode: 'own',
      ownConfigDir: '/own',
      plugins: { enabled: [], disabled: ['toolbox@market'] }
    }
  ]
  state.projects = [
    {
      id: 'repo',
      spaceId: 'own',
      name: 'repo',
      slug: 'repo',
      repoPath: '/repo',
      secrets: [],
      overrides: {}
    },
    {
      id: 'site',
      spaceId: 'shared',
      name: 'site',
      slug: 'site',
      repoPath: '/site',
      secrets: [],
      overrides: {}
    }
  ]
  return state
}

const api = (history: SkillUsage): object => ({
  getMemory: async () => null,
  readSkills: async () => structuredClone(snapshot),
  listPlugins: async (spaceId?: string) =>
    spaceId === undefined ? world.plugins : (world.setPlugins[spaceId] ?? []),
  readSkillUsageCache: async () => history,
  refreshSkillUsage: async () => history,
  listConfigScopes: async () => [],
  readConfig: async () => [],
  readTidyKept: async () => ({})
})

beforeEach(() => {
  stubResizeObserver()
  stubScrollIntoView()
  useMoly.setState(
    { ...useMoly.getInitialState(), state: appState(), settingsView: 'config' },
    true
  )
  mockMoly(api(usage))
})
afterEach(() => act(() => useMoly.setState(useMoly.getInitialState(), true)))

async function openApp(): Promise<HTMLElement> {
  const { container } = render(createElement(App))
  await flush()
  return get(container, `nav[aria-label="${t('skills.sidebar')}"]`)
}

const outline = (nav: HTMLElement): string[] =>
  [...nav.querySelectorAll('button, h2, b, [role="checkbox"]')].map(
    (element) => element.getAttribute('aria-label') ?? element.textContent?.trim() ?? ''
  )

it('turns the app sidebar into the Skills control panel while Skills is open', async () => {
  const nav = await openApp()
  expect(document.querySelector(`nav[aria-label="${t('sidebar.label')}"]`)).toBeNull()
  expect(outline(nav)).toEqual([
    'Back',
    'Skills',
    'Overview',
    'Tidy up',
    'Library',
    'Updates',
    'Where',
    'All spaces',
    'Shared',
    'site',
    'Own',
    'repo',
    'Presets',
    'New preset',
    'Review',
    'Review presets',
    'Code review',
    'Plan review',
    'Activity',
    'Backup',
    'Agent access',
    'Agent config',
    'Add skill',
    t('sidebar.work'),
    'Skills',
    'Settings',
    'Limits · all accounts have room'
  ])
  expect(button(nav, 'Overview').getAttribute('aria-current')).toBe('page')
  expect(button(nav, 'Tidy up').textContent).toBe('Tidy up2')
  await click(button(nav, 'Own'))
  expect(outline(nav).slice(11, 21)).toEqual([
    'repo',
    'Packs in Own',
    ...['toolbox', 'Single skills', 'acmecli', 'devkit'].flatMap((name) => [name, name])
  ])
  await click(button(nav, 'Back'))
  expect(useMoly.getState().settingsView).toBeNull()
})

it('shows each place with its skill count, its cost bar and whether it follows or adds', async () => {
  const nav = await openApp()
  const place = (label: string): HTMLButtonElement => button(nav, label)
  expect(place('All spaces').textContent).toBe('All spaces9')
  expect(place('Shared').textContent).toBe(`Shared${t('skills.followsAll')}9`)
  expect(place('repo').textContent).toBe(`repo${t('skills.ownSkills')}2`)
  expect(place('Own').textContent).toBe('Own1')
  expect(place('site').classList.contains('is-nested')).toBe(true)
  expect(place('Own').classList.contains('is-nested')).toBe(false)
  const bar = (label: string): string =>
    get(get(place(label), 'span[class="skills-budget"]'), 'span').style.width
  expect(bar('All spaces')).toBe('100%')
  expect(Number.parseFloat(bar('Own'))).toBeCloseTo((100 * 10) / 90)
  expect(place('Own').title).toBe('A new session here starts with 1 skill, about 10 tokens')
})

it('lists the selected place’s packs as checked, partly checked or unchecked with 30-day use', async () => {
  const nav = await openApp()
  await click(button(nav, 'Own'))
  const check = (pack: string): string | null =>
    get(nav, `button[role="checkbox"][aria-label="${pack}"]`).getAttribute('aria-checked')
  expect(check('Single skills')).toBe('mixed')
  expect(check('toolbox')).toBe('false')
  expect(check('devkit')).toBe('false')
  const single = get(nav, 'button[role="checkbox"][aria-label="Single skills"]').parentElement
  expect(single?.textContent).toContain('1/2')
  await click(button(nav, 'All spaces'))
  expect(check('toolbox')).toBe('true')
  expect(
    get(nav, 'button[role="checkbox"][aria-label="devkit"]').parentElement?.textContent
  ).toContain('0/2')
})

const librarySkill = (name: string): LibrarySkill => ({
  name,
  description: `${name} skill`,
  tags: [],
  source: { kind: 'folder', path: `/library/${name}` },
  addedAt: '2026-11-14T00:00:00.000Z'
})

it('shows Library with its skill count and Updates without a count when nothing waits', async () => {
  mockMoly({
    ...api(usage),
    readSkills: async () => ({ ...snapshot, skills: ['alpha', 'beta'].map(librarySkill) })
  })
  const nav = await openApp()
  expect(button(nav, 'Library').textContent).toBe('Library2')
  expect(button(nav, 'Updates').textContent).toBe('Updates')
})

it('lists presets with their skill count, then review presets as one page with a count per kind', async () => {
  mockMoly({
    ...api(usage),
    readSkills: async () => ({
      ...snapshot,
      skills: ['alpha', 'beta'].map(librarySkill),
      presets: [{ id: 'review', name: 'Review', skills: ['alpha', 'beta', 'gone'] }]
    })
  })
  const nav = await openApp()
  await click(button(nav, 'Own'))
  const scrolling = get(nav, 'div[class~="overflow-auto"]')
  const middle = outline(scrolling)
  expect(middle.slice(middle.indexOf('Presets'))).toEqual([
    'Presets',
    'New preset',
    'Review',
    'Review presets',
    'Code review',
    'Plan review'
  ])
  expect(middle.indexOf('Presets')).toBeGreaterThan(middle.indexOf('devkit'))
  expect(button(nav, 'Review').textContent).toBe('Review2')
  expect(button(nav, 'Code review').textContent).toBe('Code review1')
  expect(button(nav, 'Plan review').textContent).toBe('Plan review0')
  await click(button(nav, 'New preset'))
  expect(document.querySelector('dialog[open]')?.textContent).toContain(t('presets.new'))
  await click(button(get(document, 'dialog[open]'), 'Cancel'))
  const scrolled = stubScrollIntoView()
  await click(button(nav, 'Plan review'))
  expect(useMoly.getState().skillsPage).toBe('flows')
  expect(scrolled.mock.contexts).toEqual([document.getElementById('plan-review-presets')])
})

it('keeps Activity, Backup, Agent access and Agent config outside the scrolling part, above Add skill', async () => {
  const nav = await openApp()
  const tools = get(nav, 'div[class="skills-sidebar-tools"]')
  expect(outline(tools)).toEqual(['Activity', 'Backup', 'Agent access', 'Agent config'])
  expect(tools.nextElementSibling?.className).toBe('skills-sidebar-foot')
  expect(tools.previousElementSibling?.classList.contains('overflow-auto')).toBe(true)
})

it('ends with the shared row under Add skill, with the Skills button highlighted', async () => {
  const nav = await openApp()
  const foot = get(nav, 'div[class="sidebar-foot"]')
  expect(foot.previousElementSibling?.className).toBe('skills-sidebar-foot')
  expect(outline(foot)).toEqual([
    t('sidebar.work'),
    t('config.title'),
    t('settings.title'),
    'Limits · all accounts have room'
  ])
  expect(button(foot, t('config.title')).classList.contains('is-selected')).toBe(true)
  expect(button(foot, t('settings.title')).classList.contains('is-selected')).toBe(false)
})

it('highlights whichever page is open', async () => {
  const loading = (): Promise<never> => new Promise(() => {})
  mockMoly({ ...api(usage), readSkillActivity: loading, readSkillBackup: loading })
  const nav = await openApp()
  for (const [row, page] of [
    ['Library', 'library'],
    ['Updates', 'updates'],
    ['Review', 'preset:review'],
    ['Review presets', 'flows'],
    ['Activity', 'activity'],
    ['Backup', 'backup'],
    ['Agent access', 'agents'],
    ['Agent config', 'config'],
    ['Overview', 'overview']
  ] as const) {
    act(() => openSkillsPage(page))
    expect(openInSkillsSidebar(document)).toEqual([row])
    expect(button(nav, row).classList.contains('is-selected')).toBe(true)
  }
})

it('says All spaces for the base scope', async () => {
  expect(JSON.stringify({ skills: en.skills, config: en.config })).not.toMatch(/\bBase\b/)
  const nav = await openApp()
  await click(button(nav, 'Shared'))
  const screen = get(document, 'section[aria-label="Skills"]')
  expect(screen.textContent).toContain('Shared follows All spaces.')
  expect(screen.textContent).not.toMatch(/\bBase\b/)
  await click(button(screen, 'Open All spaces'))
  expect(button(nav, 'All spaces').getAttribute('aria-current')).toBe('page')
})

it('opens Tidy up with packs sorted into Keep, Trim and Turn off', async () => {
  const nav = await openApp()
  await click(button(nav, 'Tidy up'))
  const screen = get(document, 'section[aria-label="Skills"]')
  const lane = (name: string): string[] =>
    [...screen.querySelectorAll(`section[aria-label="${name}"] article`)].map(
      (card) => card.getAttribute('aria-label') ?? ''
    )
  expect([lane('Keep'), lane('Trim'), lane('Turn off')]).toEqual([
    ['acmecli', 'toolbox', 'Single skills'],
    [],
    ['devkit']
  ])
  expect(screen.querySelector('section[aria-label="Same name twice"]')?.textContent).toContain(
    'review'
  )
})

it('hides the Tidy up count and says it is still learning with less than a week of history', async () => {
  mockMoly(api({ ...usage, days: days(24) }))
  const nav = await openApp()
  expect(button(nav, 'Tidy up').textContent).toBe('Tidy up')
  await click(button(nav, 'Tidy up'))
  expect(get(document, 'section[aria-label="Skills"]').textContent).toContain(
    t('skills.tidyLearning')
  )
})

it('keeps the sidebar setting unchanged when it is toggled while Skills is open', () => {
  const updateSettings = vi.fn()
  mockMoly({ updateSettings })
  toggleSidebar()
  expect(updateSettings).not.toHaveBeenCalled()
})

it('keeps other places’ plugins when one set cannot be read and shows its error there only', async () => {
  const reason = t('skills.pluginsFailed')
  mockMoly({
    ...api(usage),
    listPlugins: async (spaceId?: string) => {
      if (spaceId === 'own')
        throw new Error('Could not read plugin configuration: /own/claude/settings.json')
      return world.plugins
    }
  })
  const nav = await openApp()
  expect(button(nav, 'All spaces').textContent).toBe('All spaces9')
  expect(button(nav, 'Shared').textContent).toBe(`Shared${t('skills.followsAll')}9`)
  expect(document.body.textContent).not.toContain(reason)
  await click(button(nav, 'repo'))
  expect(document.body.textContent).toContain(reason)
  await click(button(nav, 'All spaces'))
  expect(document.body.textContent).not.toContain(reason)
  expect(
    get(nav, 'button[role="checkbox"][aria-label="toolbox"]').getAttribute('aria-checked')
  ).toBe('true')
})
