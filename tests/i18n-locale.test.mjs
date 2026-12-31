import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'

register('./theme-alias-hook.mjs', import.meta.url)

const { normalizeLocale } = await import('../src/i18n/langs/index.js')
const { getI18nLocale, getLangCode } = await import('../src/i18n/utils.js')
const { setStore } = await import('../src/store/registry.js')

const originalDocumentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document')
const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator')

function withBrowserEnv({ cookie = '', language, languages = [] }, fn) {
  Object.defineProperty(globalThis, 'document', {
    value: { cookie },
    configurable: true,
    writable: true
  })
  Object.defineProperty(globalThis, 'navigator', {
    value: { language },
    configurable: true
  })
  setStore({
    getters: {
      publicSettings: {
        LANGUAGES: languages
      }
    }
  })

  try {
    return fn()
  } finally {
    setStore(null)
    if (originalDocumentDescriptor) {
      Object.defineProperty(globalThis, 'document', originalDocumentDescriptor)
    } else {
      delete globalThis.document
    }
    if (originalNavigatorDescriptor) {
      Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor)
    } else {
      delete globalThis.navigator
    }
  }
}

const jumpServerLanguages = [
  { code: 'en', other_codes: ['en'] },
  { code: 'zh-hans', other_codes: ['zh-hans', 'zh', 'zh-cn'] },
  { code: 'zh-hant', other_codes: ['zh-hant', 'zh-tw', 'zh-hk'] },
  { code: 'pt-br', other_codes: ['pt-br'] },
  { code: 'es', other_codes: ['es'] }
]

test('ignores invalid django_language cookies such as "None" from upgraded sessions', () => {
  for (const invalid of ['None', 'none', 'null', 'undefined', '', '   ', 'bad_tag', 'C']) {
    withBrowserEnv(
      { cookie: `django_language=${invalid}`, language: 'en-US', languages: jumpServerLanguages },
      () => {
        const langCode = getLangCode(true)
        const locale = getI18nLocale()
        assert.equal(langCode, 'en-us', `unexpected langCode for ${JSON.stringify(invalid)}`)
        assert.equal(locale, 'en', `unexpected locale for ${JSON.stringify(invalid)}`)
        assert.doesNotThrow(() => new Intl.ListFormat(locale.replace('_', '-')))
        assert.doesNotThrow(() => new Intl.NumberFormat(langCode.replaceAll('_', '-')))
      }
    )
  }
})

test('falls back to "en" when both cookie and navigator language are invalid or missing', () => {
  for (const language of ['None', '', undefined]) {
    withBrowserEnv(
      { cookie: 'django_language=None', language, languages: jumpServerLanguages },
      () => {
        assert.equal(getLangCode(), 'en')
        assert.equal(getLangCode(true), 'en')
        assert.equal(getI18nLocale(), 'en')
      }
    )
  }
})

test('falls back to a valid browser language when the cookie is "None"', () => {
  withBrowserEnv(
    { cookie: 'django_language=None', language: 'es-ES', languages: jumpServerLanguages },
    () => {
      assert.equal(getLangCode(), 'es-es')
      assert.equal(getI18nLocale(), 'es')
    }
  )
})

test('falls back to "en" app locale for valid BCP 47 languages without a bundle', () => {
  for (const tag of ['de-DE', 'it', 'false', 'POSIX']) {
    withBrowserEnv(
      { cookie: `django_language=${tag}`, language: 'fr-FR', languages: jumpServerLanguages },
      () => {
        assert.equal(getLangCode(), tag.toLowerCase())
        assert.equal(getI18nLocale(), 'en')
      }
    )
  }
})

test('normalizes supported language codes and aliases consistently', () => {
  const cases = [
    ['zh-CN', 'zh-cn', 'zh-hans', 'zh'],
    ['zh_CN', 'zh-cn', 'zh-hans', 'zh'],
    ['zh-hans', 'zh-hans', 'zh-hans', 'zh'],
    ['zh_Hant', 'zh-hant', 'zh-hant', 'zh_hant'],
    ['zh-HK', 'zh-hk', 'zh-hant', 'zh_hant'],
    ['zh-TW', 'zh-tw', 'zh-hant', 'zh_hant'],
    ['pt-BR', 'pt-br', 'pt-br', 'pt_br'],
    ['pt_br', 'pt-br', 'pt-br', 'pt_br'],
    ['fr-FR', 'fr-fr', 'fr-fr', 'fr'],
    ['ja-JP', 'ja-jp', 'ja-jp', 'ja'],
    ['en', 'en', 'en', 'en']
  ]

  for (const [cookieLang, expectedRaw, expectedInternal, expectedLocale] of cases) {
    withBrowserEnv(
      { cookie: `django_language=${cookieLang}`, language: 'en-US', languages: jumpServerLanguages },
      () => {
        assert.equal(getLangCode(), expectedRaw, `getLangCode(${cookieLang})`)
        assert.equal(getLangCode(true), expectedInternal, `getLangCode(true) for ${cookieLang}`)
        assert.equal(getI18nLocale(), expectedLocale, `getI18nLocale(${cookieLang})`)
      }
    )
  }
})

test('normalizeLocale only accepts own supported locale keys', () => {
  assert.equal(normalizeLocale('zh_hant'), 'zh_hant')
  assert.equal(normalizeLocale('pt_br'), 'pt_br')
  assert.equal(normalizeLocale('none'), 'en')
  assert.equal(normalizeLocale('de'), 'en')
  assert.equal(normalizeLocale('toString'), 'en')
  assert.equal(normalizeLocale('__proto__'), 'en')
})
