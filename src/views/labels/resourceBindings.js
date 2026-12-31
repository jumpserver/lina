const root = '/api/v1/labels/'
const bindingsUrl = root + 'labeled-resources/'
export const pageSize = 50
export const bulkLimit = 1000

function resourceUrl(label, type) {
  return root + 'labels/' + label + '/resource-types/' + type + '/resources/'
}

function groupFor(type, permissions) {
  const { has, editable } = permissions
  const canRead = Boolean(type.model && has(type.app_label + '.view_' + type.model))
  const canAssign = canRead && editable && has(type.app_label + '.change_' + type.model)
  return {
    id: String(type.id),
    name: type.name,
    model: type.model,
    app: type.app_label,
    section: type.app_display,
    canRead,
    canAssign,
    canRemove: canAssign || permissions.canDelete,
    query: '',
    searchSide: 'all',
    total: 0,
    include: new Map(),
    exclude: new Map(),
    order: { available: [], selected: [] },
    beforeBulk: null,
    revision: 0
  }
}

export function selectedCount(group) {
  return Math.max(0, group.total + group.include.size - group.exclude.size)
}

export function changed(group) {
  return !!(group.include.size || group.exclude.size)
}

export async function readResources(
  http,
  label,
  group,
  selected,
  search,
  offset,
  signal,
  limit = pageSize
) {
  const params = { limit, offset, ...(search && { search }) }
  const bindingsOnly = selected && !group.canRead
  const url = bindingsOnly ? bindingsUrl : resourceUrl(label, group.id)
  if (bindingsOnly) {
    Object.assign(params, { label, res_type: group.id, order: 'date_created' })
  } else {
    params.bound = selected ? 1 : 0
  }
  const data = await http.get(url, { params, signal })
  if (!Array.isArray(data?.results) || !Number.isInteger(data.count) || data.count < 0) {
    throw new Error('Invalid resource page')
  }
  const rows = data.results.map((item) =>
    bindingsOnly
      ? { id: String(item.res_id), name: item.resource || String(item.res_id) }
      : { id: String(item.id), name: item.name }
  )
  const end = offset + rows.length
  if (rows.length > limit || end > data.count || (end < data.count && !rows.length)) {
    throw new Error('Invalid resource page size')
  }
  return { rows, count: data.count, next: end < data.count ? end : null }
}

export async function readGroups(http, label, permissions, signal) {
  const { has } = permissions
  const [types, counts] = await Promise.all([
    has('rbac.view_contenttype') ? http.get(root + 'resource-types/', { signal }) : [],
    has('labels.view_labeledresource')
      ? http.get(bindingsUrl + 'counts/', { params: { label }, signal })
      : null
  ])
  const groups = new Map(types.map((type) => [String(type.id), groupFor(type, permissions)]))
  if (counts) {
    // Some roles can see the bindings but cannot browse the resource catalog.
    for (const row of counts) {
      const id = String(row.id)
      if (!groups.has(id)) groups.set(id, groupFor(row, permissions))
      groups.get(id).total = row.total
    }
  } else {
    // Fall back to scoped totals for model readers without binding access.
    await Promise.all(
      [...groups.values()]
        .filter((group) => group.canRead)
        .map(async (group) => {
          const page = await readResources(http, label, group, true, '', 0, signal, 1)
          group.total = page.count
        })
    )
  }
  return [...groups.values()].filter((group) => group.total || group.canRead)
}

// A delete-only role can restore removals before confirming.
export function hasAvailableResources(group) {
  return group.canAssign || group.exclude.size > 0
}

// Use the same term for server pages, pending edits, counts and bulk actions.
export function resourceQuery(group, selected) {
  const side = selected ? 'selected' : 'available'
  const { searchSide = 'all' } = group
  if (searchSide !== 'all' && searchSide !== side && hasAvailableResources(group)) return ''
  return group.query.trim()
}

// Keep only explicit edits. Counts and the two lists are projections of
// the same draft, including edits made under another search term.
export function resourceOptions(group, selected, rows, count) {
  const incoming = selected ? group.include : group.exclude
  const outgoing = selected ? group.exclude : group.include
  const term = resourceQuery(group, selected).toLowerCase()
  const matches = (item) => !term || item.name.toLowerCase().includes(term)
  // Rows moved back to their original side also come first, even if their
  // original server page has not loaded. Only net edits affect the count.
  const result = new Map()
  const first = selected ? group.order.selected : group.order.available
  for (const item of first) {
    if (matches(item)) result.set(item.id, item)
  }
  let delta = 0
  if (count > rows.length) {
    for (const item of incoming.values()) {
      if (matches(item)) delta++
    }
    for (const item of outgoing.values()) {
      if (matches(item)) delta--
    }
  }
  for (const item of rows) {
    if (!outgoing.has(item.id)) result.set(item.id, item)
  }
  const total =
    count == null ? null : count > rows.length ? Math.max(result.size, count + delta) : result.size
  return { items: [...result.values()], total }
}

function moveResources(group, items, select) {
  const incoming = select ? group.include : group.exclude
  const outgoing = select ? group.exclude : group.include
  const moved = new Set()
  for (const item of items) {
    if (!outgoing.delete(item.id)) incoming.set(item.id, item)
    moved.add(item.id)
  }
  // Keep the source order within a batch. Replace the arrays so undo can
  // restore both lists without copying or re-sorting the server pages.
  const { selected, available } = group.order
  const stay = (item) => !moved.has(item.id)
  group.order = {
    selected: select ? [...items, ...selected] : selected.filter(stay),
    available: select ? available.filter(stay) : [...items, ...available]
  }
}

export function toggleResource(group, item, wasSelected) {
  if (!group.canRemove || (!wasSelected && !group.canAssign && !group.exclude.has(item.id))) return
  group.beforeBulk = null
  moveResources(group, [item], !wasSelected)
}

// Resolve just the clicked column and its current search. Preserve the
// draft until all pages are complete and the final count is verified.
export async function stageAll(http, label, group, { select, total, count, rows = [] }, signal) {
  if (select ? !group.canAssign : !group.canRemove) throw new Error('Forbidden resource action')
  const moved = select ? group.include : group.exclude
  if (
    !Number.isInteger(total) ||
    total < 1 ||
    total > bulkLimit ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > bulkLimit + moved.size
  ) {
    throw new Error('Invalid resource selection size')
  }
  const search = resourceQuery(group, !select)
  // Reuse a complete visible set. For a partial set, fetch a fresh snapshot
  // from the first page so a stale page boundary cannot silently drop rows.
  const complete = rows.length === count
  const matches = new Map(complete ? rows.map((item) => [item.id, item]) : [])
  let offset = complete ? null : 0
  while (offset != null) {
    const page = await readResources(http, label, group, !select, search, offset, signal, bulkLimit)
    signal.throwIfAborted()
    if (page.count !== count || resourceQuery(group, !select) !== search) {
      throw new Error('Resource results changed')
    }
    for (const row of page.rows) matches.set(row.id, row)
    offset = page.next
  }
  signal.throwIfAborted()
  const { items } = resourceOptions(group, !select, [...matches.values()], count)
  if (matches.size !== count || items.length !== total) {
    throw new Error('Incomplete resource selection')
  }
  // Snapshot only the affected IDs before changing the draft.
  const previous = items.map(({ id }) => ({
    id,
    add: group.include.get(id),
    remove: group.exclude.get(id)
  }))
  const { order } = group
  moveResources(group, items, select)
  group.beforeBulk = { select, previous, order }
}

export function resetBulk(group) {
  if (!group.beforeBulk) return
  for (const { id, add, remove } of group.beforeBulk.previous) {
    if (add) group.include.set(id, add)
    else group.include.delete(id)
    if (remove) group.exclude.set(id, remove)
    else group.exclude.delete(id)
  }
  group.order = group.beforeBulk.order
  group.beforeBulk = null
}

export async function saveGroup(http, label, group, signal) {
  if (!changed(group)) return
  if (!group.canRemove || (!group.canAssign && group.include.size)) {
    throw new Error('Forbidden resource action')
  }
  // Several separate searches may have been edited before confirming.
  // Acknowledge each bounded delta so a retry only sends unfinished edits.
  const url = resourceUrl(label, group.id) + 'selection/'
  const include = [...group.include.keys()]
  const exclude = [...group.exclude.keys()]
  while (include.length || exclude.length) {
    const add = include.splice(0, bulkLimit)
    const remove = exclude.splice(0, bulkLimit - add.length)
    const result = await http.patch(url, { include: add, exclude: remove }, { signal })
    if (!Number.isInteger(result?.total) || result.total < 0) {
      throw new Error('Invalid binding count')
    }
    for (const id of add) group.include.delete(id)
    for (const id of remove) group.exclude.delete(id)
    group.beforeBulk = null
    group.total = result.total
  }
}
