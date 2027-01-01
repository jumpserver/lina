import { shallowReactive } from 'vue'
import { loadPlatformIcon } from '@/utils/jms/index'
import request from '@/utils/request'

export const SUGGESTION_LIMIT = 10
export const suggestionRequestOptions = {
  disableFlashErrorMsg: true,
  skipAuthFailure: true,
  skipUserConfirmation: true
}

export function isSuggestionDenied(error) {
  return [401, 403, 412].includes(error?.response?.status)
}

// The list URL carries scope (e.g. the current folder or node). A different
// resource supplies its own endpoint and must not inherit those filters.
export async function loadSuggestions(meta, url, keyword = '', signal) {
  const target = meta?.url || url
  if (!meta?.value || typeof target !== 'string' || !target.startsWith('/api/v1/')) return []
  const endpoint = new URL(target, window.location.origin)
  if (!endpoint.pathname.startsWith('/api/v1/')) return []
  const params = { ...meta.params, limit: SUGGESTION_LIMIT, option_search: keyword }
  for (const key of [...Object.keys(params), 'offset']) endpoint.searchParams.delete(key)
  const data = await request.get(endpoint.pathname + endpoint.search, {
    params,
    signal,
    ...suggestionRequestOptions
  })
  const rows = data?.results ?? data
  if (!Array.isArray(rows)) return []
  return rows.slice(0, SUGGESTION_LIMIT).flatMap((row) => {
    const value = row?.[meta.value]
    if (value == null || value === '') return []
    const item = { value, label: String((meta.label && row[meta.label]) || value) }
    if (meta.kind === 'platform') {
      item.platformLogo = loadPlatformIcon(item.label, item.label.toLowerCase())
    }
    return [item]
  })
}

// Scope results to one field on one list. Keep selected translations available
// to the expression parser when the next OR term replaces the ten visible rows.
export function catalogue(meta, url) {
  let controller
  let firstPage
  const source = shallowReactive({
    namesOnly: !meta.label || meta.label === meta.value,
    items: [],
    selected: new Map(),
    remember({ value, label }) {
      const key = String(value)
      if (!source.selected.has(key)) source.selected.set(key, { value, label })
    },
    denied: false,
    keyword: null,
    pending: null,
    cancel({ keepFirstPage = false } = {}) {
      if (!keepFirstPage) firstPage = undefined
      controller?.abort()
      source.pending = null
      source.keyword = null
      if (source.items.length) source.items = []
    },
    load(keyword = '') {
      if (source.denied) return
      if (source.keyword === keyword) return source.pending
      source.cancel({ keepFirstPage: true })
      source.keyword = keyword
      // IN returns to the unfiltered suggestions after each selection.
      if (!keyword && firstPage) {
        source.items = firstPage
        return
      }
      controller = new AbortController()
      const { signal } = controller
      source.pending = loadSuggestions(meta, url, keyword, signal)
        .then((items) => {
          if (signal.aborted) return
          source.items = items
          if (!keyword) firstPage = items
        })
        .catch((error) => {
          if (signal.aborted) return
          source.keyword = null
          source.denied = isSuggestionDenied(error)
        })
        .finally(() => {
          if (!signal.aborted) source.pending = null
        })
      return source.pending
    }
  })
  return source
}

export function withNameOptions(fields, url) {
  // An ID search is always manual, even if the same source also supplies
  // names for a column menu (e.g. the account list's integer platform ID).
  const forSearch = (key, type, meta) => {
    if (!meta || meta.value === 'id' || type === 'uuid' || /(^|_)id$/.test(key)) return
    return catalogue(meta, url)
  }
  return fields.map((field) => {
    if (field.children) return field
    const { suggestions, displayOptions } = field
    if (!suggestions && !displayOptions?.some((option) => option.suggestions)) return field
    const source = forSearch(field.value, field.type, suggestions)
    const variants = displayOptions?.map((option) => {
      if (option.suggestions) {
        return { ...option, catalogue: forSearch(option.name, option.type, option.suggestions) }
      }
      return option.name === 'name' ? { ...option, catalogue: source } : option
    })
    return {
      ...field,
      catalogue: source,
      protocolPairs: suggestions?.kind === 'protocol_pairs',
      displayOptions: variants
    }
  })
}
