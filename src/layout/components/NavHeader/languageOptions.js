import { getI18nLocale, getLangCode } from '@/i18n/utils'
import request from '@/utils/request'

export function currentLanguage(languages) {
  const code = getLangCode()
  const current = languages.find((item) => item.code === code || item.other_codes?.includes(code))
  if (current) return current.code
  const locale = getI18nLocale()
  return languages.find((item) => item.code === locale)?.code || 'en'
}

export async function switchLanguage(code) {
  try {
    await request.get(`/core/i18n/${code}/`)
  } catch {
    // The request interceptor reports the failure. Leave the current page intact.
    return
  }
  window.location.reload()
}
