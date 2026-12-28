export function isProtocolFilter(key, field) {
  return key === 'protocols' && field.type === 'string' && field.operators?.includes('icontains')
}

// Single-valued enums can match any selected value. Booleans already have
// an "All" entry. Keep explicit single-select and conjoined filters intact.
export function columnMultiLookup(field) {
  if (
    field.multiple === false ||
    field.conjoined ||
    field.exclude ||
    field.type === 'boolean' ||
    (field.choices?.length && field.choices.every(({ value }) => typeof value === 'boolean'))
  ) {
    return
  }
  if (field.operators?.includes('in')) return field.custom ? 'csv' : 'in'
  if (field.allow_or && field.operators?.includes('exact')) return 'or'
}

// The platform filter accepts an ID, while the platform catalogue supplies
// its display name and artwork. Never derive choices from the current page.
export function columnChoices(column, store) {
  if (column?.protocolFilter) {
    const { items } = column.protocolFilter()
    return (items || []).map(({ value, label }) => ({ value, text: label }))
  }
  if (!column?.platformFilter) return column?.filters || []
  const platforms = store.state.assets.platforms
  return platforms.map((platform) => ({
    value: platform.id,
    text: platform.name,
    platform
  }))
}

export async function loadColumnChoices(column, store) {
  if (column?.protocolFilter) {
    const options = column.protocolFilter()
    await options.load()
    return !options.failed
  }
  if (!column?.platformFilter) return true
  try {
    await store.dispatch('assets/getPlatforms')
    return true
  } catch {
    return false
  }
}

// The toolbar owns the selection under the display column's original key.
// Only expand it to API lookups when submitting, exporting or reloading.
export function columnFilterParams(selection, columns) {
  const params = {}
  const groups = []
  for (const [key, value] of Object.entries(selection)) {
    if (!Array.isArray(value)) {
      params[key] = value
      continue
    }
    const lookup = columns.find((column) => column.prop === key)?.multiLookup
    if (lookup === 'or') {
      groups.push({ key, terms: value.map((item) => ({ [key]: String(item) })) })
    } else {
      params[lookup === 'in' ? key + '__in' : key] = value.join(',')
    }
  }
  return { params, groups }
}

export function countColumnAlternatives(groups, replaced) {
  return groups.reduce(
    (count, { key, terms }) => (replaced?.has(key) ? count : count + terms.length),
    0
  )
}

export function columnFilterCondition(column, key, name, value, store, t) {
  const labels = new Map(columnChoices(column, store).map((item) => [item.value, item.text]))
  const group = { id: 'column:' + key, source: 'column', key, value }
  const item = (val) => {
    const label = labels.get(val) ?? val
    return {
      ...group,
      id: group.id + ':' + val,
      value: val,
      editable: true,
      text: name + ': ' + label,
      title: t('SearchHintEquals', { field: name, value: label })
    }
  }
  if (!Array.isArray(value)) return { ...item(value), id: group.id }
  const alternatives = value.map(item)
  return {
    ...group,
    alternatives,
    text: alternatives.map((option) => option.text).join(' ' + t('SearchJoinOr') + ' ')
  }
}
