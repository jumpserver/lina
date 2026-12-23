import { createNodeAssetListSetting } from '@/components/Apps/AssetTreeTable/nodeAssetTree'
import { createNodeAssetTreeDataSource } from '@/components/Tree/NodeAssetTree/dataSource'

function resourceItems(nodes = []) {
  const resources = new Map()
  for (const { type, resourceId } of nodes) {
    if (resourceId && ['node', 'asset'].includes(type)) {
      resources.set(`${type}:${resourceId}`, { type, id: resourceId })
    }
  }
  return [...resources.values()]
}

export function createAccountTreeSetting(vm, { url, ...settings }) {
  // Use the stable list endpoint, independent of the table's current filters and selection.
  const dataSource = createNodeAssetTreeDataSource(vm.$axios, {
    metrics: {
      method: 'post',
      url: `${url}tree-metrics/`,
      when: ({ nodes }) => resourceItems(nodes).length > 0,
      empty: { results: [] },
      data: ({ mode, nodes, includeDirect, fresh }) => {
        const resources = resourceItems(nodes)
        const hasNodes = resources.some(({ type }) => type === 'node')
        return {
          resources,
          ...(hasNodes && fresh && { fresh: true }),
          ...(hasNodes && includeDirect && { include_direct: true }),
          ...(hasNodes && mode === 'account_direct' && { include_descendants: false })
        }
      }
    }
  })
  return createNodeAssetListSetting(vm, {
    url,
    countResource: 'account',
    countUrl: '',
    showAccountScope: true,
    metricModes: ['account_all', 'account_direct'],
    defaultMetricMode: 'account_all',
    dataSource,
    ...settings
  })
}
