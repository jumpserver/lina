import { fieldKey, lookupOperator, orGroups } from './fields.js'
import { keywordGroups } from './keywords.js'

const cellText = (cell) => String(cell?.value ?? cell ?? '').toLowerCase()

// In-memory tables, cards and task monitors consume the same parameters as
// a remote list. Keep controls like pagination out of the field predicate.
export function filterStaticRows(rows, query, fields = new Set(), keywordFields) {
  // A keyword batch stays one predicate, even inside a cross-field OR group.
  const conditions = (params) => {
    const entries = Object.entries(params).filter(
      ([key]) => fields.has(fieldKey(key)) && fieldKey(key) !== 'search'
    )
    const groups = keywordGroups(params)
    if (groups.length) entries.push(['search', groups])
    return entries
  }
  const filters = conditions(query)
  const alternatives = orGroups(query).map((group) =>
    group.flatMap((term) => conditions(term || {}))
  )
  if (!filters.length && !alternatives.length) return rows
  return rows.filter((row) => {
    let cells
    const matches = ([key, value]) => {
      if (key === 'search') {
        cells ??= keywordFields
          ? keywordFields.map((key) => cellText(row[key]))
          : Object.values(row).map(cellText)
        const includes = (word) => cells.some((cell) => cell.includes(word))
        return value.every((group) => group.some((terms) => terms.every(includes)))
      }
      const target = cellText(row[fieldKey(key)])
      const operator = lookupOperator(key)
      return [value].flat().every((item) => {
        const text = String(item).toLowerCase()
        switch (operator) {
          case 'icontains':
            return target.includes(text)
          case 'startswith':
            return target.startsWith(text)
          case 'icontains_all':
            return text.split(',').every((word) => target.includes(word))
          case 'icontains_any':
            return text.split(',').some((word) => target.includes(word))
          case 'in':
            return text.split(',').includes(target)
          default:
            return target === text
        }
      })
    }

    return filters.every(matches) && alternatives.every((group) => group.some(matches))
  })
}
