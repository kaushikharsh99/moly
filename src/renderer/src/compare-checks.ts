import type { ComparisonMember, MemberReview, MemberTests } from '../../shared/comparison'
import type { GlyphState } from './glyphs'
import { plural, t } from './strings/t'

export interface CheckRow {
  name: string
  glyph: GlyphState
  told: string
}

const STEP_GLYPH: Record<MemberReview['steps'][number]['status'], GlyphState> = {
  passed: 'done',
  'self-check': 'info',
  skipped: 'idle',
  waiting: 'queued'
}

function reviewRows({ steps, stuck, fixed, left }: MemberReview): CheckRow[] {
  const rows = steps.map(({ skill, status }): CheckRow => {
    const cut = stuck && status === 'waiting'
    return {
      name: skill,
      glyph: cut ? 'error' : STEP_GLYPH[status],
      told: cut ? t('compare.result.stuck') : t(`compare.result.step.${status}`)
    }
  })
  if (stuck && !steps.some(({ status }) => status === 'waiting'))
    rows.push({
      name: t('compare.result.review'),
      glyph: 'error',
      told: t('compare.result.stuck')
    })
  if (fixed + left === 0) return rows
  const told = [
    fixed > 0 && plural('compare.result.fixed', fixed),
    left > 0 && plural('compare.result.left', left)
  ].filter(Boolean)
  return [
    ...rows,
    {
      name: t('compare.result.remarks'),
      glyph: left > 0 ? 'waiting' : 'done',
      told: told.join(' · ')
    }
  ]
}

function testRow(tests: Exclude<MemberTests, { result: 'none' }>): CheckRow {
  const { result, passed = 0, failed = 0 } = tests
  const name = t('compare.result.tests')
  if (result === 'passed')
    return {
      name,
      glyph: 'done',
      told: passed
        ? plural('compare.result.testsPassed', passed)
        : t('compare.result.testsAllPassed')
    }
  return {
    name,
    glyph: 'error',
    told: failed
      ? t('compare.result.testsFailed', { failed, total: passed + failed })
      : t('compare.result.testsBroken')
  }
}

// A row for each check that ran, and a sentence for each that did not. runs: the tests are to run
// once every agent is at rest.
export function checksOf(
  { changes }: Pick<ComparisonMember, 'changes'>,
  review: MemberReview | undefined,
  tests: MemberTests | undefined,
  o: { preset: boolean; runs: boolean }
): { rows: CheckRow[]; notes: string[] } {
  const rows = review ? reviewRows(review) : []
  const notes = o.preset && !review ? [t('compare.result.noReview')] : []
  if (tests && tests.result !== 'none') rows.push(testRow(tests))
  else if (tests) notes.push(t(`compare.result.noTests.${tests.why}`))
  else if (o.runs)
    rows.push({
      name: t('compare.result.tests'),
      glyph: 'queued',
      told: t('compare.result.testsNext')
    })
  else if (changes?.uncommitted) notes.push(t('compare.result.noTests.uncommitted'))
  else notes.push(t('compare.result.noTests.unknown'))
  return { rows, notes }
}
