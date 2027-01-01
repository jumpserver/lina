import { compileAlternatives, expressionLogic, logicalBlocks } from './logic.js'
import {
  acceptsComma,
  canOr,
  canRepeat,
  conditionValues,
  displayOption,
  fieldSymbol,
  isChoice,
  listOperators,
  modeFor,
  multi,
  multiValueModes,
  operators,
  scalarWithComma,
  validSearchValue,
  valueLimit
} from './fields.js'
import { unquoteValue } from './keywords.js'

// Public entry point for list search. Keep existing consumers of the parser
// independent of how metadata, keyword batches and local filtering are split.
export {
  canOr,
  canRepeat,
  conflictKeys,
  displayOption,
  fieldKey,
  fieldKeys,
  isChoice,
  keywordField,
  matchingModes,
  operators,
  positiveKey,
  searchFields,
  validSearchValue
} from './fields.js'
export { keywordBatches, quotedKeyword } from './keywords.js'
export { filterStaticRows } from './staticRows.js'

export const commandPrefix = '>'
export const searchHelpCommand = commandPrefix + '?'

// Normalize only the operator being read. Punctuation in names and values is literal.
const fullWidthSymbols = new Map([
  ['－', '-'],
  ['—', '-'],
  ['——', '-'],
  ['……', '^'],
  ['＝', '='],
  ['：', ':'],
  ['＾', '^']
])

export function matchSymbol(char) {
  return fullWidthSymbols.get(char) ?? char
}

// Require whitespace so name=ANY(prod) and name:IN(test) keep their literal values.
const listSuffix = /\s+(any|all|in)[(（]/iy

function listAt(text, end, field, modifier) {
  listSuffix.lastIndex = end
  const list = listSuffix.exec(text)
  if (!list) return
  const symbol = list[1].toUpperCase()
  return {
    symbol,
    valueStart: listSuffix.lastIndex,
    invalid: !!modifier || !multiValueModes(field).some((item) => item.symbol === symbol)
  }
}

function singleMatch(field, modifier, separator, schema) {
  const negative =
    modifier === '-' &&
    !field.exclude &&
    field.allowExclude !== false &&
    schema.pairs.get(field.value)
  return {
    field: negative ? schema.names.get(negative.toLowerCase()) : field,
    symbol: modifier === '^' ? '^' : separator,
    invalid:
      (modifier === '^' && separator !== ':') ||
      (modifier === '-' && (!negative || separator === '^'))
  }
}

// The editor, highlighter and submit path share offsets in the original text.
function fieldAt(text, start, schema) {
  const first = matchSymbol(text[start])
  const modifier = ['-', '^'].includes(first) ? first : ''
  const keyStart = start + modifier.length
  for (const length of schema.keyLengths) {
    const end = keyStart + length
    const separator = matchSymbol(text[end])
    if (!separator || !/[:=^\s]/u.test(separator)) continue
    const field = schema.names.get(text.slice(keyStart, end).toLowerCase())
    // "search" is the API key for free text, never an attribute in the editor.
    if (!field || field.value === 'search') continue
    if (':=^'.includes(separator)) {
      return {
        ...singleMatch(field, modifier, separator, schema),
        keyStart,
        end,
        valueStart: end + 1
      }
    }
    const list = listAt(text, end, field, modifier)
    if (list) return { field, keyStart, end, ...list }
  }
}

// Negation is independent of the comparison selected for the reverse filter.
export function fieldSyntax(symbol, excluded = false) {
  if (Object.hasOwn(listOperators, symbol)) return { prefix: '', separator: ' ' + symbol + '(' }
  return {
    prefix: excluded ? '-' : symbol === '^' ? '^' : '',
    separator: symbol === '=' ? '=' : ':'
  }
}

// Only the editor accepts alternative delimiters. Stored searches and request
// parameters continue to use the existing double-quoted format.
const quotePairs = { '"': '"', "'": "'", '“': '”', '‘': '’', '＂': '＂', '＇': '＇' }

function apostrophe(text, index) {
  return (
    /['’]/u.test(text[index]) &&
    /\p{L}/u.test(text[index - 1] || '') &&
    /\p{L}/u.test(text[index + 1] || '')
  )
}

function quoteEnd(text, start) {
  const close = quotePairs[text[start]]
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++
    else if (text[i] === close && !apostrophe(text, i)) return i
  }
  return -1
}

export function quotedInput(text) {
  if (!quotePairs[text[0]] || quoteEnd(text, 0) !== text.length - 1) return
  const close = text.at(-1)
  return text
    .slice(1, -1)
    .replace(/\\(.)/gu, (raw, char) => (char === close || char === '\\' ? char : raw))
}

export function quoteValue(text, keywordSchema) {
  // Quoting a keyword turns it into a phrase. Only protect field syntax the
  // editor would actually parse, including after a space in a multi-word value.
  const looksLikeField = /(?:^|\s)\S+[:：=＝^＾]/u.test(text)
  const needsQuotes =
    looksLikeField &&
    (!keywordSchema || tokenize(text, keywordSchema).highlights.some((part) => part.type === 'key'))
  return needsQuotes ||
    quotePairs[text[0]] ||
    hasOpenKeywordQuote(text) ||
    /[\u0060"“＂,，()（）]|(?:^|\s)(?:AND|OR)(?:\s|$)/i.test(text)
    ? JSON.stringify(text)
    : text
}

// A pasted name and port can also be separated by a space, dash or colon.
function protocolValue(value) {
  // Prefer an explicit slash. Never reinterpret the minus in ssh:-2 as
  // a separator and turn a negative port into a positive one.
  const slash = value.lastIndexOf('/')
  if (slash !== -1) {
    return value.slice(0, slash).trimEnd() + '/' + value.slice(slash + 1).trimStart()
  }
  const colon = Math.max(value.lastIndexOf(':'), value.lastIndexOf('：'))
  if (colon !== -1) {
    const port = value.slice(colon + 1).trim()
    if (/^\d+$/u.test(port)) return value.slice(0, colon).trimEnd() + '/' + port
    if (/^[+-]\s*\d+$/u.test(port)) return value
    // A colon can belong to the name in a pasted label like custom:db-2222.
  }
  const suffix = /([-–—\s])(\d+)$/u.exec(value)
  if (!suffix) return value
  let name = value.slice(0, suffix.index).trimEnd()
  if (!suffix[1].trim()) name = name.replace(/[-–—]$/u, '').trimEnd()
  return name ? name + '/' + suffix[2] : value
}

export function searchValue(field, text, plain = false) {
  const value = plain ? text : (quotedInput(text) ?? unquoteValue(text))
  return field.protocolPairs ? protocolValue(value) : value
}

// Protocol keys are case-insensitive. Pairs like SSH:22 already identify the
// endpoint, unlike translated labels such as "ClickHouse Native/9000".
export function isProtocolPair(field, value) {
  return field.protocolPairs && /^[a-z0-9_]+\/\d+$/i.test(value)
}

function submittedValue(field, mode, raw, choice) {
  if (!choice) return mode === 'in' && isProtocolPair(field, raw) ? raw.toLowerCase() : raw
  const value = String(choice.value)
  // Suggestions whose names are already wire values preserve typed casing.
  return field.catalogue?.namesOnly && raw.toLowerCase() === value.toLowerCase() ? raw : value
}

export function choiceFor(field, text, plain = false) {
  return field.choiceNames?.names.get(searchValue(field, text, plain).toLowerCase())
}

// A previous exact search may have cached a label and its API value.
// Neither can replace a keyword in ANY or ALL, including when reopening a chip.
export function matchChoiceNames(field, operator, multiMatch) {
  if (multiMatch && operator !== 'in' && field.catalogue) return
  return field.choiceNames
}

// A lone quote belongs to the search text, including any surrounding syntax.
// An apostrophe inside a name such as O'Connor is part of the field value.
export function hasOpenKeywordQuote(text) {
  const first = text.search(/["'“”‘’＂＇]/u)
  if (first < 0) return false
  if (quotePairs[text[first]] && !text.slice(0, first).trim()) return quoteEnd(text, first) < 0
  return !apostrophe(text, first) && !/["'“”‘’＂＇]/u.test(text.slice(first + 1))
}

// Recognize a keyword group as soon as the first join is entered. A single
// parenthesized keyword like "(prod)" is still an ordinary search term.
function startsKeywordGroup(text, next) {
  return (
    /[()（）]/.test(text[next] || '') ||
    /[)）]\s+(?:AND|OR)\s+/i.test(text) ||
    /^[^()（）]*\s(?:AND|OR)(?=\s|$)/i.test(text.slice(next))
  )
}

const backtick = '`'
const doubleQuote = (char) => char === '"' || char === '“' || char === '＂'

// An expression is an explicit opt-in for the whole draft. Ignore backticks
// inside quoted values. Keep the original offsets for highlighting and errors.
function expressionBounds(text, quotes) {
  if (typeof text !== 'string') return
  const first = text.search(/\S/u)
  if (text[first] !== backtick) return
  const last = text.trimEnd().length - 1
  if (last <= first || text[last] !== backtick) return
  for (let i = first + 1; i < last; i++) {
    if (text[i] === backtick) return
    if (doubleQuote(text[i])) {
      const end = quoteEnd(text, i)
      quotes?.push({ start: i, end: end < 0 ? last : end })
      if (end < 0) return
      i = end
    }
  }
  return { first, last }
}

export function isSearchExpression(text) {
  return !!expressionBounds(text)
}

// The editor trusts menu completions and restored conditions, never the
// spelling of a potential operator. The standalone parser still accepts the
// full grammar for explicit expressions and examples in the search guide.
export function draftExpression(text, spans = []) {
  const quotes = []
  const bounds = !spans.some((span) => span.kind === 'literal') && expressionBounds(text, quotes)
  if (bounds) {
    const { first, last } = bounds
    // Keep native caret offsets, but end every editable range before the closing tick.
    const source = ' '.repeat(first + 1) + text.slice(first + 1, last)
    return { source, options: { expression: true }, first, last, quotes }
  }
  const syntax = new Map(spans.map((span) => [span.start, span]))
  return { source: text, options: { syntax }, quotes }
}

// A quoted part can be adjacent to unquoted text, e.g. name:dev"A OR B".
// Strip only the enclosing quotes, leaving any escaped punctuation intact.
function expressionValue(text) {
  if (quotedInput(text) != null) return text
  let from = 0
  let value = ''
  for (let i = 0; i < text.length; i++) {
    if (!doubleQuote(text[i])) continue
    const end = quoteEnd(text, i)
    if (end < 0) break
    value += text.slice(from, i) + quotedInput(text.slice(i, end + 1))
    from = end + 1
    i = end
  }
  return from ? JSON.stringify(value + text.slice(from)) : text
}

// Whitespace only starts a new clause before a known field or an explicit AND.
// In particular, commands, URLs, IPv6 addresses and spaces inside text are values.
export function tokenize(text, schema, { syntax, expression, caret } = {}) {
  const clauses = []
  const highlights = []
  const joins = []
  let current
  let blocks = 0
  let block = 0
  let literalDepth = 0
  let error
  function begin(start, field = schema.keyword, symbol = ':', valueStart = start) {
    const mode = modeFor(field, symbol)
    current = {
      start,
      block,
      field,
      // A colon follows the reverse field's own capabilities, not the
      // positive field's. Resolve exact-only exclusions without changing the draft.
      symbol: field.exclude && symbol === ':' && mode === 'exact' ? '=' : symbol,
      mode,
      valueStart,
      terms: [{ start: valueStart }]
    }
    clauses.push(current)
  }
  function finish(end) {
    if (!current || current.closeAt != null || current.listEnd != null) return
    current.end = end
    const term = current.terms.at(-1)
    term.end = end
    const raw = text.slice(term.start, end)
    term.text = raw.trim()
    term.textStart = term.start + raw.length - raw.trimStart().length
    if (term.text) {
      if (expression) term.input = expressionValue(term.text)
      if (syntax && !current.list) term.plain = syntax.get(term.textStart)?.kind !== 'words'
      const start = term.textStart
      highlights.push({ start, end: start + term.text.length, type: 'value' })
    }
  }
  function nextTerm(pos) {
    finish(pos)
    highlights.push({ start: pos, end: pos + 1, type: current.list ? 'operator' : 'join' })
    current.terms.push({ start: pos + 1 })
  }
  // List parentheses are local to the comparison. They never consume a
  // logical group, and AND/OR within an item are ordinary value text.
  function readList(key) {
    current.list = true
    let pos = key.valueStart
    while (pos < text.length) {
      const char = text[pos]
      if (char === ')' || char === '）') {
        finish(pos)
        current.listEnd = pos
        current.end = pos + 1
        highlights.push({ start: pos, end: pos + 1, type: 'operator' })
        return pos + 1
      }
      if (char === ',' || char === '，') nextTerm(pos)
      else if (
        (expression && doubleQuote(char)) ||
        (quotePairs[char] && !text.slice(current.terms.at(-1).start, pos).trim())
      ) {
        pos = quoteEnd(text, pos)
        if (pos < 0) break
      }
      pos++
    }
    error ||= 'SearchInvalidExpression'
    return text.length
  }
  function addJoin(start, end, value) {
    joins.push({ start, end, value, block, implicit: start === end })
    if (start !== end) highlights.push({ start, end, type: 'join' })
  }
  function separate(pos) {
    if (!current) return
    const term = current.terms.at(-1)
    if (current.closeAt == null && !current.list && !text.slice(term.start, pos).trim()) {
      if (current.terms.length > 1) {
        if (!term.or) error ||= 'SearchUnsupportedOr'
        current.terms.pop()
        return
      }
      if (current.start === current.valueStart) return clauses.pop().openAt
    }
    finish(pos)
    addJoin(pos, pos, 'AND')
  }
  const joinPattern = /(AND|OR|ALL)(?=\s|$|[)）])/iy
  const keywordAfterOr = /\s*(?:[(（]\s*)?search[:：]/iy
  let pos = syntax?.size === 0 ? text.length : 0
  while (pos < text.length) {
    const char = text[pos]
    const token = syntax?.get(pos)
    const group = !syntax || token?.kind === 'group'
    const opening = group && (char === '(' || char === '（')
    const closing = group && (char === ')' || char === '）')
    if (block && closing && !literalDepth) {
      finish(pos)
      current.closeAt = pos
      highlights.push({ start: pos, end: pos + 1, type: 'operator' })
      block = 0
      pos++
      continue
    }
    const boundary = !pos || /\s/.test(text[pos - 1]) || current?.openAt === pos - 1
    if (boundary && !/\s/.test(char)) {
      joinPattern.lastIndex = pos
      // A colon is ordinary text unless this list advertises the field or its label.
      const key = (!syntax || token?.kind === 'field') && fieldAt(text, pos, schema)
      let join = current && (!syntax || token?.kind === 'join') && joinPattern.exec(text)
      // "all" is a shorthand for OR only after a complete, repeatable
      // choice. It remains ordinary text in keywords and free-form values.
      if (join && join[1].toUpperCase() === 'ALL') {
        const value = text.slice(current.terms.at(-1).start, pos).trim()
        if (!canOr(current.field, current.mode) || !choiceFor(current.field, value)) join = null
      }
      if (key && (!syntax || key.valueStart === token.end)) {
        const openAt = separate(pos)
        if (key.invalid) error ||= 'SearchInvalidExpression'
        if (key.keyStart > pos) highlights.push({ start: pos, end: key.keyStart, type: 'operator' })
        highlights.push(
          { start: key.keyStart, end: key.end, type: 'key' },
          { start: key.end, end: key.valueStart, type: 'operator' }
        )
        begin(pos, key.field, key.symbol, key.valueStart)
        current.keyStart = key.keyStart
        current.fieldEnd = key.end
        if (openAt != null) current.openAt = openAt
        pos = Object.hasOwn(listOperators, key.symbol) ? readList(key) : key.valueStart
        continue
      }
      if (opening) {
        const next = pos + 1 + text.slice(pos + 1).match(/^\s*/u)[0].length
        const pending = joins.at(-1)
        const afterJoin = pending && !text.slice(pending.end, pos).trim()
        // While completing the first field, the group may contain only "(na".
        // Submitting still recognizes groups from their actual fields and joins.
        const editingGroup =
          expression &&
          caret > pos &&
          !text.slice(0, pos).trim() &&
          !/[)）]/u.test(text.slice(next, caret))
        if (
          syntax ||
          editingGroup ||
          afterJoin ||
          fieldAt(text, next, schema) ||
          (!text.slice(0, pos).trim() && startsKeywordGroup(text, next))
        ) {
          if (block) {
            error = 'SearchNestedGroup'
          } else {
            separate(pos)
            block = ++blocks
            const previous = clauses.at(-1)
            const inherited =
              afterJoin &&
              pending.value === 'OR' &&
              previous &&
              previous.field === current.field &&
              canOr(previous.field, previous.mode)
            begin(
              pos + 1,
              inherited ? previous.field : schema.keyword,
              inherited ? previous.symbol : ':'
            )
            current.openAt = pos
            if (inherited) {
              current.inherited = true
              current.terms[0].or = true
            }
            highlights.push({ start: pos, end: pos + 1, type: 'operator' })
            pos++
            continue
          }
        }
      }
      if (join && current) {
        const previous = current
        finish(pos)
        const end = joinPattern.lastIndex
        const value = join[1].toUpperCase() === 'AND' ? 'AND' : 'OR'
        addJoin(pos, end, value)
        // Keep quoted alternatives separate until we know their actual values.
        // A literal phrase or comma cannot be packed into a pipe or CSV list.
        const phrase =
          previous.field.allowOr &&
          (previous.field === schema.keyword || canOr(previous.field, previous.mode)) &&
          (syntax
            ? previous.field === schema.keyword
            : quotedInput(previous.terms.at(-1).text) != null ||
              quotePairs[text.slice(end).trimStart()[0]])
        // A free-text arm after a named field keeps its scope and the entire
        // text, including a typed "search:". Ordinary same-field OR still works.
        keywordAfterOr.lastIndex = end
        const continueField =
          value === 'OR' &&
          !token?.keywordJoin &&
          (syntax || previous.field === schema.keyword || !keywordAfterOr.test(text))
        if (continueField && !previous.list && previous.closeAt == null && !phrase) {
          previous.terms.push({ start: end, or: true })
        } else if (continueField && canOr(previous.field, previous.mode)) {
          begin(end, previous.field, previous.symbol)
          current.inherited = true
          current.terms[0].or = true
        } else begin(end)
        pos = end
        continue
      }
    }
    if (current?.listEnd != null) {
      if (!/\s/u.test(char)) error ||= 'SearchInvalidExpression'
      pos++
      continue
    }
    if (current?.closeAt != null && !/\s/u.test(char)) error ||= 'SearchInvalidExpression'
    if (block && opening) {
      error = 'SearchNestedGroup'
      literalDepth++
    }
    if (block && closing) literalDepth--
    if (!current) begin(pos)
    if ((!syntax || token?.kind === 'join') && (char === ',' || char === '，')) {
      nextTerm(pos)
    } else if (
      (expression && doubleQuote(char)) ||
      (!syntax && quotePairs[char] && !text.slice(current.terms.at(-1).start, pos).trim())
    ) {
      const end = quoteEnd(text, pos)
      if (end < 0) {
        error ||= 'SearchInvalidExpression'
        break
      }
      pos = end
    }
    pos++
  }
  if (!current) begin(0)
  finish(text.length)
  return {
    clauses,
    highlights,
    joins,
    blocks,
    error: error || (block ? 'SearchInvalidExpression' : null)
  }
}

// Stored searches predate some of the validation in the editor. Check the
// entire submission as a unit, including values such as false and zero.
export function validSearchConditions(conditions, fields) {
  return (
    Array.isArray(conditions) &&
    conditions.length > 0 &&
    conditions.every((tag) => {
      if (!tag || typeof tag.key !== 'string' || !tag.key.trim()) return false
      const field = fields?.get(tag.key)
      if (tag.key === 'search' && field && !operators(field).length) return false
      if (tag.literal) {
        return tag.key === 'search' && typeof tag.value === 'string' && !!tag.value.trim()
      }
      if (fields && !field && tag.key !== 'search' && !tag.node) return false
      const display = displayOption(field, tag)
      if (fields && tag.displayName && display?.name !== tag.displayName) return false
      if (fields && tag.scopeValue != null) {
        const scope = field?.scope
        if (!scope?.choices.some((item) => item.value === String(tag.scopeValue))) return false
        if (scope.when != null && scope.when !== String(tag.value).toLowerCase()) return false
      }
      if (
        field &&
        tag.operator &&
        !(display?.operators || operators(field)).includes(tag.operator)
      ) {
        return false
      }
      if (fields && tag.orGroup && !field?.allowOr) return false
      if (
        tag.logic &&
        (!Number.isInteger(tag.logic.block) ||
          !['AND', 'OR'].includes(tag.logic.inner) ||
          !['AND', 'OR'].includes(tag.logic.outer))
      ) {
        return false
      }
      if (field && scalarWithComma(tag) && !acceptsComma(display || field, tag.operator)) {
        return false
      }
      const values = conditionValues(tag)
      if (values.length > valueLimit(field)) return false
      return values.every(
        (value) =>
          validSearchValue(display || field, value, tag.operator) &&
          (!field?.children?.length ||
            field.children.some((item) => String(item.value) === String(value)))
      )
    }) &&
    !validateAlternatives(conditions, fields)
  )
}

function validateAlternatives(conditions, fields) {
  const { error, members } = compileAlternatives(conditions)
  if (error) return error
  if (fields) {
    for (const tag of members) {
      if (!fields.get(tag.key)?.allowOr) return 'SearchUnsupportedOr'
    }
  }
}

function invalidValueMessage(field) {
  if (field.ipProtocol) return 'SearchInvalidIP'
  if (field.protocolPairs) return 'SearchInvalidProtocol'
  if (field.type === 'uuid') return 'SearchInvalidUUID'
  return 'SearchInvalidExpression'
}

function literalKeyword(text, { syntax, expression } = {}) {
  if (syntax) return syntax.size === 0 ? text : undefined
  if (!expression && hasOpenKeywordQuote(text)) return text
  return quotedInput(text.trim())
}

export function parseExpression(text, schema, options) {
  const literal = literalKeyword(text, options)
  if (literal != null) {
    if (!literal.trim()) return { error: 'SearchInvalidExpression' }
    if (!operators(schema.keyword).length) return { error: 'SearchUnknownField' }
    return {
      conditions: [{ key: 'search', operator: 'icontains_any', value: literal, literal: true }]
    }
  }
  // Only brackets visible in the submitted expression determine its grouping.
  const tokens = tokenize(text, schema, options)
  if (tokens.error) return { error: tokens.error }
  const grouping = expressionLogic(tokens)
  if (grouping.error) return grouping
  const { logic } = grouping
  const conditions = []
  for (const [index, { field, terms, mode, symbol, list }] of tokens.clauses.entries()) {
    const key = field.value
    if (key === 'search' && !operators(field).length) return { error: 'SearchUnknownField' }
    if (key === 'search' && symbol !== ':') return { error: 'SearchInvalidExpression', field }
    const phrase =
      key === 'search' &&
      terms.length === 1 &&
      (terms[0].plain
        ? /[\s,，|"]/.test(terms[0].text)
        : quotedInput(terms[0].input ?? terms[0].text) != null)
    const choices = matchChoiceNames(field, mode, list)
    const values = new Set()
    for (const term of terms) {
      const raw = searchValue(field, term.input ?? term.text, term.plain)
      if (
        !raw.trim() ||
        (!term.plain && key === 'search' && ['-', '^'].includes(matchSymbol(term.text)))
      ) {
        return { error: 'SearchInvalidExpression', field }
      }
      const choice = choices?.names.get(raw.toLowerCase())
      if (isChoice(field) && !choice) {
        return { error: 'SearchInvalidChoice', field, value: term.text }
      }
      const value = submittedValue(field, mode, raw, choice)
      if (!validSearchValue(field, value, mode)) {
        return {
          error: invalidValueMessage(field),
          field,
          ...(terms.length > 1 && { invalidTerm: term.text })
        }
      }
      if (!phrase && /[,，]/u.test(value) && (terms.length > 1 || !acceptsComma(field, mode))) {
        return { error: 'SearchInvalidExpression', field }
      }
      values.add(value)
    }
    if (!list && values.size > 1 && !canOr(field, mode)) {
      return { error: 'SearchUnsupportedOr', field }
    }
    if (values.size > valueLimit(field)) return { error: 'SearchTooManyValues', field }
    const supported = operators(field)
    const operator =
      !list && (values.size > 1 || !supported.includes(mode))
        ? mode === 'icontains' && !supported.includes('icontains_any')
          ? 'icontains_all'
          : multi[mode]
        : mode
    if (!operator || !supported.includes(operator)) {
      return { error: 'SearchInvalidExpression', field }
    }
    if (
      conditions.some(
        (item) =>
          item.key === key &&
          logic[index].inner !== 'OR' &&
          item.logic?.inner !== 'OR' &&
          (logic[index].outer !== 'OR' || item.logic?.block === logic[index].block) &&
          !canRepeat(field, mode) &&
          !canRepeat(field, item.operator)
      )
    ) {
      return { error: 'SearchUnsupportedAnd', field }
    }
    conditions.push({
      key,
      value: [...values].join(','),
      operator,
      ...(list && { multiMatch: true }),
      ...(phrase && { literal: true }),
      ...(field.exclude && schema.pairs.has(key) && { excluded: true }),
      ...((tokens.blocks || (logic[index].inner === 'OR' && tokens.clauses.length > 1)) && {
        logic: logic[index]
      }),
      ...(field.displayName && { displayName: field.displayName })
    })
  }
  // Keep the existing multi-value lookup for a single field. Remember whether
  // the user explicitly chose the field again, independently of the wire format.
  const first = tokens.clauses[0]
  if (
    tokens.clauses.length > 1 &&
    tokens.joins.every((join) => join.value === 'OR') &&
    !conditions.some((condition) => condition.literal || scalarWithComma(condition)) &&
    canOr(first.field, first.mode) &&
    tokens.clauses.every(({ field, mode }) => field === first.field && mode === first.mode)
  ) {
    const values = [...new Set(conditions.flatMap((tag) => tag.value.split(',')))]
    if (values.length > valueLimit(first.field)) {
      return { error: 'SearchTooManyValues', field: first.field }
    }
    const combined = { ...conditions[0], value: values.join(','), operator: multi[first.mode] }
    if (tokens.clauses.slice(1).some((clause) => !clause.inherited)) combined.repeatField = true
    delete combined.logic
    return { conditions: [combined] }
  }
  const unsupported = validateAlternatives(conditions, schema.names)
  return unsupported ? { error: unsupported } : { conditions }
}

// A displayed value can contain an operator or a literal AND. Use the original
// conditions for highlighting, never parse the translated label as a query.
export const matchIcons = {
  icontains: 'search-contains',
  startswith: 'search-prefix',
  exact: 'search-exact',
  icontains_any: 'search-any',
  icontains_all: 'search-all',
  in: 'search-in',
  exclude: 'action-remove',
  excludeExact: 'search-exclude-exact',
  excludeContains: 'search-exclude-contains'
}

export function labelParts(text, match = 'exact') {
  const boundary = text.indexOf(': ')
  if (boundary < 0) return [{ type: 'value', text }]
  return [
    { type: 'key', text: text.slice(0, boundary) },
    { type: 'operator', text: ': ', match },
    { type: 'value', text: text.slice(boundary + 2) }
  ]
}

function valueLabels(valueLabel) {
  if (Array.isArray(valueLabel)) return valueLabel
  return typeof valueLabel === 'string' && valueLabel ? valueLabel.split(',') : []
}

function displayValues(condition) {
  const labels = valueLabels(condition.valueLabel)
  if (!condition.literal && labels.length && labels.every(Boolean)) return labels
  return conditionValues(condition).map(String)
}

function conditionParts(condition, display, schema, single, editing = false) {
  const parts = []
  const { key, label, value, valueLabel, operator, choice, treeText, displayName, excluded } =
    condition
  if (condition.literal) {
    return [{ type: 'value', text: display || editing ? value : JSON.stringify(value) }]
  }
  if (display && treeText) {
    return labelParts(treeText)
  }
  const variant =
    displayName &&
    schema?.fields.find((item) => item.value === key && item.displayName === displayName)
  const name =
    (display ? label : variant?.label || schema?.labels.get(key) || (displayName && label)) || key
  const labels = valueLabels(valueLabel)
  const negative =
    (display && excluded) || (schema?.pairs.has(key) && schema.byKey.get(key)?.exclude)
  if (
    display &&
    !negative &&
    !condition.multiMatch &&
    choice &&
    labels.length === 1 &&
    labels[0] === name
  ) {
    return [{ type: 'value', text: name }]
  }
  const { prefix, separator: tail } = fieldSyntax(fieldSymbol(key, operator), negative)
  const separator = display ? (tail === ':' ? ': ' : ' = ') : tail
  const match =
    operator === 'startswith'
      ? 'startswith'
      : ['in', 'exact'].includes(operator)
        ? 'exact'
        : 'icontains'
  const repeat = operator === 'icontains_all'
  const values = display ? displayValues(condition) : conditionValues(condition).map(String)
  const choiceField = variant || schema?.names.get(key.toLowerCase())
  const choiceLabels =
    choiceField && matchChoiceNames(choiceField, operator, condition.multiMatch)?.labels
  const list =
    condition.multiMatch && Object.keys(listOperators).find((op) => listOperators[op] === operator)
  if (list) {
    parts.push({ type: 'key', text: name }, { type: 'operator', text: fieldSyntax(list).separator })
    for (const [index, item] of values.entries()) {
      if (index) parts.push({ type: 'operator', text: display ? ', ' : ',' })
      parts.push({
        type: 'value',
        text: display ? item : quoteValue(choiceLabels?.get(item) ?? item)
      })
    }
    parts.push({ type: 'operator', text: ')' })
    return parts
  }
  const comma = !single && condition.logic?.inner !== 'OR'
  const join = repeat ? ' AND ' : comma ? ',' : ' OR '
  for (const [index, item] of values.entries()) {
    if (index) parts.push({ type: 'join', text: join })
    if (key !== 'search' && (!index || repeat || condition.repeatField)) {
      if (prefix) parts.push({ type: 'operator', text: prefix, modifier: true })
      parts.push(
        { type: 'key', text: name },
        { type: 'operator', text: separator, match, ...(negative && { excluded: true }) }
      )
    }
    const text = choiceLabels?.get(item) ?? item
    parts.push({
      type: 'value',
      ...(editing && key === 'search' && /[\s|]/u.test(text) && { words: true }),
      text: display || editing ? text : quoteValue(text, key === 'search' ? schema : undefined)
    })
  }
  return parts
}

function groupFormat({ tags, outer, inner }, nested) {
  if (!nested || inner === outer) return {}
  if (tags.length > 1) return { wrap: true }
  if (inner !== 'OR') return {}
  const [tag] = tags
  if (conditionValues(tag).length > 1) return { wrap: true }
  // (name=b OR b) has one stored value after deduplication. Keep the OR
  // when editing so it cannot become a second exact AND on the same field.
  if (tag.logic?.block && !tag.multiMatch) return { wrap: true, foldedOr: true }
  return {}
}

function groupParts(conditions, render, translate = (join) => join) {
  const parts = []
  const blocks = logicalBlocks(conditions)
  let previous
  function join(op, next) {
    const keywordJoin = op === 'OR' && previous.key !== 'search' && next.key === 'search'
    parts.push({
      type: 'join',
      text: ' ' + translate(op) + ' ',
      ...(keywordJoin && { keywordJoin })
    })
  }
  for (const [index, block] of blocks.entries()) {
    const { tags, outer, inner } = block
    const { wrap, foldedOr } = groupFormat(block, blocks.length > 1)
    if (index) join(outer, tags[0])
    if (wrap) parts.push({ type: 'operator', text: '(' })
    for (const [at, condition] of tags.entries()) {
      if (at) join(inner, condition)
      parts.push(...render(condition))
      previous = condition
    }
    if (foldedOr) {
      const value = parts.at(-1)
      join(inner, tags[0])
      parts.push({ ...value })
    }
    if (wrap) parts.push({ type: 'operator', text: ')' })
  }
  return parts
}

export function expressionParts(conditions, display = false, schema) {
  return groupParts(conditions, (condition) =>
    conditionParts(condition, display, schema, conditions.length === 1)
  )
}

// Rebuild the selected ranges from stored conditions, not their rendered
// spelling. A keyword that happens to look like a field stays a keyword.
export function editableExpression(conditions, schema) {
  const original = conditions[0]?.expressionText
  if (isSearchExpression(original)) {
    return { text: original, spans: [], caret: original.lastIndexOf(backtick) }
  }
  const parts = groupParts(conditions, (condition) =>
    conditionParts(condition, false, schema, conditions.length === 1, true)
  )
  let text = ''
  const spans = []
  for (const [i, part] of parts.entries()) {
    const start = text.length
    text += part.text
    if (part.type === 'key') {
      const modifier = parts[i - 1]?.modifier ? parts[i - 1].text.length : 0
      spans.push({
        kind: 'field',
        start: start - modifier,
        end: text.length + parts[i + 1].text.length,
        accepted: true
      })
    } else if (part.words) {
      // Older filters and explicit expressions can contain an unquoted,
      // space-separated keyword. Keep that wire format until it is edited.
      spans.push({ kind: 'words', start, end: text.length })
    } else if (part.type === 'join') {
      const at = start + part.text.length - part.text.trimStart().length
      spans.push({
        kind: 'join',
        start: at,
        end: at + part.text.trim().length,
        keywordJoin: part.keywordJoin
      })
    } else if (part.type === 'operator' && (part.text === '(' || part.text === ')')) {
      spans.push({ kind: 'group', start, end: text.length })
    }
  }
  if (!spans.length && (isSearchExpression(text) || /^[>＞]/u.test(text.trimStart()))) {
    // A literal submitted with Cmd/Ctrl+Enter must survive a round trip.
    spans.push({ kind: 'literal', start: 0, end: 1 })
  }
  const caret = spans.length && text.endsWith(')') ? text.length - 1 : text.length
  return { text, spans, caret }
}

export function formatExplicitExpression(conditions, schema) {
  return backtick + formatExpression(conditions, false, schema) + backtick
}

// Only complete filters are portable expressions. Leave partial selections
// and ordinary text to the browser's native copy handling.
export function copyExpression(event, conditions, schema) {
  if (!event.clipboardData || !conditions?.length) return
  const [first] = conditions
  const keyword =
    first.key === 'search' && conditions.length === 1 && conditionValues(first).length === 1
  if (
    !first.expressionText &&
    keyword &&
    !isSearchExpression(String(first.value)) &&
    !/^[>＞][?？]?$/u.test(String(first.value).trim())
  ) {
    return
  }
  const content = first.expressionText || formatExplicitExpression(conditions, schema)
  event.clipboardData.setData('text/plain', content)
  event.preventDefault()
}

// Editing and copying use the raw prefix. Summaries store the match once,
// and ConditionText places the modifier and separator around the field name.
export function appliedParts(condition) {
  if (condition.alternatives) {
    return condition.alternatives.flatMap((item, index) => [
      ...(index ? [{ type: 'join', text: ' OR ' }] : []),
      ...labelParts(item.text, 'icontains')
    ])
  }
  const parts = condition.conditions
    ? expressionParts(condition.conditions, true)
    : labelParts(
        condition.text,
        condition.source === 'date' || condition.source === 'label' || condition.snapshot?.label
          ? 'icontains'
          : 'exact'
      )
  return parts.filter((part) => !part.modifier)
}

// Explain the actual lookup rather than replacing punctuation in the displayed
// text. Names, paths and values can themselves contain '-', ':' or '='.
function describeCondition(condition, t, keywordFields) {
  if (condition.treeTitle) return condition.treeTitle
  const { key, label, operator, excluded } = condition
  const separator = operator === 'icontains_all' ? t('SearchHintAnd') : t('Or')
  const values = displayValues(condition)
  function describe(value) {
    if (key === 'search') {
      return keywordFields ? t('SearchHintContains', { field: keywordFields, value }) : value
    }
    const params = { field: label || key, value }
    if (excluded) return t('SearchHintExclude', params)
    if (operator === 'startswith') return t('SearchHintStartsWith', params)
    if (operator === 'exact' || operator === 'in') return t('SearchHintEquals', params)
    return t('SearchHintContains', params)
  }
  return condition.repeatField || key === 'search'
    ? values.map(describe).join(' ' + separator + ' ')
    : describe(values.join(' ' + separator + ' '))
}

export function describeExpression(conditions, t, keywordFields) {
  return groupParts(
    conditions,
    (condition) => [{ type: 'text', text: describeCondition(condition, t, keywordFields) }],
    (op) => (op === 'OR' ? t('Or') : t('SearchHintAnd'))
  )
    .map(({ text }) => text)
    .join('')
}

export function formatExpression(conditions, display = false, schema) {
  return expressionParts(conditions, display, schema)
    .map((part) => part.text)
    .join('')
}
