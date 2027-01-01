import {
  describeExpression,
  fieldKey,
  formatExpression,
  positiveKey,
  quotedKeyword
} from '../../TagSearch/expression.js'
import { groupSubmissions } from '../../TagSearch/logic.js'
import { resourceFieldLabels } from '../../globalSearch.js'

// A global keyword can cover different fields from a normal list keyword.
// Preserve it and all of its AND terms as a single removable submission.
export function globalSearchItem({ q, filters }, t) {
  const labels = resourceFieldLabels(t)
  const conditions = q ? [{ key: 'search', value: quotedKeyword(q) ?? q, literal: true }] : []
  for (const filter of filters) {
    const at = filter.search(/[:=]/)
    const key = filter.slice(0, at)
    const value = filter.slice(at + 1)
    conditions.push({
      key,
      label: labels[key] || key,
      value,
      valueLabel: [value],
      operator: filter[at] === '=' ? 'exact' : 'icontains'
    })
  }
  return {
    id: 'global',
    source: 'global',
    conditions,
    text: formatExpression(conditions, true),
    title: describeExpression(conditions, t)
  }
}

// An incompatible selection takes the previous position in the bar.
function singleField(item) {
  if (item.source === 'label') return 'label:' + item.key
  if (item.source === 'column') return fieldKey(item.key)
  if (item.source === 'tag' && item.conditions.length === 1) {
    const tag = item.conditions[0]
    // Keywords and compound expressions are independent of field replacements.
    if (tag.key === 'search' || tag.compound) return
    if (tag.node) return 'node'
    return fieldKey(tag.excluded ? positiveKey(tag.key) : tag.key)
  }
  if (item.source === 'node' || (item.source === 'tree' && item.snapshot.assetScope != null)) {
    return 'node'
  }
  if (item.source === 'quick') {
    const keys = Object.keys(item.option.filter).filter((key) => key !== item.scopeKey)
    if (keys.length === 1) return fieldKey(keys[0])
  }
}

// Keep the controls independent, but render an identical exact filter only
// once. Never merge parts of a group, scoped filters or compound shortcuts.
function exactSelection(item, fields) {
  if (item.scopeKey || item.alternatives) return
  const key = singleField(item)
  if (!key) return
  let value
  if (item.source === 'column') value = item.value
  if (item.source === 'quick') value = item.option.filter[key]
  if (item.source === 'tag') {
    const [tag] = item.conditions
    if (tag.operator !== 'exact' || tag.excluded || tag.node || tag.displayName) return
    value = tag.value
  }
  if (value == null || value === '') return
  const field = fields?.get(key)
  const flag = field?.type === 'boolean' || field?.isBooleanChoice
  return JSON.stringify([key, flag ? String(value).toLowerCase() : String(value)])
}

export function distinctConditions(items, fields) {
  const visible = []
  const seen = new Map()
  for (const item of items) {
    const key = exactSelection(item, fields)
    if (!key) {
      visible.push(item)
      continue
    }
    const first = seen.get(key)
    if (first) {
      first.duplicates.push(item)
    } else {
      const entry = { ...item, duplicates: [] }
      seen.set(key, entry)
      visible.push(entry)
    }
  }
  return visible
}

export function conditionScope(conditions, fields, tree) {
  if (tree?.scopes && conditions.some((tag) => tag.node)) {
    const { scopes, scopeLabel, scopeValue } = tree
    return { scopeKey: 'node', scopes, scopeLabel, scopeValue, scopeTitle: tree.title }
  }
  for (const tag of conditions) {
    const scope = fields?.get(tag.key)?.scope
    if (!scope || (scope.when != null && String(tag.value).toLowerCase() !== scope.when)) continue
    const value = String(tag.scopeValue ?? scope.initial)
    const selected = scope.choices.find((option) => option.value === value)
    if (!selected) continue
    return {
      scopeKey: scope.key,
      scopeTitle: scope.help,
      scopeLabel: selected.label,
      scopeValue: value,
      scopes: scope.choices.map((option) => ({
        ...option,
        icon:
          scope.key === 'all'
            ? option.value === 'true'
              ? 'tree-shield-inherited'
              : 'nav-shield'
            : 'nav-calendar'
      }))
    }
  }
}

// A node selected in the editor and its tree snapshot describe one filter.
export function tagItems(tags, fields, tree, editingGroup, t) {
  const items = []
  const keywordFields = fields?.get('search')?.label
  let consumedTree = false
  for (const [groupId, group] of groupSubmissions(tags)) {
    const conditions = []
    for (const tag of group) {
      if (!tag.node) conditions.push(tag)
      else if (!consumedTree && tree?.snapshot.id === tag.node.id) {
        conditions.push({ ...tag, treeText: tree.text, treeTitle: tree.title })
        consumedTree = true
      }
    }
    if (!conditions.length) continue
    items.push({
      id: 'tag:' + groupId,
      source: 'tag',
      editable: true,
      editing: groupId === editingGroup,
      ...conditionScope(conditions, fields, tree),
      text: formatExpression(conditions, true),
      title: describeExpression(conditions, t, keywordFields),
      conditions,
      groupId
    })
  }
  return { items, consumedTree }
}

export function orderConditions(items, previous) {
  const remaining = new Map(items.map((item) => [item.id, item]))
  // A removed chip must not claim the position of another submission that
  // happens to use the same field. Only consider new controls for substitution.
  const existing = new Set(previous.map((item) => item.id))
  const byField = new Map()
  for (const item of items) {
    if (existing.has(item.id)) continue
    const field = singleField(item)
    if (field) byField.set(field, item.id)
  }
  const ordered = []
  for (const old of previous) {
    const item = remaining.get(old.id) || remaining.get(byField.get(singleField(old)))
    if (!item) continue
    ordered.push(item)
    remaining.delete(item.id)
  }
  return ordered.concat([...remaining.values()])
}
