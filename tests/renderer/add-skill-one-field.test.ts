// @vitest-environment jsdom
import { createElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { AddSkillDialog } from '../../src/renderer/src/components/skills/AddSkillDialog'
import { detectSource } from '../../src/renderer/src/components/skills/source-kind'
import type { SkillsSnapshot } from '../../src/shared/types'
import { button, change, click, flush, get, mockMoly, render } from '../fixtures/dom'
import { target } from '../fixtures/skills'
import { act } from 'react'

const data: SkillsSnapshot = {
  packs: [],
  packErrors: [],
  presets: [],
  skillFlows: [],
  skills: [],
  scopes: [
    {
      scope: { kind: 'base' },
      label: 'Base',
      targets: [
        target('base:claude', 'claude', '/base/claude/skills'),
        target('base:codex', 'codex', '/base/codex/skills')
      ]
    }
  ]
}
const found = [{ name: 'gamma', description: 'New', path: 'gamma', exists: false }]
const inspectSkillSource = vi.fn()
const addSkills = vi.fn()
const pickSkillSource = vi.fn()
const droppedPath = vi.fn()

beforeEach(() => {
  vi.resetAllMocks()
  inspectSkillSource.mockResolvedValue(found)
  addSkills.mockResolvedValue({ skipped: [] })
  mockMoly({ inspectSkillSource, addSkills, pickSkillSource, droppedPath })
})

function open(): HTMLElement {
  const { container } = render(
    createElement(AddSkillDialog, { data, close: vi.fn(), added: vi.fn() })
  )
  return get(container, 'dialog')
}

it.each([
  ['https://github.com/acme/skills/tree/main/skills', 'git'],
  ['git@github.com:acme/skills.git', 'git'],
  ['ssh://git@host/acme/skills.git', 'git'],
  ['/Users/me/skills', 'folder'],
  ['/Users/me/pack.zip', 'zip'],
  ['/Users/me/pack.SKILL', 'zip'],
  ['~/skills', 'folder'],
  ['~/pack.zip', 'zip'],
  ['https://host/pack.zip', null],
  ['https://host/pack.zip?dl=1', null],
  ['https://host/pack.skill#x', null],
  ['https://host/pack.SKILL', null],
  ['', null],
  ['skills', null],
  ['ftp://host/skills', null],
  ['http://host/skills', null],
  ['git@host', null]
])('tells what %s is', (value, kind) => {
  expect(detectSource(value, 'mac')).toBe(kind)
})

it.each([
  ['C:\\Users\\me\\skills', 'folder'],
  ['C:\\Users\\me\\pack.zip', 'zip'],
  ['c:/Users/me/pack.SKILL', 'zip'],
  ['\\\\server\\share\\skills', 'folder'],
  ['~\\skills', 'folder'],
  ['~/pack.zip', 'zip'],
  ['https://github.com/acme/skills', 'git'],
  ['git@github.com:acme/skills.git', 'git'],
  ['https://host/pack.zip', null],
  ['skills\\alpha', null],
  ['C:skills', null],
  ['\\\\?\\C:\\skills', null],
  ['', null]
])('tells what %s is on Windows', (value, kind) => {
  expect(detectSource(value, 'windows')).toBe(kind)
})

it('takes no Windows path on macOS', () => {
  expect(detectSource('C:\\Users\\me\\skills', 'mac')).toBeNull()
  expect(detectSource('~\\skills', 'mac')).toBeNull()
})

it('has one input with a Choose button and no source tabs', () => {
  const dialog = open()
  expect(dialog.querySelectorAll('input[type="text"], input:not([type])')).toHaveLength(1)
  expect(get(dialog, 'input').placeholder).toBe('Paste a link, or drop a folder or zip here')
  expect(button(dialog, 'Choose…')).toBeTruthy()
  expect(button(dialog, 'Find skills').disabled).toBe(true)
})

it.each([
  ['https://github.com/acme/skills', 'Git repository'],
  ['/Users/me/skills', 'Folder on this Mac'],
  ['/Users/me/pack.zip', 'Archive'],
  ['https://host/pack.zip?dl=1', 'GitHub link, or a folder or archive on this Mac'],
  ['nonsense', 'GitHub link, or a folder or archive on this Mac']
])('names %s under the input', async (value, label) => {
  const dialog = open()
  await change(get(dialog, 'input'), value)
  expect(get(dialog, 'span').textContent).toBe(label)
  expect(button(dialog, 'Find skills').disabled).toBe(label.startsWith('GitHub'))
})

it('fills the field from Choose and keeps it when the pick is cancelled', async () => {
  pickSkillSource.mockResolvedValueOnce('/Users/me/pack.zip').mockResolvedValue(null)
  const dialog = open()
  await click(button(dialog, 'Choose…'))
  expect(pickSkillSource).toHaveBeenCalledWith('any')
  expect(get(dialog, 'input').value).toBe('/Users/me/pack.zip')
  expect(inspectSkillSource).not.toHaveBeenCalled()
  await click(button(dialog, 'Choose…'))
  expect(get(dialog, 'input').value).toBe('/Users/me/pack.zip')
})

it.each([
  ['Folder…', 'folder', 'C:\\Users\\me\\skills'],
  ['Archive…', 'zip', 'C:\\Users\\me\\pack.zip']
])('picks with %s on Windows and finds its skills', async (label, kind, location) => {
  mockMoly({ platform: 'windows', inspectSkillSource, addSkills, pickSkillSource, droppedPath })
  pickSkillSource.mockResolvedValueOnce(location)
  const dialog = open()
  await click(button(dialog, label))
  expect(pickSkillSource).toHaveBeenCalledWith(kind)
  await click(button(dialog, 'Find skills'))
  expect(inspectSkillSource).toHaveBeenCalledWith({ kind, location })
  await click(button(dialog, 'Add 1 skill'))
  expect(addSkills).toHaveBeenCalledWith(
    { kind, location },
    ['gamma'],
    ['base:claude', 'base:codex']
  )
})

it('fills the field from a dropped folder or archive', async () => {
  droppedPath.mockReturnValue('/Users/me/pack.zip')
  const dialog = open()
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.assign(drop, {
    dataTransfer: { types: ['Files'], files: [new File([], 'skills')] }
  })
  await act(async () => get(dialog, 'h2').dispatchEvent(drop))
  expect(get(dialog, 'input').value).toBe('/Users/me/pack.zip')
  expect(drop.defaultPrevented).toBe(true)
})

it('finds with the detected kind and turns on for every agent in the place', async () => {
  const dialog = open()
  await change(get(dialog, 'input'), '/Users/me/pack.zip')
  await click(button(dialog, 'Find skills'))
  expect(inspectSkillSource).toHaveBeenCalledWith({ kind: 'zip', location: '/Users/me/pack.zip' })
  expect(dialog.textContent).toContain('Turn on in')
  await click(button(dialog, 'Add 1 skill'))
  expect(addSkills).toHaveBeenCalledWith(
    { kind: 'zip', location: '/Users/me/pack.zip' },
    ['gamma'],
    ['base:claude', 'base:codex']
  )
})

it('shows a source error and lets the field be edited again', async () => {
  inspectSkillSource.mockRejectedValue(new Error('Could not add skills from /x: invalid source'))
  const dialog = open()
  await change(get(dialog, 'input'), '/x')
  await click(button(dialog, 'Find skills'))
  await flush()
  expect(dialog.textContent).toContain('/x: invalid source')
  await change(get(dialog, 'input'), '/y')
  expect(dialog.textContent).not.toContain('invalid source')
})
