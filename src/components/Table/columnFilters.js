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

// A saved value can fall outside the ten current suggestions. Replaying a
// preset must not start a lookup or discard IDs saved by older versions.
export function validColumnValues(column, values) {
  if (column?.remoteFilter) {
    if (column.remoteFilter.source.kind === 'protocol_pairs') {
      return values.every((value) => typeof value === 'string' && /^[^/,]+\/\d+$/.test(value))
    }
    return values.every((value) =>
      typeof value === 'string' ? !!value.trim() : Number.isSafeInteger(value)
    )
  }
  const choices = new Set(column?.filters?.map((option) => option.value))
  return values.every((value) => choices.has(value))
}

// The toolbar owns the selection under the display column's original key.
// Only expand it to API lookups when submitting, exporting or reloading.
export function columnFilterParams(selection, columns) {
  const params = {}
  const groups = []
  for (const [key, value] of Object.entries(selection)) {
    const column = columns.find((column) => column.prop === key)
    // Picking a suggestion is an exact match. The bare protocol parameter
    // also matches partial ports (e.g. SSH/22 would include SSH/2222).
    const param = column?.remoteFilter?.exactParam || key
    if (!Array.isArray(value)) {
      params[param] = value
      continue
    }
    const lookup = column?.multiLookup
    if (lookup === 'or') {
      groups.push({ key, terms: value.map((item) => ({ [param]: String(item) })) })
    } else {
      params[lookup === 'in' && param === key ? key + '__in' : param] = value.join(',')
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
  const labels =
    column?.remoteFilter?.labels || new Map(column?.filters?.map((item) => [item.value, item.text]))
  const group = { id: 'column:' + key, source: 'column', key, value }
  const item = (val) => {
    const label =
      labels.get(val) ??
      (key === 'platform' ? store.state.assets.platforms.find((p) => p.id === val)?.name : null) ??
      val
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
