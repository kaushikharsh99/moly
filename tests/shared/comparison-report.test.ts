import { expect, it } from 'vitest'
import { reportOf } from '../../src/shared/comparison-report'

it.each([
  ['## What changed\n- Tags\n\n## Left open\n- No filter', '- Tags', '- No filter'],
  ['Done.\n\n**What changed**\n\nTags\n\n**Left open:**\nNothing', 'Tags', 'Nothing'],
  ['What changed:\r\n- Tags\r\nLeft open:\r\n- Tests', '- Tags', '- Tests'],
  ['## what changed\nTags\n## Notes\nMore', 'Tags', null],
  ['## What changed\nOld\n## What changed\nNew', 'New', null]
])('reads the two sections of %j', (message, changed, open) => {
  expect(reportOf(message)).toEqual({ changed, open })
})

it.each([
  'All done.',
  '',
  '## Left open\n- Tests',
  '## What changed\n\n## Left open\n- Tests',
  'I say what changed: tags.'
])('leaves %j to be shown as it is', (message) => {
  expect(reportOf(message)).toBeNull()
})
