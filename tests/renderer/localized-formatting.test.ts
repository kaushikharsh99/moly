import { afterEach, expect, it } from 'vitest'
import { riskLine } from '../../src/shared/command-risk'
import { dayName } from '../../src/renderer/src/chat-folds'
import { checkTime } from '../../src/renderer/src/components/skills/check-time'
import { monthName } from '../../src/renderer/src/rail-months'
import { setLanguage } from '../../src/renderer/src/strings/t'

afterEach(() => setLanguage('en'))

it('joins approval reasons in the selected language after a language change', () => {
  const line = (): string =>
    riskLine({ level: 'outside', reasons: ['deletes', 'network'] }, 'Agent')
  expect(line()).toContain(' and ')
  setLanguage('fr')
  expect(line()).toContain('supprime des fichiers et utilise le réseau')
})

it('formats chat, timeline and skill dates in Ukrainian', () => {
  setLanguage('uk')
  const now = new Date(2026, 10, 10)
  const date = new Date(2026, 10, 5, 14, 30)
  const short = { month: 'short', day: 'numeric' } as const
  expect(dayName('2026-11-05', now)).toBe(date.toLocaleDateString('uk', short))
  expect(monthName('2026-11', now)).toBe('Листопад')
  expect(checkTime(date.toISOString(), now)).toBe(
    `${date.toLocaleDateString('uk', { ...short, year: 'numeric' })} 14:30`
  )
})
