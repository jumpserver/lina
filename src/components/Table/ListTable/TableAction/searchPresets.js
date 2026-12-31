import { pick, sortBy } from 'lodash-es'
import { ObjectLocalStorage } from '../../../../utils/common/objectLocalStorage.js'
import { validSearchConditions } from '../../TagSearch/expression.js'
import { groupSubmissions } from '../../TagSearch/logic.js'
import { isGlobalSearch } from '../../globalSearch.js'

const saved = new ObjectLocalStorage('tableSearchPresets')
const pinned = new ObjectLocalStorage('tablePinnedSearches')
const recentKey = (key) => 'tableRecentSearches:' + key
const recentLimit = 5
const isRecord = (item) => !!item && typeof item === 'object' && !Array.isArray(item)
const withItems = (items, valid) =>
  items == null || (Array.isArray(items) && items.every((item) => valid(item)))

// Preferences are local data, not an API response. Inspect their structure
// before rendering. An obsolete field should still be visible and removable.
function isSnapshot(item) {
  return (
    isRecord(item) &&
    (item.globalSearch == null || isGlobalSearch(item.globalSearch)) &&
    withItems(item.tagConditions, (tag) => typeof tag?.key === 'string' && tag.key) &&
    withItems(
      item.labelSelection,
      (pair) =>
        Array.isArray(pair) &&
        typeof pair[0] === 'string' &&
        pair[0].trim() &&
        ['number', 'string'].includes(typeof pair[1]) &&
        String(pair[1]).trim() &&
        (pair[2] == null || typeof pair[2] === 'string')
    ) &&
    withItems(item.quickFilters, isRecord) &&
    withItems(item.columnFilters, (entry) => typeof entry?.key === 'string') &&
    (item.nodeSelection == null || isRecord(item.nodeSelection)) &&
    (item.treeSelection == null || isRecord(item.treeSelection)) &&
    (item.dateSelection == null ||
      (item.dateSelection.length === 2 &&
        withItems(item.dateSelection, (v) => Number.isFinite(Date.parse(v)))))
  )
}

function isPreset(item) {
  return (
    isSnapshot(item) &&
    item.id &&
    typeof item.name === 'string' &&
    item.name.trim() &&
    (item.summary == null || typeof item.summary === 'string') &&
    (item.globalSearch ||
      item.tagConditions?.length ||
      item.labelSelection?.length ||
      item.quickFilters?.length ||
      item.columnFilters?.length ||
      item.nodeSelection ||
      item.treeSelection ||
      item.dateSelection)
  )
}

// An intentionally empty search overrides a page's default quick filters.
// Only explicit unpinning removes the record.
export function loadPinnedSearch(key) {
  const item = pinned.get(key)
  // Unlike older named presets, the pin always has all five arrays. A
  // partial record must not be mistaken for an intentional empty search.
  if (
    !isSnapshot(item) ||
    !Array.isArray(item.conditionOrder) ||
    !item.conditionOrder.every((id) => typeof id === 'string') ||
    !Array.isArray(item.tagConditions) ||
    !Array.isArray(item.labelSelection) ||
    !Array.isArray(item.columnFilters) ||
    !Array.isArray(item.quickFilters)
  ) {
    return null
  }
  return item
}

export function storePinnedSearch(key, snapshot) {
  return pinned.set(key, snapshot || undefined)
}

export function loadPresets(key, legacyPath) {
  const entries = saved.get(key, saved.get(legacyPath, []))
  if (!Array.isArray(entries)) return []
  return entries.filter(isPreset)
}

export function storePresets(key, entries) {
  return saved.set(key, entries)
}

export function loadRecent(key) {
  try {
    const entries = JSON.parse(sessionStorage.getItem(recentKey(key)) || '[]')
    if (Array.isArray(entries)) return entries
  } catch {
    // The browser may prohibit access to storage.
  }
  return []
}

export function storeRecent(key, entries, fields) {
  const recent = entries
    .filter(
      (entry) =>
        typeof entry?.text === 'string' &&
        entry.text.trim() &&
        validSearchConditions(entry.conditions, fields)
    )
    .slice(0, recentLimit)
  try {
    if (recent.length) sessionStorage.setItem(recentKey(key), JSON.stringify(recent))
    else sessionStorage.removeItem(recentKey(key))
  } catch {
    // Keep working in memory when storage is blocked or full.
  }
  return recent
}

// Presets retain translated labels, chip IDs and colors for rendering. Match
// the underlying filters instead, including their grouping and node scopes.
export function presetCriteria(preset, fields) {
  const groups = groupSubmissions(preset.tagConditions)
  const term = ({ key, operator = 'exact', value, logic, orGroup, literal }) => {
    // Headers may use "True"/"False", while the editor and quick filters
    // use lowercase strings or booleans. Free-form text is case sensitive.
    const field = fields?.get(key)
    const flag = field?.type === 'boolean' || field?.isBooleanChoice
    const normalized = flag ? String(value).toLowerCase() : String(value)
    return [key, operator, normalized, logic, orGroup, literal]
  }
  const filters = Array.from(groups.values()).map((tags) => tags.map(term))
  // A single exact match may have been chosen from the header, the search
  // field or the quick filter list. These controls share the same wire key.
  const add = (key, value) => {
    if (value == null || value === '') return
    filters.push([term({ key, value })])
  }
  // The editor stores modifiers such as no_login_days on their parent tag.
  // Quick filters store the same modifier as a separate parameter.
  const scopes = new Map()
  for (const { key, scopeValue } of preset.tagConditions || []) {
    const scope = fields?.get(key)?.scope
    if (scopeValue != null && scope) scopes.set(scope.key, scopeValue)
  }
  scopes.forEach((value, key) => add(key, value))
  for (const { key, value } of preset.columnFilters || []) {
    // Selecting the same alternatives in a different order still matches the preset.
    if (Array.isArray(value)) filters.push([key, 'in', sortBy(value.map(String))])
    else add(key, value)
  }
  for (const option of preset.quickFilters || []) {
    for (const [key, value] of Object.entries(option)) add(key, value)
  }
  return {
    globalSearch: preset.globalSearch || null,
    filters: sortBy(filters.map((group) => JSON.stringify(group))),
    labels: sortBy(
      (preset.labelSelection || []).map(([key, value]) => JSON.stringify([key, value]))
    ),
    node: preset.nodeSelection?.query,
    tree: pick(preset.treeSelection, ['view', 'id', 'assetScope', 'permissionScope', 'label']),
    dates: preset.dateSelection || null
  }
}
