// 语言包按需加载：入口只加载当前语言和 en 兜底，避免每次打开页面都把全部
// 语言 JSON 打进公共 chunk。新增语言时同步补充下面的 localeLoaders。
const localeLoaders = {
  en: {
    messages: () => import('./en.json'),
    element: () => import('element-plus/es/locale/lang/en')
  },
  zh: {
    messages: () => import('./zh.json'),
    element: () => import('element-plus/es/locale/lang/zh-cn')
  },
  zh_hant: {
    messages: () => import('./zh_hant.json'),
    element: () => import('element-plus/es/locale/lang/zh-tw')
  },
  fr: {
    messages: () => import('./fr.json'),
    element: () => import('element-plus/es/locale/lang/fr')
  },
  ja: {
    messages: () => import('./ja.json'),
    element: () => import('element-plus/es/locale/lang/ja')
  },
  pt_br: {
    messages: () => import('./pt_br.json'),
    element: () => import('element-plus/es/locale/lang/pt-br')
  },
  es: {
    messages: () => import('./es.json'),
    element: () => import('element-plus/es/locale/lang/es')
  },
  ru: {
    messages: () => import('./ru.json'),
    element: () => import('element-plus/es/locale/lang/ru')
  },
  ko: {
    messages: () => import('./ko.json'),
    element: () => import('element-plus/es/locale/lang/ko')
  },
  vi: {
    messages: () => import('./vi.json'),
    element: () => import('element-plus/es/locale/lang/vi')
  }
}

function unwrapModule(module) {
  return module && module.default ? module.default : module
}

async function loadResource(loader) {
  if (!loader) return null
  try {
    return unwrapModule(await loader())
  } catch (e) {
    console.error('Failed to load locale resource:', e)
    return null
  }
}

export function normalizeLocale(locale) {
  return Object.prototype.hasOwnProperty.call(localeLoaders, locale) ? locale : 'en'
}

export async function loadLocaleBundle(locale) {
  const normalized = normalizeLocale(locale)
  const [enMessages, activeMessages, activeElementLocale] = await Promise.all([
    loadResource(localeLoaders.en.messages),
    normalized === 'en' ? null : loadResource(localeLoaders[normalized].messages),
    loadResource(localeLoaders[normalized].element)
  ])
  const messages = { en: enMessages || {} }
  if (normalized !== 'en' && activeMessages) {
    messages[normalized] = activeMessages
  }
  return {
    messages,
    elementLocale: activeElementLocale || (await loadResource(localeLoaders.en.element))
  }
}
