import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { plural, t, tAround } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { ask, close, openOrchestrator, TURN } from './launch'
import { launchOrchestrated, tool } from './skill-flow-fixture'

const FAILING = 'tests/notes.test.ts > notes > reads a date'

// What the project's tests print, a part at a time, in the shape of vitest's verbose reporter.
const PARTS = [
  [
    ' RUN  v3.2.4 /notes-app',
    '',
    ' ✓ tests/notes.test.ts > notes > saves a note 1ms',
    ' ✓ tests/notes.test.ts > notes > lists notes 1ms'
  ],
  [
    ' ✓ tests/notes.test.ts > notes > deletes a note 1ms',
    ` × ${FAILING} 2ms`,
    '   → expected 1 to be 2'
  ],
  [
    ' ✓ tests/search.test.ts > search > finds a note 1ms',
    '',
    ` FAIL  ${FAILING}`,
    'AssertionError: expected 1 to be 2',
    '',
    ' Tests  1 failed | 4 passed (5)'
  ]
]

const gate = (dir: string, part: number): string => join(dir, `tests.part-${part}`)

// Prints each part once the spec opens its gate, then fails. When the run tries the failed test
// again alone to tell flaky from broken, every gate is already open, so it fails at once.
function testsScript(dir: string): string {
  return [
    "const { existsSync } = require('node:fs')",
    "const { join } = require('node:path')",
    `const dir = ${JSON.stringify(dir)}`,
    `const parts = ${JSON.stringify(PARTS)}`,
    'const opened = (part) =>',
    '  new Promise((resolve) => {',
    '    const file = join(dir, `tests.part-${part}`)',
    '    const look = () => (existsSync(file) ? resolve() : setTimeout(look, 50))',
    '    look()',
    '  })',
    'void (async () => {',
    '  for (const [part, lines] of parts.entries()) {',
    '    if (part > 0) await opened(part)',
    "    console.log(lines.join('\\n'))",
    '  }',
    '  process.exitCode = 1',
    '})()',
    ''
  ].join('\n')
}

// The orchestrator agent's status, from its reply that matches.
async function orchestratorStatus(page: Page, reply: RegExp): Promise<unknown> {
  const said = await ask(page, tool('orchestrator_status', {}), reply)
  return JSON.parse(((await said.textContent()) ?? '').replace(/^tool:orchestrator_status:/, ''))
}

test('a full run shows its counts and a failed test as its tests print them, then its red result in the All tests row and the status', async () => {
  // A run stopped by the author and no run before it: none starts before Run again. The setup
  // command stands in for an install, and Ask me keeps the red run's fix goal from building.
  const launched = await launchOrchestrated(
    { 'package.json': JSON.stringify({ scripts: { test: 'node tests.cjs' } }) },
    (orchestrator, mainTip) => {
      orchestrator.fullRun.stopped = mainTip
      orchestrator.settings.setupCommand = 'true'
      orchestrator.settings.autopilot = 'ask-me'
    }
  )
  const { page, dir, repo } = launched
  const row = page.getByRole('region', { name: t('orchestrator.allTests.label'), exact: true })
  const unitTests = row.getByRole('listitem').filter({ hasText: t('orchestrator.testStage.test') })
  const failedSoFar = row.getByRole('list', {
    name: t('orchestrator.allTests.progress.failedSoFar')
  })
  const counts = (passed: number, failed: number): string =>
    [
      t('orchestrator.allTests.progress.passed', { passed: String(passed) }),
      t('orchestrator.allTests.progress.failed', { failed: String(failed) }),
      t('orchestrator.allTests.progress.totalUnknown')
    ].join(' · ')
  try {
    // The run tests a copy of main's tip, so the script that knows the gates is committed.
    const env = fixtureGitEnv(dir)
    await writeFile(join(repo, 'tests.cjs'), testsScript(dir))
    await runGit(env, repo, 'add', 'tests.cjs')
    await runGit(env, repo, 'commit', '-qm', 'Add the tests')
    await openOrchestrator(page)
    await row.getByRole('button', { name: t('orchestrator.allTests.runAgain') }).click()

    // A first run has no past run to measure against: what passed and the time so far, no
    // percentage.
    await expect(unitTests).toContainText(counts(2, 0), TURN)
    await expect(row).toContainText(t('orchestrator.allTests.progress.firstRun'))
    await expect(row).toContainText(tAround('orchestrator.allTests.progress.soFar', ['time'])[1])
    await expect(row.getByRole('progressbar')).toHaveCount(0)
    await expect(failedSoFar).toHaveCount(0)

    await writeFile(gate(dir, 1), '')
    await expect(unitTests).toContainText(counts(3, 1), TURN)
    await expect(failedSoFar).toHaveText(FAILING)
    await expect(row).toContainText(plural('orchestrator.allTests.progress.failedSoFarCount', 1))
    expect(
      await orchestratorStatus(page, /tool:orchestrator_status:.*"failedSoFar":1/)
    ).toMatchObject({
      tests: {
        running: {
          percent: null,
          stages: [
            { stage: t('orchestrator.testStage.setup'), status: 'done' },
            { stage: t('orchestrator.testStage.test'), status: 'running', passed: 3, failed: 1 }
          ],
          failedSoFar: 1,
          failedTests: [FAILING]
        },
        last: null
      }
    })

    await writeFile(gate(dir, 2), '')
    await expect(
      row.getByRole('list', { name: t('orchestrator.allTests.failedTests') })
    ).toHaveText(FAILING, TURN)
    await expect(row).toContainText(tAround('orchestrator.allTests.failed', ['time'])[0])
    await expect(failedSoFar).toHaveCount(0)
    expect(
      await orchestratorStatus(page, /tool:orchestrator_status:.*"running":null/)
    ).toMatchObject({
      tests: {
        last: {
          result: t('orchestrator.agent.tests.result.red'),
          stages: [
            { stage: t('orchestrator.testStage.setup') },
            { stage: t('orchestrator.testStage.test'), passed: 4, failed: 1 }
          ],
          failedTests: [FAILING]
        }
      }
    })
  } finally {
    await close(launched)
  }
})
