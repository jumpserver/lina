import { onActivated, onDeactivated, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

export const assetTreeQueryKeys = [
  'node_id',
  'node',
  'asset_id',
  'asset',
  'show_current_asset',
  'label_key',
  'label_value',
  'untagged',
  'category',
  'type',
  'platform'
]

// Resolve links against the actual subtree, including platforms without category metadata.
function findSelection(roots, query) {
  const stack = [...roots]
  while (stack.length) {
    const node = stack.pop()
    const meta = node.meta
    if (meta?.type === 'node' && meta.data?.id === query.node_id) return node
    if (meta?.type === 'platform' && String(node.id) === query.platform) return node
    if (query.category && meta?.category === query.category) {
      if (meta.type === 'type' && meta._type === query.type) return node
      if (meta.type === 'category' && !query.type) return node
    }
    if (node.children?.length) stack.push(...node.children)
  }
}

export function useAssetListTree(category, url, tabName = category) {
  const route = useRoute()
  const router = useRouter()
  const assetTree = ref(null)
  const list = reactive({ url, category })
  const active = ref(true)
  onActivated(() => {
    active.value = true
  })
  onDeactivated(() => {
    active.value = false
  })

  function syncSelection() {
    if (!active.value || (route.query.tab && route.query.tab !== tabName)) return
    const query = { ...route.query }
    for (const key of assetTreeQueryKeys) delete query[key]
    if (category !== 'all') delete query.activeTreeTab
    Object.assign(query, Object.fromEntries(new URLSearchParams(list.url.split('?')[1])))
    const { href } = router.resolve({ path: route.path, query, hash: route.hash })
    window.history.replaceState(window.history.state, '', href)
  }

  // A cached tab can be activated before the router finishes changing ?tab.
  // Only publish the visible list's selection, without remounting the page.
  watch(() => list.url, syncSelection, { flush: 'post' })
  watch(
    [active, () => route.query.tab],
    () => {
      if (list.url !== url) syncSelection()
    },
    { flush: 'post' }
  )

  function restoreTreeSelection({ tree }) {
    const node = tree.getSelectedNodes()[0]
    if (node) {
      assetTree.value.getAssetsUrl(node, tree.getTreeSnapshot().assetScope)
    } else {
      assetTree.value.updateTableUrl(url)
    }
  }

  // Apply a browser reload once. Later tree switches use each tree's cached selection.
  let initialQuery = route.query.tab && route.query.tab !== tabName ? null : route.query
  function restoreInitialSelection(tree) {
    const query = initialQuery
    initialQuery = null
    if (!query) return
    // An old category link can still carry a label or node from a previous tree.
    if (category !== 'all' && !query.category && !query.platform) {
      if (query.activeTreeTab || assetTreeQueryKeys.some((key) => query[key])) syncSelection()
      return
    }
    if (!(query.node_id || query.category || query.platform)) return
    if (tree.getSelectedNodes().length) return
    const node = findSelection(tree.getNodes(), query)
    if (!node) {
      syncSelection()
      return
    }
    tree.selectNode(node)
    const parents = tree.getNodePath(node.id).slice(0, -1)
    const expanded = new Set(tree.getExpandedKeys())
    if (parents.some((parent) => !expanded.has(String(parent.id)))) {
      tree.setExpandedKeys([...expanded, ...parents.map((parent) => parent.id)])
    }
    restoreTreeSelection({ tree })
  }

  return { assetTree, list, restoreTreeSelection, restoreInitialSelection }
}
