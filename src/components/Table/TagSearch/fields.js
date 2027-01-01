import { isValidIPAddress } from '../../../utils/ip.js'

// Resolve list capabilities once for the editor, table headers and applied
// conditions. A displayed alias always keeps its original API parameter.
const lookup = /__(exact|in|icontains|icontains_any|icontains_all|startswith)$/
const symbols = { icontains: ':', exact: '=', startswith: '^' }
const modes = { ':': 'icontains', '=': 'exact', '^': 'startswith' }
export const multi = { icontains: 'icontains_any', exact: 'in' }
// Shared display order for the editor, field shortcuts and search help.
export const listOperators = { IN: 'in', ALL: 'icontains_all', ANY: 'icontains_any' }

export const lookupOperator = (key) => key.match(lookup)?.[1]
export const fieldKey = (key) => key.replace(lookup, '')

export function matchesOption(word, ...values) {
  const query = word.toLowerCase()
  return values.some((value) => value != null && String(value).toLowerCase().includes(query))
}

export function orGroups(query) {
  if (!query.filter_or) return []
  try {
    const groups = JSON.parse(query.filter_or)
    return Array.isArray(groups) && groups.every(Array.isArray) ? groups : []
  } catch {
    return []
  }
}
// Only use the convention for fields the server marks as exclusions.
export const positiveKey = (key) => key.replace(/^exclude_|_not$/, '')

// Positive and exclude variants advertised by the list share a control.
// Independent parameters such as exclude_spm keep their own identities.
export function conflictKeys(keys, fields = []) {
  const result = new Set(keys.map(fieldKey))
  for (const field of fields) {
    if (field.exclude !== true) continue
    const positive = positiveKey(field.value)
    if (positive === field.value) continue
    if (result.has(positive)) result.add(field.value)
    if (result.has(field.value)) result.add(positive)
  }
  return [...result]
}

export function fieldKeys(query, fields) {
  const keys = Object.keys(query).filter((key) => key !== 'filter_or')
  for (const group of orGroups(query)) {
    for (const term of group) keys.push(...Object.keys(term || {}))
  }
  return conflictKeys(keys, fields)
}
export const isChoice = (field) =>
  Boolean(field.children?.length) || ['boolean', 'choice', 'labeled_choice'].includes(field.type)

export function operators(field) {
  const explicit = lookupOperator(field.value)
  if (explicit) return [explicit]
  if (field.value === 'id') {
    // An ID is always an exact value. Multiple IDs require an advertised IN lookup.
    if (!Array.isArray(field.operators)) return ['exact']
    return ['exact', 'in'].filter((op) => field.operators.includes(op))
  }
  if (Array.isArray(field.operators)) return field.operators
  // Only use contains for an exclusion if its own filter advertises it.
  return field.exclude || isChoice(field)
    ? ['exact', 'in']
    : [...Object.keys(symbols), 'icontains_any', 'icontains_all', 'in']
}

export function matchingModes(field) {
  const supported = operators(field)
  return Object.keys(symbols)
    .filter(
      (op) =>
        supported.includes(op) ||
        (multi[op] && supported.includes(multi[op])) ||
        (op === 'icontains' && supported.includes('icontains_all'))
    )
    .map((operator) => ({ operator, symbol: symbols[operator] }))
}

// Never infer a multi-value lookup from its single-value counterpart. In
// particular, multiple IDs, choices and custom filters are opt-in per field.
export function multiValueModes(field) {
  if (field.multiple === false || field.tree || field.exclude || field.value === 'search') return []
  const supported = operators(field)
  return Object.entries(listOperators)
    .filter(([, operator]) => supported.includes(operator))
    .map(([symbol, operator]) => ({ symbol, operator }))
}

export function modeFor(field, symbol) {
  if (field.value === 'search') return 'icontains'
  if (Object.hasOwn(listOperators, symbol)) return listOperators[symbol]
  if (symbol !== ':') return modes[symbol]
  return matchingModes(field)[0]?.operator || 'icontains'
}

export function canRepeat(field, mode) {
  if (field.value === 'search') return operators(field).includes('icontains_all')
  if (mode === 'in') mode = 'exact'
  if (field.conjoined && mode === 'exact') return true
  if (field.custom || isChoice(field) || mode === 'exact' || lookup.test(field.value)) return false
  return mode === 'startswith' || operators(field).includes('icontains_all')
}

export function canOr(field, mode) {
  return field.multiple !== false && operators(field).includes(multi[mode])
}

// A quoted comma is data for a scalar lookup. Some custom filters always
// consume CSV, even when a single alternative is selected.
export function acceptsComma(field, mode) {
  const supported = operators(field)
  return (
    field.value !== 'search' &&
    !field.conjoined &&
    supported.includes(mode) &&
    Object.hasOwn(symbols, mode) &&
    !(field.custom && (supported.includes('in') || supported.includes('icontains_any')))
  )
}

export function scalarWithComma({ operator, value }) {
  return Object.hasOwn(symbols, operator) && typeof value === 'string' && /[,，]/u.test(value)
}

export function conditionValues(tag) {
  if (typeof tag.value !== 'string' || tag.literal || scalarWithComma(tag)) return [tag.value]
  return tag.value.split(/[,，]/u)
}

export function valueLimit(field) {
  if (field?.multiple === false) return 1
  return field?.maxValues ?? Infinity
}

export function fieldSymbol(key, operator) {
  if (key === 'id' || operator === 'in') return '='
  return symbols[operator] || ':'
}

// The editor accepts labels and API aliases. A duplicate label must never
// silently resolve to a different field or choice on the next submission.
function registerLabel(names, item) {
  const base = String(item.label ?? '').trim() || String(item.value)
  let label = base
  let number = 1
  while (names.has(label.toLowerCase()) && names.get(label.toLowerCase()) !== item) {
    label = base + ' (' + ++number + ')'
  }
  names.set(label.toLowerCase(), item)
  return label
}

function searchNames(items, reserved = []) {
  const names = new Map(
    [...items, ...reserved].map((item) => [String(item.value).toLowerCase(), item])
  )
  const labels = new Map()
  for (const item of items) labels.set(String(item.value), registerLabel(names, item))
  return { names, labels }
}

// Keep the resource ID after its identifying fields. Search metadata supplies
// list-specific names (e.g. user/asset/account on sessions). Do not reorder
// related IDs or change the aliases used to parse a query.
function orderResourceId(fields, searchFields = []) {
  const index = fields.findIndex((field) => field.value === 'id')
  if (index < 0 || fields.length < 2) return
  const [id] = fields.splice(index, 1)
  const basic = new Set([
    'name',
    'display_name',
    'username',
    'email',
    'phone',
    'address',
    'ip',
    'hostname',
    'title',
    'alias',
    'code',
    'key',
    'value',
    ...searchFields.map((field) => field.name)
  ])
  const end = fields.findIndex(({ value, type }) => {
    if (type === 'boolean') return true
    return !basic.has(value) && !(value.endsWith('_id') && basic.has(value.slice(0, -3)))
  })
  fields.splice(end > 0 ? end : fields.length, 0, id)
}

function withChoices(field) {
  // A remote result page is only a set of suggestions. Do not turn text
  // filters into closed enums or lose the values of already selected terms.
  const { catalogue, children } = field
  const items = catalogue?.items || children
  if (!items?.length && !catalogue?.selected.size) return field
  const visible = new Map(items.map((item) => [String(item.value), item]))
  const values = [...visible.values()]
  if (!catalogue) return { ...field, children: values, choiceNames: searchNames(values) }
  const known = new Map(catalogue.selected)
  for (const [key, item] of visible) {
    if (!known.has(key)) known.set(key, item)
  }
  return { ...field, candidates: values, choiceNames: searchNames([...known.values()]) }
}

export function keywordField(config = {}) {
  const operators = config.operators || ['icontains_any', 'icontains_all']
  return {
    value: 'search',
    operators,
    allowOr: config.allow_or === true && operators.includes('icontains_any')
  }
}

export function searchFields(options, config = {}) {
  const fields = []
  const defaultSymbols = new Map()
  for (const field of options) {
    if (field.value === 'search') continue
    const [mode] = matchingModes(field)
    if (!mode) continue
    fields.push(withChoices(field))
    defaultSymbols.set(field.value, mode.symbol)
  }
  const keyword = keywordField(config)
  // Pair only advertised counterparts. Keep both API keys available to the
  // parser and to existing saved searches, but offer one field in the menu.
  const byKey = new Map(fields.map((field) => [field.value, field]))
  const pairs = new Map()
  for (const field of fields) {
    if (field.exclude !== true) continue
    const positive = positiveKey(field.value)
    if (positive === field.value) continue
    if (!byKey.has(positive) || byKey.get(positive).exclude) continue
    pairs.set(positive, field.value)
    pairs.set(field.value, positive)
  }
  const { names, labels } = searchNames(fields, [keyword])
  for (const field of fields) {
    const positive = pairs.get(field.value)
    if (!field.exclude || !positive) continue
    labels.set(field.value, labels.get(positive))
  }
  // Display options share the wire key. Only their label, validation and
  // stable display name differ, including after a language change.
  const visible = []
  for (const field of fields) {
    if (field.exclude && pairs.has(field.value)) continue
    if (!field.displayOptions?.length) {
      visible.push(field)
      continue
    }
    for (const option of field.displayOptions) {
      let variant = {
        ...field,
        displayName: option.name,
        label: option.label,
        type: option.type || field.type,
        operators: option.operators || field.operators,
        allowExclude: option.allow_exclude === true
      }
      if (field.catalogue !== option.catalogue) {
        delete variant.choiceNames
        delete variant.candidates
        variant.catalogue = option.catalogue
        variant = withChoices(variant)
      }
      const [mode] = matchingModes(variant)
      if (!mode) continue
      variant.defaultSymbol = mode.symbol
      variant.label = registerLabel(names, variant)
      const negative = pairs.get(field.value)
      if (negative && variant.allowExclude) labels.set(negative, variant.label)
      visible.push(variant)
    }
  }
  orderResourceId(visible, config.fields || [])
  // Normalizing case can change the number of code units (e.g. Turkish İ).
  // Offsets in the editor always refer to the original, displayed text.
  const lengths = new Set([...names.keys()].map((name) => name.length))
  for (const field of visible) {
    if (field.displayName) lengths.add(field.label.length)
  }
  for (const label of labels.values()) lengths.add(label.length)
  return {
    fields: visible,
    byKey,
    pairs,
    keyword,
    names,
    labels,
    defaultSymbols,
    keyLengths: [...lengths].sort((a, b) => b - a)
  }
}

// Date.parse accepts bare numbers as years and normalizes dates such as
// February 30. Validate the calendar day before applying a time or offset.
function validCalendarValue(text, withTime) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](.+))?$/.exec(text)
  if (!match || match[1] === '0000') return false
  const [, year, month, day, time] = match
  const date = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-')
  const parsed = new Date(date)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return false
  return !time || (withTime && Number.isFinite(Date.parse(date + 'T' + time)))
}

// Validate only the types that the current list advertises. IDs in other
// tables can be integers or strings instead of UUIDs.
export function validSearchValue(field, value, operator = 'exact') {
  if (!['number', 'string', 'boolean'].includes(typeof value)) return false
  const text = String(value).trim()
  if (!text) return false
  const exact = operator === 'exact' || operator === 'in'
  if (field?.ipProtocol && exact) return isValidIPAddress(text, field.ipProtocol)
  if (field?.protocolPairs || field?.positivePortProtocols) {
    return validProtocol(text, exact, field.positivePortProtocols)
  }
  switch (field?.type) {
    case 'uuid':
      return /^(?:[a-f\d]{32}|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i.test(text)
    case 'integer':
      return (field.displayName || field.name || field.value) === 'id'
        ? /^\d+$/.test(text)
        : /^[+-]?\d+$/.test(text)
    case 'number':
      return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) && Number.isFinite(Number(text))
    case 'date':
    case 'datetime':
      return validCalendarValue(text, field.type === 'datetime')
    default:
      return true
  }
}

function validProtocol(text, exact, positivePorts) {
  const [protocol, port] = text.split('/', 2).map((part) => part.trim())
  if (text.includes(':') || text.includes('：') || text.indexOf('/') !== text.lastIndexOf('/')) {
    return false
  }
  if (port === undefined) return true
  // A partial lookup such as /22 or ssh/0 can match part of an endpoint.
  if (!port) return !exact && !!protocol
  if (!/^[0-9]{1,5}$/.test(port) || Number(port) > 65535) return false
  if (!exact) return true
  return !!protocol && (Number(port) !== 0 || !positivePorts?.includes(protocol.toLowerCase()))
}

export function displayOption(field, condition) {
  const options = field?.displayOptions
  if (!options?.length) return
  // Routes and old presets only contain the original parameter and value.
  return (
    options.find((item) => item.name === condition.displayName) ||
    options.find((item) => item.name === 'id' && validSearchValue(item, condition.value)) ||
    options[0]
  )
}
