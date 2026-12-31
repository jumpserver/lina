import { createXTreeDataSource } from '@/components/Tree/XTree/config'
import { getNodeAssetPageParams } from '@/components/Tree/NodeAssetTree/pagination'

export const AUTHORIZATION_TREE_NAME = 'AuthorizationTree'
export const FAVORITE_TREE_NAME = 'FavoriteTree'
export const TYPE_TREE_NAME = 'TypeTree'
export const FAVORITE_ROOT_ID = 'favorite-root'

export function addUserAssetUrlParams(url, params) {
  const parsed = new URL(url, 'http://localhost')
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') {
      parsed.searchParams.delete(key)
    } else {
      parsed.searchParams.set(key, value)
    }
  }
  return `${parsed.pathname}${parsed.search}`
}

export function getAuthorizationAssetsUrl(baseUrl, node) {
  const resourceId = node?.meta?.data?.id
  if (node?.meta?.type === 'asset') {
    return addUserAssetUrlParams(baseUrl, { id: resourceId })
  }
  const parsed = new URL(baseUrl, 'http://localhost')
  if (resourceId === 'ungrouped') {
    parsed.pathname = parsed.pathname.replace('/assets/', '/nodes/ungrouped/assets/')
    return `${parsed.pathname}${parsed.search}`
  }
  if (resourceId) {
    parsed.pathname = parsed.pathname.replace('/assets/', `/nodes/${resourceId}/assets/`)
    return `${parsed.pathname}${parsed.search}`
  }
  return baseUrl
}

export function getFavoriteAssetsUrl(baseUrl, node) {
  const resourceId = node?.meta?.data?.id
  if (node?.meta?.type === 'asset') {
    return addUserAssetUrlParams(baseUrl, { id: resourceId })
  }
  if (resourceId && resourceId !== FAVORITE_ROOT_ID) {
    return addUserAssetUrlParams(baseUrl, { folder_id: resourceId })
  }
  return baseUrl
}

export function getTypeAssetsUrl(baseUrl, node) {
  const nodeType = node?.meta?.type
  const params = {
    category: null,
    id: null,
    node_id: null,
    platform: null,
    type: null
  }
  if (nodeType === 'category') {
    params.category = node.meta.category
  } else if (nodeType === 'type') {
    params.category = node.meta.category
    params.type = node.meta._type
  } else if (nodeType === 'platform') {
    params.platform = node.id
  }
  return addUserAssetUrlParams(baseUrl, params)
}

function userPermissionUrl(user, path) {
  return `/api/v1/perms/users/${user}/${path}`
}

function nodeResourceId(node) {
  return node?.resourceId ?? node?.meta?.data?.resource_id ?? node?.meta?.data?.id
}

function typedResources(nodes) {
  const seen = new Set()
  const resources = []
  for (const node of nodes || []) {
    const type = node?.type === 'asset' || node?.meta?.type === 'asset' ? 'asset' : 'node'
    const id = nodeResourceId(node)
    const identity = `${type}:${id}`
    if (id === undefined || id === null || seen.has(identity)) {
      continue
    }
    seen.add(identity)
    resources.push({ type, id: String(id) })
  }
  return resources
}

function nodeSearchDefinition(user, view) {
  return {
    url: userPermissionUrl(user, 'assets/'),
    params: ({ keyword, limit }) => ({
      tree_view: view,
      tree_target: 'node',
      tree_search: keyword,
      tree_limit: limit
    })
  }
}

function metricsDefinition(user, tree) {
  return {
    method: 'post',
    url: userPermissionUrl(user, 'tree-metrics/'),
    data: ({ nodes }) => ({
      tree,
      resources: typedResources(nodes)
    })
  }
}

function addTypeTreeRootAmount(response) {
  const nodes = Array.isArray(response) ? response : response?.results
  if (!Array.isArray(nodes)) {
    return response
  }

  const total = nodes
    .filter((node) => node?.meta?.type === 'category')
    .reduce((sum, node) => {
      const amount = String(node.name || '').match(/\((\d+)\)\s*$/)?.[1]
      return sum + (amount ? Number(amount) : 0)
    }, 0)
  const results = nodes.map((node) =>
    String(node.id) === 'ROOT' ? { ...node, assets_amount: total } : node
  )
  return Array.isArray(response) ? results : { ...response, results }
}

export function createUserAuthorizationTreeDataSource(request, user) {
  const treeUrl = userPermissionUrl(user, 'nodes/children-with-assets/tree/')
  return createXTreeDataSource(request, {
    root: {
      url: treeUrl,
      params: (payload) => getNodeAssetPageParams({ ...payload, includeAssetCount: null })
    },
    children: {
      url: treeUrl,
      params: ({ parent, ...payload }) =>
        getNodeAssetPageParams({
          ...payload,
          includeAssetCount: null,
          parentKey: parent.treeKey
        })
    },
    search: nodeSearchDefinition(user, 'authorization'),
    metrics: metricsDefinition(user, 'authorization')
  })
}

export function createUserTypeTreeDataSource(request, user) {
  return createXTreeDataSource(request, {
    root: {
      url: userPermissionUrl(user, 'nodes/children-with-assets/category/tree/'),
      transform: addTypeTreeRootAmount
    }
  })
}

function favoriteFolderMutationResult(folder) {
  return {
    ...folder,
    key: `favorite-folder:${folder.id}`,
    resourceId: String(folder.id),
    resource_id: String(folder.id),
    value: folder.name
  }
}

function favoriteParentId(node) {
  const id = nodeResourceId(node)
  return id === FAVORITE_ROOT_ID ? null : id
}

function favoriteFolderUrl({ node }) {
  return `/api/v1/assets/favorite-folders/${nodeResourceId(node)}/`
}

function favoriteFolderEdits({ onMutated, newFolderName }) {
  const transform = (response, { operation }) => {
    onMutated?.(operation, response)
    return favoriteFolderMutationResult(response)
  }
  return {
    create: {
      method: 'post',
      url: '/api/v1/assets/favorite-folders/',
      data: ({ parent, tree }) => {
        // A previous inline edit may have kept the default name. Include filtered-out siblings.
        const original = tree?.searchMode && tree.findTreeNodeIn(tree.getAllNodes(), parent.id)
        const siblings = (original || parent).children || []
        const names = new Set(siblings.map((child) => child.name.toLowerCase()))
        let name = newFolderName
        for (let i = 2; names.has(name.toLowerCase()); i++) name = `${newFolderName} ${i}`
        return { name, parent: favoriteParentId(parent) }
      },
      transform
    },
    update: {
      method: 'patch',
      url: favoriteFolderUrl,
      data: ({ value }) => ({ name: value }),
      transform
    }
  }
}

export function createFavoriteFolderPickerDataSource(request, edits) {
  return createXTreeDataSource(request, {
    root: {
      url: userPermissionUrl('self', 'favorite-tree/'),
      params: { include_assets: false, recursive: true, include_asset_count: true }
    },
    metrics: metricsDefinition('self', 'favorite'),
    ...(edits && favoriteFolderEdits(edits))
  })
}

export function createUserFavoriteTreeDataSource(
  request,
  user,
  {
    editable = false,
    movable = false,
    authorizedOnly = false,
    onMutated,
    newFolderName = 'New folder'
  } = {}
) {
  const treeUrl = userPermissionUrl(user, 'favorite-tree/')
  const definitions = {
    root: {
      url: treeUrl,
      params: { include_assets: false }
    },
    children: {
      url: treeUrl,
      params: ({ parent }) => ({
        include_assets: false,
        parent_id: nodeResourceId(parent)
      })
    },
    search: nodeSearchDefinition(user, 'favorites'),
    metrics: metricsDefinition(user, 'favorite')
  }

  if (authorizedOnly) definitions.metrics.params = { authorized_only: 1 }
  if (editable && user === 'self') {
    Object.assign(definitions, favoriteFolderEdits({ onMutated, newFolderName }))
    definitions.remove = {
      method: 'delete',
      url: favoriteFolderUrl,
      transform: (response, { node }) => {
        onMutated?.('remove', node?.meta?.data)
        return response
      }
    }
    if (movable) {
      // Only the workbench tree can reparent folders. XTree selects the new
      // parent after a successful write, which also refreshes the asset list.
      definitions.move = {
        method: 'patch',
        url: favoriteFolderUrl,
        data: ({ target }) => ({ parent: favoriteParentId(target) }),
        options: { disableFlashErrorMsg: true }
      }
    }
  }

  return createXTreeDataSource(request, definitions)
}
