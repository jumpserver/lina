import { labelCondition, labelTitle } from '../labelSelector.js'

function nodeName(node) {
  return node.name || node.meta?.data?.value || node.meta?.data?.name
}

// The list can target a different node while the sidebar stays unlinked.
export function listNode(url, tree, previous) {
  const selected = tree?.getSelectedNodes?.()[0]
  if (previous?.meta?.type === 'node' && url) {
    const id = new URL(url, 'http://localhost').searchParams.get('node_id')
    if (id && id === String(previous.meta.data.id) && id !== String(selected?.meta?.data?.id)) {
      return previous
    }
  }
  return selected || previous
}

export function nodePath(tree, node) {
  const path = tree?.getNodePath?.(node.id) || []
  return path.length > 1
    ? path.map(nodeName).filter(Boolean).join(' › ')
    : node.searchPath || node.meta?.data?.full_value || nodeName(node)
}

function searchNodePath(node, nodes) {
  const path = []
  const seen = new Set()
  for (
    let parent = node;
    parent && !seen.has(parent);
    parent = nodes.get(String(parent.pId ?? parent.meta.data.parent_key))
  ) {
    seen.add(parent)
    path.unshift(parent.meta.data.value || nodeName(parent))
  }
  return path.length > 1 ? path.filter(Boolean).join(' › ') : nodePath(null, node)
}

// Search responses carry parents for context. Only matches are selectable.
export function nodeSearchResults(rows, keyword, limit = Infinity) {
  const nodes = new Map()
  for (const node of loadedNodes(null, rows)) {
    if (node.meta?.type !== 'node' || !node.meta.data?.id) continue
    nodes.set(String(node.id), node)
    // Initial suggestions only need a small sample of the already loaded tree.
    if (nodes.size >= limit) break
  }
  const results = []
  for (const node of nodes.values()) {
    const matched = node.meta.data?.matched
    if (keyword && matched === false) continue
    if (
      matched == null &&
      keyword &&
      !nodeName(node)?.toLowerCase().includes(keyword.toLowerCase())
    ) {
      continue
    }
    const searchPath = searchNodePath(node, nodes)
    results.push({ ...node, searchKeyword: keyword, searchPath })
  }
  return results
}

// Permission targets have different scopes. Only non-root nodes can inherit
// and include descendants. A leaf asset has no separate "total" scope.
function permissionCondition(tree, node, scope, t) {
  const type = node.meta.type
  const names = { node: 'Node', asset: 'Asset', user: 'User', user_group: 'UserGroup' }
  const name = nodeName(node)
  if (!Object.hasOwn(names, type)) return { text: name }
  const text = t(names[type]) + ': ' + name
  const root = type === 'node' && /^\d+$/.test(node.meta.data?.tree_key)
  if (type === 'user' && node.meta.data?.parent_type === 'ungrouped_users') return { text }
  const options = tree.treeSetting?.permissionCountOptions || tree.permissionScopeOptions || []
  const scopes = options.filter(({ value }) => {
    if (type === 'asset') return value !== 'total'
    if (root || type === 'user_group') return value !== 'effective'
    return true
  })
  const scopeValue = scopes.some(({ value }) => value === scope)
    ? scope
    : root || type === 'user_group'
      ? 'direct'
      : type === 'user'
        ? 'total'
        : 'effective'
  const selected = scopes.find(({ value }) => value === scopeValue)
  if (!selected) return { text }
  return {
    text,
    scopeValue,
    scopeLabel: selected.label,
    ...(scopes.length > 1 && { scopes })
  }
}

// A sidebar owns its URL, including fixed page parameters. Only the parameters
// representing the selected tree item may participate in the condition bar.
export function treeCondition(url, tree, view, t, previous) {
  if (!tree || !url) return null
  const node = listNode(url, tree, previous)
  if (!node) return null
  const { searchParams: params, pathname } = new URL(url, 'http://localhost')
  const type = node.meta?.type
  const data = node.meta?.data || {}
  const id = String(data.resource_id ?? data.id ?? node.id)
  const name = node.name || data.name || data.value || id
  const snapshot = { view, key: String(node.id), id }
  const condition = { source: 'tree', id: 'tree', snapshot, editable: true }
  let fields
  let text
  if (params.get('permission_target_id') === id && params.get('permission_target') === type) {
    // Permission targets narrow the scope independently of e.g. asset_id.
    snapshot.permissionScope = params.get('permission_scope') || 'effective'
    fields = ['permission_target', 'permission_target_id', 'permission_scope']
    const { text: label, ...scope } = permissionCondition(tree, node, snapshot.permissionScope, t)
    Object.assign(condition, scope)
    text = label
    if (type === 'node') {
      snapshot.path = data.tree_key
      condition.title = nodePath(tree, node)
    }
  } else if (
    type === 'node' &&
    (params.get('node_id') === id || pathname.endsWith('/nodes/' + id + '/assets/'))
  ) {
    fields = ['node', 'node_id']
    condition.title = nodePath(tree, node)
    text = t('Node') + ': ' + name
    const accounts = tree.treeSetting?.showAccountScope
    if (accounts || params.has('show_current_asset') || tree.treeSetting?.showAssetScope) {
      const direct = accounts
        ? params.get('include_descendants') === 'false'
        : params.get('show_current_asset') === '1'
      snapshot.assetScope = direct ? '1' : '0'
      condition.scopes = [
        {
          value: '0',
          icon: 'tree-nodes',
          label: accounts ? t('AllAccounts') : t('SearchAllAssets')
        },
        {
          value: '1',
          icon: 'nav-folder',
          label: accounts ? t('SearchDirectAccounts') : t('SearchDirectAssets')
        }
      ]
      condition.scopeValue = snapshot.assetScope
      condition.scopeLabel = condition.scopes[direct ? 1 : 0].label
    }
    snapshot.name = name
    snapshot.path = data.tree_key || data.key
  } else if (type === 'asset' && (params.get('asset_id') === id || params.get('id') === id)) {
    fields = [params.has('asset_id') ? 'asset_id' : 'id']
    text = t('Asset') + ': ' + name
  } else if (type === 'type' && params.get('type') === String(node.meta._type)) {
    fields = ['category', 'type']
    text = t('Type') + ': ' + name
  } else if (type === 'platform' && params.get('platform') === String(node.id)) {
    fields = ['platform']
    text = t('Platform') + ': ' + name
  } else if (type === 'category' && params.get('category') === String(node.meta.category)) {
    fields = ['category']
    text = t('Category') + ': ' + name
  } else if (type === 'label_untagged' && params.get('untagged') === '1') {
    fields = ['untagged']
    text = labelCondition(t).text
    snapshot.label = { untagged: true }
  } else if (
    (type === 'label_key' || type === 'label_value') &&
    params.get('label_key') === data.key &&
    params.get('label_value') === (data.value ?? null)
  ) {
    fields = ['label_key', 'label_value']
    const label = labelCondition(t, data.key, data.value, data.color)
    text = label.text
    condition.title = labelTitle(t, data.key, data.value)
    if (label.labelColor) condition.labelColor = label.labelColor
    else condition.labelKey = data.key
    snapshot.label = { key: data.key, value: data.value }
  } else if (params.get('command_storage_id') === String(node.id)) {
    fields = ['command_storage_id']
    text = t('CommandStorage') + ': ' + name
  } else if (params.get('folder_id') === id) {
    fields = ['folder_id']
    text = t('FavoriteTree') + ': ' + name
  }
  if (!fields) return null
  if (snapshot.label) {
    // Save the tree IDs so a preset can reopen an unloaded key or value.
    snapshot.path = tree.getNodePath?.(node.id)?.map((item) => item.id)
  }
  // Mirror the selection in the other controls, without adding it to the GET a second time.
  const query = Object.fromEntries(
    fields.filter((key) => params.has(key)).map((key) => [key, params.get(key)])
  )
  return { ...condition, fields, text, query }
}

export function findTreeNode(tree, snapshot, matchesFromSearch = []) {
  const matches = (node) =>
    String(node.id) === snapshot.key &&
    String(node.meta?.data?.resource_id ?? node.meta?.data?.id ?? node.id) === snapshot.id
  for (const node of loadedNodes(tree, matchesFromSearch)) {
    if (matches(node)) return node
  }
}

function* loadedNodes(tree, matchesFromSearch) {
  const seen = new Set()
  const stack = [
    ...(tree?.getAllNodes?.() || []),
    ...(tree?.getNodes?.() || []),
    ...matchesFromSearch
  ].reverse()
  while (stack.length) {
    const node = stack.pop()
    if (seen.has(node)) continue
    seen.add(node)
    yield node
    for (let i = (node.children?.length || 0) - 1; i >= 0; i--) stack.push(node.children[i])
  }
}

// A node is applied through the tree's URL callback, never as a second query
// parameter. Keep the current choice for editing and restoring a saved search.
export function nodeSearchField(tree, label, matchesFromSearch, search, selection, prepare) {
  const setting = tree?.treeSetting
  if (!(setting?.showAssetScope || setting?.showAccountScope)) return
  const nodes = new Map()
  const remote = typeof tree.search === 'function' || typeof setting.search === 'function'
  const current = selection || tree.getSelectedNodes?.()[0]
  const choices = remote ? [...matchesFromSearch] : [...loadedNodes(tree, [])]
  if (current) choices.push(current)
  for (const node of choices) {
    if (node.meta?.type !== 'node' || !node.meta.data?.id || nodes.has(node.id)) continue
    const id = String(node.meta.data.id)
    const name = nodeName(node)
    if (!name) continue
    // The same leaf name can occur under different parents. Keep a stable
    // identity even if the result order changes between searches.
    nodes.set(node.id, {
      label: name,
      value: id,
      id,
      key: String(node.id),
      // Only resolve paths for visible choices when the tree is fully local.
      get path() {
        return node.searchPath || nodePath(tree, node)
      },
      keyword: node.searchKeyword
    })
  }
  if (!nodes.size && !remote) return
  return {
    value: 'node',
    label,
    type: 'choice',
    tree: true,
    search: remote ? search : undefined,
    prepare,
    operators: ['exact'],
    multiple: false,
    children: [...nodes.values()]
  }
}
