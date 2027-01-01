import { fieldKey, lookupOperator, positiveKey } from './fields.js'
import { compileAlternatives } from './logic.js'

// Headers own a single selection per column. Keep a multi-select together:
// it represents one set of alternatives, not several independent submissions.
export function filterTerms(query = {}) {
  return Object.entries(query)
    .filter(([key, value]) => key !== 'filter_or' && value != null && value !== '')
    .map(([key, value]) => ({
      key,
      value,
      operator: lookupOperator(key) || (Array.isArray(value) ? 'in' : 'exact')
    }))
}

function exactValues(term, field) {
  const operator = term.operator || lookupOperator(term.key) || 'exact'
  if (operator !== 'exact' && operator !== 'in') return
  const values =
    operator === 'in' && !Array.isArray(term.value)
      ? String(term.value).split(',')
      : [term.value].flat()
  const fold = field?.caseSensitive?.exact === false || field?.type === 'boolean'
  return values.map((value) => (fold ? String(value).toLowerCase() : String(value)))
}

// A user can have several roles/groups and an asset several protocols. An
// exact lookup does not imply that the underlying relation is single-valued.
function singleValued(key, field) {
  if (field?.conjoined) return false
  return (
    key === 'id' ||
    field?.tree ||
    field?.multiple === false ||
    ['boolean', 'choice', 'labeled_choice'].includes(field?.type) ||
    field?.suggestions?.kind === 'platform' ||
    (field?.suggestions?.value === key && !field.suggestions.url)
  )
}

function matchesRule(term, query) {
  const value = query?.[term.key]
  if (value == null || value === '') return false
  return exactValues(term)?.every((item) => item === String(value))
}

function constraint(term, fields) {
  const key = fieldKey(term.key)
  const field = fields.get(key)
  return {
    key: field?.exclude ? positiveKey(key) : key,
    field,
    values: exactValues(term, field),
    term
  }
}

function contradicts(current, next, rules) {
  const { term: left, values: before, field } = current
  const { term: right, values: after } = next
  if (current.key !== next.key) {
    return rules.some(
      ({ filter, conflicts }) =>
        (matchesRule(left, filter) && matchesRule(right, conflicts)) ||
        (matchesRule(right, filter) && matchesRule(left, conflicts))
    )
  }
  if (left.node && right.node) return left.node.id !== right.node.id
  if (!before || !after) return false
  if (left.displayName && right.displayName && left.displayName !== right.displayName) return false
  if (!!field?.exclude !== !!next.field?.exclude) {
    const [included, excluded] = field?.exclude ? [after, before] : [before, after]
    return included.every((value) => excluded.includes(value))
  }
  // A time window (e.g. 30 or 60 days without login) has just one
  // parameter, even if it can be chosen from two separate controls.
  const when = field?.scope?.when
  if (when != null && before.includes(when) && after.includes(when)) return true
  return (
    !field?.exclude &&
    singleValued(current.key, field) &&
    !before.some((value) => after.includes(value))
  )
}

// A keyword or one branch of a new OR cannot invalidate an existing filter.
export function conflictsWith(incoming, fields, rules = []) {
  const { members } = compileAlternatives(incoming)
  const required = incoming
    .filter((term) => term.key !== 'search' && !members?.has(term))
    .map((term) => constraint(term, fields))
  return (term) => {
    if (!required.length || term.key === 'search') return false
    const current = constraint(term, fields)
    return required.some((next) => contradicts(current, next, rules))
  }
}
