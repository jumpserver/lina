import { createNodeAssetTreeDataSource } from '@/components/Tree/NodeAssetTree/dataSource'
import { USER_TREE_RESOURCE_TYPES } from '@/components/Tree/UserTree/provider'

const PERMISSION_METRICS_URL = '/api/v1/perms/asset-permissions/tree-metrics/'
const RESOURCE_TYPES = new Set(['node', 'asset', ...USER_TREE_RESOURCE_TYPES])

function resourceItems(nodes) {
  const seen = new Set()
  const items = []

  for (const node of nodes || []) {
    const type = node?.type
    const id = node?.resourceId
    const key = `${type}:${id}`
    if (!id || !RESOURCE_TYPES.has(type) || seen.has(key)) {
      continue
    }
    seen.add(key)
    items.push({ type, id })
  }
  return items
}

function permissionFilters(filters) {
  // ListTable normalizes query values to strings. Keep text searches such as "false" intact.
  const values = { ...filters }
  for (const [key, value] of Object.entries(values)) {
    if ((key.startsWith('is_') || key === 'from_ticket') && ['true', 'false'].includes(value)) {
      values[key] = value === 'true'
    }
  }
  return values
}

export const permissionMetrics = {
  method: 'post',
  url: PERMISSION_METRICS_URL,
  when: ({ nodes }) => resourceItems(nodes).length > 0,
  empty: { results: [] },
  data: ({ metrics, nodes, filters, fresh }) => ({
    resources: resourceItems(nodes),
    metrics,
    filters: permissionFilters(filters),
    fresh
  })
}

export function createAssetPermissionTreeDataSource(request) {
  return createNodeAssetTreeDataSource(request, { metrics: permissionMetrics })
}
