export function frenchPluralRule(choice, choicesLength) {
  if (choicesLength < 2) return 0
  const n = Math.abs(Number(choice))
  if (Number.isNaN(n)) return choicesLength - 1
  if (choicesLength === 2) {
    return n <= 1 ? 0 : 1
  }
  if (n === 0) return 0
  return n === 1 ? 1 : 2
}

export function russianPluralRule(choice, choicesLength) {
  if (choicesLength < 2) return 0
  const n = Math.abs(Number(choice))
  if (Number.isNaN(n)) return choicesLength - 1
  if (choicesLength === 2) {
    return n === 1 ? 0 : 1
  }
  if (!Number.isInteger(n)) {
    return Math.min(3, choicesLength - 1)
  }
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return 0
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 1
  return 2
}

export const pluralRules = {
  fr: frenchPluralRule,
  ru: russianPluralRule
}

export function resolveRawLocaleMessage(messages, key) {
  if (!messages || typeof key !== 'string') return undefined
  if (Object.prototype.hasOwnProperty.call(messages, key)) {
    return messages[key]
  }
  return key.split('.').reduce((acc, part) => {
    if (acc && typeof acc === 'object' && Object.prototype.hasOwnProperty.call(acc, part)) {
      return acc[part]
    }
    return undefined
  }, messages)
}

export function createCompatTc(globalI18n, getCurrentLocale) {
  return function compatTc(key, choice, ...args) {
    const hasNumericChoice = typeof choice === 'number'
    const locale = getCurrentLocale()

    if (!hasNumericChoice) {
      if (typeof choice === 'undefined' && args.length === 0) {
        return globalI18n.t(key)
      }
      return globalI18n.t(key, choice, ...args)
    }

    const translation = globalI18n.t(key, choice, ...args).toString()

    if (locale === 'en' && choice > 1) {
      const enMessages =
        typeof globalI18n.getLocaleMessage === 'function'
          ? globalI18n.getLocaleMessage('en')
          : undefined
      const rawMessage = resolveRawLocaleMessage(enMessages, key)
      const hasExplicitPlural = typeof rawMessage === 'string' && rawMessage.includes('|')
      if (!hasExplicitPlural && !/s$/i.test(translation)) {
        return `${translation}s`
      }
    }

    return translation
  }
}
