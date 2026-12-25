import { clockTime } from '../../format'
import { currentLanguage, t } from '../../strings/t'

export function checkTime(iso: string, now: Date): string {
  const date = new Date(iso)
  const time = clockTime(iso)
  if (date.toDateString() === now.toDateString()) return t('skills.todayTime', { time })
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (date.toDateString() === tomorrow.toDateString()) return t('skills.tomorrowTime', { time })
  return `${date.toLocaleDateString(currentLanguage(), { month: 'short', day: 'numeric', year: 'numeric' })} ${time}`
}
