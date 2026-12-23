import { VueCookieNext as VueCookie } from 'vue-cookie-next'
import { getStore } from '@/store/registry'
import { normalizeLocale } from './langs'
import localeAliases from './localeAliases'

function normalizeLangTag(value) {
  if (typeof value !== 'string') return ''
  const tag = value.trim().toLowerCase().replaceAll('_', '-')
  if (!tag) return ''
  try {
    return Intl.getCanonicalLocales(tag).length > 0 ? tag : ''
  } catch {
    return ''
  }
}

export function getLangCode(withInternalCode = false) {
  const cookieLang = normalizeLangTag(VueCookie.getCookie('django_language'))
  const browserLang = normalizeLangTag(navigator?.language)
  let lang = cookieLang || browserLang || 'en'
  if (withInternalCode) {
    const store = getStore()
    const languages = store?.getters?.publicSettings?.['LANGUAGES'] || []
    for (const langObj of languages) {
      if (langObj['other_codes'].indexOf(lang) > -1) {
        lang = langObj['code']
        break
      }
    }
  }
  return lang
}

export function getI18nLocale() {
  const lang = normalizeLangTag(getLangCode()) || 'en'
  return normalizeLocale(localeAliases[lang] || lang.split('-')[0])
}
