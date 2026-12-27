import { fieldKey, lookupOperator, orGroups } from './fields.js'
import { keywordGroups } from './keywords.js'

const cellText = (cell) => String(cell?.value ?? cell ?? '').toLowerCase()

// In-memory tables, cards and task monitors consume the same parameters as
// a remote list. Keep controls like pagination out of the field predicate.
export function filterStaticRows(rows, query, fields = new Set(), keywordFields) {
  const groups = keywordGroups(query)
  const supported = ([key]) => fields.has(fieldKey(key)) && fieldKey(key) !== 'search'
  const filters = Object.entries(query).filter(supported)
  const alternatives = orGroups(query).map((group) =>
    group.flatMap((term) => Object.entries(term || {})).filter(supported)
  )
  if (!groups.length && !filters.length && !alternatives.length) return rows
  return rows.filter((row) => {
    if (groups.length) {
      const raw = keywordFields ? keywordFields.map((key) => row[key]) : Object.values(row)
      const cells = raw.map(cellText)
      const includes = (word) => cells.some((cell) => cell.includes(word))
      if (!groups.every((group) => group.some((terms) => terms.every(includes)))) return false
    }
    const matches = ([key, value]) => {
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
