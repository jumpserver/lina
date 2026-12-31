import { getAuthorizationAssetsUrl } from './treeDataSource'

function includesNode(path, key) {
  return path.some((node) => node.key === key)
}

// node_paths describes membership. Only selectedPaths and manual are selection sources.
export function addNodeRows(rows, node, assets) {
  const key = node.meta.data.tree_key
  for (const asset of assets) {
    const previous = rows.get(asset.id)
    const paths = asset.node_paths?.filter((path) => includesNode(path, key)) || []
    // Older servers return the selected branch's assets without their mount paths.
    if (!paths.length) paths.push([{ key, name: node.name }])
    const others = previous?.selectedPaths?.filter((path) => !includesNode(path, key)) || []
    rows.set(asset.id, {
      ...asset,
      manual: previous?.manual || false,
      selectedPaths: [...others, ...paths]
    })
  }
}

export function removeNodeRows(rows, key) {
  let removed = false
  for (const [id, row] of rows) {
    if (!row.selectedPaths?.length) continue
    const paths = row.selectedPaths.filter((path) => !includesNode(path, key))
    if (paths.length === row.selectedPaths.length) continue
    removed = true
    if (row.manual || paths.length) rows.set(id, { ...row, selectedPaths: paths })
    else rows.delete(id)
  }
  return removed
}

export function uncheckNode(rows, key) {
  if (removeNodeRows(rows, key)) return
  // Checking every row by hand also fills the checkbox, without creating a batch.
  for (const [id, row] of rows) {
    if (!row.selectedPaths?.length && row.node_paths?.some((path) => includesNode(path, key))) {
      rows.delete(id)
    }
  }
}

export function countSelectedByNode(rows) {
  const counts = new Map()
  for (const row of rows) {
    // An asset mounted in two branches counts only once at a common ancestor.
    const seen = new Set()
    const paths = row.node_paths?.length ? row.node_paths : row.selectedPaths
    for (const path of paths || []) {
      for (const { key } of path) {
        if (seen.has(key)) continue
        seen.add(key)
        counts.set(key, (counts.get(key) || 0) + 1)
      }
    }
  }
  return counts
}

// Keep the same asset details as a manual pick, without loading full table rows.
export async function loadNodeAssets(request, baseUrl, node, signal) {
  const url = getAuthorizationAssetsUrl(baseUrl, node)
  const assets = new Map()
  let count
  do {
    const page = await request.get(url, {
      params: {
        fields: 'id,name,type,icon_url',
        order: 'name',
        limit: 1000,
        offset: assets.size
      },
      signal,
      disableFlashErrorMsg: true
    })
    count ??= page.count
    if (page.count !== count || !Number.isInteger(count) || !Array.isArray(page.results)) {
      throw new Error('Invalid asset page')
    }
    for (const row of page.results) {
      if (!row.id || assets.has(row.id)) throw new Error('Asset page changed during selection')
      assets.set(row.id, row)
    }
    if (!page.next || !page.results.length) break
  } while (assets.size < count)
  if (assets.size !== count) throw new Error('Incomplete asset selection')
  return Object.freeze([...assets.values()])
}
