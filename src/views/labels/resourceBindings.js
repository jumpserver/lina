const root = '/api/v1/labels/'
const bindingsUrl = root + 'labeled-resources/'
export const pageSize = 50
const batchSize = 500

function resourceUrl(label, type) {
  return root + 'labels/' + label + '/resource-types/' + type + '/resources/'
}

async function readPage(http, url, params, signal) {
  const data = await http.get(url, { params, signal })
  if (Array.isArray(data)) return { rows: data, count: data.length, next: null }
  if (!Array.isArray(data?.results) || !Number.isInteger(data.count) || data.count < 0) {
    throw new Error('Invalid resource page')
  }
  const end = (params.offset || 0) + data.results.length
  if (end < data.count && !data.results.length) throw new Error('Incomplete resource page')
  return { rows: data.results, count: data.count, next: end < data.count ? end : null }
}

async function collectPages(load, signal) {
  const rows = new Map()
  let offset = 0
  let expected
  while (offset != null) {
    const page = await load(offset)
    signal?.throwIfAborted()
    expected ??= page.count
    if (expected !== page.count) throw new Error('Resource count changed while paging')
    for (const row of page.rows) rows.set(String(row.id), row)
    offset = page.next
  }
  // A moving page boundary must not silently omit IDs from a replacement.
  if (rows.size !== expected) throw new Error('Incomplete resource collection')
  return [...rows.values()]
}

function readAll(http, url, params, signal) {
  return collectPages((offset) => readPage(http, url, { ...params, offset }, signal), signal)
}

function resourcesById(rows) {
  return new Map(rows.map((item) => [String(item.id), { ...item, id: String(item.id) }]))
}

function bindingItem({ id, res_id, resource }) {
  return { id: String(res_id), name: resource || String(res_id), binding: id }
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
    useBindings: has('labels.view_labeledresource'),
    query: '',
    total: 0,
    candidates: null,
    original: new Map(),
    selected: new Map()
  }
}

// Keep the API total separate from pages loaded so far. Selecting an item
// changes the count immediately and searching never replaces the total.
export function selectedCount(group) {
  return Math.max(0, group.total + group.selected.size - group.original.size)
}

// Server counts cover every matching page but exclude local edits. Project
// both lists from the same draft, including edits made under another search.
export function resourceOptions(group, isSelected, rows, count) {
  const { original, selected, query } = group
  const term = query.trim().toLowerCase()
  const matches = (item) => !term || item.name.toLowerCase().includes(term)
  const incoming = isSelected ? selected : original
  const outgoing = isSelected ? original : selected
  const result = new Map()
  for (const [id, item] of incoming) {
    if (!outgoing.has(id) && matches(item)) result.set(id, item)
  }
  let delta = result.size
  if (count > rows.length) {
    for (const [id, item] of outgoing) {
      if (!incoming.has(id) && matches(item)) delta--
    }
  }
  for (const item of rows) {
    if (selected.has(item.id) === isSelected) result.set(item.id, item)
  }
  const total =
    count == null ? null : count > rows.length ? Math.max(result.size, count + delta) : result.size
  return { items: [...result.values()], total }
}

export function rememberSelection(group, items) {
  for (const item of items) {
    if (group.original.has(item.id)) continue
    group.original.set(item.id, item)
    group.selected.set(item.id, item)
  }
}

export async function readSelection(http, label, group, search, offset, signal, limit = pageSize) {
  const params = { limit, offset, ...(search && { search }) }
  if (group.useBindings) {
    const page = await readPage(
      http,
      bindingsUrl,
      {
        ...params,
        label,
        res_type: group.id,
        order: 'date_created'
      },
      signal
    )
    return { ...page, rows: page.rows.map(bindingItem) }
  }
  // Model readers without permission to enumerate bindings can still
  // access the same per-type resource list they use for assignment.
  const page = await readPage(http, resourceUrl(label, group.id), { ...params, bound: 1 }, signal)
  return { ...page, rows: [...resourcesById(page.rows).values()] }
}

export async function readGroups(http, label, permissions, signal) {
  const { has } = permissions
  const [types, first] = await Promise.all([
    has('rbac.view_contenttype') ? readAll(http, root + 'resource-types/', {}, signal) : [],
    has('labels.view_labeledresource')
      ? readPage(http, bindingsUrl, { label, limit: pageSize, offset: 0 }, signal)
      : null
  ])
  const groups = new Map(types.map((type) => [String(type.id), groupFor(type, permissions)]))
  if (first && (first.count <= pageSize || !types.length)) {
    // One small page gives all counts without a request per type. If the
    // type catalog isn't accessible the bindings themselves identify the types.
    let page = first
    while (page) {
      for (const row of page.rows) {
        const key = String(row.res_type.value)
        if (!groups.has(key)) {
          groups.set(key, groupFor({ id: key, name: row.res_type.label }, permissions))
        }
        const group = groups.get(key)
        rememberSelection(group, [bindingItem(row)])
        group.total = group.original.size
      }
      page =
        page.next == null
          ? null
          : await readPage(
              http,
              bindingsUrl,
              {
                label,
                limit: pageSize,
                offset: page.next
              },
              signal
            )
    }
  } else {
    // For a large label ask for counts only. The active type pulls its
    // own bound and unbound pages independently.
    await Promise.all(
      [...groups.values()]
        .filter((group) => first || group.canRead)
        .map(async (group) => {
          const page = await readSelection(http, label, group, '', 0, signal, 1)
          group.total = page.count
          if (page.next == null) rememberSelection(group, page.rows)
        })
    )
  }
  return [...groups.values()].filter((group) => group.total || group.canRead)
}

export async function readCandidates(http, label, type, search, offset, signal, limit = pageSize) {
  const page = await readPage(
    http,
    resourceUrl(label, type),
    {
      bound: 0,
      limit,
      offset,
      ...(search && { search })
    },
    signal
  )
  return { ...page, rows: [...resourcesById(page.rows).values()] }
}

// Build the whole draft off-screen. A failed or cancelled page must never
// leave a partial "select all" behind. The search term is for display only.
export async function stageAll(http, label, group, select, signal) {
  if (select ? !group.canAssign : !group.canRemove) throw new Error('Forbidden resource action')
  const assigned =
    group.original.size >= group.total
      ? group.original
      : resourcesById(
          await collectPages(
            (offset) => readSelection(http, label, group, '', offset, signal, batchSize),
            signal
          )
        )
  let candidates = group.candidates
  if (select && !candidates) {
    candidates = await collectPages(
      (offset) => readCandidates(http, label, group.id, '', offset, signal, batchSize),
      signal
    )
  }
  signal?.throwIfAborted()
  const selected = select ? new Map(assigned) : new Map()
  if (select) {
    for (const item of candidates) {
      if (assigned.has(item.id)) throw new Error('Resource membership changed while paging')
      selected.set(item.id, item)
    }
  }
  group.candidates = candidates
  group.total = assigned.size
  group.selected = selected
  group.original = new Map(assigned)
}

export function changed(group) {
  const { selected, original } = group
  return selected.size !== original.size || [...selected.keys()].some((id) => !original.has(id))
}

// Read the latest membership just before a replacement. Preserve additions
// and removals by another editor that the current user did not touch.
export function mergeSelection(group, fresh) {
  const result = resourcesById(fresh)
  const { original, selected } = group
  for (const id of original.keys()) {
    if (!selected.has(id)) result.delete(id)
  }
  for (const [id, item] of selected) {
    if (!original.has(id)) result.set(id, item)
  }
  return result
}

export async function saveGroup(http, label, group, signal) {
  if (!changed(group)) return
  if (group.canAssign) {
    const url = resourceUrl(label, group.id)
    const fresh = await readAll(http, url, {}, signal)
    const selection = mergeSelection(group, fresh)
    await http.put(url, { res_ids: [...selection.keys()] }, { signal })
    group.candidates = null
    group.selected = selection
    group.total = selection.size
    group.original = new Map(selection)
    return
  }
  // A role with delete-only permission may remove an individual binding
  // from the count dialog but cannot replace the collection.
  for (const [id, item] of group.original) {
    if (group.selected.has(id)) continue
    if (!group.canRemove || !item.binding) throw new Error('Cannot remove this binding')
    await http.delete(bindingsUrl + item.binding + '/', { signal })
    group.original.delete(id)
    group.total--
  }
}
