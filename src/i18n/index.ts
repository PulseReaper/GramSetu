// GramSetu i18n layer — strict TypeScript, no dependencies
export {
  TRANSLATION_KEYS,
  languageOptions,
  translations,
  translationReview,
} from './translations'
export type {
  TranslationKey,
  LanguageCode,
  LanguageOption,
  TranslationReview,
} from './translations'

import {
  translations,
  languageOptions,
  type LanguageCode,
  type TranslationKey,
  type LanguageOption,
} from './translations'

export const defaultLanguage: LanguageCode = 'or'

export function translate(languageCode: LanguageCode, key: TranslationKey): string {
  const langMap = translations[languageCode] ?? translations[defaultLanguage]
  return langMap[key] ?? translations[defaultLanguage][key] ?? key
}

export function getLanguage(languageCode: LanguageCode): LanguageOption {
  const found = languageOptions.find((lo) => lo.code === languageCode)
  return found ?? languageOptions[0]!
}
