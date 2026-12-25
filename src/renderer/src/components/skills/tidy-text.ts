import type { AgentKind, SkillPack } from '../../../../shared/types'
import { sizeLabel } from '../../format'
import { listNames, plural, t, type StringKey } from '../../strings/t'
import type { Blocked, TidySuggestion } from './tidy'

const BLOCKED: Record<Blocked, StringKey> = {
  plugin: 'skills.pluginPerSpace',
  space: 'skills.fromSpace',
  unmanaged: 'skills.foreignNote',
  sameName: 'skills.tidySameName'
}

export const blockedText = (blocked: Blocked, name: string): string => t(BLOCKED[blocked], { name })

// What a decided card says it did, and what it left on, when anything.
export interface DecisionLine {
  result: string
  left: string | null
}

export const everywhereLine = (off: number, stillOn: number): DecisionLine => ({
  result: plural('skills.tidyOffInSpaces', off),
  left: stillOn > 0 ? plural('skills.tidySpacesStillOn', stillOn) : null
})

export const packMeta = (pack: SkillPack): string =>
  plural('skills.tidyCardMeta', pack.skills.length, {
    kind: t(`skills.packKind.${pack.kind}`),
    size: sizeLabel(pack.size)
  })

export const unknownUseText = (agents: readonly AgentKind[]): string =>
  t('skills.tidyUnknown', {
    agents: listNames(agents.map((agent) => t(`vendor.${agent}`)))
  })

export function describeSuggestion(suggestion: TidySuggestion): { title: string; why: string } {
  switch (suggestion.kind) {
    case 'off':
      return {
        title: t('skills.tidyOff', { pack: suggestion.pack.name }),
        why: plural('skills.tidyOffWhy', suggestion.pack.skills.length)
      }
    case 'trim':
      return {
        title: t('skills.tidyTrim', { pack: suggestion.pack.name }),
        why: t('skills.tidyTrimWhy', {
          used: suggestion.used,
          count: suggestion.pack.skills.length
        })
      }
    case 'clash':
      return {
        title: t('skills.tidyClash', {
          name: suggestion.name,
          packs: suggestion.packs.map((pack) => pack.name).join(', ')
        }),
        why: t('skills.tidyClashWhy')
      }
  }
}
