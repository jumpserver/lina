import { onActivated, onDeactivated, onScopeDispose, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { updateUrlParams } from '@/utils/common/index'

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
  let initialQuery = route.query.tab && route.query.tab !== tabName ? null : route.query
  const nodeId = initialQuery?.node_id
  const scope = initialQuery?.show_current_asset
  const initialNode =
    category === 'all' &&
    typeof nodeId === 'string' &&
    /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(nodeId)
      ? { id: nodeId.toLowerCase(), scope: ['0', '1'].includes(scope) ? scope : undefined }
      : null
  // The list loads independently, even when the PAM tree starts collapsed.
  const list = reactive({
    url: initialNode
      ? updateUrlParams(url, { node_id: initialNode.id, show_current_asset: initialNode.scope })
      : url,
    category
  })
  let lookup
  function finishRestoration() {
    initialQuery = null
    lookup?.abort()
  }
  onScopeDispose(finishRestoration)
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
  watch(
    () => list.url,
    () => {
      finishRestoration()
      syncSelection()
    },
    { flush: 'post' }
  )
  watch(
    [active, () => route.query.tab],
    () => {
      if (list.url !== url) syncSelection()
    },
    { flush: 'post' }
  )

  function restoreTreeSelection({ tree }) {
    const node = tree.getSelectedNodes()[0]
    // The active view can become ready before the first page or a deeper path.
    if (initialNode && initialQuery) {
      if (!node && tree.setting.initialNode) return
      finishRestoration()
    }
    if (node) {
      assetTree.value.getAssetsUrl(node, tree.getTreeSnapshot().assetScope)
    } else {
      assetTree.value.updateTableUrl(url)
    }
  }

  // Apply a browser reload once. Later tree switches use each tree's cached selection.
  async function restoreInitialSelection(tree) {
    const query = initialQuery
    if (!query) return
    if (!initialNode) initialQuery = null
    // An old category link can still carry a label or node from a previous tree.
    if (category !== 'all' && !query.category && !query.platform) {
      if (query.activeTreeTab || assetTreeQueryKeys.some((key) => query[key])) syncSelection()
      return
    }
    if (!(query.node_id || query.category || query.platform)) return
    if (tree.getSelectedNodes().length) return
    let node = findSelection(tree.getNodes(), query)
    if (!node && initialNode) {
      if (!tree.setting.initialNode || tree.searchMode) return
      lookup?.abort()
      lookup = new AbortController()
      const { signal } = lookup
      const generation = tree.structureRequestId
      const isCurrent = () =>
        !signal.aborted &&
        tree.structureRequestId === generation &&
        !tree.searchMode &&
        !tree.searchLoading &&
        !tree.getSelectedNodes().length &&
        assetTree.value?.treeTabConfig.activeMenu === 'CustomTree'
      try {
        const detail = await tree.requestTree(
          `${tree.treeSetting.nodeUrl}${initialNode.id}/`,
          { fields: 'id,key' },
          { signal }
        )
        if (!isCurrent() || !detail.key) return
        node = await tree.loadNodePath(detail.key, isCurrent)
        if (!isCurrent() || node?.meta?.data?.id !== initialNode.id) return
      } catch (error) {
        // Keep the list scoped on transient errors. The request layer reports unavailable nodes.
        if (isCurrent() && [403, 404].includes(error.response?.status)) {
          initialQuery = null
          assetTree.value.updateTableUrl(url)
        }
        return
      }
    }
    if (!node) {
      syncSelection()
      return
    }
    tree.selectNode(node, initialNode?.scope)
    restoreTreeSelection({ tree })
    await tree.expandToNode(node.id, { reveal: true })
  }

  return { assetTree, list, initialNode, restoreTreeSelection, restoreInitialSelection }
}
