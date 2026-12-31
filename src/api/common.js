import request from '@/utils/request'

export function createSourceIdCache(ids) {
  ids = ids.map((item) => {
    if (typeof item === 'object' && item.id) {
      return item.id
    } else {
      return item
    }
  })
  return request({
    url: '/api/v1/common/resources/cache/',
    method: 'post',
    data: { resources: ids }
  })
}

export function optionUrlMeta(url, config = {}) {
  const suffixIndex = url.search(/[?#]/)
  const path = suffixIndex === -1 ? url : url.slice(0, suffixIndex)
  const suffix = suffixIndex === -1 ? '' : url.slice(suffixIndex)
  const normalizedUrl = path.endsWith('/') ? url : `${path}/${suffix}`

  return request({
    ...config,
    url: normalizedUrl,
    method: 'options'
  })
}

export function getActionMeta(meta, method = 'GET') {
  const normalizedMethod = String(method || 'GET').toUpperCase()
  return meta?.actions?.[normalizedMethod] || {}
}

export function getFilterMeta(meta) {
  // Modifiers are handled by their parent filters. Keep them out of both
  // the field picker and header menus, and leave the shared metadata intact.
  const result = {}
  for (const [name, field] of Object.entries(meta?.filters || {})) {
    if (field.depends_on?.length) continue
    const scope = field.scope
    if (!scope) {
      result[name] = field
      continue
    }
    result[name] = {
      ...field,
      scope: {
        key: scope.key,
        aliases: scope.aliases || [],
        initial: String(scope.default),
        when: scope.when == null ? null : String(scope.when),
        help: scope.help_text,
        choices: scope.choices.map(({ value, label }) => ({ value: String(value), label }))
      }
    }
  }
  return result
}

export function getOrderingMeta(meta) {
  return meta?.ordering || {}
}

export function getSearchMeta(meta) {
  return meta?.search || {}
}
