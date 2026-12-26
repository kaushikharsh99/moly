import { join } from 'node:path'
import { beforeEach, expect, it } from 'vitest'
import { readLibraryIndex, writeLibraryIndex } from '../../../src/main/skills/library-index'
import { savePreset } from '../../../src/main/skills/presets'
import type { SkillFlow, SkillPreset } from '../../../src/shared/types'
import {
  deleteSkillFlow,
  readSkillFlows,
  saveSkillFlow
} from '../../../src/main/skills/skill-flows'
import { removeLibrarySkills } from '../../../src/main/skills/batch'
import {
  checksAfterFlowChange,
  clearFlowDefault,
  copySkillFlow,
  findFlow,
  flowsOfKind,
  newSessionFlowId
} from '../../../src/shared/skill-flows'
import { defaultState } from '../../../src/main/store'
import { seedLibrary, tempRoot } from '../../fixtures/skills'

let library: string
beforeEach(async () => {
  library = join(tempRoot('moly-skill-flows'), 'library')
  await seedLibrary(library, ['alpha', 'beta', 'gamma'], { hash: '', addedAt: '' })
})

it('saves a flow with its steps in order, renames it, reorders and removes steps', async () => {
  await saveSkillFlow(library, { id: 'f', name: ' Build ', skills: ['beta', 'alpha', 'beta'] })
  expect(await readSkillFlows(library)).toEqual([
    { id: 'f', name: 'Build', skills: ['beta', 'alpha'], kind: 'code' }
  ])
  await saveSkillFlow(library, { id: 'f', name: 'Ship', skills: ['alpha', 'beta', 'gamma'] })
  await saveSkillFlow(library, { id: 'f', name: 'Ship', skills: ['gamma', 'alpha'] })
  expect(await readSkillFlows(library)).toEqual([
    { id: 'f', name: 'Ship', skills: ['gamma', 'alpha'], kind: 'code' }
  ])
})

it('reads a flow stored without a kind as code, and keeps the kind a flow was saved with', async () => {
  const index = await readLibraryIndex(library)
  index.skillFlows = [{ id: 'old', name: 'Old', skills: ['alpha'] }]
  await writeLibraryIndex(library, index)
  await saveSkillFlow(library, { id: 'p', name: 'Plan', skills: ['beta'], kind: 'plan' })
  expect(await readSkillFlows(library)).toEqual([
    { id: 'old', name: 'Old', skills: ['alpha'], kind: 'code' },
    { id: 'p', name: 'Plan', skills: ['beta'], kind: 'plan' }
  ])
  expect((await readLibraryIndex(library)).skillFlows?.[0]).not.toHaveProperty('kind')
})

it('does not give skill sets (presets) a kind', async () => {
  await savePreset(library, { id: 'a', name: 'A', skills: ['alpha'], kind: 'plan' } as SkillPreset)
  expect((await readLibraryIndex(library)).presets).toEqual([
    { id: 'a', name: 'A', skills: ['alpha'] }
  ])
})

it('keeps flow names unique ignoring case and rejects invalid names and skills', async () => {
  await saveSkillFlow(library, { id: 'a', name: 'Build', skills: [] })
  await expect(saveSkillFlow(library, { id: 'b', name: ' build ', skills: [] })).rejects.toThrow(
    'A review preset with this name already exists.'
  )
  await saveSkillFlow(library, { id: 'a', name: 'BUILD', skills: ['alpha'] })
  await expect(saveSkillFlow(library, { id: 'b', name: ' ', skills: [] })).rejects.toThrow(
    'Enter a review preset name'
  )
  await expect(
    saveSkillFlow(library, { id: 'b', name: 'B', skills: ['../escape'] })
  ).rejects.toThrow()
  expect(await readSkillFlows(library)).toHaveLength(1)
})

it('deletes a flow and prunes removed library skills from flows', async () => {
  await saveSkillFlow(library, { id: 'a', name: 'A', skills: ['alpha', 'beta'] })
  await saveSkillFlow(library, { id: 'b', name: 'B', skills: ['gamma'] })
  await deleteSkillFlow(library, 'b')
  expect((await readLibraryIndex(library)).skillFlows?.map((f) => f.id)).toEqual(['a'])
  await removeLibrarySkills(library, ['alpha'], [], () => [])
  expect((await readSkillFlows(library))[0].skills).toEqual(['beta'])
})

it('deleting a flow clears the choices for new sessions and comparisons only when it was that flow', () => {
  const state = defaultState()
  state.settings.newSessionSkillFlowId = 'g'
  state.settings.compare.skillFlowId = 'g'
  clearFlowDefault(state, 'f')
  expect(state.settings.newSessionSkillFlowId).toBe('g')
  expect(state.settings.compare.skillFlowId).toBe('g')
  clearFlowDefault(state, 'g')
  expect(state.settings.compare.skillFlowId).toBeNull()
  expect(state.settings.newSessionSkillFlowId).toBeNull()
})

it('a new session gets the flow for new sessions unless another choice or none is made', () => {
  const settings = { newSessionSkillFlowId: 'f' }
  expect(newSessionFlowId(settings, undefined)).toBe('f')
  expect(newSessionFlowId(settings, 'g')).toBe('g')
  expect(newSessionFlowId(settings, null)).toBeNull()
  expect(newSessionFlowId({ newSessionSkillFlowId: null }, undefined)).toBeNull()
})

it('a session copy keeps its steps when the flow is edited or deleted later', async () => {
  await saveSkillFlow(library, { id: 'f', name: 'Build', skills: ['alpha', 'beta'] })
  const copy = copySkillFlow(await readSkillFlows(library), 'f')
  await saveSkillFlow(library, { id: 'f', name: 'Renamed', skills: ['gamma'] })
  await deleteSkillFlow(library, 'f')
  expect(copy).toEqual({ name: 'Build', skills: ['alpha', 'beta'] })
  expect(copySkillFlow([], 'f')).toBeUndefined()
  expect(copySkillFlow([{ id: 'f', name: 'x', skills: [], kind: 'code' }], null)).toBeUndefined()
})

const flows: SkillFlow[] = [
  { id: 'c', name: 'Build', skills: [], kind: 'code' },
  { id: 'p', name: 'Plan', skills: [], kind: 'plan' }
]

it('lists the flows of one kind and finds a flow by name only within its kind', () => {
  expect(flowsOfKind(flows, 'plan').map((f) => f.id)).toEqual(['p'])
  expect(flowsOfKind(flows, 'code').map((f) => f.id)).toEqual(['c'])
  expect(findFlow(flows, 'Build', 'code')?.id).toBe('c')
  expect(findFlow(flows, 'Build', 'plan')).toBeUndefined()
  expect(findFlow(flows, null, 'code')).toBeUndefined()
})

it('points the checks that name a flow at its new name or at None, and nothing else', () => {
  const checks = { planChecks: 'Build', taskChecks: 'Build' }
  expect(checksAfterFlowChange(checks, 'Build', null)).toEqual({
    planChecks: null,
    taskChecks: null
  })
  expect(checksAfterFlowChange(checks, 'Build', 'Ship')).toEqual({
    planChecks: 'Ship',
    taskChecks: 'Ship'
  })
  expect(checksAfterFlowChange({ planChecks: null, taskChecks: 'Build' }, 'Build', null)).toEqual({
    taskChecks: null
  })
  expect(checksAfterFlowChange({ planChecks: 'Other', taskChecks: null }, 'Build', null)).toBeNull()
})
