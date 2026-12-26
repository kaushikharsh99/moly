import { expect, test, type Page } from '@playwright/test'
import { t } from '../src/renderer/src/strings/t'
import { close, TURN } from './launch'
import { launchWithSkillFlow, startFlowSession, tool } from './skill-flow-fixture'

const COMMIT =
  'SH mkdir -p src && echo a > src/a.ts && git add src/a.ts && git -c user.name=Test -c user.email=test@example.com commit -q -m add-a'

function views(page: Page): {
  line: ReturnType<Page['getByRole']>
  panel: ReturnType<Page['getByRole']>
  transcript: ReturnType<Page['getByRole']>
  send: (text: string) => Promise<void>
} {
  return {
    line: page.getByRole('button', { name: t('work.line.open') }),
    panel: page.getByRole('region', { name: t('work.panel.tab'), exact: true }),
    transcript: page.getByRole('region', { name: t('chat.transcript') }),
    send: async (text) => {
      const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
      await composer.fill(text)
      await composer.press('Enter')
    }
  }
}

test('the line follows the work, opens the panel, and Check these changes and Dismiss act', async () => {
  const launched = await launchWithSkillFlow()
  const { page } = launched
  try {
    await startFlowSession(page)
    const { line, panel, transcript, send } = views(page)
    await expect(line).toBeHidden()

    await send(COMMIT)
    await expect(line).toContainText(t('work.unchecked.one', { count: 1 }), TURN)

    await line.click()
    await expect(panel).toBeVisible()
    await expect(panel).toContainText(t('work.panel.heading'))
    await expect(panel).toContainText(t('work.panel.source', { name: 'Build flow' }))
    await panel.getByRole('button', { name: t('work.panel.checkChanges') }).click()
    await expect(
      transcript.getByText(t('work.checkChanges', { files: 'src/a.ts' }), { exact: true })
    ).toBeVisible()

    await send(
      [
        tool('start_work', { title: 'Add a dark theme' }),
        tool('work_built', { item: 'W1' }),
        tool('start_work', { title: 'Session names follow the ticket' })
      ].join('\n')
    )
    await expect(line).toContainText('Add a dark theme', TURN)
    await expect(line).not.toContainText(t('work.unchecked.one', { count: 1 }), TURN)
    await expect(line).toContainText(t('work.line.stuck.many', { count: 3 }), TURN)
    await expect(line).toContainText(t('work.line.moreBuilding.one', { count: 1 }), TURN)
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await expect(sidebar.getByRole('img', { name: t('work.dot.stuck') })).toBeVisible(TURN)

    await expect(panel).toContainText(t('work.status.stuck.many', { count: 3 }))
    await expect(panel).toContainText(t('work.panel.lookStuck'))
    await expect(panel).toContainText(t('work.status.building'))
    await panel.getByRole('button', { name: t('work.panel.dismiss') }).click()
    await expect(panel.getByText(t('work.panel.look'), { exact: true })).toBeHidden()
    await expect(line).not.toContainText(t('work.line.stuck.many', { count: 3 }))
    await expect(sidebar.getByRole('img', { name: t('work.dot.stuck') })).toBeHidden()

    await panel.getByRole('button', { name: t('work.panel.close') }).click()
    await expect(panel).toBeHidden()
    const flowButton = page.getByRole('button', { name: t('work.panel.tab'), exact: true })
    const previewButton = page.getByRole('button', { name: t('preview.title'), exact: true })
    const preview = page.getByRole('region', { name: t('preview.title') })
    await flowButton.click()
    await expect(panel).toBeVisible()
    await expect(panel.getByText(t('work.panel.tab'), { exact: true })).toBeVisible()
    await expect(panel.getByRole('tablist')).toHaveCount(0)
    await previewButton.click()
    await expect(panel).toBeHidden()
    await expect(preview).toBeVisible()
    await expect(preview.getByRole('tablist')).toHaveCount(0)
    await expect(previewButton).toHaveAttribute('aria-pressed', 'true')
    await flowButton.click()
    await expect(panel).toBeVisible()
    await expect(flowButton).toHaveAttribute('aria-pressed', 'true')
  } finally {
    await close(launched)
  }
})

test('Fix it anyway sends a declined important remark back to the agent', async () => {
  const launched = await launchWithSkillFlow()
  const { page } = launched
  try {
    await startFlowSession(page)
    const { line, panel, transcript, send } = views(page)
    await send(
      [
        tool('start_work', { title: 'Add a dark theme' }),
        tool('work_built', { item: 'W1' }),
        tool('report_check', {
          item: 'W1',
          step: 'alpha',
          fresh: false,
          findings: [
            {
              where: 'src/space.ts:12',
              finding: 'A deleted space reopens and breaks the board',
              severity: 'blocker',
              scope: 'item'
            },
            {
              where: 'src/space.ts:40',
              finding: 'Rename the helper',
              severity: 'minor',
              scope: 'item'
            }
          ]
        }),
        tool('report_check', { item: 'W1', step: 'beta', fresh: true, findings: [] }),
        tool('report_fixes', {
          item: 'W1',
          decisions: [
            { finding: 'F1', outcome: 'rejected', reason: 'Spaces are never fully deleted yet' },
            { finding: 'F2', outcome: 'applied', change: 'Renamed' }
          ]
        })
      ].join('\n')
    )
    const dot = page
      .getByRole('navigation', { name: t('sidebar.label') })
      .getByRole('img', { name: t('work.dot.declined') })
    await expect(line).toContainText(t('work.line.declined.one', { count: 1 }))
    await expect(line).toContainText(
      t('work.line.remarksFixed', { remarks: '2 remarks', fixed: 1 })
    )
    await expect(dot).toBeVisible()

    await page.getByRole('button', { name: t('work.panel.tab'), exact: true }).click()
    await expect(panel).toContainText(
      t('work.panel.lookDeclined', { remark: 'A deleted space reopens and breaks the board' })
    )
    await expect(panel).toContainText(
      t('work.panel.lookReason', { reason: 'Spaces are never fully deleted yet' })
    )
    await panel.getByRole('button', { name: /alpha/ }).click()
    await expect(panel).toContainText(t('work.panel.selfCheck'))
    await expect(panel.getByText('Rename the helper')).toBeVisible()

    await panel.getByRole('button', { name: t('work.panel.fixAnyway') }).click()
    await expect(
      transcript.getByText(/^Fix remark F1 of work item W1 \(Add a dark theme\) after all\./)
    ).toBeVisible()
    await expect(panel.getByText(t('work.panel.look'), { exact: true })).toBeHidden()
    await expect(dot).toBeHidden()
    await expect(line).toBeHidden()
  } finally {
    await close(launched)
  }
})
