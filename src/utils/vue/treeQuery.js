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

const treeKeys = [...assetTreeQueryKeys, 'include_descendants']

export const hasTreeQuery = (query) => treeKeys.some((key) => Object.hasOwn(query, key))

// Keep a shareable URL while the page is open. Only this history entry
// knows the tree selection came from a local click instead of a deep link.
export function replaceTreeQuery(router, route, query) {
  const target = router.resolve({ path: route.path, query, hash: route.hash })
  const state = { ...window.history.state }
  if (target.fullPath === route.fullPath) delete state.transientTreeUrl
  else state.transientTreeUrl = target.fullPath
  window.history.replaceState(state, '', target.href)
}

export function withoutTransientTree(to) {
  if (window.history.state?.transientTreeUrl !== to.fullPath) return
  if (!hasTreeQuery(to.query)) return
  const query = { ...to.query }
  for (const key of treeKeys) delete query[key]
  return { path: to.path, query, hash: to.hash, replace: true }
}
