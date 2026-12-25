import {
  APP_LANGUAGES,
  resolveAppLanguage,
  type AppLanguageSetting
} from '../../shared/app-language'
import { localeLanguage } from '../../shared/summary-language'
import type { Choice } from './choice'
import { capitalized } from './format'
import { t } from './strings/t'

// A language by its own name, the same whatever Moly shows.
// Undefined for a code Intl does not know, such as POSIX.
function ownName(language: string): string | undefined {
  const name = new Intl.DisplayNames([language], { type: 'language', fallback: 'none' }).of(
    language
  )
  return name && capitalized(name, language)
}

// Why System shows English, when Moly lacks the Mac's language.
export function systemFallbackLine(systemLocale: string): string | null {
  return resolveAppLanguage('system', systemLocale) === localeLanguage(systemLocale)
    ? null
    : t('settings.languageSystemMissing')
}

// System first, naming the Mac's language, or the one shown when that has no name; then each
// language by its own name.
export function appLanguageChoices(systemLocale: string): Choice<AppLanguageSetting>[] {
  const shown = resolveAppLanguage('system', systemLocale)
  const system = ownName(localeLanguage(systemLocale)) ?? ownName(shown) ?? shown
  return [
    {
      value: 'system',
      label: t('settings.languageSystem', { language: system }),
      line: systemFallbackLine(systemLocale)
    },
    ...APP_LANGUAGES.map((code) => ({ value: code, label: ownName(code) ?? code, line: null }))
  ]
}
