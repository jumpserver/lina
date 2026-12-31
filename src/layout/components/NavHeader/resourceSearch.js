import {
  quotedInput,
  searchFields,
  searchValue,
  tokenize,
  validSearchValue
} from '@/components/Table/TagSearch/expression'
import {
  resourceFieldLabels,
  resourcePresentation,
  resourceTypeNames,
  workbenchAssets
} from '../../../components/Table/globalSearch.js'

function resourceQuery(input) {
  const text = input.trimStart()
  if (/^[/／]/.test(text)) return text.slice(1).trimStart()
}

export function matchingResourceTypes(input, types) {
  const word = resourceQuery(input)?.trimEnd().toLowerCase()
  if (word === undefined) return []
  if (!word) return types
  return types.filter((type) =>
    resourceTypeNames(type).some((name) => name.toLowerCase().includes(word))
  )
}

// Check the longest label first because e.g. "User group" starts with "User".
export function resourceSelection(input, types) {
  const body = resourceQuery(input)
  if (!body) return
  let match
  for (const type of types) {
    for (const label of resourceTypeNames(type)) {
      if (match && match.length >= label.length) continue
      if (body.slice(0, label.length).toLowerCase() !== label.toLowerCase()) continue
      const rest = body.slice(label.length)
      if (rest && !/^[\s:：]/.test(rest)) continue
      // Continue to accept previously saved examples with a colon after the type.
      // A leading "::" belongs to an IPv6 address, even after the type separator.
      const expression = rest.replace(/^\s*(?:[:：](?![:：]))?\s*/, '')
      match = {
        type,
        length: label.length,
        prefix: input.slice(0, input.length - expression.length),
        expression,
        editing: !!rest
      }
    }
  }
  return match
}

// Only used while a pre-catalog Core is still serving profile requests.
function legacyResources(perms = []) {
  const catalog = {}
  const named = { name: 'icontains', id: 'exact' }
  const user = { ...named, username: 'icontains' }
  const noted = { ...named, comment: 'icontains' }
  if (perms.includes('users.view_user')) catalog.User = user
  if (perms.includes('users.view_usergroup')) catalog.UserGroup = noted
  if (perms.includes('assets.view_asset')) {
    catalog.Asset = { ...named, address: 'icontains', platform: 'exact' }
  }
  if (perms.includes('accounts.view_account')) {
    catalog.Account = { ...user, asset__name: 'icontains', asset__address: 'icontains' }
  }
  if (perms.includes('perms.view_assetpermission')) catalog.AssetPermission = noted
  return catalog
}

export function searchResourceTypes(profile, router, t) {
  const catalog = profile.search_resources ?? legacyResources(profile.perms)
  return Object.entries(catalog)
    .filter(
      ([model]) =>
        router.hasRoute(model + 'Detail') ||
        (model === 'Asset' && router.hasRoute(workbenchAssets.name))
    )
    .map(([model, fields]) => ({ model, fields, ...resourcePresentation(model, router, t) }))
}

export function resourceSchema({ fields }, t) {
  const labels = resourceFieldLabels(t)
  return searchFields(
    Object.entries(fields).map(([value, operator]) => ({
      value,
      label: (labels[value] || value).trim(),
      type: value === 'id' ? 'uuid' : 'string',
      operators: [operator]
    }))
  )
}

function inputParts(prefix, text, highlights) {
  const parts = [{ text: prefix, type: 'key' }]
  let start = 0
  for (const range of highlights) {
    if (start < range.start) parts.push({ text: text.slice(start, range.start) })
    parts.push({ type: range.type, text: text.slice(range.start, range.end) })
    start = range.end
  }
  if (start < text.length) parts.push({ text: text.slice(start) })
  return parts
}

const maxFilters = 8

function validKeyword(text) {
  if (/^(AND|OR)(\s|$)/i.test(text)) return false
  // Host:port, IPv6 and URLs are common search terms in assets and accounts.
  return text
    .split(/\s+/)
    .every(
      (word) =>
        !/[:：=^]/.test(word) ||
        /^[\w.-]+:\d+$/.test(word) ||
        /^\[?[\da-f]{0,4}:[\da-f]{0,4}:/i.test(word) ||
        /^[a-z][\w+.-]*:\/\//i.test(word)
    )
}

function matchingFields(fields, value) {
  const partial = value.toLowerCase()
  return fields.filter(
    (field) =>
      field.label.toLowerCase().includes(partial) || field.value.toLowerCase().includes(partial)
  )
}

// Share list-search token boundaries, labels and colors. Only the explicitly
// supported AND subset can produce a request, including for pasted expressions.
export function resourceExpression({ prefix, expression, editing }, schema, t) {
  const text = expression.replaceAll('＝', '=')
  const { clauses, joins, highlights, blocks, error } = tokenize(text, schema)
  const parts = inputParts(prefix, expression, highlights)
  const invalid = { parts, error: t('GlobalSearch.InvalidFilter') }
  if (error || blocks || joins.some((join) => join.value !== 'AND')) return invalid
  if (!editing) return { parts, values: [resourceQuery(prefix)] }

  const filters = []
  const values = []
  let keyword = ''
  for (const clause of clauses) {
    const { field, symbol, terms, start } = clause
    if (terms.length !== 1) return invalid
    // Only normalize full-width punctuation for parsing. Preserve it inside values.
    const [term] = terms
    const raw = expression.slice(term.textStart, term.end).trimEnd()
    const value = searchValue(field, raw)
    values.push(value)
    const quoted = quotedInput(raw) !== undefined
    if (!quoted && /(?:^|\s)(?:&&|\|\|)(?:\s|$)/.test(term.text)) return invalid
    if (field === schema.keyword) {
      if (clause === clauses.at(-1) && !value) {
        if (filters.length >= maxFilters) return { parts, error: t('GlobalSearch.TooManyFilters') }
        return { parts, suggest: (prefix + expression).trimEnd() + ' ', fields: schema.fields }
      }
      if (!value || (!quoted && !validKeyword(term.text))) return invalid
      if (clause !== clauses[0]) {
        // A partial field label after AND is a suggestion, never a standalone query.
        const fields = matchingFields(schema.fields, value)
        if (clause !== clauses.at(-1) || !fields.length) return invalid
        return {
          parts,
          fields,
          values: [value],
          suggest: prefix + expression.slice(0, start).trimEnd() + ' '
        }
      }
      // Core splits ordinary keywords across fields. Keep phrase quotes for
      // both the preview and the linked list. Field filters already use one value.
      keyword = quoted ? JSON.stringify(value) : value
      continue
    }
    if (symbol !== schema.defaultSymbols.get(field.value)) return invalid
    if (!value) {
      if (clause !== clauses.at(-1)) return invalid
      return {
        parts,
        hint: symbol === '=' ? t('SearchExactPlaceholder') : t('SearchContainsPlaceholder')
      }
    }
    if (!validSearchValue(field, value)) return { parts, error: t('SearchInvalidUUID') }
    filters.push(field.value + symbol + value)
    if (filters.length > maxFilters) return { parts, error: t('GlobalSearch.TooManyFilters') }
  }

  if (filters.length < maxFilters && /\s$/.test(expression)) {
    return { parts, fields: schema.fields, suggest: prefix + expression.trimEnd() + ' AND ' }
  }
  const result = { parts, keyword, filters, values, ready: true }
  // A first word can be both a field prefix and a resource keyword. Keep both results.
  if (keyword && !filters.length && quotedInput(expression) === undefined) {
    const fields = matchingFields(schema.fields, keyword)
    if (fields.length) return { ...result, fields, suggest: prefix }
  }
  return result
}
