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

function tagField(tag) {
  // Keywords and compound expressions are independent of field replacements.
  if (tag.key === 'search' || tag.compound) return
  if (tag.node) return 'node'
  return fieldKey(tag.excluded ? positiveKey(tag.key) : tag.key)
}

// A header, a quick filter and a submitted expression can replace one another.
// Use the API key for these replacements, not a translated display label.
function singleField(item) {
  if (item.source === 'label') return 'label:' + item.key
  if (item.source === 'column') return fieldKey(item.key)
  if (item.source === 'tag' && item.conditions.length === 1) return tagField(item.conditions[0])
  if (item.source === 'node' || (item.source === 'tree' && item.snapshot.assetScope != null)) {
    return 'node'
  }
  if (item.source === 'quick') {
    const keys = Object.keys(item.option.filter).filter((key) => key !== item.scopeKey)
    if (keys.length === 1) return fieldKey(keys[0])
  }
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

// Only predict which chips the draft will replace. The preview text comes
// directly from the editor, preserving spelling, spacing and incomplete terms.
export function previewConditions(items, preview) {
  if (!preview) return items
  const { conditions } = preview
  const draft = { id: 'preview', source: 'tag', preview: true, conditions }
  const fields = new Set(conditions.map(tagField).filter(Boolean))
  const target = items.find((item) => item.editing) || duplicateKeyword(items, conditions)
  if (target) draft.id = target.id
  const kept = items.filter((item) => item !== target && !fields.has(singleField(item)))
  return orderConditions([...kept, draft], items)
}

function duplicateKeyword(items, conditions) {
  if (conditions.length !== 1 || conditions[0].key !== 'search') return
  return items.find((item) => {
    if (item.source !== 'tag' || item.conditions.length !== 1) return false
    const [tag] = item.conditions
    return !tag.compound && tag.key === 'search' && tag.value === conditions[0].value
  })
}
