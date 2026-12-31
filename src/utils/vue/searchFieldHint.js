import i18n from '@/i18n/i18n'

// List search metadata supplies field records. Local searches use labels.
export function searchFieldList(fields) {
  const labels = (fields ?? []).map((field) =>
    (typeof field === 'string' ? field : field?.label || field?.name)?.trim()
  )
  const names = [...new Set(labels.filter(Boolean))]
  const separator = /^(zh|ja)/.test(i18n.global.locale.value) ? '、' : ', '
  return { names, separator, text: names.join(separator) }
}

export function searchFieldNames(fields) {
  return searchFieldList(fields).text
}

// Keep the full text available. Only the visible placeholder truncates to fit the input.
export function searchFieldHint(labels) {
  const fields = searchFieldNames(labels)
  return fields ? i18n.t('GlobalSearch.KeywordFields', { fields }) : i18n.t('Search')
}
