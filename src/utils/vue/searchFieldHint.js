import i18n from '@/i18n/i18n'

// List search metadata supplies field records. Local searches use labels.
export function searchFieldNames(fields, limit = Infinity) {
  if (!fields?.length) return ''
  const labels = fields.map((field) =>
    (typeof field === 'string' ? field : field?.label || field?.name)?.trim()
  )
  const names = [...new Set(labels.filter(Boolean))]
  const separator = /^(zh|ja)/.test(i18n.global.locale.value) ? '、' : ', '
  return names.slice(0, limit).join(separator) + (names.length > limit ? '...' : '')
}

// Limit only the placeholder. Tooltips show the whole search scope.
export function searchFieldHint(labels, limit = 3) {
  const fields = searchFieldNames(labels, limit)
  return fields ? i18n.t('GlobalSearch.KeywordFields', { fields }) : i18n.t('Search')
}
