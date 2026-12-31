import { createXTreeDataSource } from '@/components/Tree/XTree/config'
import { permissionMetrics } from './nodeAssetTreeDataSource'

const USER_TREE_URL = '/api/v1/users/users-groups/tree/'

export function createAssetPermissionUserTreeDataSource(request) {
  return createXTreeDataSource(request, {
    root: {
      url: USER_TREE_URL,
      params: ({ display, order }) => ({ display, order })
    },
    children: {
      url: USER_TREE_URL,
      params: ({ display, limit, offset, order, parent }) => ({
        display,
        limit,
        offset,
        order,
        parent_id: parent.resourceId,
        parent_type: parent.type
      })
    },
    search: {
      url: USER_TREE_URL,
      params: ({ display, keyword, limit, order }) => ({
        display,
        limit,
        order,
        search: keyword
      })
    },
    metrics: permissionMetrics
  })
}
