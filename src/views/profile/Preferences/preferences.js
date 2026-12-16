import { getActionMeta } from '@/api/common'
import request from '@/utils/request'
import { getLangCode } from '@/i18n/utils'
import { vueCookie } from '@/utils/storage'

// Keep the API grouping independent of the cards. File conflicts live under
// Luna's graphics preferences but belong to the General card.
const url = (category) => `/api/v1/users/preference/?category=${category}`
const categories = ['luna', 'lina']

async function fetchCategory(category, signal) {
  const config = { signal, disableFlashErrorMsg: true }
  const [values, options] = await Promise.all([
    request.get(url(category), config),
    request.options(url(category), config)
  ])
  return { category, values, defaults: options.defaults, meta: getActionMeta(options, 'PATCH') }
}

export async function loadPreferences(signal) {
  const results = await Promise.all(categories.map((category) => fetchCategory(category, signal)))
  const sources = {}
  const remoteFieldsMeta = {}
  const initial = {}
  const fieldDefaults = {}
  for (const { category, values, defaults, meta } of results) {
    const groups = category === 'lina' ? ['basic'] : ['command_line', 'graphics']
    for (const group of groups) {
      for (const [name, field] of Object.entries(meta[group]?.children || {})) {
        if (group === 'basic' && name !== 'lang') continue
        if (field.read_only || field.write_only) continue
        sources[name] = { category, group }
        remoteFieldsMeta[name] = field
        fieldDefaults[name] = defaults?.[group]?.[name] ?? field.default
        initial[name] = values[group]?.[name] ?? fieldDefaults[name]
      }
    }
  }
  const byCategory = (names) =>
    categories
      .map((category) => names.filter((name) => sources[name].category === category))
      .filter((group) => group.length)

  async function performSubmit(changes) {
    const names = Object.keys(changes)
    const category = sources[names[0]].category
    const payload = {}
    for (const name of names) {
      const { group } = sources[name]
      payload[group] ??= {}
      payload[group][name] =
        name === 'character_terminal_font_size' ? Number(changes[name]) : changes[name]
    }
    try {
      await request.patch(url(category), payload, { disableFlashErrorMsg: true })
    } catch (error) {
      // The auto-save feedback belongs beside the field, not its API group.
      const detail = error.response?.data
      if (detail && typeof detail === 'object') {
        for (const name of names) {
          const message = detail[sources[name].group]?.[name]
          if (message) detail[name] = message
        }
      }
      throw error
    }
    // Core serializes the previous preference object on PATCH. Only DELETE
    // returns the new effective values, including administrator defaults.
    return Object.assign({}, ...Object.values(payload))
  }

  async function restoreDefaults(form, names) {
    const batches = byCategory(names)
    for (const fields of batches) {
      const { category } = sources[fields[0]]
      await form.runFieldAction({
        fields,
        replaceDraft: true,
        notify: fields === batches.at(-1),
        perform: async () => {
          const response = await request.delete(url(category), {
            data: { names: fields },
            disableFlashErrorMsg: true
          })
          return Object.fromEntries(
            fields.map((name) => [name, response[sources[name].group][name]])
          )
        }
      })
    }
  }

  return {
    initial,
    // The initial form is already flat. Terminal refreshes read Luna's nested response.
    getUrl: () => url('luna'),
    afterGetFormValue: (values) => values.command_line ?? values,
    fieldDefaults,
    remoteFieldsMeta,
    sources,
    performSubmit,
    restoreDefaults,
    // Saving the language may reload the page. Flush terminal changes first.
    autoSaveGroups: byCategory(Object.keys(sources))
  }
}

export function applyLanguage(lang) {
  if (!lang || lang === getLangCode(true)) return
  vueCookie.setCookie('django_language', lang, { expires: 365, path: '/' })
  window.location.reload()
}
